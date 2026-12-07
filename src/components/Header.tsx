'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { formatLargeNumber, formatPercent } from '@/lib/format';
import type { DailyBrief } from '@/lib/types';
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
 * Market strip (scrolls away, not sticky) + sticky 56px nav bar.
 * The strip reads the same /api/brief source as the dashboard, so its
 * numbers always match. On phones the header folds into logo/wallet,
 * search, then a horizontally scrollable nav strip.
 */
export function Header({ onRefresh, lastUpdated, watchlistCount = 0 }: HeaderProps) {
  const pathname = usePathname();
  const [brief, setBrief] = useState<DailyBrief | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadBrief() {
      try {
        const response = await fetch('/api/brief');
        const data: unknown = await response.json();
        if (cancelled) return;
        const next =
          typeof data === 'object' && data !== null && 'data' in data
            ? (data as { data?: DailyBrief }).data
            : undefined;
        if (next) setBrief(next);
      } catch {
        // Keep the previous brief (or "—" when there is none yet).
      }
    }
    void loadBrief();
    const id = window.setInterval(() => void loadBrief(), 60000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  const navClass = (href: string) =>
    `whitespace-nowrap border-b-2 px-1 py-1 text-sm font-medium transition-colors ${
      isActive(pathname, href)
        ? 'border-brand text-text'
        : 'border-transparent text-body hover:text-text'
    }`;

  const topGainer = brief?.topGainer ?? null;
  const topGainerChange = formatPercent(topGainer?.price_change_percentage_24h ?? null);
  const topGainerChangeClass =
    topGainerChange.color === 'green'
      ? 'text-brand'
      : topGainerChange.color === 'red'
        ? 'text-down'
        : 'text-muted';

  return (
    <>
      <div className="border-b border-border bg-ink">
        <div className="mx-auto max-w-7xl overflow-x-auto whitespace-nowrap px-4 py-1.5 text-xs text-muted sm:px-6">
          {brief ? (
            <>
              Trending: {brief.trackedCount} · 24h Volume: {formatLargeNumber(brief.totalVolume24h)} · Top Gainer:{' '}
              {topGainer ? (
                <>
                  {topGainer.base_token.symbol.toUpperCase()}{' '}
                  <span className={topGainerChangeClass}>{topGainerChange.text}</span>
                </>
              ) : (
                '—'
              )}
            </>
          ) : (
            '—'
          )}
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-border bg-ink/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6 lg:h-14 lg:flex-nowrap lg:gap-x-4 lg:py-0">
          <Link href="/" className="order-1 flex shrink-0 items-center gap-2.5" aria-label="WatchThis home">
            <Image
              src="/watchthis.png"
              alt="WatchThis logo"
              width={512}
              height={512}
              priority
              className="h-8 w-8"
            />
            <span className="flex flex-col leading-none">
              <span className="text-base font-bold tracking-tight text-text">WatchThis</span>
              <span className="mt-1 text-[10px] font-medium text-muted">Live Solana Intel</span>
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="order-4 flex w-full items-center gap-4 overflow-x-auto pb-0.5 lg:order-2 lg:w-auto lg:justify-center lg:overflow-visible lg:pb-0"
          >
            <Link href="/screener" className={navClass('/screener')}>
              Screener
            </Link>
            <Link href="/watchlist" className={`${navClass('/watchlist')} relative inline-flex items-center gap-1.5`}>
              <StarIcon filled={watchlistCount > 0} />
              Watchlist
              {watchlistCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-bold text-on-brand">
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

          <div className="order-3 w-full lg:w-[260px] lg:shrink-0">
            <SearchBox />
          </div>

          <div className="order-2 ml-auto flex shrink-0 items-center gap-2 lg:order-4 lg:ml-0">
            {lastUpdated > 0 && (
              <span className="hidden text-xs text-faint xl:block">
                <LastUpdated lastUpdated={lastUpdated} />
              </span>
            )}
            <button
              onClick={onRefresh}
              type="button"
              className="btn-ghost !min-h-10 !w-10 !px-0"
              aria-label="Refresh data"
              title="Refresh data"
            >
              <span aria-hidden="true">↻</span>
            </button>
            <ConnectWalletButton />
          </div>
        </div>
      </header>
    </>
  );
}
