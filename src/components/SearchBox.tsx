'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import Link from 'next/link';

interface SearchResult {
  id: string;
  name: string;
  symbol: string;
  address?: string;
  image?: string;
}

export function SearchBox() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const searchPools = useCallback(async (q: string) => {
    if (!q.trim()) {
      setResults([]);
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      const data = await response.json();
      setResults(data.data || []);
      setIsOpen(true);
    } catch (error) {
      console.error('Search error:', error);
      setResults([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => searchPools(query), 300);
    return () => clearTimeout(timer);
  }, [query, searchPools]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <input
        type="text"
        placeholder="Search token or address..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => query && setIsOpen(true)}
        className="w-full px-4 py-2 rounded bg-[#111827] border border-[#1F2937] text-[#F3F4F6] placeholder-[#9CA3AF] focus:outline-none focus:border-[#10B981]"
      />

      {isOpen && query.trim() && (
        <div className="absolute top-full mt-2 left-0 right-0 bg-[#111827] border border-[#1F2937] rounded shadow-lg max-h-96 overflow-y-auto z-50">
          {isLoading ? (
            <div className="p-4 text-center text-[#9CA3AF]">Searching...</div>
          ) : results.length === 0 ? (
            <div className="p-4 text-center text-[#9CA3AF]">No results found</div>
          ) : (
            <ul className="divide-y divide-[#1F2937]">
              {results.slice(0, 10).map((result) => (
                <li key={result.id}>
                  <Link
                    href={`/token/${result.address || result.id}`}
                    onClick={() => {
                      setQuery('');
                      setIsOpen(false);
                      setResults([]);
                    }}
                    className="block px-4 py-3 hover:bg-[#0F1419] transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      {result.image && (
                        <img
                          src={result.image}
                          alt={result.name}
                          className="w-6 h-6 rounded-full"
                        />
                      )}
                      <div>
                        <div className="font-semibold text-[#F3F4F6]">{result.name}</div>
                        <div className="text-xs text-[#9CA3AF]">{result.symbol?.toUpperCase()}</div>
                      </div>
                    </div>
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
