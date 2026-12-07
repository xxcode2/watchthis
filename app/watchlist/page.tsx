'use client';

import Link from 'next/link';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { Header } from '@/components/Header';
import { TokenTable } from '@/components/TokenTable';
import { SkeletonTable } from '@/components/Skeleton';
import type { NormalizedPool, TokenPrice, WatchlistEntry } from '@/lib/types';
import { isInWatchlist, loadWatchlist, saveWatchlist } from '@/lib/watchlist';

function WatchlistContent() {
  const [entries, setEntries] = useState<WatchlistEntry[]>(() => loadWatchlist());
  const [pools, setPools] = useState<NormalizedPool[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState(() => Date.now());

  const fetchPrices = useCallback(async (list: WatchlistEntry[]) => {
    if (list.length === 0) {
      return;
    }
    try {
      const response = await fetch('/api/prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addresses: list.map((e) => e.tokenAddress) }),
      });
      const data = (await response.json()) as { data?: TokenPrice[]; error?: string; message?: string };
      if (data.error) {
        setError(data.message || data.error);
        return;
      }
      const byAddress = new Map((data.data ?? []).map((p) => [p.address, p]));
      setPools(
        list
          .map((entry): NormalizedPool | null => {
            const price = byAddress.get(entry.tokenAddress);
            if (!price) return null;
            return {
              id: entry.poolAddress,
              address: entry.poolAddress,
              name: entry.name,
              base_token: { id: entry.tokenAddress, symbol: entry.symbol, name: entry.name, image: entry.image, address: entry.tokenAddress },
              price_usd: price.price_usd,
              price_change_percentage_24h: price.price_change_percentage_24h,
              volume_usd_24h: price.volume_usd_24h,
              liquidity_usd: price.liquidity_usd,
              fdv_usd: price.market_cap_usd ?? 0,
              market_cap_usd: price.market_cap_usd ?? undefined,
            };
          })
          .filter((p): p is NormalizedPool => p !== null),
      );
      setLastUpdated(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch prices');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- polling fetch: all setState calls happen after the awaited network response, not synchronously.
    void fetchPrices(entries);
    const interval = setInterval(() => void fetchPrices(entries), 60000);
    return () => clearInterval(interval);
  }, [entries, fetchPrices]);

  const handleStarClick = useCallback((pool: NormalizedPool) => {
    setEntries((prev) => {
      const next = prev.filter((e) => e.poolAddress !== pool.address);
      saveWatchlist(next);
      return next;
    });
  }, []);
  const isStarred = useCallback((addr: string) => isInWatchlist(entries, addr), [entries]);

  return (
    <div className="min-h-screen text-[#F3F4F6]">
      <Header onRefresh={() => void fetchPrices(entries)} lastUpdated={lastUpdated} watchlistCount={entries.length} />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {entries.length === 0 ? (
          <div className="glass-card p-12 text-center">
            <h2 className="text-xl font-semibold">Your Watchlist is Empty</h2>
            <p className="mt-2 text-[#9CA3AF]">Star any token from the dashboard or token detail page to add it to your watchlist.</p>
            <Link href="/" className="btn-primary mt-6 inline-flex">Back to Dashboard</Link>
          </div>
        ) : (
          <section>
            <div className="mb-6">
              <h1 className="text-3xl font-extrabold tracking-tight">Your Watchlist</h1>
              <p className="mt-1 text-[#9CA3AF]">{entries.length} token(s) tracked · prices refresh every 60s</p>
            </div>
            {error && (
              <div className="mb-6 rounded-xl border border-red-800/60 bg-red-900/20 p-4" role="alert">
                <p className="text-[#D1D5DB]">{error}</p>
              </div>
            )}
            {loading && pools.length === 0 ? <SkeletonTable /> : (
              <TokenTable pools={pools} columns={['token', 'price', 'change24h', 'volume24h', 'liquidity']} onStarClick={handleStarClick} isStarred={isStarred} />
            )}
          </section>
        )}
      </main>
      <footer className="mt-12 border-t border-white/10 px-4 py-6 text-center text-sm text-[#9CA3AF]">
        <p>Powered by <a href="https://www.coingecko.com/" target="_blank" rel="noopener noreferrer" className="text-[#10B981] hover:underline">CoinGecko</a> · Built for the Superteam Earn Long Tail Hackathon</p>
      </footer>
    </div>
  );
}

export default function WatchlistPage() {
  return (
    <Suspense fallback={<div className="bg-[#0B0F14]" />}>
      <WatchlistContent />
    </Suspense>
  );
}
