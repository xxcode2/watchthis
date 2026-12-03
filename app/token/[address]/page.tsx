'use client';

import { useEffect, useState, Suspense } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Header } from '@/components/Header';
import { PriceChart } from '@/components/PriceChart';
import { SkeletonChart } from '@/components/Skeleton';
import { formatPrice, formatLargeNumber, formatPercent, getPoolAgeMinutes } from '@/lib/format';

interface PoolDetail {
  id: string;
  address: string;
  base_token: {
    id: string;
    symbol: string;
    name: string;
    image?: string;
    address: string;
  };
  price_usd: number;
  price_change_percentage_24h: number;
  volume_usd_24h: number;
  liquidity_usd: number;
  fdv_usd: number;
  market_cap_usd?: number;
  created_at?: string;
}

function TokenDetailContent() {
  const params = useParams();
  const address = Array.isArray(params.address) ? params.address[0] : (params.address as string);

  const [pool, setPool] = useState<PoolDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number>(0);
  const [isWatchlisted, setIsWatchlisted] = useState(false);

  useEffect(() => {
    setLastUpdated(Date.now());
  }, []);

  useEffect(() => {
    const stored = localStorage.getItem('tailscope_watchlist');
    if (stored && address) {
      try {
        const watchlist = new Set(JSON.parse(stored));
        setIsWatchlisted(watchlist.has(address));
      } catch {
        // ignore
      }
    }
  }, [address]);

  const fetchData = async () => {
    if (!address) return;
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/token/${address}`);
      const data = await response.json();
      if (data.error) {
        setError(data.message || 'Failed to fetch token details');
        return;
      }
      setPool(data.data || null);
      setLastUpdated(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch token details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 60000);
    return () => clearInterval(interval);
  }, [address]);

  const handleStarClick = () => {
    if (!address) return;
    const stored = localStorage.getItem('tailscope_watchlist');
    let watchlist: string[] = [];
    if (stored) {
      try {
        watchlist = JSON.parse(stored);
      } catch {
        // ignore
      }
    }
    if (isWatchlisted) {
      watchlist = watchlist.filter((a) => a !== address);
    } else {
      watchlist.push(address);
    }
    localStorage.setItem('tailscope_watchlist', JSON.stringify(watchlist));
    setIsWatchlisted(!isWatchlisted);
  };

  if (error && !pool) {
    return (
      <div className="min-h-screen bg-[#0B0F14] text-[#F3F4F6]">
        <Header onRefresh={fetchData} lastUpdated={lastUpdated} />
        <div className="max-w-7xl mx-auto px-6 py-12">
          <div className="bg-red-900/20 border border-red-800 rounded-lg p-6">
            <h2 className="font-bold text-lg mb-2">Error</h2>
            <p className="text-[#D1D5DB] mb-4">{error}</p>
            <div className="flex gap-4">
              <button
                onClick={fetchData}
                className="px-4 py-2 bg-[#10B981] text-[#0B0F14] rounded font-semibold hover:bg-[#059669]"
              >
                Retry
              </button>
              <Link href="/" className="px-4 py-2 border border-[#1F2937] text-[#F3F4F6] rounded">
                Back to Dashboard
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loading || !pool) {
    return (
      <div className="min-h-screen bg-[#0B0F14] text-[#F3F4F6]">
        <Header onRefresh={fetchData} lastUpdated={lastUpdated} />
        <div className="max-w-7xl mx-auto px-6 py-12">
          <SkeletonChart />
        </div>
      </div>
    );
  }

  const { text: changeText, color: changeColor } = formatPercent(pool.price_change_percentage_24h);
  const ageMinutes = getPoolAgeMinutes(pool.created_at);

  return (
    <div className="min-h-screen bg-[#0B0F14] text-[#F3F4F6]">
      <Header onRefresh={fetchData} lastUpdated={lastUpdated} />
      <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
        <div className="flex items-start gap-6">
          <div className="flex-1">
            <div className="flex items-center gap-4 mb-4">
              {pool.base_token.image && (
                <img
                  src={pool.base_token.image}
                  alt={pool.base_token.name}
                  className="w-12 h-12 rounded-full"
                />
              )}
              <div>
                <h1 className="text-3xl font-bold">{pool.base_token.name}</h1>
                <p className="text-[#9CA3AF]">{pool.base_token.symbol?.toUpperCase()}</p>
              </div>
            </div>
            <div className="flex items-baseline gap-4 mt-4">
              <span className="text-4xl font-bold">{formatPrice(pool.price_usd)}</span>
              <span
                className={`text-xl font-semibold ${
                  changeColor === 'green' ? 'text-[#10B981]' : changeColor === 'red' ? 'text-[#EF4444]' : 'text-[#9CA3AF]'
                }`}
              >
                {changeText}
              </span>
            </div>
          </div>
          <button onClick={handleStarClick} className="text-4xl hover:scale-110 transition-transform">
            {isWatchlisted ? '⭐' : '☆'}
          </button>
        </div>
        <section>
          <h2 className="section-title mb-4">Price Chart</h2>
          <PriceChart poolAddress={pool.address} />
        </section>
        <section>
          <h2 className="section-title mb-4">Statistics</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="stat-card">
              <p className="text-[#9CA3AF] text-sm">Liquidity</p>
              <p className="text-2xl font-bold mt-2">{formatLargeNumber(pool.liquidity_usd)}</p>
            </div>
            <div className="stat-card">
              <p className="text-[#9CA3AF] text-sm">FDV</p>
              <p className="text-2xl font-bold mt-2">{formatLargeNumber(pool.fdv_usd)}</p>
            </div>
            <div className="stat-card">
              <p className="text-[#9CA3AF] text-sm">Market Cap</p>
              <p className="text-2xl font-bold mt-2">{formatLargeNumber(pool.market_cap_usd || pool.fdv_usd)}</p>
            </div>
            <div className="stat-card">
              <p className="text-[#9CA3AF] text-sm">24h Volume</p>
              <p className="text-2xl font-bold mt-2">{formatLargeNumber(pool.volume_usd_24h)}</p>
            </div>
            <div className="stat-card">
              <p className="text-[#9CA3AF] text-sm">Pool Age</p>
              <p className="text-2xl font-bold mt-2">{ageMinutes ? `${ageMinutes} minutes ago` : 'N/A'}</p>
            </div>
            <div className="stat-card">
              <p className="text-[#9CA3AF] text-sm">Pool Address</p>
              <p className="text-xs font-mono mt-2 text-[#10B981] break-all">{pool.address}</p>
            </div>
          </div>
        </section>
        <div>
          <Link href="/" className="inline-block px-4 py-2 border border-[#1F2937] text-[#F3F4F6] rounded hover:bg-[#111827] transition-colors">
            ← Back to Dashboard
          </Link>
        </div>
      </main>
      <footer className="border-t border-[#1F2937] mt-12 py-6 text-center text-[#9CA3AF] text-sm">
        <p>
          Powered by{' '}
          <a href="https://www.coingecko.com/" target="_blank" rel="noopener noreferrer" className="text-[#10B981] hover:underline">
            CoinGecko
          </a>
          {' - Built for the Superteam Earn Long Tail Hackathon'}
        </p>
      </footer>
    </div>
  );
}

export default function TokenDetail() {
  return (
    <Suspense fallback={<div className="bg-[#0B0F14]" />}>
      <TokenDetailContent />
    </Suspense>
  );
}
