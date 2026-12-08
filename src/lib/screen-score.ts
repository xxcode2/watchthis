import type { TokenInfo, TopHolderRow } from './coingecko';
import type { NormalizedPool, PoolFrame, TopTrader } from './types';
import {
  getProfiledSmartMoneyVerdict,
  WALLET_WEIGHT,
  type ProfiledWallet,
  type TraderPosition,
} from './smartmoney';
import { assessTokenQuality } from './token-quality';

/**
 * Screener decision score (0-100) for one pool, segmented into
 * Safety / Smart money / Momentum / Liquidity.
 *
 * Two flavours share this module (the single source of scoring truth):
 *
 * - LIGHT (`scorePool` / `scorePools`): megafilter-only, 0 extra calls.
 *   Safety reads liquidity + pool age only (mint/freeze/holders are not
 *   in the megafilter response); smart money is always neutral 50;
 *   momentum reads the 24h change band + 24h buy share; liquidity reads
 *   depth bands + turnover. Used for the screener list.
 *
 * - FULL (`scorePoolFull`): per-token checks (Token Info, top holders,
 *   top traders, up to 3 wallet PnLs) supplied by the caller — see
 *   `ScreenChecks`. Safety follows the trading-screener recipe (§3.2):
 *   GT score + authorities + top-10 ex-LP + holders. Smart money
 *   follows §3.3 (wallet profiles + crowd). Momentum follows §3.4
 *   (6-window buyers' share + volume acceleration + 6h trend) and falls
 *   back to the light 24h formula when `pool.frames` is absent — it
 *   never invents 6-window momentum from 24h data. Liquidity follows
 *   §3.5 (log depth + turnover, with a wash-trading penalty above 5x).
 *
 * Config (weights, thresholds, gates) lives in SCREEN_SCORE_CONFIG and
 * can be overridden per call (`scorePool(pool, now, config)`). Defaults
 * follow the recipe: weights Safety 30 / Smart money 30 / Momentum 25 /
 * Liquidity 15, BUY >= 70, WATCH >= 40 (changed 8 Dec 2026 from the
 * batch-1 values 30/25/25/20 and 75/55 — smart money is now computed
 * from real wallet profiles instead of a neutral 50, so it earns its
 * full weight; the thresholds match the recipe so scores are
 * comparable; long-tail strictness is now carried by the hard gates
 * instead of a higher BUY line).
 *
 * Pool age is NOT scored in the full version: the recipe scores age
 * nowhere, and counting it in Safety while Liquidity already prices
 * thin pools would double-count it. Age is still shown in the table.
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
  /** 'light' = megafilter-only; 'full' = backed by per-token checks. */
  kind: 'light' | 'full';
  /** Hard-gate messages that fired (empty = none). A non-empty list forces AVOID. */
  gates: string[];
  /** The single decision rule (§4.1): `Gate: …` or the threshold line. */
  rule: string;
  /** One-line headline (§4.1): verdict + GT + top-10, or the first gate. Null for light scores. */
  headline: string | null;
  /** True when the full momentum segment fell back to the 24h formula (no `frames`). */
  momentumFallback: boolean;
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
 * Per-token checks for one pool, assembled by the caller (route
 * /api/screener/checks). Every field is best-effort: a failed call is
 * null / empty, never a thrown error — the segment it feeds scores
 * neutral 50 and says so.
 */
export interface ScreenChecks {
  /** Token Info (GT score, authorities, honeypot, developer %, holders). Null = call failed. */
  info: TokenInfo | null;
  /** Top holders (20 rows, with labels). Empty = call failed or no rows. */
  holders: TopHolderRow[];
  /** Top traders (20 rows). Null = call failed / endpoint unsupported for this token. */
  traders: TopTrader[] | null;
  /** Top-10 share excluding LPs (recipe rule), or null when uncomputable. */
  top10ShareExLp: number | null;
  /** One resolved position per trader, same order as `traders` (empty when traders is null). */
  positions: TraderPosition[];
  /** Profiled wallets (max 3): label + stance in this token. */
  profiled: ProfiledWallet[];
}

/** One decision-log entry (recipe §4.2) — a single JSON line. */
export interface ScreenLogEntry {
  at: string;
  token: string;
  symbol: string;
  kind: 'token';
  pool: string;
  decision: ScreenDecision;
  score: number;
  parts: { safety: number; smart_money: number; momentum: number; liquidity: number };
  rule: string;
  reasons: string[];
}

/** Result of the on-demand checks route, for one pool. */
export interface FullChecksResult {
  pool: NormalizedPool;
  score: ScreenScore;
  log: ScreenLogEntry;
  telegramText: string;
  /** 'full' = every checks call succeeded; 'partial' = some failed (those segments are neutral). */
  checks: 'full' | 'partial' | 'timeout' | 'unavailable';
  /** Which checks calls failed, e.g. ['traders', 'wallet_pnl']. */
  failed: string[];
}

/**
 * THE config. Every threshold and weight lives here so the score can
 * be tuned in one place without touching the scoring code.
 */
export const SCREEN_SCORE_CONFIG = {
  weights: {
    safety: 0.3,
    smartMoney: 0.3,
    momentum: 0.25,
    liquidity: 0.15,
  },
  /** Total >= buyAt → BUY, >= watchAt → WATCH, below → AVOID. */
  decisions: {
    buyAt: 70,
    watchAt: 40,
  },
  /** Hard gate: liquidity below this is AVOID no matter the total. */
  hardGate: {
    minLiquidityUsd: 1_000,
  },
  /** Recipe hard gates (§3.6) + the WatchThis liquidity gate above. */
  gates: {
    top10ExLpMaxPct: 60,
    developerMaxPct: 20,
  },
  /** Full Safety (§3.2): GT 35 / authorities 25 / concentration 25 / holders 15. */
  safetyFull: {
    gtWeight: 0.35,
    authoritiesWeight: 0.25,
    concentrationWeight: 0.25,
    holdersWeight: 0.15,
    /** Top-10 ex-LP: full marks at or below this %, zero at zeroAtPct. */
    concentrationFullAtPct: 15,
    concentrationZeroAtPct: 60,
    /** Holders: full marks at this many holders (log scale). */
    holdersFullAt: 50_000,
  },
  /** Full smart money (§3.3): 0.7 wallet profiles + 0.3 crowd. */
  smartMoneyFull: {
    walletWeight: 0.7,
    crowdWeight: 0.3,
    /** Crowd part is full when this share of real traders still holds. */
    holdingShareForFullMarks: 0.5,
  },
  /** Full momentum (§3.4). */
  momentumFull: {
    /** Buyers' share: 35% = 0 points, 65% = 100 points. */
    pressureLowShare: 0.35,
    pressureHighShare: 0.65,
    /** Trend: points per percent of 6h price change. */
    trendPointsPerPct: 1.5,
  },
  /** Full liquidity (§3.5). */
  liquidityFull: {
    /** Depth: log10(liquidity) 4.5 ($31.6k) = 0, 6.5 ($3.16M) = 100. */
    depthLogMin: 4.5,
    depthLogRange: 2,
    /** Turnover: <0.2 scales 0-60, 0.2-5 is 100, >5 falls (wash suspicion), floor 40. */
    turnLow: 0.2,
    turnHigh: 5,
    turnHighFloor: 40,
  },
  /** Light (megafilter-only) Safety bands — same as safety.ts. */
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
  /** Light momentum: 24h change bands + 24h buy share. */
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
  /** Light liquidity: depth bands + turnover adjustment. */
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

export type ScreenScoreConfig = typeof SCREEN_SCORE_CONFIG;

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(100, n));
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

/** Compact USD for Telegram: $1.24M, $850K, $320. */
function compactUsd(n: number): string {
  if (!Number.isFinite(n)) return '$0';
  const abs = Math.abs(n);
  // Strip trailing zeros ONLY after a decimal point. With d = 0,
  // toFixed returns an integer like "200", and the old regex
  // /\. ?0+$/ ate its trailing zeros ("200" -> "2"), so $200,000
  // rendered as "$2K" in Telegram line 3 — 100x too small.
  const trim = (v: number, d: number) => {
    const s = v.toFixed(d);
    return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
  };
  if (abs >= 1_000_000_000) return `$${trim(n / 1_000_000_000, 2)}B`;
  if (abs >= 1_000_000) return `$${trim(n / 1_000_000, 2)}M`;
  if (abs >= 1_000) return `$${trim(n / 1_000, 0)}K`;
  return `$${Math.round(n)}`;
}

function signedPct(n: number): string {
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
}

// ---------------------------------------------------------------------------
// Hard gates (§3.6) — mint, freeze, honeypot, top-10 ex-LP, developer,
// plus the WatchThis liquidity gate. Unknown values never gate: a check
// that could not run is "unknown", not a silent pass or a silent fail.
// ---------------------------------------------------------------------------

export function screenGates(
  pool: NormalizedPool,
  checks: ScreenChecks | null,
  config: ScreenScoreConfig = SCREEN_SCORE_CONFIG,
): string[] {
  const gates: string[] = [];
  // Token-quality gates first: they need no checks data (symbol + 24h
  // change come from the pool itself), so they also fire on the light
  // score — a fake "USDT" with a +95,325,377,213% move is AVOID before
  // any per-token lookup runs.
  gates.push(...assessTokenQuality(pool).reasons);
  const info = checks?.info ?? null;
  if (info?.mintAuthority === 'yes') {
    gates.push('Mint authority is still active');
  }
  if (info?.freezeAuthority === 'yes') {
    gates.push('Freeze authority is still active');
  }
  if (info?.isHoneypot === 'yes') {
    gates.push('Honeypot detected');
  }
  const top10 = checks?.top10ShareExLp ?? null;
  if (top10 !== null && top10 > config.gates.top10ExLpMaxPct) {
    gates.push(
      `Top 10 holders own ${top10.toFixed(1)}% (limit ${config.gates.top10ExLpMaxPct}%)`,
    );
  }
  const dev = info?.developerHoldingPercentage ?? null;
  if (dev !== null && dev > config.gates.developerMaxPct) {
    gates.push(`Developer holds ${dev.toFixed(1)}% (limit ${config.gates.developerMaxPct}%)`);
  }
  if (
    Number.isFinite(pool.liquidity_usd) &&
    pool.liquidity_usd < config.hardGate.minLiquidityUsd
  ) {
    gates.push(`Liquidity under ${usd(config.hardGate.minLiquidityUsd)}`);
  }
  return gates;
}

function decisionRule(
  total: number,
  gates: string[],
  config: ScreenScoreConfig,
): { decision: ScreenDecision; rule: string } {
  if (gates.length > 0) {
    return { decision: 'AVOID', rule: `Gate: ${gates[0]}` };
  }
  const { buyAt, watchAt } = config.decisions;
  if (total >= buyAt) {
    return { decision: 'BUY', rule: `Score ${total} is at or above the Buy line (${buyAt})` };
  }
  if (total >= watchAt) {
    return {
      decision: 'WATCH',
      rule: `Score ${total} is between the Watch line (${watchAt}) and the Buy line (${buyAt})`,
    };
  }
  return { decision: 'AVOID', rule: `Score ${total} is under the Watch line (${watchAt})` };
}

function assembleScore(
  pool: NormalizedPool,
  segments: ScreenSegmentScore[],
  rules: ScreenTriggeredRule[],
  kind: 'light' | 'full',
  gates: string[],
  headline: string | null,
  momentumFallback: boolean,
  ageDays: number | null,
  buySharePct: number | null,
  config: ScreenScoreConfig,
): ScreenScore {
  const total = clampScore(segments.reduce((sum, s) => sum + s.score * s.weight, 0));
  const { decision, rule } = decisionRule(total, gates, config);
  return {
    poolAddress: pool.address,
    total,
    decision,
    segments,
    triggeredRules: rules,
    kind,
    gates,
    rule,
    headline,
    momentumFallback,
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

// ---------------------------------------------------------------------------
// LIGHT scoring (megafilter-only) — scorePool / scorePools
// ---------------------------------------------------------------------------

/** Safety (light): liquidity + age only — mint/freeze/holders are not in the screener data. */
function scoreSafetyLight(
  pool: NormalizedPool,
  ageDays: number | null,
  rules: ScreenTriggeredRule[],
  config: ScreenScoreConfig,
): ScreenSegmentScore {
  const cfg = config.safety;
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
    'Not checked here: mint authority, freeze authority and top-10 holders need a per-token lookup — run the full checks or see the full Safety Check on the token page.',
  );

  return {
    id: 'safety',
    label: 'Safety',
    score: clampScore(score),
    weight: config.weights.safety,
    hasData: true,
    reasons,
  };
}

/**
 * Smart money (light): NOT computable from the megafilter response — the
 * top-traders endpoint is per token and is not called per pool here
 * (that would be one extra call per row). Neutral by design.
 */
function scoreSmartMoneyLight(config: ScreenScoreConfig): ScreenSegmentScore {
  return {
    id: 'smartMoney',
    label: 'Smart money',
    score: config.neutralScore,
    weight: config.weights.smartMoney,
    hasData: false,
    reasons: [
      'No top-trader data for this pool in the screener — run the full checks to profile the top traders.',
    ],
  };
}

/** Momentum (light): 24h change band, adjusted by buy share of 24h trades. */
function scoreMomentumLight(
  pool: NormalizedPool,
  buySharePct: number | null,
  rules: ScreenTriggeredRule[],
  config: ScreenScoreConfig,
): ScreenSegmentScore {
  const cfg = config.momentum;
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
      score: config.neutralScore,
      weight: config.weights.momentum,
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
    weight: config.weights.momentum,
    hasData: true,
    reasons,
  };
}

/** Liquidity (light): pool depth band, adjusted by 24h volume / liquidity turnover. */
function scoreLiquidityLight(
  pool: NormalizedPool,
  rules: ScreenTriggeredRule[],
  config: ScreenScoreConfig,
): ScreenSegmentScore {
  const cfg = config.liquidity;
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
    weight: config.weights.liquidity,
    hasData: true,
    reasons,
  };
}

function buyShare24h(pool: NormalizedPool): number | null {
  const buys = pool.tx_buys_24h ?? 0;
  const sells = pool.tx_sells_24h ?? 0;
  return pool.tx_buys_24h !== undefined && pool.tx_sells_24h !== undefined && buys + sells > 0
    ? (buys / (buys + sells)) * 100
    : null;
}

/**
 * Score one screened pool from the megafilter fields only. Pure
 * function — no fetching, no I/O. `now` is injectable for tests;
 * defaults to Date.now(). `config` overrides the defaults per call.
 */
export function scorePool(
  pool: NormalizedPool,
  now: number = Date.now(),
  config: ScreenScoreConfig = SCREEN_SCORE_CONFIG,
): ScreenScore {
  const rules: ScreenTriggeredRule[] = [];
  const ageDays = poolAgeDays(pool.created_at, now);
  const buySharePct = buyShare24h(pool);

  const segments: ScreenSegmentScore[] = [
    scoreSafetyLight(pool, ageDays, rules, config),
    scoreSmartMoneyLight(config),
    scoreMomentumLight(pool, buySharePct, rules, config),
    scoreLiquidityLight(pool, rules, config),
  ];

  const gates = screenGates(pool, null, config);
  if (gates.length > 0) {
    rules.push({
      rule: `Hard gate: ${gates[0]}`,
      effect: '→ AVOID',
      detail: 'A hard gate fired — the decision is AVOID whatever the total says',
    });
  }

  return assembleScore(pool, segments, rules, 'light', gates, null, false, ageDays, buySharePct, config);
}

/** Score a whole screen result, keeping the pool alongside its score. */
export function scorePools(
  pools: NormalizedPool[],
  now: number = Date.now(),
  config: ScreenScoreConfig = SCREEN_SCORE_CONFIG,
): { pool: NormalizedPool; score: ScreenScore }[] {
  return pools.map((pool) => ({ pool, score: scorePool(pool, now, config) }));
}

// ---------------------------------------------------------------------------
// FULL scoring (per-token checks) — scorePoolFull
// ---------------------------------------------------------------------------

/** Safety full (§3.2): GT 35 / authorities 25 / top-10 ex-LP 25 / holders 15. */
function scoreSafetyFull(
  checks: ScreenChecks,
  rules: ScreenTriggeredRule[],
  config: ScreenScoreConfig,
): ScreenSegmentScore {
  const cfg = config.safetyFull;
  const info = checks.info;
  const reasons: string[] = [];

  // GT score (null = not reported → 0, per recipe).
  const gt = info?.gtScore ?? null;
  const gtPart = gt !== null && Number.isFinite(gt) ? clamp01(gt) : 0;
  if (gt === null) {
    reasons.push('GT Score not reported by CoinGecko — scored 0 for this part.');
  } else {
    reasons.push(
      `GT Score ${gt.toFixed(1)}${info?.gtVerified ? ' (GT Verified)' : ''}`,
    );
  }
  rules.push({
    rule: `GT Score ${gt === null ? 'unknown' : gt.toFixed(1)}`,
    effect: `${(gtPart * cfg.gtWeight).toFixed(1)} pts`,
    detail: `gt_score = ${gt === null ? 'null' : gt.toFixed(1)} (weight ${Math.round(cfg.gtWeight * 100)}%)`,
  });

  // Authorities: mint "no" = 50, freeze "no" = 50 (null/unknown = 0, per recipe).
  const mintNo = info?.mintAuthority === 'no';
  const freezeNo = info?.freezeAuthority === 'no';
  const authPart = (mintNo ? 50 : 0) + (freezeNo ? 50 : 0);
  const mintText =
    info?.mintAuthority === 'yes'
      ? 'Mint authority still live'
      : mintNo
        ? 'Mint authority revoked'
        : 'Mint authority not reported';
  const freezeText =
    info?.freezeAuthority === 'yes'
      ? 'freeze authority still live'
      : freezeNo
        ? 'freeze authority revoked'
        : 'freeze authority not reported';
  reasons.push(`${mintText}; ${freezeText}.`);
  rules.push({
    rule: `Authorities mint=${info?.mintAuthority ?? 'unknown'} freeze=${info?.freezeAuthority ?? 'unknown'}`,
    effect: `${(authPart * cfg.authoritiesWeight).toFixed(1)} pts`,
    detail: `mint "no" = 50, freeze "no" = 50 (weight ${Math.round(cfg.authoritiesWeight * 100)}%)`,
  });

  // Concentration: linear, full at 15%, zero at 60%; null → 50.
  const top10 = checks.top10ShareExLp;
  const concPart =
    top10 === null
      ? 50
      : clamp01(100 - ((top10 - cfg.concentrationFullAtPct) / (cfg.concentrationZeroAtPct - cfg.concentrationFullAtPct)) * 100);
  if (top10 === null) {
    reasons.push('Top-10 concentration unknown (holders endpoint did not answer) — scored neutral 50.');
  } else {
    reasons.push(`Top 10 holders own ${top10.toFixed(1)}% excluding the LP.`);
  }
  rules.push({
    rule: `Top-10 ex-LP ${top10 === null ? 'unknown' : `${top10.toFixed(1)}%`}`,
    effect: `${(concPart * cfg.concentrationWeight).toFixed(1)} pts`,
    detail: `linear: full at ${cfg.concentrationFullAtPct}%, zero at ${cfg.concentrationZeroAtPct}% (weight ${Math.round(cfg.concentrationWeight * 100)}%)`,
  });

  // Holders: log10(holders)/log10(50000); null → 0.
  const holders = info?.holderCount ?? null;
  const holdPart =
    holders !== null && Number.isFinite(holders) && holders > 0
      ? clamp01((Math.log10(holders) / Math.log10(cfg.holdersFullAt)) * 100)
      : 0;
  if (holders === null) {
    reasons.push('Holder count unknown — scored 0 for this part.');
  } else {
    reasons.push(`${Math.round(holders).toLocaleString('en-US')} holders.`);
  }
  rules.push({
    rule: `Holders ${holders === null ? 'unknown' : Math.round(holders).toLocaleString('en-US')}`,
    effect: `${(holdPart * cfg.holdersWeight).toFixed(1)} pts`,
    detail: `log10(holders)/log10(${cfg.holdersFullAt.toLocaleString('en-US')}) (weight ${Math.round(cfg.holdersWeight * 100)}%)`,
  });

  const score = clampScore(
    gtPart * cfg.gtWeight +
      authPart * cfg.authoritiesWeight +
      concPart * cfg.concentrationWeight +
      holdPart * cfg.holdersWeight,
  );
  return { id: 'safety', label: 'Safety', score, weight: config.weights.safety, hasData: info !== null, reasons };
}

/** Smart money full (§3.3): 0.7 × wallet profiles + 0.3 × crowd. */
function scoreSmartMoneyFull(
  pool: NormalizedPool,
  checks: ScreenChecks,
  rules: ScreenTriggeredRule[],
  config: ScreenScoreConfig,
): ScreenSegmentScore {
  const cfg = config.smartMoneyFull;
  const symbol = (pool.base_token.symbol ?? 'UNKNOWN').toUpperCase();
  const traders = checks.traders;

  if (traders === null || traders.length === 0) {
    return {
      id: 'smartMoney',
      label: 'Smart money',
      score: config.neutralScore,
      weight: config.weights.smartMoney,
      hasData: false,
      reasons: ['No top-trader data for this token (Beta endpoint), scored neutral.'],
    };
  }

  const BOT_CUTOFF = 1500;
  const bots = traders.filter((t) => t.buyCount + t.sellCount > BOT_CUTOFF);
  const neverBought = traders.filter((t) => t.buyCount === 0 && t.sellCount > 0);
  const real = traders.filter((t) => t.buyCount + t.sellCount <= BOT_CUTOFF && t.buyCount > 0);
  const realIdx = new Set(real.map((t) => traders.indexOf(t)));
  let stillHolding = 0;
  let alsoTopHolders = 0;
  checks.positions.forEach((pos, i) => {
    if (!realIdx.has(i)) return;
    if (pos.open) stillHolding += 1;
    if (pos.balanceFrom === 'top_holders') alsoTopHolders += 1;
  });

  // walletPart from profiled wallets (label weight × stance value).
  const STANCE_VALUE = { accumulating: 1, holding: 0.5, exited: -1 } as const;
  let weightedSum = 0;
  let weightSum = 0;
  for (const p of checks.profiled) {
    const q = WALLET_WEIGHT[p.profile.label];
    weightedSum += q * STANCE_VALUE[p.stance];
    weightSum += q;
  }
  const walletPart = weightSum > 0 ? clamp01(50 + 50 * (weightedSum / weightSum)) : 50;
  const crowdPart =
    real.length > 0
      ? clamp01((stillHolding / real.length / cfg.holdingShareForFullMarks) * 100)
      : 50;

  const score = clampScore(walletPart * cfg.walletWeight + crowdPart * cfg.crowdWeight);
  const verdict = getProfiledSmartMoneyVerdict(checks.profiled, symbol);
  const reasons: string[] = [verdict.headline];

  const proven = checks.profiled.filter((p) => p.profile.label === 'proven_trader');
  if (proven.length > 0) {
    reasons.push(`${proven.length} proven trader${proven.length === 1 ? '' : 's'}: ${proven.map((p) => p.stance).join(', ')}`);
  }
  if (real.length > 0) {
    reasons.push(`${stillHolding} of ${real.length} real top traders hold ${symbol} now.`);
  }
  if (alsoTopHolders > 0) {
    reasons.push(`${alsoTopHolders} of the top traders are also among the largest holders.`);
  }
  if (bots.length > 0) {
    reasons.push(`${bots.length} of the top ${traders.length} traders look like bots or market makers (skipped).`);
  }
  if (neverBought.length > 0) {
    reasons.push(`${neverBought.length} top trader${neverBought.length === 1 ? '' : 's'} sold tokens they never bought.`);
  }
  rules.push({
    rule: `Smart money: ${checks.profiled.length} wallet(s) profiled, ${stillHolding}/${real.length} real traders holding`,
    effect: `score ${score}`,
    detail: `walletPart ${walletPart.toFixed(1)} (weight ${cfg.walletWeight}), crowdPart ${crowdPart.toFixed(1)} (weight ${cfg.crowdWeight})`,
  });

  return { id: 'smartMoney', label: 'Smart money', score, weight: config.weights.smartMoney, hasData: true, reasons };
}

function frameBuyShare(frame: PoolFrame | undefined): number | null {
  if (!frame) return null;
  const buyers = frame.buyers;
  const sellers = frame.sellers;
  if (buyers === null || sellers === null) return null;
  if (buyers + sellers <= 0) return null;
  return buyers / (buyers + sellers);
}

/** Momentum full (§3.4): 0.4 pressure + 0.3 accel + 0.3 trend. */
function scoreMomentumFull(
  pool: NormalizedPool,
  rules: ScreenTriggeredRule[],
  config: ScreenScoreConfig,
): { segment: ScreenSegmentScore; fallback: boolean } {
  const cfg = config.momentumFull;
  const frames = pool.frames;
  if (!frames) {
    // No per-window data: fall back to the light 24h formula and say so.
    const light = scoreMomentumLight(pool, buyShare24h(pool), rules, config);
    return {
      segment: {
        ...light,
        reasons: [
          ...light.reasons,
          'No per-window data in the megafilter response — momentum falls back to the 24h formula (change bands + 24h buy share), not the 6-window recipe formula.',
        ],
      },
      fallback: true,
    };
  }

  const h1Share = frameBuyShare(frames.h1);
  const h6Share = frameBuyShare(frames.h6);
  const shares = [h1Share, h6Share].filter((s): s is number => s !== null);
  const avgShare = shares.length > 0 ? shares.reduce((a, b) => a + b, 0) / shares.length : null;
  const pressure =
    avgShare === null
      ? 50
      : clamp01(((avgShare - cfg.pressureLowShare) / (cfg.pressureHighShare - cfg.pressureLowShare)) * 100);

  const volH1 = frames.h1?.volumeUsd ?? null;
  const volH24 = frames.h24?.volumeUsd ?? null;
  let accel: number | null = null;
  let accelScore = 50;
  if (volH1 !== null && volH24 !== null && volH24 > 0) {
    accel = volH1 / (volH24 / 24);
    accelScore = clamp01(accel * 50);
  }

  const change6h = frames.h6?.priceChangePct ?? null;
  const trend = change6h !== null ? clamp01(50 + change6h * cfg.trendPointsPerPct) : 50;

  const score = clampScore(pressure * 0.4 + accelScore * 0.3 + trend * 0.3);
  const reasons: string[] = [];
  if (avgShare === null) {
    reasons.push('No buyer-share data for 1h/6h — pressure neutral.');
  } else {
    reasons.push(`Buyers were ${(avgShare * 100).toFixed(0)}% of unique traders over 1h and 6h.`);
  }
  if (accel === null) {
    reasons.push('No hourly volume data — acceleration neutral.');
  } else {
    reasons.push(`Last hour's volume is ${accel.toFixed(2)}x its 24h hourly average.`);
  }
  const change24h = pool.price_change_percentage_24h;
  if (change6h === null) {
    reasons.push('No 6h price change — trend neutral.');
  } else {
    reasons.push(
      `Price ${signedPct(change6h)} over 6h${change24h === null ? '' : `, ${signedPct(change24h)} over 24h`}.`,
    );
  }
  rules.push({
    rule: `Momentum 6-window: pressure ${pressure.toFixed(0)}, accel ${accelScore.toFixed(0)}, trend ${trend.toFixed(0)}`,
    effect: `score ${score}`,
    detail: `0.4×pressure + 0.3×accel + 0.3×trend; h1 buyers ${h1Share === null ? 'n/a' : `${(h1Share * 100).toFixed(0)}%`}, h6 buyers ${h6Share === null ? 'n/a' : `${(h6Share * 100).toFixed(0)}%`}`,
  });

  return {
    segment: {
      id: 'momentum',
      label: 'Momentum',
      score,
      weight: config.weights.momentum,
      hasData: avgShare !== null || accel !== null || change6h !== null,
      reasons,
    },
    fallback: false,
  };
}

/** Liquidity full (§3.5): 0.6 × log depth + 0.4 × turnover. */
function scoreLiquidityFull(
  pool: NormalizedPool,
  rules: ScreenTriggeredRule[],
  config: ScreenScoreConfig,
): ScreenSegmentScore {
  const cfg = config.liquidityFull;
  const liquidity = pool.liquidity_usd;
  const volume = pool.volume_usd_24h;
  const depth =
    Number.isFinite(liquidity) && liquidity > 0
      ? clamp01(((Math.log10(liquidity) - cfg.depthLogMin) / cfg.depthLogRange) * 100)
      : 0;
  let turn = 0;
  let turnover: number | null = null;
  if (Number.isFinite(liquidity) && liquidity > 0 && Number.isFinite(volume) && volume >= 0) {
    turnover = volume / liquidity;
    if (turnover < cfg.turnLow) {
      turn = (turnover / cfg.turnLow) * 60;
    } else if (turnover <= cfg.turnHigh) {
      turn = 100;
    } else {
      turn = Math.max(cfg.turnHighFloor, 100 - ((turnover - cfg.turnHigh) / 15) * 60);
    }
  }
  const score = clampScore(depth * 0.6 + turn * 0.4);
  const reasons: string[] = [
    Number.isFinite(liquidity) && liquidity > 0
      ? `${usd(liquidity)} liquidity in the pool.`
      : 'Liquidity unknown or zero.',
  ];
  if (turnover !== null) {
    reasons.push(
      turnover > cfg.turnHigh
        ? `24h volume is ${turnover.toFixed(1)}x liquidity (high, may include wash trading).`
        : `24h volume is ${turnover.toFixed(1)}x liquidity.`,
    );
  }
  rules.push({
    rule: `Liquidity depth ${depth.toFixed(0)}, turnover ${turnover === null ? 'n/a' : `${turnover.toFixed(2)}×`}`,
    effect: `score ${score}`,
    detail: `0.6×depth + 0.4×turn; depth = log10(liquidity) ${cfg.depthLogMin}–${cfg.depthLogMin + cfg.depthLogRange}`,
  });
  return {
    id: 'liquidity',
    label: 'Liquidity',
    score,
    weight: config.weights.liquidity,
    hasData: Number.isFinite(liquidity) && liquidity > 0,
    reasons,
  };
}

/** One-line headline (§4.1): first gate, or verdict + GT + top-10. */
function fullHeadline(score: ScreenScore, checks: ScreenChecks, pool: NormalizedPool): string | null {
  if (score.gates.length > 0) return score.gates[0];
  const parts: string[] = [];
  const verdict = getProfiledSmartMoneyVerdict(
    checks.profiled,
    (pool.base_token.symbol ?? 'UNKNOWN').toUpperCase(),
  );
  const short: Record<string, string> = {
    'net-buying': 'Smart money net buying',
    holding: 'Smart money holding',
    split: 'Smart money split',
    flat: 'Smart money exited',
    'no-profitable': '',
  };
  const verdictShort = short[verdict.status] ?? '';
  if (verdictShort) parts.push(verdictShort);
  const gt = checks.info?.gtScore ?? null;
  if (gt !== null) parts.push(`GT ${Math.round(gt)}`);
  const top10 = checks.top10ShareExLp ?? checks.info?.distribution.top10 ?? null;
  if (top10 !== null) parts.push(`top 10 hold ${Math.round(top10)}%`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * Full score for one pool from per-token checks. Pure function — the
 * caller fetches the checks (see /api/screener/checks). `now` and
 * `config` behave like in `scorePool`.
 */
export function scorePoolFull(
  pool: NormalizedPool,
  checks: ScreenChecks,
  now: number = Date.now(),
  config: ScreenScoreConfig = SCREEN_SCORE_CONFIG,
): ScreenScore {
  const rules: ScreenTriggeredRule[] = [];
  const ageDays = poolAgeDays(pool.created_at, now);
  const buySharePct = buyShare24h(pool);

  const safety = scoreSafetyFull(checks, rules, config);
  const smartMoney = scoreSmartMoneyFull(pool, checks, rules, config);
  const { segment: momentum, fallback } = scoreMomentumFull(pool, rules, config);
  const liquidity = scoreLiquidityFull(pool, rules, config);
  const segments: ScreenSegmentScore[] = [safety, smartMoney, momentum, liquidity];

  const gates = screenGates(pool, checks, config);
  if (gates.length > 0) {
    rules.push({
      rule: `Hard gate: ${gates[0]}`,
      effect: '→ AVOID',
      detail: 'A hard gate fired — the decision is AVOID whatever the total says',
    });
  }

  const score = assembleScore(pool, segments, rules, 'full', gates, null, fallback, ageDays, buySharePct, config);
  score.headline = fullHeadline(score, checks, pool);
  return score;
}

// ---------------------------------------------------------------------------
// Decision log + Telegram text (recipe §4.2, §5.1) — pure functions
// ---------------------------------------------------------------------------

/** One decision-log entry: the same object the UI `<pre>` and (later) the runner log use. */
export function logEntry(
  score: ScreenScore,
  pool: NormalizedPool,
  at: string = new Date().toISOString(),
): ScreenLogEntry {
  const byId = (id: ScreenSegmentId) => score.segments.find((s) => s.id === id);
  return {
    at,
    token: pool.base_token.address,
    symbol: (pool.base_token.symbol ?? 'UNKNOWN').toUpperCase(),
    kind: 'token',
    pool: pool.address,
    decision: score.decision,
    score: score.total,
    parts: {
      safety: byId('safety')?.score ?? 0,
      smart_money: byId('smartMoney')?.score ?? 0,
      momentum: byId('momentum')?.score ?? 0,
      liquidity: byId('liquidity')?.score ?? 0,
    },
    rule: score.rule,
    reasons: score.segments.flatMap((s) => s.reasons),
  };
}

/** Escape every dynamic value before it goes into the Telegram HTML message. */
export function htmlEsc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatWhenWib(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('day')} ${get('month')} ${get('year')} ${get('hour')}:${get('minute')} WIB`;
}

/**
 * Telegram message for one scored pool (recipe §5.1, adapted to
 * WatchThis): parse_mode=HTML, first reason per segment, CA in
 * `<code>`, links to the WatchThis token page + GeckoTerminal chart.
 * Every dynamic value is HTML-escaped — one unescaped `<` makes
 * Telegram reject the whole message (400). This function only builds
 * the text; it never sends anything.
 */
export function telegramText(
  score: ScreenScore,
  pool: NormalizedPool,
  when: string = formatWhenWib(new Date()),
): string {
  const icon = score.decision === 'BUY' ? '🟢' : score.decision === 'WATCH' ? '🟡' : '🔴';
  const symbol = (pool.base_token.symbol ?? 'UNKNOWN').toUpperCase();
  const name = pool.base_token.name ?? 'Unknown Token';
  const dex = pool.dex ?? '';
  const poolName = pool.name ?? `${symbol} / SOL`;
  const line2 = [name, poolName, dex, 'Solana'].filter((p) => p).join(' · ');
  const change = pool.price_change_percentage_24h;
  const firstReason = (id: ScreenSegmentId) =>
    score.segments.find((s) => s.id === id)?.reasons[0] ?? 'No reason recorded.';
  const segScore = (id: ScreenSegmentId) => score.segments.find((s) => s.id === id)?.score ?? 0;
  const mint = pool.base_token.address;
  const watchUrl = `https://watch-this-five-lac.vercel.app/token/${pool.address}`;
  const chartUrl = `https://www.geckoterminal.com/solana/pools/${pool.address}`;

  return [
    `${icon} ${htmlEsc(score.decision)} · ${htmlEsc(symbol)}  score ${score.total}/100`,
    htmlEsc(line2),
    `Liq ${compactUsd(pool.liquidity_usd)} · Vol 24h ${compactUsd(pool.volume_usd_24h)} · 24h ${change === null ? 'n/a' : signedPct(change)}`,
    '',
    'Why',
    `• Safety ${segScore('safety')}: ${htmlEsc(firstReason('safety'))}`,
    `• Smart money ${segScore('smartMoney')}: ${htmlEsc(firstReason('smartMoney'))}`,
    `• Momentum ${segScore('momentum')}: ${htmlEsc(firstReason('momentum'))}`,
    `• Liquidity ${segScore('liquidity')}: ${htmlEsc(firstReason('liquidity'))}`,
    `• Rule: ${htmlEsc(score.rule)}`,
    '',
    `CA: <code>${htmlEsc(mint)}</code>`,
    `<a href="${htmlEsc(watchUrl)}">WatchThis</a> · <a href="${htmlEsc(chartUrl)}">Chart</a>`,
    '',
    `<i>WatchThis score, not a CoinGecko field. Not financial advice. ${htmlEsc(when)}</i>`,
  ].join('\n');
}
