import { fetchCoinGecko, normalizePoolList } from './coingecko';
import { scorePools, type ScreenScore } from './screen-score';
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
 * pool; see src/lib/screen-score.ts for the honesty rules.
 */
export function scoreScreenedPools(pools: NormalizedPool[]): ScoredPool[] {
  return scorePools(pools);
}
