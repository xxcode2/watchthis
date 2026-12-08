'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { HoldersChart } from '@/components/HoldersChart';
import { LiveTrades } from '@/components/LiveTrades';
import { MoverPanel } from '@/components/MoverPanel';
import { PriceChart } from '@/components/PriceChart';
import { SafetyPanel } from '@/components/SafetyPanel';
import { XrayPin } from '@/components/ApiXray';
import { SwapPanel } from '@/components/SwapPanel';
import { SkeletonChart } from '@/components/Skeleton';
import { SmartMoneyPanel } from '@/components/SmartMoneyPanel';
import { formatPriceFull } from '@/components/display-format';
import type { MoverInsight, NormalizedPool, SmartMoney, TokenSafety, WatchlistEntry } from '@/lib/types';
import { formatAge, formatLargeNumber, formatPercent } from '@/lib/format';
import { useAnimatedNumber } from '@/lib/useAnimatedNumber';
import { usePrevious } from '@/lib/motion';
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

  // Animated header price + flash direction. Hooks sit above the
  // loading/error early returns; null pool -> '' until data arrives.
  const animatedPrice = useAnimatedNumber(pool?.price_usd ?? null, {
    format: (n) => formatPriceFull(n),
  });
  const prevPrice = usePrevious(pool?.price_usd);
  const prevChange24h = usePrevious(pool?.price_change_percentage_24h);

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
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="flex items-start gap-3 rounded-xl border border-down/20 bg-down/[0.06] p-5" role="alert">
            <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-down/15 text-sm font-bold text-down">!</span>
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
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6"><SkeletonChart /></div>
      </div>
    );
  }

  const token = pool.base_token;
  const { text: changeText, color: changeColor } = formatPercent(pool.price_change_percentage_24h);
  const changeArrow = changeColor === 'green' ? '▲' : changeColor === 'red' ? '▼' : '';
  // Flash only on a real change after mount (prev undefined = first render).
  const priceFlash =
    prevPrice !== undefined && prevPrice !== null && pool.price_usd !== prevPrice
      ? pool.price_usd > prevPrice
        ? 'animate-flash-up'
        : 'animate-flash-down'
      : undefined;
  const changeFlash =
    prevChange24h !== undefined &&
    prevChange24h !== null &&
    pool.price_change_percentage_24h !== null &&
    pool.price_change_percentage_24h !== prevChange24h
      ? pool.price_change_percentage_24h > prevChange24h
        ? 'animate-flash-up'
        : 'animate-flash-down'
      : undefined;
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
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <nav aria-label="Breadcrumb" className="text-xs text-muted">
          <Link href="/" className="text-text hover:underline">Home</Link>
          <span aria-hidden="true"> / </span>
          <span>{token.name}</span>
        </nav>

        <div className="mt-4 flex flex-col gap-6 lg:grid lg:grid-cols-[340px_minmax(0,1fr)]">
          {/* Left sidebar (desktop): sticky column. On mobile the wrapper
              is `contents`, so its children become flex items of the outer
              container and take their mobile order classes. */}
          <div className="contents lg:col-start-1 lg:row-start-1 lg:block lg:sticky lg:top-20 lg:self-start lg:space-y-6">
            {/* 1 — identity + price */}
            <div className="order-1 lg:order-none">
              <div className="flex items-center gap-3">
                {token.image ? (
                  <Image src={token.image} alt="" width={40} height={40} unoptimized className="h-10 w-10 rounded-full bg-surface-2 object-cover" />
                ) : (
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-2 text-lg font-bold text-text">
                    {(token.symbol?.[0] ?? '?').toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <h1 className="truncate text-xl font-bold tracking-tight">{token.name}</h1>
                  <p className="text-sm text-muted">{token.symbol.toUpperCase()}{pool.dex ? ` · ${pool.dex}` : ''}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                {/* key remounts the span on value change so the flash
                    animation re-triggers; the counter itself lives in
                    the hook above, so remounting never resets it.
                    flash-cell gives the tint a visible chip to sit on. */}
                <span key={String(pool.price_usd)} className={`flash-cell text-4xl font-extrabold tabular-nums tracking-tight ${priceFlash ?? ''}`}>
                  {animatedPrice}
                </span>
                <span key={String(pool.price_change_percentage_24h)} className={`flash-cell ${changeFlash ?? ''}`}>
                  <span className={`text-sm font-semibold ${changeColor === 'green' ? 'text-brand' : changeColor === 'red' ? 'text-down' : 'text-muted'}`}>
                    {changeArrow} {changeText}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brand" />
                  Live
                </span>
                <XrayPin id="token-price" address={pool.address} />
              </div>
              {mover?.positionInRange != null && (
                <div className="mt-4">
                  <p className="text-xs text-muted">7d Range</p>
                  <div className="relative mt-2 h-1 w-full rounded-full bg-border">
                    <span
                      aria-hidden="true"
                      className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-text"
                      style={{ left: `${mover.positionInRange}%` }}
                    />
                  </div>
                </div>
              )}
              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  onClick={handleStarClick}
                  aria-pressed={starred}
                  className={`btn-ghost min-h-11 w-full ${starred ? 'border-amber-400/50 text-amber-300' : ''}`}
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill={starred ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path strokeLinejoin="round" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9 2.9-6z" />
                  </svg>
                  {starred ? 'In Watchlist' : 'Add to Watchlist'}
                </button>
                <button
                  type="button"
                  onClick={handleCopyBlink}
                  className="btn-ghost min-h-11 w-full"
                  title="Copy this page's link — pasted on X it unfurls as a trade Blink"
                >
                  {blinkCopied ? 'Blink link copied!' : 'Copy Blink link'}
                </button>
              </div>
            </div>

            {/* 3 — swap */}
            <div className="order-3 lg:order-none">
              <SwapPanel pool={pool} />
            </div>

            {/* 5 — statistics */}
            <section className="order-5 lg:order-none">
              <h2 className="section-title">
                Statistics <XrayPin id="token-stats" address={pool.address} />
              </h2>
              <dl className="mt-3 divide-y divide-border">
                {stats.map((s) => (
                  <div key={s.label} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                    <dt className="text-sm text-muted">{s.label}</dt>
                    <dd className="text-sm font-semibold tabular-nums">{s.value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {/* 9 — pool / mint info */}
            <div className="order-9 min-w-0 lg:order-none">
              <p className="text-sm text-muted">Pool Address</p>
              <p className="mt-1 truncate font-mono text-sm text-text" title={pool.address}>{pool.address}</p>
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
              <p className="mt-3 truncate font-mono text-xs text-muted" title={token.address}>Token mint: {token.address}</p>
            </div>
          </div>

          {/* Right column (desktop): ONE wrapper so the grid has a single
              row-1 item on the right. Before, each right-column section was
              its own grid item in rows 1..5, and row 1 was sized by the
              taller sidebar (~1000px) while the chart card is only ~500px —
              the chart's stretched wrapper left a big void below it before
              row 2. Inside this flex column the sections flow with gap-6
              and no void. On mobile the wrapper is `contents`, so its
              children stay flex items of the outer container with their
              mobile order classes. */}
          <div className="contents min-w-0 lg:col-start-2 lg:row-start-1 lg:flex lg:flex-col lg:gap-6">
            {/* 2 — price chart */}
            <div className="relative order-2 min-w-0 lg:order-none">
              <span className="absolute -top-2.5 right-3 z-10">
                <XrayPin id="token-chart" address={pool.address} align="right" />
              </span>
              <PriceChart
                poolAddress={pool.address}
                change24h={pool.price_change_percentage_24h}
                change7d={mover?.change7d}
              />
            </div>

            {/* 4 + 6 — mover + safety, equal height on desktop */}
            <div className="contents lg:grid lg:grid-cols-2 lg:gap-6">
              <div className="relative order-4 lg:order-none">
                <span className="absolute -top-2.5 right-3 z-10">
                  <XrayPin id="token-mover" address={pool.address} align="right" />
                </span>
                <MoverPanel insight={mover} loading={moverLoading} />
              </div>
              <div className="relative order-6 lg:order-none">
                <span className="absolute -top-2.5 right-3 z-10">
                  <XrayPin id="token-safety" address={pool.address} align="right" />
                </span>
                <SafetyPanel safety={safety} loading={safetyLoading} />
              </div>
            </div>

            {/* 7 — holders */}
            <div className="relative order-7 min-w-0 lg:order-none">
              <span className="absolute -top-2.5 right-3 z-10">
                <XrayPin id="token-holders" address={pool.address} align="right" />
              </span>
              <HoldersChart tokenAddress={token.address} />
            </div>

            {/* 7b — live trades. Shares order-7 with Holders: flex ties
                resolve in DOM order, so this renders directly below
                Holders on mobile and in DOM order on desktop
                (lg:order-none) without renumbering any other section. */}
            <div className="order-7 min-w-0 lg:order-none">
              <LiveTrades tokenAddress={token.address} symbol={token.symbol} poolAddress={pool.address} />
            </div>

            {/* 8 — smart money */}
            <div className="relative order-8 min-w-0 lg:order-none">
              <span className="absolute -top-2.5 right-3 z-10">
                <XrayPin id="token-smart-money" address={pool.address} align="right" />
              </span>
              <SmartMoneyPanel data={smartMoney} loading={smartMoneyLoading} />
            </div>

            {/* 10 — back */}
            <Link href="/" className="btn-ghost order-10 inline-flex self-start lg:order-none">
              ← Back to Dashboard
            </Link>
          </div>
        </div>
      </main>
      <Footer />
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
