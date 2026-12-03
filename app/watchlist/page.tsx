'use client';

import { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { Header } from '@/components/Header';
import { TokenTable } from '@/components/TokenTable';
import { SkeletonTable } from '@/components/Skeleton';

interface Pool {
  id: string;
  address: string;
  base_token: {
    id: string;
    symbol: string;
    name: string;
    image?: string;
  };
  price_usd: number;
  price_change_percentage_24h: number;
  volume_usd_24h: number;
  liquidity_usd: number;
  fdv_usd: number;
}

function WatchlistContent() {
  const [watchlist, setWatchlist] = useState<Set<string>>(new Set());
  const [pools, setPools] = useState<Pool[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number>(0);

  useEffect(() => {
    setLastUpdated(Date.now());
  }, []);

  useEffect(() => {
    const stored = localStorage.getItem('tailscope_watchlist');
    if (stored) {
      try {
        setWatchlist(new Set(JSON.parse(stored)));
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    if (watchlist.size === 0) {
      setPools([]);
      return;
    }

    const fetchPrices = async () => {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch('/api/prices', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ addresses: Array.from(watchlist) }),
        });

        const data = await response.json();
        if (data.error) {
          setError(data.message || 'Failed to fetch prices');
          return;
        }

        const poolsData = Object.entries(data.data || {}).map(([address, poolData]: [string, any]) => ({
          id: address,
          address,
          base_token: {
            id: poolData.base_token?.id || address,
            symbol: poolData.base_token?.symbol || 'UNKNOWN',
            name: poolData.base_token?.name || 'Unknown Token',
            image: poolData.base_token?.image,
          },
          price_usd: poolData.price_usd || 0,
          price_change_percentage_24h: poolData.price_change_percentage_24h || 0,
          volume_usd_24h: poolData.volume_usd_24h || 0,
          liquidity_usd: poolData.liquidity_usd || 0,
          fdv_usd: poolData.fdv_usd || 0,
        }));

        setPools(poolsData);
        setLastUpdated(Date.now());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch prices');
      } finally {
        setLoading(false);
      }
    };

    fetchPrices();
    const interval = setInterval(fetchPrices, 60000);
    return () => clearInterval(interval);
  }, [watchlist]);

  const handleStarClick = (address: string) => {
    const newWatchlist = new Set(watchlist);
    newWatchlist.delete(address);
    setWatchlist(newWatchlist);
    localStorage.setItem('tailscope_watchlist', JSON.stringify(Array.from(newWatchlist)));
  };

  const isStarred = (address: string) => watchlist.has(address);

  return (
    <div className="min-h-screen bg-[#0B0F14] text-[#F3F4F6]">
      <Header onRefresh={() => {}} lastUpdated={lastUpdated} />
      <main className="max-w-7xl mx-auto px-6 py-8">
        {watchlist.size === 0 ? (
          <div className="bg-[#111827] border border-[#1F2937] rounded-lg p-12 text-center">
            <h2 className="text-xl font-semibold mb-2">Your Watchlist is Empty</h2>
            <p className="text-[#9CA3AF] mb-6">
              Star any token from the dashboard or token detail page to add it to your watchlist.
            </p>
            <Link
              href="/"
              className="inline-block px-6 py-2 bg-[#10B981] text-[#0B0F14] rounded font-semibold hover:bg-[#059669]"
            >
              Back to Dashboard
            </Link>
          </div>
        ) : (
          <section>
            <div className="mb-6">
              <h1 className="text-3xl font-bold mb-2">Your Watchlist</h1>
              <p className="text-[#9CA3AF]">{watchlist.size} token(s) tracked</p>
            </div>
            {error && (
              <div className="bg-red-900/20 border border-red-800 rounded-lg p-4 mb-6">
                <p className="text-[#D1D5DB]">{error}</p>
              </div>
            )}
            {loading ? (
              <SkeletonTable />
            ) : (
              <TokenTable
                pools={pools}
                columns={['token', 'price', 'change24h', 'volume24h', 'liquidity']}
                onStarClick={handleStarClick}
                isStarred={isStarred}
              />
            )}
          </section>
        )}
      </main>
      <footer className="border-t border-[#1F2937] mt-12 py-6 text-center text-[#9CA3AF] text-sm">
        <p>
          Powered by{' '}
          <a
            href="https://www.coingecko.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#10B981] hover:underline"
          >
            CoinGecko
          </a>
          {' - Built for the Superteam Earn Long Tail Hackathon'}
        </p>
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
