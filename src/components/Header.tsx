'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { SearchBox } from './SearchBox';
import { LastUpdated } from './LastUpdated';

const ConnectWalletButton = dynamic(
  () => import('./ConnectWalletButton').then((m) => m.ConnectWalletButton),
  { ssr: false },
);

interface HeaderProps {
  onRefresh: () => void;
  lastUpdated: number;
  watchlistCount?: number;
}

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path strokeLinejoin="round" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9 2.9-6z" />
    </svg>
  );
}

/**
 * Header with the real WatchThis logo (public/watch.png, the eye + arrow
 * artwork Axell sent) and a subtle 3D tilt on the logo on mouse move.
 */
export function Header({ onRefresh, lastUpdated, watchlistCount = 0 }: HeaderProps) {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const pathname = usePathname();
  const navClass = (href: string) =>
    `btn-ghost ${pathname === href || (href !== '/' && pathname.startsWith(href)) ? 'border-[#10B981]/60 bg-[#10B981]/10 text-white' : ''}`;
  const navClassPrimary = (href: string) =>
    `btn-primary relative ${pathname === href || pathname.startsWith(href) ? 'ring-2 ring-[#34D399]/60' : ''}`;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B0F14]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="group flex items-center gap-3"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const px = (e.clientX - rect.left) / rect.width - 0.5;
            const py = (e.clientY - rect.top) / rect.height - 0.5;
            setTilt({ x: -py * 10, y: px * 14 });
          }}
          onMouseLeave={() => setTilt({ x: 0, y: 0 })}
          aria-label="WatchThis home"
        >
          <span
            className="logo-3d block transition-transform duration-200 ease-out will-change-transform"
            style={{ transform: `perspective(600px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}
          >
            <Image
              src="/watch.png"
              alt="WatchThis — eye and rising arrow logo"
              width={176}
              height={88}
              priority
              className="h-11 w-auto drop-shadow-[0_0_18px_rgba(16,185,129,0.45)]"
            />
          </span>
          <span className="flex flex-col leading-none">
            <span className="bg-gradient-to-r from-[#34D399] via-[#10B981] to-[#06D6A0] bg-clip-text text-[22px] font-extrabold tracking-tight text-transparent">
              WatchThis
            </span>
            <span className="mt-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-[#9CA3AF]">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
              </span>
              Live Solana Intel
            </span>
          </span>
        </Link>

        <div className="min-w-[220px] flex-1 sm:max-w-md">
          <SearchBox />
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {lastUpdated > 0 && (
            <span className="hidden md:block">
              <LastUpdated lastUpdated={lastUpdated} />
            </span>
          )}
          <button
            onClick={onRefresh}
            type="button"
            className="btn-ghost group"
            aria-label="Refresh data"
          >
            <span className="inline-block transition-transform duration-500 group-hover:rotate-180" aria-hidden="true">↻</span>
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <Link href="/screener" className={navClass('/screener')}>
            Screener
          </Link>
          <Link href="/watchlist" className={navClassPrimary('/watchlist')}>
            <StarIcon filled={watchlistCount > 0} />
            Watchlist
            {watchlistCount > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#EF4444] px-1 text-[11px] font-bold text-white">
                {watchlistCount}
              </span>
            )}
          </Link>
          <Link href="/portfolio" className={navClass('/portfolio')}>
            Portfolio
          </Link>
          <Link href="/swap" className={navClass('/swap')} aria-label="Swap tokens">
            <span aria-hidden="true">⇄</span>
            Swap
          </Link>
          <ConnectWalletButton />
        </div>
      </div>
    </header>
  );
}
