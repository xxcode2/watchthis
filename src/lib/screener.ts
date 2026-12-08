import { fetchCoinGecko, normalizePoolList } from './coingecko';
import {
  SCREEN_SCORE_CONFIG,
  scorePools,
  type ScreenScore,
  type ScreenScoreConfig,
} from './screen-score';
import type { NormalizedPool } from './types';

/** One screened pool with its decision score attached. */
export interface ScoredPool {
  pool: NormalizedPool;
  score: ScreenScore;
}

export type ScreenerSort =
  | 'h24_volume_usd_desc'
  | 'reserve_in_usd_desc'
  | 'h24_price_change_percentage_desc'
  | 'pool_created_at_desc';

export const SCREENER_SORTS: { value: ScreenerSort; label: string }[] = [
  { value: 'h24_volume_usd_desc', label: '24h volume' },
  { value: 'reserve_in_usd_desc', label: 'Liquidity' },
  { value: 'h24_price_change_percentage_desc', label: '24h change' },
  { value: 'pool_created_at_desc', label: 'Newest first' },
];

export const SCREENER_DEXES: { value: string; label: string }[] = [
  { value: '', label: 'All launchpads / DEXs' },
  { value: 'pump-fun', label: 'Pump.fun' },
  { value: 'raydium', label: 'Raydium' },
  { value: 'moonshot', label: 'Moonshot' },
  { value: 'orca', label: 'Orca' },
  { value: 'meteora', label: 'Meteora' },
];

export const SCREENER_CHECKS = ['no_honeypot', 'good_gt_score'] as const;
export type ScreenerCheck = (typeof SCREENER_CHECKS)[number];

export interface ScreenerFilters {
  minLiquidity?: number;
  minVolume24h?: number;
  minFdv?: number;
  maxAgeHours?: number;
  sort?: ScreenerSort;
  dex?: string;
  checks?: ScreenerCheck[];
  page?: number;
}

export const DEFAULT_SCREENER_FILTERS: Required<Omit<ScreenerFilters, 'dex' | 'checks'>> & {
  dex: string;
  checks: ScreenerCheck[];
} = {
  minLiquidity: 10_000,
  minVolume24h: 10_000,
  minFdv: 0,
  maxAgeHours: 0,
  sort: 'h24_volume_usd_desc',
  dex: '',
  checks: [],
  page: 1,
};

function isScreenerSort(value: string): value is ScreenerSort {
  return SCREENER_SORTS.some((s) => s.value === value);
}

function isScreenerDex(value: string): boolean {
  return SCREENER_DEXES.some((d) => d.value === value);
}

function toPositiveInt(value: string | null): number | undefined {
  if (value === null) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined;
}

/**
 * Parse + validate screener query params. Anything invalid or missing
 * falls back to the default, so a bad URL can never break the page.
 */
export function parseScreenerParams(params: URLSearchParams): ScreenerFilters {
  const sort = params.get('sort');
  const dex = params.get('dex') ?? '';
  const checks = (params.get('checks') ?? '')
    .split(',')
    .map((c) => c.trim())
    .filter((c): c is ScreenerCheck =>
      (SCREENER_CHECKS as readonly string[]).includes(c),
    );
  return {
    minLiquidity: toPositiveInt(params.get('minLiquidity')) ?? DEFAULT_SCREENER_FILTERS.minLiquidity,
    minVolume24h: toPositiveInt(params.get('minVolume24h')) ?? DEFAULT_SCREENER_FILTERS.minVolume24h,
    minFdv: toPositiveInt(params.get('minFdv')) ?? 0,
    maxAgeHours: toPositiveInt(params.get('maxAgeHours')) ?? 0,
    sort: sort !== null && isScreenerSort(sort) ? sort : DEFAULT_SCREENER_FILTERS.sort,
    dex: isScreenerDex(dex) ? dex : '',
    checks,
    page: Math.max(1, Math.min(100, toPositiveInt(params.get('page')) ?? 1)),
  };
}

/**
 * Screen Solana pools through the CoinGecko megafilter (Analyst plan
 * and above). Only set params are sent — a 0 means "no filter".
 */
export async function screenPools(filters: ScreenerFilters): Promise<NormalizedPool[]> {
  const params: Record<string, string | number> = {
    networks: 'solana',
    include: 'base_token,dex',
    sort: filters.sort ?? DEFAULT_SCREENER_FILTERS.sort,
    page: filters.page ?? 1,
  };
  if (filters.minLiquidity !== undefined && filters.minLiquidity > 0) {
    params.reserve_in_usd_min = filters.minLiquidity;
  }
  if (filters.minVolume24h !== undefined && filters.minVolume24h > 0) {
    params.h24_volume_usd_min = filters.minVolume24h;
  }
  if (filters.minFdv !== undefined && filters.minFdv > 0) {
    params.fdv_usd_min = filters.minFdv;
  }
  if (filters.maxAgeHours !== undefined && filters.maxAgeHours > 0) {
    params.pool_created_hour_max = filters.maxAgeHours;
  }
  if (filters.dex) params.dexes = filters.dex;
  if (filters.checks !== undefined && filters.checks.length > 0) {
    params.checks = filters.checks.join(',');
  }
  const response = await fetchCoinGecko<unknown>('/onchain/pools/megafilter', params);
  return normalizePoolList(response);
}

/**
 * Score a screen result (pure — no extra calls, no new endpoints).
 * The score uses only the fields the megafilter already returned per
 * pool; see src/lib/screen-score.ts for the honesty rules. `config`
 * overrides the defaults per call (the weight/threshold sliders);
 * omitting it scores with SCREEN_SCORE_CONFIG.
 */
export function scoreScreenedPools(
  pools: NormalizedPool[],
  config: ScreenScoreConfig = SCREEN_SCORE_CONFIG,
): ScoredPool[] {
  return scorePools(pools, Date.now(), config);
}

// ---------------------------------------------------------------------------
// Decision-log order (Stage 2, recipe §4.1): BUY first, then WATCH,
// then AVOID; score desc inside each group. Shared by ScreenerVerdict
// and the page (stepper counts), so the two never drift apart.
// ---------------------------------------------------------------------------

/** Candidates shown in the decision log (UX study §d.3). */
export const MAX_DECISION_CANDIDATES = 8;

const DECISION_RANK: Record<ScreenScore['decision'], number> = { BUY: 0, WATCH: 1, AVOID: 2 };

export function sortScoredForLog(scored: ScoredPool[]): ScoredPool[] {
  return [...scored].sort(
    (a, b) =>
      DECISION_RANK[a.score.decision] - DECISION_RANK[b.score.decision] ||
      b.score.total - a.score.total,
  );
}

/**
 * Top-8 decision candidates: decision-log order, one pool per token
 * (first pool in log order wins — the second pool of a token is the
 * "Same token" row in the Screen section, never a second candidate),
 * capped at MAX_DECISION_CANDIDATES. Shared by the verdict cards,
 * the Telegram preview and the decisions route, so the three never
 * disagree about which pools are "the top 8" (before this, CBBTC
 * appeared twice in the Top 8 while Screen said the second pool was
 * already checked).
 */
export function topDecisionCandidates(scored: ScoredPool[]): ScoredPool[] {
  const out: ScoredPool[] = [];
  const seen = new Set<string>();
  for (const s of sortScoredForLog(scored)) {
    const mint = s.pool.base_token?.address ?? '';
    if (mint && seen.has(mint)) continue;
    if (mint) seen.add(mint);
    out.push(s);
    if (out.length >= MAX_DECISION_CANDIDATES) break;
  }
  return out;
}

/**
 * Telegram preview list: which pools get a chip in the preview, in
 * decision-log order. The verdict's top-8 (full-check re-scores +
 * per-token dedupe) is the authority — the preview defaults to its
 * first candidate and lists exactly its pools — but the pools are
 * looked up in the FULL scored list, not in the light top-8: a pool
 * whose light score ranked outside the light top-8 (WETH, round-2
 * QA) would otherwise be dropped and the preview would show 7 chips
 * for 8 candidates. Before the verdict reports, fall back to the
 * light top-8.
 */
export function previewTop(
  scored: ScoredPool[],
  topAddresses: readonly string[] | null,
): ScoredPool[] {
  const light = topDecisionCandidates(scored);
  if (topAddresses && topAddresses.length > 0) {
    // Look the verdict pools up in the FULL scored list: a pool whose
    // light score ranked outside the light top-8 (WETH, round-2 QA)
    // is still a top-8 candidate once its full checks land, and
    // dropping it left the preview with 7 chips for 8 candidates.
    const byAddr = new Map(scored.map((s) => [s.pool.address, s]));
    const fromVerdict = topAddresses
      .map((a) => byAddr.get(a))
      .filter((s): s is ScoredPool => s !== undefined);
    if (fromVerdict.length > 0) return fromVerdict;
  }
  return light;
}

// ---------------------------------------------------------------------------
// Screen row status (Stage 2, recipe §1.3): why a megafilter row was
// or was not checked in this run. Pure — computed from the screen
// result the page already has, no new calls.
// ---------------------------------------------------------------------------

export type ScreenRowStatus = 'pick' | 'dupe' | 'cap' | 'base';

export interface ScreenRow {
  pool: NormalizedPool;
  status: ScreenRowStatus;
}

/** Tag + one-line reason shown in the Screen section, per status. */
export const SCREEN_ROW_TAG: Record<ScreenRowStatus, { label: string; hint: string }> = {
  pick: { label: 'Checked', hint: 'In the top-8 decision log for this run.' },
  dupe: { label: 'Same token', hint: 'This token was already checked from an earlier pool.' },
  cap: { label: 'Over the cap', hint: 'Outside the top 8 — not checked in this run.' },
  base: { label: 'SOL or stablecoin', hint: 'Base token is SOL or a stablecoin — skipped.' },
};

/** Base-token mints that are never candidates (recipe `skip_base_tokens`). */
const SKIP_BASE_TOKENS = new Set([
  'So11111111111111111111111111111111111111112', // SOL
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
]);

/** Symbols that are never candidates (recipe `STABLE_SYMBOLS`). */
const STABLE_SYMBOLS = new Set([
  'USDC',
  'USDT',
  'DAI',
  'USDG',
  'USDS',
  'USDE',
  'PYUSD',
  'FDUSD',
  'TUSD',
  'USD1',
  'SOL',
  'WSOL',
]);

/**
 * Tag every screened pool with its run status, in screen order:
 * `base` (SOL/stablecoin) → `dupe` (token already seen — first pool
 * wins) → `pick` (in the decision log) → `cap` (the rest).
 *
 * `picked` is the set of pool addresses in the decision log (reported
 * up by ScreenerVerdict, which owns the effective — light or full —
 * scores). While it is empty (first render, before the verdict
 * reports), the first 8 eligible pools are the picks, so the tags are
 * never blank.
 */
export function screenRows(
  pools: NormalizedPool[],
  picked: ReadonlySet<string> = new Set(),
): ScreenRow[] {
  const seen = new Set<string>();
  const usePicked = picked.size > 0;
  let picks = 0;
  return pools.map((pool) => {
    const mint = pool.base_token?.address ?? '';
    const symbol = (pool.base_token?.symbol ?? '').toUpperCase();
    if (!mint || SKIP_BASE_TOKENS.has(mint) || STABLE_SYMBOLS.has(symbol)) {
      return { pool, status: 'base' as const };
    }
    if (seen.has(mint)) {
      return { pool, status: 'dupe' as const };
    }
    seen.add(mint);
    if (usePicked) {
      return { pool, status: picked.has(pool.address) ? ('pick' as const) : ('cap' as const) };
    }
    if (picks < MAX_DECISION_CANDIDATES) {
      picks += 1;
      return { pool, status: 'pick' as const };
    }
    return { pool, status: 'cap' as const };
  });
}

// ---------------------------------------------------------------------------
// Score-settings sliders (Stage 2, recipe §3.7): pure helpers so the
// slider math is unit-testable without rendering. The page owns the
// slider state; these functions turn it into a scoring config.
// ---------------------------------------------------------------------------

/** Slider values in percent (0–50, step 5) — the UI unit. */
export interface ScoreWeightsPct {
  safety: number;
  smartMoney: number;
  momentum: number;
  liquidity: number;
}

/** Slider defaults, read from the config — never a second copy. */
export const DEFAULT_SCORE_WEIGHTS_PCT: ScoreWeightsPct = {
  safety: Math.round(SCREEN_SCORE_CONFIG.weights.safety * 100),
  smartMoney: Math.round(SCREEN_SCORE_CONFIG.weights.smartMoney * 100),
  momentum: Math.round(SCREEN_SCORE_CONFIG.weights.momentum * 100),
  liquidity: Math.round(SCREEN_SCORE_CONFIG.weights.liquidity * 100),
};

export const DEFAULT_BUY_AT = SCREEN_SCORE_CONFIG.decisions.buyAt;
export const DEFAULT_WATCH_AT = SCREEN_SCORE_CONFIG.decisions.watchAt;

/**
 * Normalise slider percents to weights that sum to 1 (recipe: the
 * total is divided by the weight sum, so the sliders need not add up
 * to 100). All four at 0 falls back to the recorded defaults — a
 * zero-weight total cannot score anything.
 */
export function normalizeWeightsPct(pct: ScoreWeightsPct): {
  safety: number;
  smartMoney: number;
  momentum: number;
  liquidity: number;
} {
  const sum = pct.safety + pct.smartMoney + pct.momentum + pct.liquidity;
  if (!(sum > 0)) {
    return {
      safety: SCREEN_SCORE_CONFIG.weights.safety,
      smartMoney: SCREEN_SCORE_CONFIG.weights.smartMoney,
      momentum: SCREEN_SCORE_CONFIG.weights.momentum,
      liquidity: SCREEN_SCORE_CONFIG.weights.liquidity,
    };
  }
  return {
    safety: pct.safety / sum,
    smartMoney: pct.smartMoney / sum,
    momentum: pct.momentum / sum,
    liquidity: pct.liquidity / sum,
  };
}

/**
 * Enforce Buy > Watch (recipe §3.7): the slider being dragged wins
 * and the other line is clamped to one point away. Ranges first
 * (Buy 30–95, Watch 10–90), then the constraint.
 */
export function clampThresholds(
  next: { buyAt: number; watchAt: number },
  changed: 'buy' | 'watch',
): { buyAt: number; watchAt: number } {
  let buyAt = Math.min(95, Math.max(30, Math.round(next.buyAt)));
  let watchAt = Math.min(90, Math.max(10, Math.round(next.watchAt)));
  if (buyAt <= watchAt) {
    if (changed === 'buy') {
      watchAt = Math.max(10, buyAt - 1);
    } else {
      buyAt = Math.min(95, watchAt + 1);
    }
  }
  return { buyAt, watchAt };
}

/**
 * Build the per-call config override from the slider state. The
 * recorded SCREEN_SCORE_CONFIG is never mutated — the override is a
 * fresh object, and the cast is safe because every field it sets is
 * a number where the config holds the same kind of number.
 */
export function buildScoreConfig(
  weightsPct: ScoreWeightsPct,
  buyAt: number,
  watchAt: number,
): ScreenScoreConfig {
  return {
    ...SCREEN_SCORE_CONFIG,
    weights: normalizeWeightsPct(weightsPct),
    decisions: { buyAt, watchAt },
  } as ScreenScoreConfig;
}
