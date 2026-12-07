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

function isActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== '/' && pathname.startsWith(href));
}

/**
 * Single-row sticky header: logo left, nav pills in the middle, search +
 * refresh + wallet on the right. On phones it folds into logo/wallet,
 * search, then a horizontally scrollable nav strip.
 */
export function Header({ onRefresh, lastUpdated, watchlistCount = 0 }: HeaderProps) {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const pathname = usePathname();
  const navClass = (href: string) =>
    `whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium transition-colors lg:px-3.5 ${
      isActive(pathname, href)
        ? 'bg-[#10B981]/15 text-[#34D399] ring-1 ring-inset ring-[#10B981]/30'
        : 'text-[#9CA3AF] hover:bg-white/5 hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#0a0e13]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6 lg:h-16 lg:flex-nowrap lg:py-0">
        <Link
          href="/"
          className="group order-1 flex shrink-0 items-center gap-2.5"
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
              className="h-10 w-auto drop-shadow-[0_0_18px_rgba(16,185,129,0.45)]"
            />
          </span>
          <span className="flex flex-col leading-none">
            <span className="bg-gradient-to-r from-[#34D399] via-[#10B981] to-[#06D6A0] bg-clip-text text-[20px] font-extrabold tracking-tight text-transparent">
              WatchThis
            </span>
            <span className="mt-1 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.18em] text-[#9CA3AF]">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
              </span>
              Live Solana Intel
            </span>
          </span>
        </Link>

        <nav
          aria-label="Primary"
          className="order-4 flex w-full items-center gap-1 overflow-x-auto pb-0.5 [mask-image:linear-gradient(to_right,black_88%,transparent)] lg:order-2 lg:w-auto lg:justify-center lg:overflow-visible lg:pb-0 lg:[mask-image:none]"
        >
          <Link href="/screener" className={navClass('/screener')}>
            Screener
          </Link>
          <Link href="/watchlist" className={`${navClass('/watchlist')} relative inline-flex items-center gap-1.5`}>
            <StarIcon filled={watchlistCount > 0} />
            Watchlist
            {watchlistCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#10B981] px-1.5 text-[11px] font-bold text-[#06281c]">
                {watchlistCount}
              </span>
            )}
          </Link>
          <Link href="/portfolio" className={navClass('/portfolio')}>
            Portfolio
          </Link>
          <Link href="/swap" className={`${navClass('/swap')} inline-flex items-center gap-1.5`}>
            <span aria-hidden="true" className="hidden lg:inline">⇄</span>
            Swap
          </Link>
        </nav>

        <div className="order-3 min-w-[200px] w-full lg:w-auto lg:flex-1 lg:max-w-xs">
          <SearchBox />
        </div>

        <div className="order-2 ml-auto flex shrink-0 items-center gap-2 lg:order-4 lg:ml-0">
          {lastUpdated > 0 && (
            <span className="hidden text-xs text-[#6B7280] xl:block">
              <LastUpdated lastUpdated={lastUpdated} />
            </span>
          )}
          <button
            onClick={onRefresh}
            type="button"
            className="btn-ghost group !min-h-10 !w-10 !px-0"
            aria-label="Refresh data"
            title="Refresh data"
          >
            <span className="inline-block transition-transform duration-500 group-hover:rotate-180" aria-hidden="true">↻</span>
          </button>
          <ConnectWalletButton />
        </div>
      </div>
    </header>
  );
}
