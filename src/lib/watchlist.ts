import type { NormalizedPool, WatchlistEntry } from './types';

export const WATCHLIST_KEY = 'watchthis_watchlist';
const LEGACY_KEY = 'tailscope_watchlist';

/** Read entries, migrating the old `tailscope_watchlist` (pool addresses only). */
export function loadWatchlist(): WatchlistEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (e): e is WatchlistEntry =>
            typeof e === 'object' && e !== null &&
            typeof (e as WatchlistEntry).poolAddress === 'string' &&
            typeof (e as WatchlistEntry).tokenAddress === 'string',
        );
      }
    }
    // One-time migration from the old key (pool addresses, token unknown).
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const parsed: unknown = JSON.parse(legacy);
      if (Array.isArray(parsed)) {
        const migrated: WatchlistEntry[] = parsed
          .filter((a): a is string => typeof a === 'string')
          .map((poolAddress) => ({
            poolAddress,
            tokenAddress: poolAddress,
            symbol: 'UNKNOWN',
            name: 'Unknown Token',
          }));
        if (migrated.length > 0) saveWatchlist(migrated);
        return migrated;
      }
    }
  } catch {
    // Corrupt storage: start empty rather than crashing.
  }
  return [];
}

export function saveWatchlist(entries: WatchlistEntry[]): void {
  try {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(entries));
  } catch {
    // Storage full / unavailable: ignore.
  }
}

export function entryFromPool(pool: NormalizedPool): WatchlistEntry {
  return {
    poolAddress: pool.address,
    tokenAddress: pool.base_token.address,
    symbol: pool.base_token.symbol,
    name: pool.base_token.name,
    image: pool.base_token.image,
  };
}

export function toggleEntry(
  entries: WatchlistEntry[],
  entry: WatchlistEntry,
): WatchlistEntry[] {
  const exists = entries.some((e) => e.poolAddress === entry.poolAddress);
  const next = exists
    ? entries.filter((e) => e.poolAddress !== entry.poolAddress)
    : [...entries, entry];
  saveWatchlist(next);
  return next;
}

export function isInWatchlist(entries: WatchlistEntry[], poolAddress: string): boolean {
  return entries.some((e) => e.poolAddress === poolAddress);
}
