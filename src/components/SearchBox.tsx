'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { NormalizedPool } from '@/lib/types';

export function SearchBox() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<NormalizedPool[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const requestId = useRef(0);

  const searchPools = useCallback(async (q: string) => {
    if (!q.trim()) {
      setResults([]);
      return;
    }
    const id = ++requestId.current;
    setIsLoading(true);
    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      const data: unknown = await response.json();
      // Ignore stale responses from an earlier keystroke.
      if (requestId.current !== id) return;
      const list =
        typeof data === 'object' && data !== null && Array.isArray((data as { data?: unknown }).data)
          ? ((data as { data: NormalizedPool[] }).data)
          : [];
      setResults(list);
      setIsOpen(true);
    } catch {
      if (requestId.current === id) setResults([]);
    } finally {
      if (requestId.current === id) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void searchPools(query), 300);
    return () => clearTimeout(timer);
  }, [query, searchPools]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="M21 21l-4.3-4.3" />
      </svg>
      <input
        type="text"
        role="searchbox"
        aria-label="Search token or address"
        placeholder="Search token or address..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => query && setIsOpen(true)}
        className="w-full rounded-xl border border-white/10 bg-[#111827]/80 py-2.5 pl-10 pr-4 text-sm text-[#F3F4F6] placeholder-[#9CA3AF] outline-none transition-all focus:border-[#10B981]/60 focus:ring-2 focus:ring-[#10B981]/20"
      />
      {isOpen && query.trim() && (
        <div className="animate-fade-up absolute left-0 right-0 top-full z-50 mt-2 max-h-96 overflow-y-auto rounded-2xl border border-white/[0.08] bg-[#111827] shadow-2xl shadow-black/60">
          {isLoading ? (
            <div className="p-4 text-center text-sm text-[#9CA3AF]">Searching...</div>
          ) : results.length === 0 ? (
            <div className="p-4 text-center text-sm text-[#9CA3AF]">No results found</div>
          ) : (
            <ul className="divide-y divide-white/5">
              {results.slice(0, 10).map((pool) => (
                <li key={pool.id}>
                  <Link
                    href={`/token/${pool.address}`}
                    onClick={() => {
                      setQuery('');
                      setIsOpen(false);
                      setResults([]);
                    }}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[#10B981]/10"
                  >
                    {pool.base_token.image ? (
                      <Image src={pool.base_token.image} alt="" width={28} height={28} unoptimized className="h-7 w-7 rounded-full bg-[#1F2937] object-cover" />
                    ) : (
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#10B981]/20 text-xs font-bold text-[#34D399]">
                        {(pool.base_token.symbol?.[0] ?? '?').toUpperCase()}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-[#F3F4F6]">{pool.base_token.name}</span>
                      <span className="block text-xs text-[#9CA3AF]">
                        {pool.base_token.symbol.toUpperCase()} · {pool.name}
                      </span>
                    </span>
                    <span className="ml-auto shrink-0 font-mono text-sm text-[#D1D5DB]">
                      ${pool.price_usd < 0.01 ? pool.price_usd.toFixed(6) : pool.price_usd.toFixed(4)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
