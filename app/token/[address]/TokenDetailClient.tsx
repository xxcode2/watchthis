'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { Header } from '@/components/Header';
import { EmbedSnippet } from '@/components/EmbedSnippet';
import { HoldersChart } from '@/components/HoldersChart';
import { MoverPanel } from '@/components/MoverPanel';
import { PriceChart } from '@/components/PriceChart';
import { SafetyPanel } from '@/components/SafetyPanel';
import { SwapPanel } from '@/components/SwapPanel';
import { SkeletonChart } from '@/components/Skeleton';
import { SmartMoneyPanel } from '@/components/SmartMoneyPanel';
import type { MoverInsight, NormalizedPool, SmartMoney, TokenSafety, WatchlistEntry } from '@/lib/types';
import { formatAge, formatLargeNumber, formatPercent, formatPrice } from '@/lib/format';
import { entryFromPool, isInWatchlist, loadWatchlist, toggleEntry } from '@/lib/watchlist';

function TokenDetailContent() {
  const params = useParams();
  const address = Array.isArray(params.address) ? params.address[0] : (params.address as string);
  const [pool, setPool] = useState<NormalizedPool | null>(null);
  const [safety, setSafety] = useState<TokenSafety | null>(null);
  const [safetyLoading, setSafetyLoading] = useState(true);
  const [mover, setMover] = useState<MoverInsight | null>(null);
  const [moverLoading, setMoverLoading] = useState(true);
  const [smartMoney, setSmartMoney] = useState<SmartMoney | null>(null);
  const [smartMoneyLoading, setSmartMoneyLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState(() => Date.now());
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(() => loadWatchlist());

  const fetchData = useCallback(async () => {
    if (!address) return;
    try {
      const response = await fetch(`/api/token/${encodeURIComponent(address)}`);
      const data = (await response.json()) as { data?: NormalizedPool; error?: string; message?: string };
      setError(null);
      if (data.error || !data.data) {
        setError(data.message || data.error || 'Failed to fetch token details');
        return;
      }
      setPool(data.data);
      setLastUpdated(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch token details');
    } finally {
      setLoading(false);
    }
  }, [address]);

  // Safety check runs independently of the pool fetch: if it fails, the
  // panel simply stays hidden instead of breaking the page.
  const fetchSafety = useCallback(async () => {
    if (!address) return;
    try {
      const response = await fetch(`/api/token/${encodeURIComponent(address)}/safety`);
      const data = (await response.json()) as { data?: TokenSafety; error?: string };
      if (data.error || !data.data) {
        setSafety(null);
        return;
      }
      setSafety(data.data);
    } catch {
      setSafety(null);
    } finally {
      setSafetyLoading(false);
    }
  }, [address]);

  // "Why did it move?" runs independently like the safety check: if it
  // fails, its panel simply stays hidden instead of breaking the page.
  const fetchMover = useCallback(async () => {
    if (!address) return;
    try {
      const response = await fetch(`/api/token/${encodeURIComponent(address)}/mover`);
      const data = (await response.json()) as { data?: MoverInsight; error?: string };
      if (data.error || !data.data) {
        setMover(null);
        return;
      }
      setMover(data.data);
    } catch {
      setMover(null);
    } finally {
      setMoverLoading(false);
    }
  }, [address]);

  // Smart money runs independently like the other panels: if it fails
  // (e.g. the token is a stablecoin, unsupported by the endpoint), its
  // panel simply stays hidden instead of breaking the page.
  const fetchSmartMoney = useCallback(async () => {
    if (!address) return;
    try {
      const response = await fetch(`/api/token/${encodeURIComponent(address)}/traders`);
      const data = (await response.json()) as { data?: SmartMoney; error?: string };
      if (data.error || !data.data) {
        setSmartMoney(null);
        return;
      }
      setSmartMoney(data.data);
    } catch {
      setSmartMoney(null);
    } finally {
      setSmartMoneyLoading(false);
    }
  }, [address]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- polling fetch: all setState calls happen after the awaited network response, not synchronously.
    void fetchData();
    void fetchSafety();
    void fetchMover();
    void fetchSmartMoney();
    const interval = setInterval(() => {
      void fetchData();
      void fetchSafety();
      void fetchMover();
      void fetchSmartMoney();
    }, 60000);
    return () => clearInterval(interval);
  }, [fetchData, fetchSafety, fetchMover, fetchSmartMoney]);

  const starred = pool ? isInWatchlist(watchlist, pool.address) : false;
  const handleStarClick = () => {
    if (!pool) return;
    setWatchlist((prev) => toggleEntry(prev, entryFromPool(pool)));
  };
  const [blinkCopied, setBlinkCopied] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const copyText = useCallback(async (text: string, field: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const input = document.createElement('input');
      input.value = text;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopiedField(field);
    globalThis.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000);
  }, []);
  // This page's URL IS the Blink: actions.json maps /token/* to the
  // trade Action, so pasting this link on X unfurls the trade card.
  const handleCopyBlink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      const input = document.createElement('input');
      input.value = window.location.href;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setBlinkCopied(true);
    globalThis.setTimeout(() => setBlinkCopied(false), 2000);
  };

  if (error && !pool) {
    return (
      <div className="min-h-screen text-text">
        <Header onRefresh={() => void fetchData()} lastUpdated={lastUpdated} watchlistCount={watchlist.length} />
        <div className="mx-auto max-w-7xl px-6 py-12">
          <div className="flex items-start gap-3 rounded-2xl border border-down/20 bg-down/[0.06] p-5" role="alert">
            <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-down/15 text-sm font-bold text-down-soft">!</span>
            <div className="min-w-0 flex-1">
              <h2 className="font-bold text-text">Could not load this token</h2>
              <p className="mt-1 text-sm text-body">{error}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" onClick={() => void fetchData()} className="btn-primary">Retry</button>
                <Link href="/" className="btn-ghost">Back to Dashboard</Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loading || !pool) {
    return (
      <div className="min-h-screen text-text">
        <Header onRefresh={() => void fetchData()} lastUpdated={lastUpdated} watchlistCount={watchlist.length} />
        <div className="mx-auto max-w-7xl px-6 py-12"><SkeletonChart /></div>
      </div>
    );
  }

  const token = pool.base_token;
  const { text: changeText, color: changeColor } = formatPercent(pool.price_change_percentage_24h);
  const stats: { label: string; value: string }[] = [
    { label: 'Liquidity', value: formatLargeNumber(pool.liquidity_usd) },
    { label: 'FDV', value: formatLargeNumber(pool.fdv_usd) },
    { label: 'Market Cap', value: formatLargeNumber(pool.market_cap_usd ?? pool.fdv_usd) },
    { label: '24h Volume', value: formatLargeNumber(pool.volume_usd_24h) },
    { label: 'Pool Age', value: formatAge(pool.created_at) },
    { label: '24h Trades', value: pool.tx_buys_24h !== undefined ? `${pool.tx_buys_24h + (pool.tx_sells_24h ?? 0)}` : 'N/A' },
  ];

  return (
    <div className="min-h-screen text-text">
      <Header onRefresh={() => void fetchData()} lastUpdated={lastUpdated} watchlistCount={watchlist.length} />
      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        <div className="animate-fade-up flex flex-wrap items-start justify-between gap-6">
          <div>
            <div className="flex items-center gap-4">
              {token.image ? (
                <Image src={token.image} alt="" width={56} height={56} unoptimized className="h-14 w-14 rounded-full bg-surface-2 object-cover ring-2 ring-brand/30" />
              ) : (
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-brand/30 to-brand-glow/10 text-2xl font-bold text-brand-soft ring-2 ring-brand/30">
                  {(token.symbol?.[0] ?? '?').toUpperCase()}
                </span>
              )}
              <div>
                <h1 className="text-3xl font-extrabold tracking-tight">{token.name}</h1>
                <p className="text-muted">{token.symbol.toUpperCase()}{pool.dex ? ` · ${pool.dex}` : ''}</p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <span className="text-5xl font-extrabold tabular-nums tracking-tight">{formatPrice(pool.price_usd)}</span>
              <span className={changeColor === 'green' ? 'pill-up !px-3 !py-1 !text-sm' : changeColor === 'red' ? 'pill-down !px-3 !py-1 !text-sm' : 'pill-flat !px-3 !py-1 !text-sm'}>{changeText}</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-soft">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand" />
                </span>
                Live
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopyBlink}
              className="btn-ghost min-h-11"
              title="Copy this page's link — pasted on X it unfurls as a trade Blink"
            >
              {blinkCopied ? 'Blink link copied!' : 'Copy Blink link'}
            </button>
            <button
              type="button"
              onClick={handleStarClick}
              aria-pressed={starred}
              className={`btn-ghost min-h-11 ${starred ? 'border-amber-400/50 text-amber-300' : ''}`}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill={starred ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path strokeLinejoin="round" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9 2.9-6z" />
              </svg>
              {starred ? 'In Watchlist' : 'Add to Watchlist'}
            </button>
          </div>
        </div>

        <EmbedSnippet poolAddress={pool.address} symbol={token.symbol} />

        <section>
          <h2 className="section-title mb-4">Price Chart</h2>
          <PriceChart poolAddress={pool.address} />
        </section>

        <MoverPanel insight={mover} loading={moverLoading} />

        <SafetyPanel safety={safety} loading={safetyLoading} />

        <HoldersChart tokenAddress={token.address} />

        <SwapPanel pool={pool} />

        <SmartMoneyPanel data={smartMoney} loading={smartMoneyLoading} />

        <section>
          <h2 className="section-title mb-4">Statistics</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stats.map((s) => (
              <div key={s.label} className="stat-card">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">{s.label}</p>
                <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight">{s.value}</p>
              </div>
            ))}
            <div className="stat-card sm:col-span-2 lg:col-span-3">
              <p className="text-sm text-muted">Pool Address</p>
              <p className="mt-2 break-all font-mono text-sm text-brand-soft">{pool.address}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void copyText(pool.address, 'pool')}
                  className="btn-ghost min-h-9 px-3 py-1.5 text-xs"
                >
                  {copiedField === 'pool' ? 'Copied!' : 'Copy pool address'}
                </button>
                <button
                  type="button"
                  onClick={() => void copyText(token.address, 'mint')}
                  className="btn-ghost min-h-9 px-3 py-1.5 text-xs"
                >
                  {copiedField === 'mint' ? 'Copied!' : 'Copy token mint'}
                </button>
              </div>
              <p className="mt-3 break-all font-mono text-xs text-muted">Token mint: {token.address}</p>
            </div>
          </div>
        </section>
        <Link href="/" className="btn-ghost inline-flex">← Back to Dashboard</Link>
      </main>
      <footer className="mt-12 border-t border-border px-4 py-6 text-center text-sm text-muted">
        <p>Powered by <a href="https://www.coingecko.com/" target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">CoinGecko</a> · Built for the Superteam Earn Long Tail Hackathon</p>
      </footer>
    </div>
  );
}

export default function TokenDetailClient() {
  return (
    <Suspense fallback={<div className="bg-ink" />}>
      <TokenDetailContent />
    </Suspense>
  );
}
