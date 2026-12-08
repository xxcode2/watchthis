'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { SwapAvatar } from '@/components/SwapAvatar';
import { SwapPanel } from '@/components/SwapPanel';
import { formatPriceFull } from '@/components/display-format';
import { formatLargeNumber, formatPercent } from '@/lib/format';
import type { NormalizedPool, WatchlistEntry } from '@/lib/types';
import { loadWatchlist } from '@/lib/watchlist';

type ApiResult = { data?: NormalizedPool[] | NormalizedPool; error?: string; message?: string };

function asPoolList(data: NormalizedPool[] | NormalizedPool | undefined): NormalizedPool[] {
  return Array.isArray(data) ? data : [];
}

/** One trending row in the token picker: avatar, symbol, price, 24h change. */
function TrendingRow({
  pool,
  selected,
  onPick,
}: {
  pool: NormalizedPool;
  selected: boolean;
  onPick: (p: NormalizedPool) => void;
}) {
  const { text: changeText, color: changeColor } = formatPercent(pool.price_change_percentage_24h);
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(pool)}
        aria-pressed={selected}
        className={`flex min-h-12 w-full items-center gap-3 px-3.5 text-left transition-colors ${
          selected ? 'bg-solana/10' : 'hover:bg-overlay'
        }`}
      >
        <SwapAvatar pool={pool} size={28} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-text">
            {pool.base_token.symbol.toUpperCase()}
          </span>
          <span className="block truncate text-xs text-muted">
            {pool.base_token.name} · {pool.name}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-mono text-sm text-body">{formatPriceFull(pool.price_usd)}</span>
          <span
            className={`block font-mono text-xs font-semibold ${
              changeColor === 'green' ? 'text-brand' : changeColor === 'red' ? 'text-down' : 'text-muted'
            }`}
          >
            {changeText}
          </span>
        </span>
      </button>
    </li>
  );
}

/**
 * Standalone swap page. The token picker (search / trending / paste a
 * mint) resolves to a NormalizedPool, then the exact same SwapPanel
 * used on the token detail page does the trade — quote, build and send
 * all stay server-side, the wallet only signs. No swap logic is
 * duplicated here.
 */
export default function SwapPage() {
  const [pool, setPool] = useState<NormalizedPool | null>(null);
  const [trending, setTrending] = useState<NormalizedPool[]>([]);
  const [trendingError, setTrendingError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<NormalizedPool[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mintInput, setMintInput] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState(0);
  const [watchlist] = useState<WatchlistEntry[]>(() => loadWatchlist());
  const requestId = useRef(0);
  const searchRef = useRef<HTMLDivElement>(null);

  const fetchTrending = useCallback(async () => {
    try {
      const res = await fetch('/api/trending');
      const json = (await res.json()) as ApiResult;
      if (json.error || !json.data) throw new Error(json.message || json.error || 'No data');
      const list = asPoolList(json.data);
      setTrending(list);
      setTrendingError(null);
      setLastUpdated(Date.now());
      // Pre-select the top trending pool so the trade panel is usable
      // immediately; the user can still pick any other token below.
      setPool((prev) => prev ?? list[0] ?? null);
    } catch (err) {
      setTrending([]);
      setTrendingError(err instanceof Error ? err.message : 'Failed to load trending pools');
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data-load fetch: setState here drives the trending/pool state for the awaited response, same pattern as the dashboard and screener pages.
    void fetchTrending();
  }, [fetchTrending]);

  // Close the search dropdown on outside click / Escape.
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setSearchOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setSearchOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const searchPools = useCallback(async (q: string) => {
    if (!q.trim()) {
      setResults([]);
      return;
    }
    const id = ++requestId.current;
    setSearching(true);
    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      const data = (await response.json()) as ApiResult;
      if (requestId.current !== id) return;
      setResults(asPoolList(data.data));
      setSearchOpen(true);
    } catch {
      if (requestId.current === id) setResults([]);
    } finally {
      if (requestId.current === id) setSearching(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void searchPools(query), 300);
    return () => clearTimeout(timer);
  }, [query, searchPools]);

  const resolveMint = useCallback(async () => {
    const address = mintInput.trim();
    if (!address) return;
    setResolving(true);
    setResolveError(null);
    try {
      const res = await fetch(`/api/token/${encodeURIComponent(address)}`);
      const json = (await res.json()) as ApiResult;
      if (!res.ok || json.error || !json.data || Array.isArray(json.data)) {
        throw new Error(json.message || json.error || 'Token not found.');
      }
      setPool(json.data);
      setMintInput('');
      setLastUpdated(Date.now());
    } catch (err) {
      setResolveError(err instanceof Error ? err.message : 'Token not found.');
    } finally {
      setResolving(false);
    }
  }, [mintInput]);

  const pickPool = useCallback((p: NormalizedPool) => {
    setPool(p);
    setQuery('');
    setResults([]);
    setSearchOpen(false);
    setResolveError(null);
    setLastUpdated(Date.now());
  }, []);

  const token = pool?.base_token;
  const { text: changeText, color: changeColor } = formatPercent(pool?.price_change_percentage_24h);

  return (
    <div className="min-h-screen">
      <Header
        onRefresh={() => void fetchTrending()}
        lastUpdated={lastUpdated}
        watchlistCount={watchlist.length}
      />
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6 sm:space-y-6 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-6 lg:space-y-0">
        <div className="min-w-0 space-y-4 sm:space-y-6">
        <section aria-label="Swap" className="glass-card p-6">
          <p className="section-title">Swap</p>
          <h1 className="mt-1 font-display text-xl font-semibold sm:text-2xl">Trade any Solana token</h1>
          <p className="mt-1 text-sm text-muted">
            Pick a token below, enter an amount of SOL, and swap via Jupiter. Your wallet signs — WatchThis
            never holds your funds.
          </p>

          {/* Token picker: search, trending quick-picks, or paste a mint. */}
          <div className="mt-5">
            <label htmlFor="swap-search" className="mb-1 block text-xs font-medium uppercase tracking-wider text-muted">
              Search token
            </label>
            <div className="relative" ref={searchRef}>
              <input
                id="swap-search"
                type="text"
                role="searchbox"
                aria-label="Search token or address"
                placeholder="Search token name, symbol, or address…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => query && setSearchOpen(true)}
                className="w-full rounded-lg border border-border bg-overlay px-4 py-3 text-base text-text placeholder-muted outline-none transition-colors focus:border-solana/60 sm:text-sm"
              />
              {searchOpen && query.trim() && (
                <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-80 overflow-y-auto rounded-xl border border-border bg-surface-2">
                  {searching ? (
                    <div className="p-4 text-center text-sm text-muted">Searching…</div>
                  ) : results.length === 0 ? (
                    <div className="p-4 text-center text-sm text-muted">No results found</div>
                  ) : (
                    <ul className="divide-y divide-border">
                      {results.slice(0, 8).map((p) => (
                        <li key={p.id}>
                          <button
                            type="button"
                            onClick={() => pickPool(p)}
                            className="flex min-h-12 w-full items-center gap-3 px-4 text-left transition-colors hover:bg-overlay"
                          >
                            <SwapAvatar pool={p} size={28} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-semibold text-text">{p.base_token.name}</span>
                              <span className="block text-xs text-muted">{p.base_token.symbol.toUpperCase()} · {p.name}</span>
                            </span>
                            <span className="shrink-0 font-mono text-sm text-body">{formatPriceFull(p.price_usd)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="mt-4">
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted">Trending now</p>
            {trendingError ? (
              <p className="text-sm text-muted">Trending pools are unavailable right now — search or paste a mint address instead.</p>
            ) : trending.length === 0 ? (
              <div className="space-y-2" aria-hidden="true">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-12 animate-shimmer rounded-lg bg-overlay" />
                ))}
              </div>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-ink-2">
                {trending.slice(0, 8).map((p) => (
                  <TrendingRow
                    key={p.id}
                    pool={p}
                    selected={pool?.address === p.address}
                    onPick={pickPool}
                  />
                ))}
              </ul>
            )}
          </div>

          <div className="mt-4">
            <label htmlFor="swap-mint" className="mb-1 block text-xs font-medium uppercase tracking-wider text-muted">
              Or paste a token mint address
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="swap-mint"
                type="text"
                inputMode="text"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="e.g. So11111111111111111111111111111111111111112"
                value={mintInput}
                onChange={(e) => setMintInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void resolveMint();
                }}
                className="min-w-0 flex-1 rounded-lg border border-border bg-overlay px-4 py-3 font-mono text-sm text-text placeholder-muted outline-none transition-colors focus:border-solana/60"
              />
              <button
                type="button"
                onClick={() => void resolveMint()}
                disabled={resolving || !mintInput.trim()}
                className="btn-primary min-h-11 justify-center disabled:cursor-not-allowed disabled:opacity-40"
              >
                {resolving ? 'Loading…' : 'Load token'}
              </button>
            </div>
            {resolveError && (
              <p className="mt-2 text-sm text-down" role="alert">{resolveError}</p>
            )}
          </div>
        </section>

        {pool && token ? (
          <div aria-label="Selected token">
            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
              <SwapAvatar pool={pool} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-bold text-text">{token.name}</p>
                <p className="text-sm text-muted">
                  {token.symbol.toUpperCase()} · {formatPriceFull(pool.price_usd)}
                  <span className={`ml-2 font-mono font-semibold ${changeColor === 'green' ? 'text-brand' : changeColor === 'red' ? 'text-down' : 'text-muted'}`}>
                    {changeText}
                  </span>
                </p>
              </div>
              <Link href={`/token/${pool.address}`} className="btn-ghost min-h-11">
                Token page →
              </Link>
            </div>
            <p className="mt-2 text-xs text-muted">
              24h volume {formatLargeNumber(pool.volume_usd_24h)} · Liquidity {formatLargeNumber(pool.liquidity_usd)}
              {pool.dex ? ` · ${pool.dex}` : ''}
            </p>
          </div>
        ) : null}
        </div>
        <div className="min-w-0 lg:sticky lg:top-20">
          {pool ? (
            <SwapPanel pool={pool} />
          ) : (
            <div className="rounded-xl border border-border bg-surface-2 p-6 text-center" aria-label="No token selected">
              <p className="font-semibold">No token selected yet</p>
              <p className="mt-1 text-sm text-muted">Pick a trending token above, search for one, or paste its mint address.</p>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
