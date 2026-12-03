'use client';

import { useCallback, useEffect, useState } from 'react';
import { Header } from '@/components/Header';
import { SkeletonTable } from '@/components/Skeleton';
import { TokenTable } from '@/components/TokenTable';
import {
  DEFAULT_SCREENER_FILTERS,
  SCREENER_DEXES,
  SCREENER_SORTS,
  type ScreenerCheck,
  type ScreenerFilters,
  type ScreenerSort,
} from '@/lib/screener';
import type { NormalizedPool, WatchlistEntry } from '@/lib/types';
import { entryFromPool, isInWatchlist, loadWatchlist, toggleEntry } from '@/lib/watchlist';

const LIQUIDITY_OPTIONS = [0, 1_000, 10_000, 50_000, 100_000, 500_000];
const VOLUME_OPTIONS = [0, 1_000, 10_000, 50_000, 100_000, 1_000_000];
const FDV_OPTIONS = [0, 10_000, 100_000, 1_000_000, 10_000_000];
const AGE_OPTIONS = [
  { value: 0, label: 'Any age' },
  { value: 24, label: 'Last 24 hours' },
  { value: 168, label: 'Last 7 days' },
  { value: 720, label: 'Last 30 days' },
];

/** Megafilter page size is ~20 pools per page. */
const PAGE_SIZE = 20;

function money(value: number): string {
  if (value === 0) return 'Any';
  if (value >= 1_000_000) return `$${value / 1_000_000}M+`;
  if (value >= 1_000) return `$${value / 1_000}k+`;
  return `$${value}+`;
}

const selectClass =
  'w-full rounded-lg border border-white/10 bg-[#12181F] px-3 py-2 text-sm text-white focus:border-[#10B981] focus:outline-none';

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wider text-[#9CA3AF]">{label}</span>
      {children}
    </label>
  );
}

export default function ScreenerPage() {
  const [filters, setFilters] = useState<ScreenerFilters>(DEFAULT_SCREENER_FILTERS);
  const [pools, setPools] = useState<NormalizedPool[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState(0);
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(() => loadWatchlist());

  const fetchPools = useCallback(async (f: ScreenerFilters) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('minLiquidity', String(f.minLiquidity ?? 0));
      params.set('minVolume24h', String(f.minVolume24h ?? 0));
      params.set('minFdv', String(f.minFdv ?? 0));
      params.set('maxAgeHours', String(f.maxAgeHours ?? 0));
      params.set('sort', f.sort ?? DEFAULT_SCREENER_FILTERS.sort);
      if (f.dex) params.set('dex', f.dex);
      if (f.checks !== undefined && f.checks.length > 0) params.set('checks', f.checks.join(','));
      params.set('page', String(f.page ?? 1));
      const res = await fetch(`/api/screener?${params.toString()}`);
      const json = (await res.json()) as { data?: NormalizedPool[]; error?: string; message?: string };
      if (json.error || !json.data) throw new Error(json.message || json.error || 'No data');
      setPools(json.data);
      setLastUpdated(Date.now());
    } catch (err) {
      setPools([]);
      setError(err instanceof Error ? err.message : 'Failed to load pools');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data-load fetch: setState here drives the loading/results state for the awaited megafilter response, same pattern as the token detail page.
    void fetchPools(filters);
  }, [filters, fetchPools]);

  const update = useCallback((patch: Partial<ScreenerFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch, page: patch.page ?? 1 }));
  }, []);

  const toggleCheck = useCallback((check: ScreenerCheck) => {
    setFilters((prev) => {
      const checks = prev.checks ?? [];
      return {
        ...prev,
        checks: checks.includes(check) ? checks.filter((c) => c !== check) : [...checks, check],
        page: 1,
      };
    });
  }, []);

  const onStarClick = useCallback((pool: NormalizedPool) => {
    setWatchlist((prev) => toggleEntry(prev, entryFromPool(pool)));
  }, []);

  const isStarred = useCallback((addr: string) => isInWatchlist(watchlist, addr), [watchlist]);

  const hasMore = pools.length >= PAGE_SIZE;

  return (
    <div className="min-h-screen">
      <Header
        onRefresh={() => void fetchPools(filters)}
        lastUpdated={lastUpdated}
        watchlistCount={watchlist.length}
      />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <section aria-label="Screener" className="glass-card animate-fade-up p-5 sm:p-6">
          <p className="section-title">Screener</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Find pools that match your rules</h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            Filter Solana pools by liquidity, volume, FDV, age and safety checks — powered by the CoinGecko
            megafilter. Results update as you change a filter.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <FilterField label="Min liquidity">
              <select
                className={selectClass}
                value={filters.minLiquidity ?? 0}
                onChange={(e) => update({ minLiquidity: Number(e.target.value) })}
                aria-label="Minimum liquidity"
              >
                {LIQUIDITY_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {money(v)}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Min 24h volume">
              <select
                className={selectClass}
                value={filters.minVolume24h ?? 0}
                onChange={(e) => update({ minVolume24h: Number(e.target.value) })}
                aria-label="Minimum 24h volume"
              >
                {VOLUME_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {money(v)}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Min FDV">
              <select
                className={selectClass}
                value={filters.minFdv ?? 0}
                onChange={(e) => update({ minFdv: Number(e.target.value) })}
                aria-label="Minimum FDV"
              >
                {FDV_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {money(v)}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Pool age">
              <select
                className={selectClass}
                value={filters.maxAgeHours ?? 0}
                onChange={(e) => update({ maxAgeHours: Number(e.target.value) })}
                aria-label="Maximum pool age"
              >
                {AGE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Sort by">
              <select
                className={selectClass}
                value={filters.sort ?? DEFAULT_SCREENER_FILTERS.sort}
                onChange={(e) => update({ sort: e.target.value as ScreenerSort })}
                aria-label="Sort results by"
              >
                {SCREENER_SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Launchpad / DEX">
              <select
                className={selectClass}
                value={filters.dex ?? ''}
                onChange={(e) => update({ dex: e.target.value })}
                aria-label="Filter by launchpad or DEX"
              >
                {SCREENER_DEXES.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </FilterField>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={(filters.checks ?? []).includes('no_honeypot')}
                onChange={() => toggleCheck('no_honeypot')}
                className="h-4 w-4 accent-[#10B981]"
              />
              No honeypot
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={(filters.checks ?? []).includes('good_gt_score')}
                onChange={() => toggleCheck('good_gt_score')}
                className="h-4 w-4 accent-[#10B981]"
              />
              Good GT score
            </label>
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_SCREENER_FILTERS)}
              className="btn-ghost ml-auto"
            >
              Reset filters
            </button>
          </div>
        </section>

        {loading ? (
          <SkeletonTable />
        ) : error ? (
          <section className="glass-card p-5 sm:p-6" aria-label="Screener error">
            <p className="font-semibold text-[#EF4444]">Could not load pools</p>
            <p className="mt-1 text-sm text-[#9CA3AF]">{error}</p>
            <p className="mt-2 text-xs text-[#9CA3AF]">
              The screener needs the CoinGecko megafilter (Analyst plan and above). If the key on the server
              does not include it, this section stays unavailable.
            </p>
          </section>
        ) : pools.length === 0 ? (
          <section className="glass-card p-5 text-center sm:p-6" aria-label="No results">
            <p className="font-semibold">No pools match these filters</p>
            <p className="mt-1 text-sm text-[#9CA3AF]">Loosen a filter — lower the minimums or widen the age range.</p>
          </section>
        ) : (
          <section aria-label="Screener results" className="glass-card animate-fade-up p-5 sm:p-6">
            <TokenTable
              pools={pools}
              columns={['token', 'price', 'change24h', 'volume24h', 'liquidity', 'fdv', 'age']}
              onStarClick={onStarClick}
              isStarred={isStarred}
            />
            <div className="mt-4 flex items-center justify-between">
              <span className="text-xs text-[#9CA3AF]">
                Page {filters.page ?? 1} · {pools.length} pools
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={(filters.page ?? 1) <= 1}
                  onClick={() => setFilters((prev) => ({ ...prev, page: (prev.page ?? 1) - 1 }))}
                >
                  ← Previous
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={!hasMore}
                  onClick={() => setFilters((prev) => ({ ...prev, page: (prev.page ?? 1) + 1 }))}
                >
                  Next →
                </button>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
