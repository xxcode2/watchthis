'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { NormalizedPool } from '@/lib/types';
import { formatPriceFull } from './display-format';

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
      <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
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
        className="h-9 w-full rounded-full border border-border bg-overlay py-2 pl-10 pr-4 text-sm text-text placeholder-muted outline-none transition-colors focus:border-brand/60 focus:ring-2 focus:ring-brand/20"
      />
      {isOpen && query.trim() && (
        <div className="animate-fade-up absolute left-0 right-0 top-full z-50 mt-2 max-h-96 overflow-y-auto rounded-xl border border-border bg-surface-2 shadow-2xl shadow-black/60">
          {isLoading ? (
            <div className="p-4 text-center text-sm text-muted">Searching...</div>
          ) : results.length === 0 ? (
            <div className="p-4 text-center text-sm text-muted">No results found</div>
          ) : (
            <ul className="divide-y divide-border">
              {results.slice(0, 10).map((pool) => (
                <li key={pool.id}>
                  <Link
                    href={`/token/${pool.address}`}
                    onClick={() => {
                      setQuery('');
                      setIsOpen(false);
                      setResults([]);
                    }}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-overlay"
                  >
                    {pool.base_token.image ? (
                      <Image src={pool.base_token.image} alt="" width={28} height={28} unoptimized className="h-7 w-7 rounded-full bg-surface-2 object-cover" />
                    ) : (
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-overlay-strong text-xs font-bold text-body">
                        {(pool.base_token.symbol?.[0] ?? '?').toUpperCase()}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-text">{pool.base_token.name}</span>
                      <span className="block text-xs text-muted">
                        {pool.base_token.symbol.toUpperCase()} · {pool.name}
                      </span>
                    </span>
                    <span className="ml-auto shrink-0 font-mono text-sm text-body">
                      {formatPriceFull(pool.price_usd)}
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
