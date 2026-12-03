'use client';

import Link from 'next/link';
import { SearchBox } from './SearchBox';
import { LastUpdated } from './LastUpdated';

interface HeaderProps {
  onRefresh: () => void;
  lastUpdated: number;
}

export function Header({ onRefresh, lastUpdated }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 bg-[#0B0F14] border-b border-[#1F2937] backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-6 py-4">
        <div className="flex items-center justify-between gap-6 flex-wrap">
          {/* Logo and Solana badge */}
          <Link href="/" className="flex items-center gap-2">
            <div className="w-10 h-10 bg-[#10B981] rounded flex items-center justify-center font-bold text-[#0B0F14]">
              T
            </div>
            <span className="text-xl font-bold text-[#F3F4F6]">TailScope</span>
            <span className="inline-block ml-2 px-2 py-1 bg-[#1F2937] text-xs text-[#10B981] border border-[#10B981] rounded font-semibold">
              Solana
            </span>
          </Link>

          {/* Search box */}
          <div className="flex-1 min-w-sm max-w-md">
            <SearchBox />
          </div>

          {/* Right side controls */}
          <div className="flex items-center gap-4">
            <LastUpdated lastUpdated={lastUpdated} />
            <button
              onClick={onRefresh}
              className="px-4 py-2 rounded border border-[#1F2937] text-[#F3F4F6] hover:bg-[#111827] transition-colors text-sm font-medium"
              aria-label="Refresh data"
            >
              ↻ Refresh
            </button>
            <Link
              href="/watchlist"
              className="px-4 py-2 rounded bg-[#1F2937] text-[#F3F4F6] hover:bg-[#374151] transition-colors text-sm font-medium"
            >
              ⭐ Watchlist
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
