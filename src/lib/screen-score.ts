import type { NormalizedPool } from './types';

/**
 * Screener decision score (0-100) for one pool, segmented into
 * Safety / Smart money / Momentum / Liquidity.
 *
 * HONESTY RULE — this module is pure and scores ONLY from fields the
 * CoinGecko megafilter already returns per pool (NormalizedPool):
 * price_usd, price_change_percentage_24h, volume_usd_24h,
 * liquidity_usd, fdv_usd, market_cap_usd, created_at, tx_buys_24h,
 * tx_sells_24h, dex. It makes NO extra calls and adds NO endpoints.
 *
 * What that means per segment:
 * - Safety: only liquidity + pool age are visible here, using the same
 *   thresholds as src/lib/safety.ts (start 100, deduct per check,
 *   unknown = 0). Mint authority, freeze authority and top-10 holder
 *   concentration need a per-token RPC / Token Info lookup, so they are
 *   NOT scored here — the segment says so, and the token page's full
 *   Safety Check is the place that verifies them.
 * - Smart money: top-trader data is NOT in the megafilter response, so
 *   this segment is always neutral (50) with hasData = false. It is
 *   still included in the weighted total at 50 — it neither rewards
 *   nor punishes — and the UI says why.
 * - Momentum: 24h price change + buy share of 24h trades (both in the
 *   megafilter response).
 * - Liquidity: pool liquidity + 24h volume / liquidity turnover.
 *
 * The score is WatchThis's own calculation from CoinGecko data. It is
 * NOT a CoinGecko field and NOT financial advice.
 */

export type ScreenDecision = 'BUY' | 'WATCH' | 'AVOID';

export type ScreenSegmentId = 'safety' | 'smartMoney' | 'momentum' | 'liquidity';

export interface ScreenSegmentScore {
  id: ScreenSegmentId;
  label: string;
  /** 0-100. Neutral segments (no data) sit at 50. */
  score: number;
  /** Weight in the total (0-1); weights sum to 1 across segments. */
  weight: number;
  /** False when the segment could not be computed from pool data. */
  hasData: boolean;
  /** One plain-language reason per rule that fired (or the no-data reason). */
  reasons: string[];
}

export interface ScreenTriggeredRule {
  /** Short rule name, e.g. "Liquidity $10k–$100k". */
  rule: string;
  /** What it did to the score, e.g. "−10". */
  effect: string;
  /** The raw value behind it, for the decision log. */
  detail: string;
}

export interface ScreenScore {
  poolAddress: string;
  /** Weighted total, 0-100, rounded to a whole number. */
  total: number;
  decision: ScreenDecision;
  segments: ScreenSegmentScore[];
  /** Every rule that fired, in scoring order — the decision log. */
  triggeredRules: ScreenTriggeredRule[];
  /** Raw numbers behind the score, for the expandable log. */
  raw: {
    liquidityUsd: number;
    volume24hUsd: number;
    change24hPct: number | null;
    buySharePct: number | null;
    fdvUsd: number;
    ageDays: number | null;
  };
}

/**
 * THE config. Every threshold and weight lives here so the score can
 * be tuned in one place without touching the scoring code.
 */
export const SCREEN_SCORE_CONFIG = {
  weights: {
    safety: 0.3,
    smartMoney: 0.25,
    momentum: 0.25,
    liquidity: 0.2,
  },
  /** Total >= buyAt → BUY, >= watchAt → WATCH, below → AVOID. */
  decisions: {
    buyAt: 75,
    watchAt: 55,
  },
  /** Hard gate: liquidity below this is AVOID no matter the total. */
  hardGate: {
    minLiquidityUsd: 1_000,
  },
  safety: {
    /** Same bands as safety.ts: >=100k pass, 10k-100k −10, <10k −20. */
    liquidity: [
      { minUsd: 100_000, deduction: 0 },
      { minUsd: 10_000, deduction: 10 },
      { minUsd: 0, deduction: 20 },
    ],
    /** Same bands as safety.ts: >=30d pass, 7-30d −5, <7d −10. */
    ageDays: [
      { minDays: 30, deduction: 0 },
      { minDays: 7, deduction: 5 },
      { minDays: 0, deduction: 10 },
    ],
  },
  momentum: {
    /** Score by 24h change band (first band whose min is met wins). */
    changeBands: [
      { minPct: 100, score: 100 },
      { minPct: 50, score: 90 },
      { minPct: 20, score: 80 },
      { minPct: 5, score: 70 },
      { minPct: 0, score: 60 },
      { minPct: -10, score: 45 },
      { minPct: -25, score: 30 },
      { minPct: Number.NEGATIVE_INFINITY, score: 15 },
    ],
    /** Buy-share adjustment on top of the change band. */
    buyShare: { buyDominatedAt: 60, sellDominatedAt: 40, bonus: 10, penalty: 10 },
  },
  liquidity: {
    /** Score by pool liquidity band (first band whose min is met wins). */
    bands: [
      { minUsd: 1_000_000, score: 100 },
      { minUsd: 500_000, score: 90 },
      { minUsd: 100_000, score: 80 },
      { minUsd: 50_000, score: 65 },
      { minUsd: 10_000, score: 50 },
      { minUsd: 0, score: 30 },
    ],
    /** 24h volume / liquidity turnover adjustment. */
    turnover: { highAt: 1, midAt: 0.5, lowBelow: 0.1, highBonus: 10, midBonus: 5, lowPenalty: 10 },
  },
  /** Score shown for a segment with no data. */
  neutralScore: 50,
} as const;

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function poolAgeDays(createdAt: string | undefined, now: number): number | null {
  if (!createdAt) return null;
  const t = new Date(createdAt).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, (now - t) / (24 * 60 * 60 * 1000));
}

function usd(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

/** Safety: liquidity + age only — mint/freeze/holders are not in the screener data. */
function scoreSafety(
  pool: NormalizedPool,
  ageDays: number | null,
  rules: ScreenTriggeredRule[],
): ScreenSegmentScore {
  const cfg = SCREEN_SCORE_CONFIG.safety;
  let score = 100;
  const reasons: string[] = [];

  const liquidity = pool.liquidity_usd;
  if (!Number.isFinite(liquidity) || liquidity <= 0) {
    reasons.push('Liquidity unknown — no deduction, but not verified either.');
    rules.push({
      rule: 'Liquidity unknown',
      effect: '−0',
      detail: 'liquidity_usd missing or 0 in the megafilter response',
    });
  } else {
    const band = cfg.liquidity.find((b) => liquidity >= b.minUsd) ?? cfg.liquidity[cfg.liquidity.length - 1];
    if (band.deduction > 0) {
      score -= band.deduction;
      reasons.push(
        `Liquidity ${usd(liquidity)} is thin — ${band.deduction === 20 ? 'under $10k' : '$10k–$100k'}.`,
      );
    } else {
      reasons.push(`Liquidity ${usd(liquidity)} — healthy depth.`);
    }
    rules.push({
      rule: `Liquidity ${usd(liquidity)}`,
      effect: `−${band.deduction}`,
      detail: `liquidity_usd = ${Math.round(liquidity)} (bands: ≥$100k −0, $10k–$100k −10, <$10k −20)`,
    });
  }

  if (ageDays === null) {
    reasons.push('Pool age unknown — no deduction, but not verified either.');
    rules.push({
      rule: 'Pool age unknown',
      effect: '−0',
      detail: 'pool_created_at missing in the megafilter response',
    });
  } else {
    const band = cfg.ageDays.find((b) => ageDays >= b.minDays) ?? cfg.ageDays[cfg.ageDays.length - 1];
    if (band.deduction > 0) {
      score -= band.deduction;
      reasons.push(
        `Pool is only ${Math.floor(ageDays)} day${Math.floor(ageDays) === 1 ? '' : 's'} old — still young.`,
      );
    } else {
      reasons.push(`Pool is ${Math.floor(ageDays)} days old — it has survived a month.`);
    }
    rules.push({
      rule: `Pool age ${Math.floor(ageDays)}d`,
      effect: `−${band.deduction}`,
      detail: `age = ${ageDays.toFixed(1)} days (bands: ≥30d −0, 7–30d −5, <7d −10)`,
    });
  }

  reasons.push(
    'Not checked here: mint authority, freeze authority and top-10 holders need a per-token lookup — see the full Safety Check on the token page.',
  );

  return {
    id: 'safety',
    label: 'Safety',
    score: clampScore(score),
    weight: SCREEN_SCORE_CONFIG.weights.safety,
    hasData: true,
    reasons,
  };
}

/**
 * Smart money: NOT computable from the megafilter response — the
 * top-traders endpoint is per token and is not called per pool here
 * (that would be one extra call per row). Neutral by design.
 */
function scoreSmartMoney(): ScreenSegmentScore {
  return {
    id: 'smartMoney',
    label: 'Smart money',
    score: SCREEN_SCORE_CONFIG.neutralScore,
    weight: SCREEN_SCORE_CONFIG.weights.smartMoney,
    hasData: false,
    reasons: [
      'No top-trader data for this pool in the screener — the Smart Money panel on the token page checks it per token.',
    ],
  };
}

/** Momentum: 24h change band, adjusted by buy share of 24h trades. */
function scoreMomentum(
  pool: NormalizedPool,
  buySharePct: number | null,
  rules: ScreenTriggeredRule[],
): ScreenSegmentScore {
  const cfg = SCREEN_SCORE_CONFIG.momentum;
  const change = pool.price_change_percentage_24h;
  if (change === null || !Number.isFinite(change)) {
    rules.push({
      rule: '24h change unknown',
      effect: 'neutral 50',
      detail: 'price_change_percentage_24h is null in the megafilter response',
    });
    return {
      id: 'momentum',
      label: 'Momentum',
      score: SCREEN_SCORE_CONFIG.neutralScore,
      weight: SCREEN_SCORE_CONFIG.weights.momentum,
      hasData: false,
      reasons: ['No 24h price change in the screener data, so momentum is neutral.'],
    };
  }

  const band = cfg.changeBands.find((b) => change >= b.minPct) ?? cfg.changeBands[cfg.changeBands.length - 1];
  let score = band.score;
  const reasons: string[] = [
    change >= 0
      ? `Up ${change.toFixed(1)}% in 24h.`
      : `Down ${Math.abs(change).toFixed(1)}% in 24h.`,
  ];
  rules.push({
    rule: `24h change ${change >= 0 ? '+' : ''}${change.toFixed(1)}%`,
    effect: `base ${band.score}`,
    detail: `price_change_percentage_24h = ${change.toFixed(2)}`,
  });

  if (buySharePct !== null) {
    if (buySharePct >= cfg.buyShare.buyDominatedAt) {
      score += cfg.buyShare.bonus;
      reasons.push(`${buySharePct.toFixed(0)}% of 24h trades were buys — buyers dominate.`);
      rules.push({
        rule: `Buy share ${buySharePct.toFixed(0)}%`,
        effect: `+${cfg.buyShare.bonus}`,
        detail: `buys / (buys + sells) over 24h = ${buySharePct.toFixed(1)}%`,
      });
    } else if (buySharePct <= cfg.buyShare.sellDominatedAt) {
      score -= cfg.buyShare.penalty;
      reasons.push(`${buySharePct.toFixed(0)}% of 24h trades were buys — sellers dominate.`);
      rules.push({
        rule: `Buy share ${buySharePct.toFixed(0)}%`,
        effect: `−${cfg.buyShare.penalty}`,
        detail: `buys / (buys + sells) over 24h = ${buySharePct.toFixed(1)}%`,
      });
    } else {
      reasons.push(`${buySharePct.toFixed(0)}% of 24h trades were buys — balanced.`);
      rules.push({
        rule: `Buy share ${buySharePct.toFixed(0)}%`,
        effect: '±0',
        detail: `buys / (buys + sells) over 24h = ${buySharePct.toFixed(1)}%`,
      });
    }
  } else {
    reasons.push('No 24h trade counts in the screener data, so no buy/sell read.');
  }

  return {
    id: 'momentum',
    label: 'Momentum',
    score: clampScore(score),
    weight: SCREEN_SCORE_CONFIG.weights.momentum,
    hasData: true,
    reasons,
  };
}

/** Liquidity: pool depth band, adjusted by 24h volume / liquidity turnover. */
function scoreLiquidity(pool: NormalizedPool, rules: ScreenTriggeredRule[]): ScreenSegmentScore {
  const cfg = SCREEN_SCORE_CONFIG.liquidity;
  const liquidity = pool.liquidity_usd;
  const volume = pool.volume_usd_24h;
  const band =
    Number.isFinite(liquidity) && liquidity > 0
      ? (cfg.bands.find((b) => liquidity >= b.minUsd) ?? cfg.bands[cfg.bands.length - 1])
      : cfg.bands[cfg.bands.length - 1];
  let score = band.score;
  const reasons: string[] = [
    Number.isFinite(liquidity) && liquidity > 0
      ? `Liquidity ${usd(liquidity)}.`
      : 'Liquidity unknown or zero.',
  ];
  rules.push({
    rule: `Liquidity ${usd(Number.isFinite(liquidity) ? liquidity : 0)}`,
    effect: `base ${band.score}`,
    detail: `liquidity_usd = ${Math.round(Number.isFinite(liquidity) ? liquidity : 0)}`,
  });

  if (Number.isFinite(liquidity) && liquidity > 0 && Number.isFinite(volume) && volume >= 0) {
    const turnover = volume / liquidity;
    if (turnover >= cfg.turnover.highAt) {
      score += cfg.turnover.highBonus;
      reasons.push(`24h volume ${usd(volume)} is ${turnover.toFixed(1)}× the liquidity — actively traded.`);
      rules.push({
        rule: `Turnover ${turnover.toFixed(2)}×`,
        effect: `+${cfg.turnover.highBonus}`,
        detail: `volume_24h / liquidity = ${turnover.toFixed(2)}`,
      });
    } else if (turnover >= cfg.turnover.midAt) {
      score += cfg.turnover.midBonus;
      reasons.push(`24h volume ${usd(volume)} is ${turnover.toFixed(1)}× the liquidity.`);
      rules.push({
        rule: `Turnover ${turnover.toFixed(2)}×`,
        effect: `+${cfg.turnover.midBonus}`,
        detail: `volume_24h / liquidity = ${turnover.toFixed(2)}`,
      });
    } else if (turnover < cfg.turnover.lowBelow) {
      score -= cfg.turnover.lowPenalty;
      reasons.push(`24h volume ${usd(volume)} is only ${turnover.toFixed(2)}× the liquidity — barely trading.`);
      rules.push({
        rule: `Turnover ${turnover.toFixed(2)}×`,
        effect: `−${cfg.turnover.lowPenalty}`,
        detail: `volume_24h / liquidity = ${turnover.toFixed(2)}`,
      });
    }
  }

  return {
    id: 'liquidity',
    label: 'Liquidity',
    score: clampScore(score),
    weight: SCREEN_SCORE_CONFIG.weights.liquidity,
    hasData: true,
    reasons,
  };
}

/**
 * Score one screened pool. Pure function — no fetching, no I/O.
 * `now` is injectable for tests; defaults to Date.now().
 */
export function scorePool(pool: NormalizedPool, now: number = Date.now()): ScreenScore {
  const rules: ScreenTriggeredRule[] = [];
  const ageDays = poolAgeDays(pool.created_at, now);
  const buys = pool.tx_buys_24h ?? 0;
  const sells = pool.tx_sells_24h ?? 0;
  const buySharePct =
    pool.tx_buys_24h !== undefined && pool.tx_sells_24h !== undefined && buys + sells > 0
      ? (buys / (buys + sells)) * 100
      : null;

  const segments: ScreenSegmentScore[] = [
    scoreSafety(pool, ageDays, rules),
    scoreSmartMoney(),
    scoreMomentum(pool, buySharePct, rules),
    scoreLiquidity(pool, rules),
  ];

  const total = clampScore(
    segments.reduce((sum, s) => sum + s.score * s.weight, 0),
  );

  const { buyAt, watchAt } = SCREEN_SCORE_CONFIG.decisions;
  let decision: ScreenDecision = total >= buyAt ? 'BUY' : total >= watchAt ? 'WATCH' : 'AVOID';

  // Hard gate: almost no liquidity is AVOID whatever the other segments say.
  if (
    Number.isFinite(pool.liquidity_usd) &&
    pool.liquidity_usd < SCREEN_SCORE_CONFIG.hardGate.minLiquidityUsd
  ) {
    decision = 'AVOID';
    rules.push({
      rule: `Hard gate: liquidity under ${usd(SCREEN_SCORE_CONFIG.hardGate.minLiquidityUsd)}`,
      effect: '→ AVOID',
      detail: `liquidity_usd = ${Math.round(pool.liquidity_usd)} — too thin to trade safely`,
    });
  }

  return {
    poolAddress: pool.address,
    total,
    decision,
    segments,
    triggeredRules: rules,
    raw: {
      liquidityUsd: pool.liquidity_usd,
      volume24hUsd: pool.volume_usd_24h,
      change24hPct: pool.price_change_percentage_24h,
      buySharePct,
      fdvUsd: pool.fdv_usd,
      ageDays,
    },
  };
}

/** Score a whole screen result, keeping the pool alongside its score. */
export function scorePools(
  pools: NormalizedPool[],
  now: number = Date.now(),
): { pool: NormalizedPool; score: ScreenScore }[] {
  return pools.map((pool) => ({ pool, score: scorePool(pool, now) }));
}
