'use client';

import Image from 'next/image';
import { useState } from 'react';
import { formatLargeNumber } from '@/lib/format';

interface HeroProps {
  trendingCount: number;
  totalVolume24h: number;
  topGainerSymbol?: string;
  topGainerChange?: number | null;
}

/** Hero with a 3D-tilting WatchThis logo (mouse parallax + float). */
export function Hero({ trendingCount, totalVolume24h, topGainerSymbol, topGainerChange }: HeroProps) {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  return (
    <section
      className="hero-3d relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#0F1F1A] via-[#0F1419] to-[#0B0F14] px-6 py-8 sm:px-10"
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;
        setTilt({ x: -py * 6, y: px * 8 });
      }}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
    >
      <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[#10B981]/20 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-24 -left-10 h-64 w-64 rounded-full bg-[#06D6A0]/10 blur-3xl" aria-hidden="true" />
      <div className="relative flex flex-wrap items-center justify-between gap-8">
        <div className="max-w-xl">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#34D399]">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
            </span>
            Live · Solana long tail
          </p>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            See every move{' '}
            <span className="bg-gradient-to-r from-[#34D399] to-[#06D6A0] bg-clip-text text-transparent">before the crowd.</span>
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#9CA3AF] sm:text-base">
            Trending pools, fresh launches, and the fastest movers on Solana — refreshed every 60 seconds from CoinGecko.
          </p>
          <dl className="mt-6 flex flex-wrap gap-6">
            <div>
              <dt className="text-xs uppercase tracking-wider text-[#9CA3AF]">Trending pools</dt>
              <dd className="mt-1 font-mono text-2xl font-bold text-[#F3F4F6]">{trendingCount || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-[#9CA3AF]">24h volume tracked</dt>
              <dd className="mt-1 font-mono text-2xl font-bold text-[#F3F4F6]">{totalVolume24h ? formatLargeNumber(totalVolume24h) : '—'}</dd>
            </div>
            {topGainerSymbol && (
              <div>
                <dt className="text-xs uppercase tracking-wider text-[#9CA3AF]">Top gainer</dt>
                <dd className="mt-1 font-mono text-2xl font-bold text-[#10B981]">
                  {topGainerSymbol} {topGainerChange !== null && topGainerChange !== undefined ? `+${topGainerChange.toFixed(1)}%` : ''}
                </dd>
              </div>
            )}
          </dl>
        </div>
        <div
          className="logo-3d mx-auto transition-transform duration-300 ease-out will-change-transform sm:mx-0"
          style={{ transform: `perspective(900px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}
        >
          <div className="animate-float">
            <Image
              src="/watch.png"
              alt="WatchThis logo — an eye with a rising arrow"
              width={440}
              height={220}
              priority
              className="h-auto w-72 drop-shadow-[0_0_45px_rgba(16,185,129,0.45)] sm:w-96"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
