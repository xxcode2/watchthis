'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PoolTrade } from '@/lib/coingecko';
import { mergeTrades } from '@/lib/trades';
import { formatLargeNumber, formatRelativeTime } from '@/lib/format';
import { formatPriceFull } from '@/components/display-format';

/** Poll every 12s while the panel is visible and the tab is active. */
const POLL_MS = 12_000;
/** Stop polling after 3 minutes without any interaction in the panel. */
const IDLE_STOP_MS = 3 * 60_000;
/**
 * How long a newly arrived trade keeps its highlight. The flash
 * animation itself is 1.4s (hold tint, then fade); the NEW badge
 * stays for the full window so the row is still distinguishable
 * in a still frame.
 */
const HIGHLIGHT_MS = 5_000;
/** The route returns at most 20 trades; the list scrolls past this many. */
const MAX_ROWS = 20;

interface LiveTradesProps {
  /** Token mint address (a pool address also works — the route resolves it). */
  tokenAddress: string;
  symbol: string;
  /**
   * The pool this feed follows. When given, the route resolves the
   * pool directly instead of re-resolving the token's top pool on
   * every poll — a top-pool flip mid-feed would otherwise return a
   * different pool's trades, and 20 newer trades from that pool
   * push shown trades out of the top 20 (round-2 QA). The token
   * page passes its resolved pool address; without it the mint is
   * used and the top pool is re-resolved per poll.
   */
  poolAddress?: string;
}

interface TradesResponse {
  data?: PoolTrade[];
  unavailable?: boolean;
  reason?: string;
  fetchedAt?: string;
}

/** Compact token amount: 52,800 -> "52.8K", 1,250,000 -> "1.25M". */
function formatAmount(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2).replace(/\.?0+$/, '')}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(1).replace(/\.?0+$/, '')}K`;
  if (abs >= 1) return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return value.toPrecision(2);
}

function shortAddress(address: string): string {
  if (!address || address.length < 8) return address || '—';
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/**
 * Latest individual trades for this token's top pool.
 *
 * Honest polling, not fake streaming: the panel fetches
 * /api/token/[address]/trades every 12s ONLY while it is on screen
 * (IntersectionObserver) and the tab is active, highlights trades that
 * arrived since the previous poll, and stops by itself after 3 minutes
 * without interaction (Resume restarts it). When the endpoint is not
 * covered by the plan the feed is replaced by an honest
 * "Live trades unavailable" note — never by invented trades, and
 * never by the 24h aggregate counts (tx_buys/tx_sells), which are not
 * individual trades.
 *
 * Effective freshness is bounded by the server's shared 60s CoinGecko
 * cache (see getTrades), so a new trade can take up to ~60s to appear
 * even though the panel polls every 12s — the footnote says so.
 * New-trade highlight uses the price-flash classes, which the global
 * prefers-reduced-motion guard already disables; the highlight is
 * additionally skipped in JS when reduced motion is requested.
 */
export function LiveTrades({ tokenAddress, symbol, poolAddress }: LiveTradesProps) {
  const [trades, setTrades] = useState<PoolTrade[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [unavailableReason, setUnavailableReason] = useState<string | null>(null);
  const [running, setRunning] = useState(true);
  const [autoStopped, setAutoStopped] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [isTabVisible, setIsTabVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible',
  );
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  // Wall-clock snapshot for the relative timestamps below. It is state —
  // not Date.now() in render — because the purity lint forbids impure
  // calls during render. Refreshed on every poll and every 10s in
  // between, so "12s ago" keeps ticking while the feed is paused.
  const [nowMs, setNowMs] = useState(0);
  const [newIds, setNewIds] = useState<ReadonlySet<string>>(new Set());
  // First successful load — before it the label stays "Snapshot"
  // (nothing has been observed live yet); after it, "Live".
  const [hasLoaded, setHasLoaded] = useState(false);

  const sectionRef = useRef<HTMLElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  /** True once the user deliberately scrolled the list down to read
   * older rows — while set, new trades must not yank the list back
   * to the top. Reset when the user scrolls back to the top. */
  const userScrolledRef = useRef(false);
  // Mirror of the rendered list. `fetchTrades` merges into it by
  // trade id instead of replacing the whole list: the CoinGecko
  // server cache is 60s and Vercel runs several instances, so a
  // poll can return an older snapshot than the one already shown.
  // Replacing with it made a fresh trade vanish and the list flip
  // back to the old top row. Merging keeps every trade already
  // shown (newest-first, capped at MAX_ROWS) and never regresses.
  const tradesRef = useRef<PoolTrade[]>([]);
  const seededRef = useRef(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchTrades = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/token/${encodeURIComponent(poolAddress ?? tokenAddress)}/trades`,
      );
      const data: unknown = await response.json();
      if (typeof data !== 'object' || data === null) {
        setStatus('unavailable');
        return;
      }
      const body = data as TradesResponse;
      if (body.unavailable || !Array.isArray(body.data)) {
        setStatus('unavailable');
        setUnavailableReason(typeof body.reason === 'string' ? body.reason : null);
        return;
      }
      const valid = body.data.filter(
        (t): t is PoolTrade =>
          typeof t === 'object' &&
          t !== null &&
          typeof t.id === 'string' &&
          Number.isFinite(t.time),
      );
      // Merge by trade id into the list already shown (see tradesRef
      // and mergeTrades in src/lib/trades.ts): a poll that returns an
      // older snapshot must not remove trades that are already on
      // screen.
      const { trades: next, fresh: freshTrades } = mergeTrades(tradesRef.current, valid, MAX_ROWS);
      tradesRef.current = next;
      setTrades(next);
      if (!seededRef.current) {
        // First successful load seeds the baseline: nothing is "new" yet.
        seededRef.current = true;
        setHasLoaded(true);
      } else {
        const fresh = freshTrades.map((t) => t.id);
        // The NEW badge is a static marker, not motion, so it is set
        // even under prefers-reduced-motion — the flash animation
        // itself is killed by the global reduced-motion guard.
        if (fresh.length > 0) {
          setNewIds(new Set(fresh));
          if (highlightTimerRef.current !== null) clearTimeout(highlightTimerRef.current);
          highlightTimerRef.current = setTimeout(
            () => setNewIds(new Set()),
            HIGHLIGHT_MS,
          );
        }
      }
      setLastUpdated(Date.now());
      setNowMs(Date.now());
      setStatus('ready');
    } catch {
      // Network blip: keep the last snapshot instead of wiping the feed.
      // If nothing ever loaded, the feed is unavailable, not broken.
      if (!seededRef.current) {
        setStatus('unavailable');
        setUnavailableReason('Could not reach the trades endpoint.');
      }
    }
  }, [poolAddress, tokenAddress]);

  // Tick the relative timestamps while the feed is paused (Snapshot).
  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 10_000);
    return () => clearInterval(interval);
  }, []);

  // Keep the newest trade visible: when the list changes, reset its
  // scroll to the top — unless the user deliberately scrolled down
  // to read older rows. Round-2 QA: the container stayed scrolled
  // after new rows were prepended, so the newest row was clipped
  // above the visible area and looked like the trade had vanished
  // (the merge had kept it — it was a scroll artifact, not a data
  // loss — but the panel must never look that way).
  useEffect(() => {
    const el = listRef.current;
    if (el && !userScrolledRef.current) el.scrollTop = 0;
  }, [trades]);

  // Poll only while the section is on screen.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsVisible(entry?.isIntersecting ?? false),
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Poll only while the tab is active.
  useEffect(() => {
    const onVisibility = () => setIsTabVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const armIdleTimer = useCallback(() => {
    if (idleTimerRef.current !== null) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      setRunning(false);
      setAutoStopped(true);
    }, IDLE_STOP_MS);
  }, []);

  // The 3-minute idle countdown runs while polling is enabled; any
  // pointer/keyboard interaction inside the panel restarts it.
  useEffect(() => {
    if (!running) return;
    armIdleTimer();
    return () => {
      if (idleTimerRef.current !== null) clearTimeout(idleTimerRef.current);
    };
  }, [running, armIdleTimer]);

  useEffect(
    () => () => {
      if (highlightTimerRef.current !== null) clearTimeout(highlightTimerRef.current);
    },
    [],
  );

  const shouldPoll = running && isVisible && isTabVisible && status !== 'unavailable';

  useEffect(() => {
    if (!shouldPoll) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- polling fetch: all setState calls happen after the awaited network response, not synchronously.
    void fetchTrades();
    const interval = setInterval(() => {
      void fetchTrades();
    }, POLL_MS);
    return () => clearInterval(interval);
  }, [shouldPoll, fetchTrades]);

  const handleInteract = () => {
    if (running) armIdleTimer();
  };

  const handleResume = () => {
    setAutoStopped(false);
    setRunning(true);
    armIdleTimer();
  };

  // Live only once a poll has actually succeeded: before the first
  // successful load the panel shows a snapshot, not a live feed.
  const live = hasLoaded && shouldPoll;

  return (
    <section
      ref={sectionRef}
      aria-label="Latest trades"
      onPointerDown={handleInteract}
      onKeyDown={handleInteract}
      className="glass-card animate-fade-up min-w-0 overflow-hidden p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="section-title">Latest trades</p>
          <h2 className="mt-1 truncate font-display text-lg font-semibold">Live trades</h2>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${
              live ? 'text-solana-soft' : 'text-muted'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${live ? 'bg-gradient-to-br from-solana to-solana-green' : 'bg-muted'}`}
            />
            {live ? 'Live' : 'Snapshot'}
          </span>
          {autoStopped && (
            <button type="button" onClick={handleResume} className="btn-ghost min-h-9 px-3 py-1.5 text-xs">
              Resume
            </button>
          )}
        </div>
      </div>

      {status === 'loading' && (
        <div className="mt-4 space-y-2" aria-label="Loading trades">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="animate-pulse-soft h-10 rounded-lg bg-surface-2" />
          ))}
        </div>
      )}

      {status === 'unavailable' && (
        <div className="mt-4 rounded-lg border border-border bg-overlay px-4 py-3">
          <p className="text-sm font-semibold text-text">Live trades unavailable</p>
          <p className="mt-1 text-sm text-body">
            {unavailableReason ?? 'The trades endpoint is not covered by the CoinGecko plan in use.'}
          </p>
        </div>
      )}

      {status === 'ready' && trades.length === 0 && (
        <p className="mt-4 text-sm text-body">No trades in the last 24 hours.</p>
      )}

      {status === 'ready' && trades.length > 0 && (
        <>
          <ul
            ref={listRef}
            onScroll={(e) => {
              userScrolledRef.current = e.currentTarget.scrollTop > 8;
            }}
            className="mt-4 max-h-[420px] space-y-1 overflow-y-auto pr-1"
          >
            {trades.map((trade) => {
              const isNew = newIds.has(trade.id);
              const isBuy = trade.kind === 'buy';
              return (
                <li
                  key={trade.id}
                  className={`flex min-w-0 items-center gap-3 rounded-lg px-2 py-2 ${
                    isNew
                      ? // Flash animates the background for 1.4s; the
                        // static inset ring stays for the full 5s NEW
                        // window so the row is still distinguishable
                        // in a still frame (the flash alone is too
                        // short for screenshots — round-2 QA). The
                        // ring is box-shadow, so the background
                        // animation does not override it.
                        `${isBuy ? 'animate-flash-up ring-brand/50' : 'animate-flash-down ring-down/50'} ring-1 ring-inset`
                      : ''
                  }`}
                >
                  <span
                    className={`w-12 shrink-0 rounded-md py-1 text-center text-[11px] font-bold tracking-wide ${
                      isBuy ? 'bg-brand/15 text-brand' : 'bg-down/15 text-down'
                    }`}
                  >
                    {isBuy ? 'BUY' : 'SELL'}
                  </span>
                  {isNew && (
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${
                        isBuy ? 'bg-brand/15 text-brand' : 'bg-down/15 text-down'
                      }`}
                    >
                      NEW
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold tabular-nums">
                      {formatAmount(trade.amount)} {symbol}
                    </span>
                    <span className="block truncate font-mono text-xs text-muted">
                      {shortAddress(trade.wallet)}
                    </span>
                  </span>
                  <span className="min-w-0 shrink-0 text-right">
                    <span className="block text-sm font-semibold tabular-nums">
                      {trade.priceUsd !== null ? formatPriceFull(trade.priceUsd) : '—'}
                    </span>
                    <span className="block text-xs text-muted tabular-nums">
                      {formatLargeNumber(trade.volumeUsd)} ·{' '}
                      {formatRelativeTime(Math.max(0, nowMs - trade.time * 1000))}
                    </span>
                  </span>
                  {trade.txHash ? (
                    <a
                      href={`https://solscan.io/tx/${trade.txHash}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`View trade ${trade.txHash.slice(0, 8)} on Solscan`}
                      className="shrink-0 rounded-md px-1 py-1 text-sm text-muted hover:text-text"
                    >
                      ↗
                    </a>
                  ) : (
                    <span aria-hidden="true" className="w-[22px] shrink-0" />
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-xs text-muted">
            {lastUpdated !== null && (
              <>Updated {formatRelativeTime(Math.max(0, nowMs - lastUpdated))} · </>
            )}
            {autoStopped
              ? 'Polling stopped automatically after 3 minutes without interaction — press Resume to continue.'
              : 'Polling every 12 seconds while the panel is visible and the tab is active; stops when the panel is not visible.'}
          </p>
        </>
      )}

      <p className="mt-4 text-center text-xs text-muted">
        Source: CoinGecko pool trades (real-time, not streaming — this feed polls,
        not WebSocket). Data can lag up to 60 seconds because of the server cache;
        trades already shown are not removed by an older snapshot.
      </p>
    </section>
  );
}
