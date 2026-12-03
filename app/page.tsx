'use client';

import { useEffect, useState, Suspense } from 'react';
import { Header } from '@/components/Header';
import { TokenTable } from '@/components/TokenTable';
import { SkeletonTable } from '@/components/Skeleton';
import { getKeyStatus } from '@/lib/coingecko';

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
  created_at?: string;
}

function DashboardContent() {
  const [trendingPools, setTrendingPools] = useState<Pool[]>([]);
  const [newPools, setNewPools] = useState<Pool[]>([]);
  const [gainers, setGainers] = useState<Pool[]>([]);
  const [losers, setLosers] = useState<Pool[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number>(0);
  const [watchlist, setWatchlist] = useState<Set<string>>(new Set());

  // Initialize lastUpdated after mount
  useEffect(() => {
    setLastUpdated(Date.now());
  }, []);

  // Load watchlist from localStorage
  useEffect(() => {
    const stored = localStorage.getItem('tailscope_watchlist');
    if (stored) {
      try {
        setWatchlist(new Set(JSON.parse(stored)));
      } catch (e) {
        console.error('Failed to parse watchlist:', e);
      }
    }
  }, []);

  const fetchData = async () => {
    setLoading(true);
    setError(null);

    try {
      const keyStatus = getKeyStatus();
      if (!keyStatus.present) {
        setError(
          'COINGECKO_API_KEY not configured. Please set the environment variable.'
        );
        return;
      }

      const [trendRes, newRes, gainRes, loseRes] = await Promise.all([
        fetch('/api/trending').then((r) => r.json()),
        fetch('/api/new-pools').then((r) => r.json()),
        fetch('/api/gainers').then((r) => r.json()),
        fetch('/api/losers').then((r) => r.json()),
      ]);

      if (trendRes.error) {
        setError(trendRes.message || trendRes.error);
        return;
      }

      setTrendingPools(trendRes.data?.slice(0, 20) || []);
      setNewPools(newRes.data?.slice(0, 20) || []);
      setGainers(gainRes.data?.slice(0, 10) || []);
      setLosers(loseRes.data?.slice(0, 10) || []);
      setLastUpdated(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 60000);
    return () => clearInterval(interval);
  }, []);

  const handleStarClick = (address: string) => {
    const newWatchlist = new Set(watchlist);
    if (newWatchlist.has(address)) {
      newWatchlist.delete(address);
    } else {
      newWatchlist.add(address);
    }
    setWatchlist(newWatchlist);
    localStorage.setItem('tailscope_watchlist', JSON.stringify(Array.from(newWatchlist)));
  };

  const isStarred = (address: string) => watchlist.has(address);

  if (error) {
    return (
      <div className="min-h-screen bg-[#0B0F14] text-[#F3F4F6]">
        <Header onRefresh={fetchData} lastUpdated={lastUpdated} />
        <div className="max-w-7xl mx-auto px-6 py-12">
          <div className="bg-red-900/20 border border-red-800 rounded-lg p-6">
            <h2 className="font-bold text-lg mb-2">Configuration Error</h2>
            <p className="text-[#D1D5DB]">{error}</p>
            <button
              onClick={fetchData}
              className="mt-4 px-4 py-2 bg-[#10B981] text-[#0B0F14] rounded font-semibold hover:bg-[#059669]"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0F14] text-[#F3F4F6]">
      <Header onRefresh={fetchData} lastUpdated={lastUpdated} />

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
        {/* Trending Pools */}
        <section>
          <h2 className="section-title mb-4">Trending Pools</h2>
          {loading ? (
            <SkeletonTable />
          ) : (
            <TokenTable
              pools={trendingPools}
              columns={['token', 'price', 'change24h', 'volume24h', 'liquidity', 'fdv']}
              onStarClick={handleStarClick}
              isStarred={isStarred}
            />
          )}
        </section>

        {/* Two Column Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* New Pools */}
          <section>
            <h2 className="section-title mb-4">New Pools</h2>
            {loading ? (
              <SkeletonTable />
            ) : (
              <TokenTable
                pools={newPools}
                columns={['token', 'price', 'liquidity', 'fdv', 'age']}
                onStarClick={handleStarClick}
                isStarred={isStarred}
                showAge={true}
              />
            )}
          </section>

          {/* Gainers/Losers Tabs */}
          <section>
            <div className="flex gap-2 mb-4">
              <h2 className="section-title">Top Gainers & Losers</h2>
            </div>
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold text-[#10B981] mb-2">Top Gainers</h3>
                {loading ? (
                  <SkeletonTable />
                ) : (
                  <TokenTable
                    pools={gainers}
                    columns={['token', 'price', 'change24h', 'volume24h']}
                    onStarClick={handleStarClick}
                    isStarred={isStarred}
                  />
                )}
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#EF4444] mb-2">Top Losers</h3>
                {loading ? (
                  <SkeletonTable />
                ) : (
                  <TokenTable
                    pools={losers}
                    columns={['token', 'price', 'change24h', 'volume24h']}
                    onStarClick={handleStarClick}
                    isStarred={isStarred}
                  />
                )}
              </div>
            </div>
          </section>
        </div>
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

export default function Dashboard() {
  return (
    <Suspense fallback={<div className="bg-[#0B0F14]" />}>
      <DashboardContent />
    </Suspense>
  );
}
