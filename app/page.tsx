'use client';

import Link from 'next/link';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { DailyBriefCard } from '@/components/DailyBrief';
import { Header } from '@/components/Header';
import { Hero } from '@/components/Hero';
import { NarrativesCard } from '@/components/Narratives';
import { SurvivalCard } from '@/components/SurvivalCard';
import { TokenTable } from '@/components/TokenTable';
import { SkeletonTable } from '@/components/Skeleton';
import type { DailyBrief, Narratives, NormalizedPool, SurvivalStudy, WatchlistEntry } from '@/lib/types';
import { entryFromPool, isInWatchlist, loadWatchlist, toggleEntry } from '@/lib/watchlist';

type ApiResult = { data?: NormalizedPool[]; error?: string; message?: string };

async function fetchList(path: string): Promise<NormalizedPool[]> {
  const res = await fetch(path);
  const json = (await res.json()) as ApiResult;
  if (json.error) throw new Error(json.message || json.error);
  return Array.isArray(json.data) ? json.data : [];
}

async function fetchBrief(): Promise<DailyBrief> {
  const res = await fetch('/api/brief');
  const json = (await res.json()) as { data?: DailyBrief; error?: string; message?: string };
  if (json.error || !json.data) throw new Error(json.message || json.error || 'No brief data');
  return json.data;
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

function DashboardContent() {
  const [trending, setTrending] = useState<NormalizedPool[]>([]);
  const [newPools, setNewPools] = useState<NormalizedPool[]>([]);
  const [gainers, setGainers] = useState<NormalizedPool[]>([]);
  const [losers, setLosers] = useState<NormalizedPool[]>([]);
  const [brief, setBrief] = useState<DailyBrief | null>(null);
  const [narratives, setNarratives] = useState<Narratives | null>(null);
  const [survival, setSurvival] = useState<SurvivalStudy | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [lastUpdated, setLastUpdated] = useState(() => Date.now());
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(() => loadWatchlist());

  // No synchronous setState before the first await: the effect below only
  // calls this after an await, so react-hooks/set-state-in-effect stays quiet.
  const fetchData = useCallback(async () => {
    const results = await Promise.allSettled([
      fetchList('/api/trending'),
      fetchList('/api/new-pools'),
      fetchList('/api/gainers'),
      fetchList('/api/losers'),
      fetchBrief(),
      fetchNarratives(),
      fetchSurvival(),
    ]);
    const failed: string[] = [];
    const [t, n, g, l, b, nr, sv] = results;
    if (t.status === 'fulfilled') setTrending(t.value.slice(0, 20));
    else failed.push(`Trending: ${t.reason instanceof Error ? t.reason.message : 'failed'}`);
    if (n.status === 'fulfilled') setNewPools(n.value.slice(0, 20));
    else failed.push(`New pools: ${n.reason instanceof Error ? n.reason.message : 'failed'}`);
    if (g.status === 'fulfilled') setGainers(g.value.slice(0, 10));
    else failed.push(`Gainers: ${g.reason instanceof Error ? g.reason.message : 'failed'}`);
    if (l.status === 'fulfilled') setLosers(l.value.slice(0, 10));
    else failed.push(`Losers: ${l.reason instanceof Error ? l.reason.message : 'failed'}`);
    if (b.status === 'fulfilled') setBrief(b.value);
    else failed.push(`Daily Brief: ${b.reason instanceof Error ? b.reason.message : 'failed'}`);
    if (nr.status === 'fulfilled') setNarratives(nr.value);
    else failed.push(`Narratives: ${nr.reason instanceof Error ? nr.reason.message : 'failed'}`);
    if (sv.status === 'fulfilled') setSurvival(sv.value);
    else failed.push(`Survival: ${sv.reason instanceof Error ? sv.reason.message : 'failed'}`);
    setErrors(failed);
    if (failed.length < 7) setLastUpdated(Date.now());
    setLoading(false);
    setRefreshing(false);
  }, []);

  const refreshData = useCallback(() => {
    setRefreshing(true);
    void fetchData();
  }, [fetchData]);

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

  const totalVolume = useMemo(
    () => trending.reduce((sum, p) => sum + (p.volume_usd_24h || 0), 0),
    [trending],
  );
  const topGainer = gainers[0];

  return (
    <div className="min-h-screen text-[#F3F4F6]">
      <Header onRefresh={refreshData} lastUpdated={lastUpdated} watchlistCount={watchlist.length} />
      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        <Hero
          trendingCount={trending.length}
          totalVolume24h={totalVolume}
          topGainerSymbol={topGainer?.base_token.symbol}
          topGainerChange={topGainer?.price_change_percentage_24h}
        />

        <DailyBriefCard brief={brief} loading={loading} />

        <NarrativesCard data={narratives} loading={loading} />

        <SurvivalCard data={survival} loading={loading} />

        {errors.length > 0 && (
          <div className="animate-fade-up flex items-start gap-3 rounded-2xl border border-red-500/20 bg-red-500/[0.06] p-4" role="alert">
            <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-500/15 text-sm font-bold text-[#FCA5A5]">!</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#FCA5A5]">Some sections failed to load</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#D1D5DB]">
                {errors.map((e) => e.split(':')[0]).join(' · ')} — data may be incomplete.
              </p>
            </div>
            <button type="button" onClick={() => void fetchData()} className="btn-ghost shrink-0 !min-h-9 px-3 py-1.5 text-xs">Retry</button>
          </div>
        )}

        {refreshing && !loading && (
          <p className="flex items-center gap-2 text-xs text-[#9CA3AF]" aria-live="polite">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#10B981]" />
            Refreshing live data...
          </p>
        )}

        <section>
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 className="section-title">Trending Pools</h2>
            <Link href="/screener" className="shrink-0 text-xs font-semibold text-[#34D399] hover:underline">
              Open Screener →
            </Link>
          </div>
          {loading ? <SkeletonTable /> : (
            <TokenTable pools={trending} columns={['token', 'price', 'change24h', 'volume24h', 'liquidity', 'fdv']} onStarClick={handleStarClick} isStarred={isStarred} />
          )}
        </section>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <section className="animate-fade-up" style={{ animationDelay: '80ms' }}>
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="section-title">New Pools</h2>
              <span className="text-xs text-[#9CA3AF]">Fresh launches</span>
            </div>
            {loading ? <SkeletonTable /> : (
              <TokenTable pools={newPools} columns={['token', 'price', 'liquidity', 'fdv', 'age']} onStarClick={handleStarClick} isStarred={isStarred} showAge />
            )}
          </section>
          <section className="animate-fade-up space-y-6" style={{ animationDelay: '160ms' }}>
            <div>
              <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-[#F3F4F6]">
                <span className="h-2 w-2 rounded-full bg-[#10B981]" aria-hidden="true" />
                Top Gainers
              </h3>
              {loading ? <SkeletonTable /> : (
                <TokenTable pools={gainers} columns={['token', 'price', 'change24h', 'volume24h']} onStarClick={handleStarClick} isStarred={isStarred} />
              )}
            </div>
            <div>
              <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-[#F3F4F6]">
                <span className="h-2 w-2 rounded-full bg-[#EF4444]" aria-hidden="true" />
                Top Losers
              </h3>
              {loading ? <SkeletonTable /> : (
                <TokenTable pools={losers} columns={['token', 'price', 'change24h', 'volume24h']} onStarClick={handleStarClick} isStarred={isStarred} />
              )}
            </div>
          </section>
        </div>
      </main>
      <footer className="mt-12 border-t border-white/[0.06] px-4 py-6 text-center text-sm text-[#9CA3AF]">
        <p>
          Powered by <a href="https://www.coingecko.com/" target="_blank" rel="noopener noreferrer" className="text-[#10B981] hover:underline">CoinGecko</a>
          {' · Built for the Superteam Earn Long Tail Hackathon'}
        </p>
      </footer>
    </div>
  );
}

export default function Dashboard() {
  return (
    <Suspense fallback={<div className="bg-[#0B0F14]" />}>
      <DashboardContent />
    </Suspense>
  );
}
