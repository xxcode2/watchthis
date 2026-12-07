'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { ScreenerVerdict } from '@/components/ScreenerVerdict';
import { SkeletonTable } from '@/components/Skeleton';
import { TokenTable } from '@/components/TokenTable';
import { formatPriceFull } from '@/components/display-format';
import {
  DEFAULT_SCREENER_FILTERS,
  SCREENER_DEXES,
  SCREENER_SORTS,
  scoreScreenedPools,
  type ScreenerCheck,
  type ScreenerFilters,
  type ScreenerSort,
} from '@/lib/screener';
import { formatAge, formatLargeNumber, formatPercent } from '@/lib/format';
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
  'w-full rounded-lg border border-border bg-overlay px-3 py-2.5 text-base text-text transition-colors focus:border-brand/60 focus:outline-none sm:py-2 sm:text-sm';

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wider text-muted">{label}</span>
      {children}
    </label>
  );
}

/** Token avatar for the mobile card list (same fallback as TokenTable). */
function CardAvatar({ pool }: { pool: NormalizedPool }) {
  const [failed, setFailed] = useState(false);
  const token = pool.base_token;
  if (token?.image && !failed) {
    return (
      <Image
        src={token.image}
        alt=""
        width={40}
        height={40}
        unoptimized
        onError={() => setFailed(true)}
        className="h-10 w-10 shrink-0 rounded-full bg-surface-2 object-cover ring-1 ring-border"
      />
    );
  }
  const initial = (token?.symbol?.[0] ?? token?.name?.[0] ?? '?').toUpperCase();
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-overlay text-base font-bold text-body ring-1 ring-border">
      {initial}
    </span>
  );
}

function StarButton({ filled, onClick, label }: { filled: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={filled}
      className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg p-2 transition-colors ${
        filled ? 'text-amber-400' : 'text-faint hover:text-amber-300'
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path strokeLinejoin="round" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9 2.9-6z" />
      </svg>
    </button>
  );
}

export default function ScreenerPage() {
  const [filters, setFilters] = useState<ScreenerFilters>(DEFAULT_SCREENER_FILTERS);
  const [pools, setPools] = useState<NormalizedPool[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState(0);
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(() => loadWatchlist());
  // Filters start open on desktop, collapsed on phones so the results
  // are visible without scrolling past six selects.
  const [filtersOpen, setFiltersOpen] = useState(true);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time viewport check on mount: collapse the filter panel on phones.
    if (window.matchMedia('(max-width: 639px)').matches) setFiltersOpen(false);
  }, []);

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

  // Decision scores for the current page, computed client-side from
  // the fields the megafilter already returned — no extra calls.
  const scoredPools = useMemo(() => scoreScreenedPools(pools), [pools]);

  // Filters that differ from the defaults, for the collapsed summary.
  const activeFilters: string[] = [];
  if ((filters.minLiquidity ?? 0) > 0 && filters.minLiquidity !== DEFAULT_SCREENER_FILTERS.minLiquidity) {
    activeFilters.push(`Liq ${money(filters.minLiquidity ?? 0)}`);
  }
  if ((filters.minVolume24h ?? 0) > 0 && filters.minVolume24h !== DEFAULT_SCREENER_FILTERS.minVolume24h) {
    activeFilters.push(`Vol ${money(filters.minVolume24h ?? 0)}`);
  }
  if ((filters.minFdv ?? 0) > 0) activeFilters.push(`FDV ${money(filters.minFdv ?? 0)}`);
  if ((filters.maxAgeHours ?? 0) > 0) {
    activeFilters.push(AGE_OPTIONS.find((o) => o.value === filters.maxAgeHours)?.label ?? 'Age');
  }
  if (filters.dex) activeFilters.push(SCREENER_DEXES.find((d) => d.value === filters.dex)?.label ?? filters.dex);
  if (filters.sort && filters.sort !== DEFAULT_SCREENER_FILTERS.sort) {
    activeFilters.push(SCREENER_SORTS.find((s) => s.value === filters.sort)?.label ?? filters.sort);
  }
  if ((filters.checks ?? []).length > 0) activeFilters.push(`${filters.checks?.length} check${(filters.checks?.length ?? 0) > 1 ? 's' : ''}`);

  return (
    <div className="min-h-screen">
      <Header
        onRefresh={() => void fetchPools(filters)}
        lastUpdated={lastUpdated}
        watchlistCount={watchlist.length}
      />
      <main className="mx-auto max-w-7xl space-y-4 overflow-x-hidden px-4 py-6 sm:space-y-6 sm:px-6">
        <section aria-label="Screener" className="glass-card p-6">
          <p className="section-title">Screener</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Find pools that match your rules</h1>
          <p className="mt-1 text-sm text-muted">
            Filter Solana pools by liquidity, volume, FDV, age and safety checks — powered by the CoinGecko
            megafilter. Results update as you change a filter.
          </p>

          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            aria-controls="screener-filters"
            className="mt-5 flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-border bg-overlay px-4 py-2.5 text-left text-sm font-semibold text-text transition-colors hover:bg-surface-2"
          >
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <span>Filters</span>
              {activeFilters.length > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-bold text-on-brand">
                  {activeFilters.length}
                </span>
              )}
              {!filtersOpen && activeFilters.length > 0 && (
                <span className="truncate text-xs font-normal text-muted">{activeFilters.join(' · ')}</span>
              )}
              {!filtersOpen && activeFilters.length === 0 && (
                <span className="truncate text-xs font-normal text-muted">Liq $10k+ · Vol $10k+ · 24h volume</span>
              )}
            </span>
            <span aria-hidden="true" className="shrink-0 text-muted">{filtersOpen ? '▲' : '▼'}</span>
          </button>

          <div id="screener-filters" hidden={!filtersOpen}>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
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

          <div className="mt-4 flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={(filters.checks ?? []).includes('no_honeypot')}
                onChange={() => toggleCheck('no_honeypot')}
                className="h-5 w-5 shrink-0 accent-brand"
              />
              No honeypot
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={(filters.checks ?? []).includes('good_gt_score')}
                onChange={() => toggleCheck('good_gt_score')}
                className="h-5 w-5 shrink-0 accent-brand"
              />
              Good GT score
            </label>
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_SCREENER_FILTERS)}
              className="btn-ghost mt-2 min-h-11 justify-center sm:ml-auto sm:mt-0"
            >
              Reset filters
            </button>
          </div>
          </div>
        </section>

        {loading ? (
          <SkeletonTable />
        ) : error ? (
          <section className="glass-card p-6" aria-label="Screener error">
            <p className="font-semibold text-down">Could not load pools</p>
            <p className="mt-1 text-sm text-muted">{error}</p>
            <p className="mt-2 text-xs text-muted">
              The screener needs the CoinGecko megafilter (Analyst plan and above). If the key on the server
              does not include it, this section stays unavailable.
            </p>
          </section>
        ) : pools.length === 0 ? (
          <section className="glass-card p-6 text-center" aria-label="No results">
            <p className="font-semibold">No pools match these filters</p>
            <p className="mt-1 text-sm text-muted">Loosen a filter — lower the minimums or widen the age range.</p>
          </section>
        ) : (
          <section aria-label="Screener results" className="space-y-4 sm:space-y-6">
            <ScreenerVerdict scored={scoredPools} />
            {/* Desktop: the full sortable table. */}
            <div className="hidden sm:block">
              <TokenTable
                pools={pools}
                columns={['token', 'price', 'change24h', 'volume24h', 'liquidity', 'fdv', 'age']}
                onStarClick={onStarClick}
                isStarred={isStarred}
              />
            </div>
            {/* Mobile: one card per pool — a wide table is unreadable on a phone. */}
            <ul className="space-y-3 sm:hidden">
              {pools.map((pool) => {
                const token = pool.base_token;
                const { text: changeText, color: changeColor } = formatPercent(pool.price_change_percentage_24h);
                const starred = isStarred(pool.address);
                return (
                  <li key={pool.id} className="rounded-xl border border-border bg-surface-2 p-4">
                    <div className="flex items-center gap-3">
                      <CardAvatar pool={pool} />
                      <Link href={`/token/${pool.address}`} className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-text">{token?.name ?? 'Unknown Token'}</span>
                        <span className="block text-xs text-muted">
                          {(token?.symbol ?? 'UNKNOWN').toUpperCase()}
                          {pool.dex ? ` · ${pool.dex}` : ''}
                        </span>
                      </Link>
                      <StarButton
                        filled={starred}
                        onClick={() => onStarClick(pool)}
                        label={starred ? `Remove ${token?.symbol ?? 'token'} from watchlist` : `Add ${token?.symbol ?? 'token'} to watchlist`}
                      />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                      <div>
                        <p className="text-xs uppercase tracking-wider text-muted">Price</p>
                        <p className="font-mono tabular-nums text-text">{formatPriceFull(pool.price_usd)}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wider text-muted">24h change</p>
                        <p className="mt-1">
                          <span className={changeColor === 'green' ? 'pill-up' : changeColor === 'red' ? 'pill-down' : 'pill-flat'}>
                            {changeColor === 'green' ? '▲ ' : changeColor === 'red' ? '▼ ' : ''}
                            {changeText}
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wider text-muted">Volume 24h</p>
                        <p className="font-mono tabular-nums text-body">{formatLargeNumber(pool.volume_usd_24h)}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wider text-muted">Liquidity</p>
                        <p className="font-mono tabular-nums text-body">{formatLargeNumber(pool.liquidity_usd)}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wider text-muted">FDV</p>
                        <p className="font-mono tabular-nums text-body">{formatLargeNumber(pool.fdv_usd)}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wider text-muted">Age</p>
                        <p className="text-body">{formatAge(pool.created_at)}</p>
                      </div>
                    </div>
                    <Link href={`/token/${pool.address}`} className="mt-3 flex min-h-11 items-center justify-center rounded-lg border border-border text-sm font-semibold text-text transition-colors hover:bg-overlay">
                      View token →
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-center text-xs text-muted sm:text-left">
                Page {filters.page ?? 1} · {pools.length} pools
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-ghost min-h-11 flex-1 justify-center px-5 sm:flex-none"
                  disabled={(filters.page ?? 1) <= 1}
                  onClick={() => setFilters((prev) => ({ ...prev, page: (prev.page ?? 1) - 1 }))}
                >
                  ← Previous
                </button>
                <button
                  type="button"
                  className="btn-ghost min-h-11 flex-1 justify-center px-5 sm:flex-none"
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
      <Footer />
    </div>
  );
}
