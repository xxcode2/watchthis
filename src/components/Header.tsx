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
    <header className="sticky top-0 z-40 backdrop-blur-xl bg-[#0B0F14]/80 border-b border-[#10B981]/20">
      <div className="max-w-7xl mx-auto px-6 py-4">
        <div className="flex items-center justify-between gap-6 flex-wrap">
          {/* Logo with eye icon */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-14 h-14 bg-gradient-to-br from-[#10B981] to-[#059669] rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-300 shadow-lg shadow-[#10B981]/30 group-hover:shadow-[#10B981]/60 group-hover:shadow-2xl overflow-hidden">
              <img 
                src="/watchthis.png"
                alt="WatchThis"
                className="w-10 h-10 group-hover:animate-pulse"
              />
            </div>
            <div className="flex flex-col">
              <span className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#10B981] to-[#06D6A0] group-hover:scale-110 transition-transform duration-300 origin-left">
                WatchThis
              </span>
              <span className="text-xs text-[#9CA3AF]">Live Solana Intel</span>
            </div>
          </Link>

          {/* Search box */}
          <div className="flex-1 min-w-sm max-w-md fade-in">
            <SearchBox />
          </div>

          {/* Right side controls */}
          <div className="flex items-center gap-4 fade-in">
            <LastUpdated lastUpdated={lastUpdated} />
            <button
              onClick={onRefresh}
              className="px-4 py-2 rounded-lg border border-[#1F2937] text-[#F3F4F6] hover:border-[#10B981] transition-all duration-300 text-sm font-medium group hover:shadow-lg hover:shadow-[#10B981]/20"
              aria-label="Refresh data"
            >
              <span className="group-hover:rotate-180 inline-block transition-transform duration-500">↻</span> Refresh
            </button>
            <Link
              href="/watchlist"
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#10B981]/20 to-[#059669]/20 text-[#10B981] hover:from-[#10B981]/30 hover:to-[#059669]/30 transition-all duration-300 text-sm font-medium border border-[#10B981]/30 hover:shadow-lg hover:shadow-[#10B981]/20"
            >
              ⭐ Watchlist
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
