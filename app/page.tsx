'use client';

import Link from 'next/link';
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useBrief } from '@/components/BriefProvider';
import { DailyBriefCard } from '@/components/DailyBrief';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { NarrativesCard } from '@/components/Narratives';
import { Reveal } from '@/components/Reveal';
import { SurvivalCard } from '@/components/SurvivalCard';
import { TickerTape } from '@/components/TickerTape';
import { TokenTable } from '@/components/TokenTable';
import { TopMovers } from '@/components/TopMovers';
import { SkeletonTable } from '@/components/Skeleton';
import { formatLargeNumber, formatPercent } from '@/lib/format';
import { assessTokenQuality } from '@/lib/token-quality';
import { useAnimatedNumber } from '@/lib/useAnimatedNumber';
import type { DailyBrief, Narratives, NormalizedPool, SurvivalStudy, WatchlistEntry } from '@/lib/types';
import { entryFromPool, isInWatchlist, loadWatchlist, toggleEntry } from '@/lib/watchlist';

type MarketFilter = 'trending' | 'gainers' | 'losers' | 'fresh';

const MARKET_FILTERS: { value: MarketFilter; label: string }[] = [
  { value: 'trending', label: 'Trending' },
  { value: 'gainers', label: 'Top Gainers' },
  { value: 'losers', label: 'Top Losers' },
  { value: 'fresh', label: 'Fresh Launches' },
];

const MARKET_COLUMNS: Record<
  MarketFilter,
  ('token' | 'price' | 'change24h' | 'volume24h' | 'liquidity' | 'fdv' | 'age')[]
> = {
  trending: ['token', 'price', 'change24h', 'volume24h', 'liquidity', 'fdv'],
  gainers: ['token', 'price', 'change24h', 'volume24h'],
  losers: ['token', 'price', 'change24h', 'volume24h'],
  fresh: ['token', 'price', 'liquidity', 'fdv', 'age'],
};

type ApiResult = { data?: NormalizedPool[]; error?: string; message?: string };

async function fetchList(path: string): Promise<NormalizedPool[]> {
  const res = await fetch(path);
  const json = (await res.json()) as ApiResult;
  if (json.error) throw new Error(json.message || json.error);
  return Array.isArray(json.data) ? json.data : [];
}

async function fetchNarratives(): Promise<Narratives> {
  const res = await fetch('/api/narratives');
  const json = (await res.json()) as { data?: Narratives; error?: string; message?: string };
  if (json.error || !json.data) throw new Error(json.message || json.error || 'No narrative data');
  return json.data;
}

async function fetchSurvival(): Promise<SurvivalStudy> {
  const res = await fetch('/api/survival');
  const json = (await res.json()) as { data?: SurvivalStudy; error?: string; message?: string };
  if (json.error || !json.data) throw new Error(json.message || json.error || 'No survival data');
  return json.data;
}

/**
 * Compact market strip. Values come from the DailyBrief object — the same
 * single source of truth the DailyBrief card uses — never recomputed here.
 */
function MarketStrip({ brief, loading }: { brief: DailyBrief | null; loading: boolean }) {
  // Animated counters — hooks stay above the loading early return.
  // Values animate smoothly on the 60s refresh; null brief -> ''.
  const animatedCount = useAnimatedNumber(brief?.trackedCount ?? null);
  const animatedVolume = useAnimatedNumber(brief?.totalVolume24h ?? null, {
    format: (n) => formatLargeNumber(n),
  });
  const animatedTopChange = useAnimatedNumber(
    brief?.topGainer?.price_change_percentage_24h ?? null,
    { format: (n) => formatPercent(n).text },
  );

  if (loading) {
    return (
      <section aria-label="Market overview loading" className="glass-card animate-pulse p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="h-4 w-32 rounded bg-overlay" />
            <div className="mt-2 h-3 w-72 max-w-full rounded bg-overlay" />
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="border-l border-border pl-4 first:border-l-0 first:pl-0">
                <div className="h-2.5 w-16 rounded bg-overlay" />
                <div className="mt-2 h-6 w-20 rounded bg-overlay" />
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const topChange = formatPercent(brief?.topGainer?.price_change_percentage_24h ?? null);
  const topChangeClass =
    topChange.color === 'green' ? 'text-brand' : topChange.color === 'red' ? 'text-down' : 'text-text';

  return (
    <section aria-label="Market overview" className="glass-card relative animate-fade-up overflow-hidden p-4">
      <div aria-hidden="true" className="gradient-bar absolute inset-x-0 top-0 h-[2px]" />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-base font-semibold text-text">Solana Long Tail</p>
          <p className="mt-0.5 text-xs text-muted">
            Trending pools, fresh launches, and top movers — live from CoinGecko, refreshed every 60s.
          </p>
        </div>
        <dl className="flex flex-wrap gap-x-6 gap-y-3">
          <div className="border-l border-border pl-4 first:border-l-0 first:pl-0">
            <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Trending Pools</dt>
            <dd className="mt-0.5 flex items-center gap-2 font-display text-xl font-bold tabular-nums text-text">
              {brief ? animatedCount : '—'}
            </dd>
          </div>
          <div className="border-l border-border pl-4">
            <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">24h Volume</dt>
            <dd className="mt-0.5 flex items-center gap-2 font-display text-xl font-bold tabular-nums text-text">
              {brief ? animatedVolume : '—'}
            </dd>
          </div>
          <div className="border-l border-border pl-4">
            <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Top Gainer</dt>
            <dd className={`mt-0.5 flex items-center gap-2 font-display text-xl font-bold tabular-nums ${topChangeClass}`}>
              {brief?.topGainer
                ? `${brief.topGainer.base_token.symbol.toUpperCase()} ${animatedTopChange}`
                : '—'}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

function DashboardContent() {
  const [trending, setTrending] = useState<NormalizedPool[]>([]);
  const [newPools, setNewPools] = useState<NormalizedPool[]>([]);
  const [gainers, setGainers] = useState<NormalizedPool[]>([]);
  const [losers, setLosers] = useState<NormalizedPool[]>([]);
  const [narratives, setNarratives] = useState<Narratives | null>(null);
  const [survival, setSurvival] = useState<SurvivalStudy | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [lastUpdated, setLastUpdated] = useState(() => Date.now());
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(() => loadWatchlist());
  const [marketFilter, setMarketFilter] = useState<MarketFilter>('trending');
  // Sliding tab indicator: measured from the active tab button
  // (offsetLeft/offsetTop/offsetWidth/offsetHeight), re-measured on
  // filter change and window resize. The active button itself drops
  // its own bg/ring so the glide is visible — the indicator carries it.
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [indicator, setIndicator] = useState({ x: 0, y: 0, width: 0, height: 0 });
  useLayoutEffect(() => {
    const update = () => {
      const activeIndex = MARKET_FILTERS.findIndex((f) => f.value === marketFilter);
      const btn = tabRefs.current[activeIndex];
      if (!btn) return;
      setIndicator({ x: btn.offsetLeft, y: btn.offsetTop, width: btn.offsetWidth, height: btn.offsetHeight });
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [marketFilter]);
  // The Daily Brief snapshot comes from BriefProvider (mounted in the
  // root layout): one fetch for the whole app, shared by the header
  // strip, the market strip card, and the DailyBrief card below.
  const { brief, loading: briefLoading, refresh: refreshBrief } = useBrief();

  // No synchronous setState before the first await: the effect below only
  // calls this after an await, so react-hooks/set-state-in-effect stays quiet.
  const fetchData = useCallback(async () => {
    const results = await Promise.allSettled([
      fetchList('/api/trending'),
      fetchList('/api/new-pools'),
      fetchList('/api/gainers'),
      fetchList('/api/losers'),
      fetchNarratives(),
      fetchSurvival(),
    ]);
    const failed: string[] = [];
    const [t, n, g, l, nr, sv] = results;
    if (t.status === 'fulfilled') setTrending(t.value.slice(0, 20));
    else failed.push(`Trending: ${t.reason instanceof Error ? t.reason.message : 'failed'}`);
    if (n.status === 'fulfilled') {
      // Display rule: one row per symbol (case-insensitive). The API can
      // return several copycat mints under the same symbol (e.g. HYO x4),
      // which address dedupe cannot catch. Keep the most liquid pool per
      // symbol — the one a reader would actually trade — then restore
      // newest-first order.
      const bySymbol = new Map<string, NormalizedPool>();
      for (const p of n.value) {
        const key = (p.base_token?.symbol ?? p.base_token?.address ?? '').toLowerCase();
        if (!key) continue;
        const prev = bySymbol.get(key);
        if (!prev || (p.liquidity_usd ?? 0) > (prev.liquidity_usd ?? 0)) bySymbol.set(key, p);
      }
      const deduped = [...bySymbol.values()].sort(
        (a, b) => (Date.parse(b.created_at ?? '') || 0) - (Date.parse(a.created_at ?? '') || 0),
      );
      setNewPools(deduped.slice(0, 20));
    } else failed.push(`New pools: ${n.reason instanceof Error ? n.reason.message : 'failed'}`);
    // Display rule: a "gainer" must actually be up, a "loser" down.
    // Display rule: show gainers biggest-first. The API returns them
    // unsorted (e.g. FARTCOIN +2.21% first, POPPY +1025% seventh).
    if (g.status === 'fulfilled') {
      setGainers(
        g.value
          .filter((p) => (p.price_change_percentage_24h ?? 0) > 0)
          .sort((a, b) => (b.price_change_percentage_24h ?? 0) - (a.price_change_percentage_24h ?? 0))
          .slice(0, 10),
      );
    } else failed.push(`Gainers: ${g.reason instanceof Error ? g.reason.message : 'failed'}`);
    if (l.status === 'fulfilled') {
      setLosers(l.value.filter((p) => (p.price_change_percentage_24h ?? 0) < 0).slice(0, 10));
    } else failed.push(`Losers: ${l.reason instanceof Error ? l.reason.message : 'failed'}`);
    if (nr.status === 'fulfilled') setNarratives(nr.value);
    else failed.push(`Narratives: ${nr.reason instanceof Error ? nr.reason.message : 'failed'}`);
    if (sv.status === 'fulfilled') setSurvival(sv.value);
    else failed.push(`Survival: ${sv.reason instanceof Error ? sv.reason.message : 'failed'}`);
    setErrors(failed);
    if (failed.length < 6) setLastUpdated(Date.now());
    setLoading(false);
    setRefreshing(false);
  }, []);

  const refreshData = useCallback(() => {
    setRefreshing(true);
    void fetchData();
    // The MarketStrip counters read the brief, not the market lists —
    // without this a manual refresh never changed their values, so the
    // counters never counted (only the provider's own 60s tick did).
    void refreshBrief();
  }, [fetchData, refreshBrief]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- polling fetch: all setState calls happen after the awaited network response, not synchronously.
    void fetchData();
    const interval = setInterval(() => void fetchData(), 60000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const handleStarClick = useCallback((pool: NormalizedPool) => {
    setWatchlist((prev) => toggleEntry(prev, entryFromPool(pool)));
  }, []);
  const isStarred = useCallback((addr: string) => isInWatchlist(watchlist, addr), [watchlist]);

  // Token-quality filter: pools whose 24h change is implausible
  // (|change| > 1,000,000% — bad data, e.g. a fake "USDT" at
  // +95,325,377,213%) are dropped from every homepage list and counted,
  // so the reader sees the footnote instead of a garbage row. Lookalike
  // symbols are NOT hidden — they get a "Possible impersonation" badge
  // in the row instead (see TokenTable).
  const visiblePoolsRaw =
    marketFilter === 'trending'
      ? trending
      : marketFilter === 'gainers'
        ? gainers
        : marketFilter === 'losers'
          ? losers
          : newPools;
  const visiblePools = useMemo(
    () => visiblePoolsRaw.filter((p) => !assessTokenQuality(p).implausible),
    [visiblePoolsRaw],
  );
  const hiddenImplausibleCount = visiblePoolsRaw.length - visiblePools.length;
  const displayGainers = useMemo(
    () => gainers.filter((p) => !assessTokenQuality(p).implausible),
    [gainers],
  );
  const displayLosers = useMemo(
    () => losers.filter((p) => !assessTokenQuality(p).implausible),
    [losers],
  );

  const tickerItems = [...displayGainers.slice(0, 8), ...displayLosers.slice(0, 8)].map((p) => ({
    pool: p.address,
    symbol: p.base_token?.symbol ?? '',
    name: p.base_token?.name ?? '',
    change24h: p.price_change_percentage_24h,
    price: p.price_usd,
  }));

  return (
    <div className="min-h-screen text-text">
      <Header onRefresh={refreshData} lastUpdated={lastUpdated} watchlistCount={watchlist.length} />
      {tickerItems.length > 0 && <TickerTape items={tickerItems} />}
      <main className="mx-auto max-w-7xl space-y-4 px-4 py-8 sm:space-y-6 sm:px-6">
        <Reveal>
          <MarketStrip brief={brief} loading={briefLoading} />
        </Reveal>

        <Reveal delay={60}>
          <TopMovers gainers={displayGainers} />
        </Reveal>

        <Reveal delay={120}>
          <div className="grid grid-cols-1 items-stretch gap-4 sm:gap-6 lg:grid-cols-2">
            <DailyBriefCard brief={brief} loading={briefLoading} />
            <NarrativesCard data={narratives} loading={loading} />
          </div>
        </Reveal>

        <Reveal delay={180}>
          <SurvivalCard data={survival} loading={loading} />
        </Reveal>

        {errors.length > 0 && (
          <div className="flex items-start gap-3 rounded-xl border border-border bg-surface-2 p-4" role="alert">
            <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-down/10 text-sm font-bold text-down">!</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-text">Some sections failed to load</p>
              <p className="mt-0.5 text-xs leading-relaxed text-body">
                {errors.map((e) => e.split(':')[0]).join(' · ')} — data may be incomplete.
              </p>
            </div>
            <button type="button" onClick={() => void fetchData()} className="btn-ghost shrink-0 !min-h-9 px-3 py-1.5 text-xs">Retry</button>
          </div>
        )}

        {refreshing && !loading && (
          <p className="flex items-center gap-2 text-xs text-muted" aria-live="polite">
            <span className="live-dot h-2 w-2 rounded-full" />
            Refreshing live data...
          </p>
        )}

        <Reveal delay={240}>
        <section>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="section-title">Market</h2>
            <Link href="/screener" className="shrink-0 text-xs font-semibold text-text hover:underline">
              Open Screener →
            </Link>
          </div>
          <div
            className="relative mb-4 grid grid-cols-2 gap-1 rounded-[10px] bg-overlay p-1 sm:flex"
            role="tablist"
            aria-label="Market list"
          >
            {/* Sliding indicator — position/size measured from the active
                tab button; .tab-indicator only defines the 250ms glide. */}
            <span
              aria-hidden="true"
              className="tab-indicator pointer-events-none absolute left-0 top-0 rounded-lg bg-white/[0.05] ring-1 ring-solana/40"
              style={{
                transform: `translate(${indicator.x}px, ${indicator.y}px)`,
                width: indicator.width,
                height: indicator.height,
              }}
            />
            {MARKET_FILTERS.map((f, i) => (
              <button
                key={f.value}
                type="button"
                role="tab"
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                aria-selected={marketFilter === f.value}
                onClick={() => setMarketFilter(f.value)}
                className={`relative min-h-9 flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors duration-200 ${
                  marketFilter === f.value
                    ? 'text-text'
                    : 'text-muted hover:text-text'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          {loading ? <SkeletonTable /> : (
            <TokenTable
              key={marketFilter}
              pools={visiblePools}
              columns={MARKET_COLUMNS[marketFilter]}
              onStarClick={handleStarClick}
              isStarred={isStarred}
              showAge={marketFilter === 'fresh'}
              defaultSortKey={marketFilter === 'gainers' || marketFilter === 'losers' ? 'change24h' : 'price'}
              defaultSortDir={marketFilter === 'losers' ? 'asc' : 'desc'}
            />
          )}
          {!loading && hiddenImplausibleCount > 0 && (
            <p className="mt-3 text-xs text-muted">
              {hiddenImplausibleCount} pool{hiddenImplausibleCount === 1 ? '' : 's'} hidden: implausible 24h
              change (likely bad data).
            </p>
          )}
        </section>
        </Reveal>
      </main>
      <Footer />
    </div>
  );
}

export default function Dashboard() {
  return (
    <Suspense fallback={<div className="bg-ink" />}>
      <DashboardContent />
    </Suspense>
  );
}
