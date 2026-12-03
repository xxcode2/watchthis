'use client';

import Link from 'next/link';
import Image from 'next/image';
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
          {/* Logo with eye icon animation */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-14 h-14 bg-gradient-to-br from-[#10B981] to-[#059669] rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-300 shadow-lg shadow-[#10B981]/30 group-hover:shadow-[#10B981]/60 group-hover:shadow-2xl">
              <svg 
                viewBox="0 0 200 120" 
                className="w-10 h-10 group-hover:animate-pulse"
                xmlns="http://www.w3.org/2000/svg"
              >
                <defs>
                  <radialGradient id="eyeGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" style={{stopColor:"#ffffff", stopOpacity: 0.8}} />
                    <stop offset="100%" style={{stopColor:"#ffffff", stopOpacity: 0}} />
                  </radialGradient>
                </defs>
                
                {/* Top eyelid */}
                <path d="M 20 60 Q 60 25 100 20 Q 140 25 180 60" 
                      stroke="#ffffff" strokeWidth="10" fill="none" strokeLinecap="round"/>
                
                {/* Bottom eyelid */}
                <path d="M 20 60 Q 60 95 100 100 Q 140 95 180 60" 
                      stroke="#ffffff" strokeWidth="10" fill="none" strokeLinecap="round"/>
                
                {/* White of eye */}
                <ellipse cx="100" cy="60" rx="45" ry="30" fill="#ffffff" opacity="0.9"/>
                
                {/* Iris */}
                <circle cx="100" cy="60" r="22" fill="#10B981"/>
                
                {/* Pupil */}
                <circle cx="100" cy="60" r="12" fill="#000000"/>
                
                {/* Light reflection */}
                <circle cx="97" cy="56" r="4" fill="#ffffff" opacity="0.8"/>
              </svg>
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
