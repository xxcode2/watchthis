'use client';

import { useCallback, useEffect, useState } from 'react';
import type { OhlcvCandle } from '@/lib/types';
import { formatPercent } from '@/lib/format';
import { formatPriceFull } from '@/components/display-format';
import { SkeletonChart } from './Skeleton';

interface PriceChartProps {
  poolAddress: string;
  change24h?: number | null;
  change7d?: number | null;
}

/** Catmull-Rom to bezier: a smooth path through the given points. */
function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length < 2) return points.length === 1 ? `M ${points[0].x} ${points[0].y}` : '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(i - 1, 0)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(i + 2, points.length - 1)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

export function PriceChart({ poolAddress, change24h, change7d }: PriceChartProps) {
  const [timeframe, setTimeframe] = useState<'day' | 'week'>('day');
  const [candles, setCandles] = useState<OhlcvCandle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  // Area fill fades in (opacity transition) each time new candles arrive;
  // the line itself replays .chart-draw via key={timeframe} below.
  const [areaOpacity, setAreaOpacity] = useState(0);

  const fetchChart = useCallback(async (tf: 'day' | 'week') => {
    try {
      const response = await fetch(`/api/chart/${poolAddress}?timeframe=${tf}`);
      const data: unknown = await response.json();
      setError(null);
      if (typeof data === 'object' && data !== null && 'error' in data) {
        setError('Chart data unavailable');
        setCandles([]);
        return;
      }
      const list =
        typeof data === 'object' && data !== null && Array.isArray((data as { data?: unknown }).data)
          ? ((data as { data: OhlcvCandle[] }).data)
          : [];
      // Defensive: only keep well-formed candles (the old code crashed here).
      setCandles(
        list.filter(
          (c) =>
            c && Number.isFinite(c.open) && Number.isFinite(c.high) &&
            Number.isFinite(c.low) && Number.isFinite(c.close) && Number.isFinite(c.time),
        ),
      );
    } catch {
      setError('Failed to load chart');
      setCandles([]);
    } finally {
      setLoading(false);
    }
  }, [poolAddress]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chart fetch: all setState calls happen after the awaited network response, not synchronously.
    void fetchChart(timeframe);
  }, [fetchChart, timeframe]);

  // Area fade-in: once new candles are in, fade the fill from 0 to 1.
  // The opacity is reset to 0 in the timeframe button below, so switching
  // 24H/7D replays the fade (the skeleton covers the gap in between).
  useEffect(() => {
    if (candles.length === 0) return;
    const raf = requestAnimationFrame(() => setAreaOpacity(1));
    return () => cancelAnimationFrame(raf);
  }, [candles]);

  if (loading) return <SkeletonChart />;

  if (error || candles.length === 0) {
    return (
      <div className="flex h-80 items-center justify-center rounded-xl border border-border bg-surface p-6 text-center">
        <p className="text-muted">{error ?? 'Chart data not available. Live prices above are real-time.'}</p>
      </div>
    );
  }

  const allPrices = candles.flatMap((c) => [c.open, c.high, c.low, c.close]);
  const minPrice = Math.min(...allPrices);
  const maxPrice = Math.max(...allPrices);
  const range = maxPrice - minPrice || maxPrice || 1;
  const padding = range * 0.1;
  const chartMinY = minPrice - padding;
  const chartMaxY = maxPrice + padding;
  const chartHeight = 280;
  const chartWidth = Math.max(640, candles.length * 22);
  const maxVolume = Math.max(...candles.map((c) => c.volume ?? 0), 0);

  // Chart area runs x=20 .. chartWidth-56; the right 56px is the price axis.
  const scaleX = (index: number) => 20 + (index / Math.max(candles.length - 1, 1)) * (chartWidth - 76);
  const scaleY = (price: number) => 12 + (1 - (price - chartMinY) / (chartMaxY - chartMinY)) * (chartHeight - 24);
  const first = candles[0];
  const last = candles[candles.length - 1];
  const trendUp = last.close >= first.open;
  const trendColor = trendUp ? '#16C784' : '#EA3943';
  const hoveredCandle = hovered !== null ? candles[hovered] : null;

  const closePoints = candles.map((c, i) => ({ x: scaleX(i), y: scaleY(c.close) }));
  const linePath = smoothPath(closePoints);
  const areaPath = `${linePath} L ${scaleX(candles.length - 1)} ${chartHeight + 12} L ${scaleX(0)} ${chartHeight + 12} Z`;
  const lastLabel = formatPriceFull(last.close);
  const lastLabelWidth = lastLabel.length * 6.5 + 14;
  const lastLabelY = Math.max(10, Math.min(chartHeight + 2, scaleY(last.close)));

  // Header change: the canonical 24h change from the pool when the caller
  // passes it (token page), so the chart header, the big price header,
  // and the % strip below all show the same number. The candle-derived
  // % (first open -> last close) covers a different window, so it is
  // only used when no canonical change was passed.
  const derivedChange = ((last.close - first.open) / first.open) * 100;
  const headerChange = change24h != null ? formatPercent(change24h) : null;
  const headerColor = headerChange ? headerChange.color : trendUp ? 'green' : 'red';
  const headerArrow = headerColor === 'green' ? '▲' : headerColor === 'red' ? '▼' : '';
  const headerText = headerChange ? headerChange.text : `${derivedChange.toFixed(2)}%`;

  const renderChange = (label: string, value: number) => {
    const { text, color } = formatPercent(value);
    const arrow = color === 'green' ? '▲' : color === 'red' ? '▼' : '';
    return (
      <div>
        <p className="text-xs text-muted">{label}</p>
        <p className={`mt-0.5 text-sm font-semibold tabular-nums ${color === 'green' ? 'text-brand' : color === 'red' ? 'text-down' : 'text-muted'}`}>
          {arrow} {text}
        </p>
      </div>
    );
  };

  return (
    <div className="glass-card p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">Price</h2>
        <div className="flex gap-2" role="tablist" aria-label="Chart timeframe">
          {(['day', 'week'] as const).map((tf) => (
            <button
              key={tf}
              type="button"
              role="tab"
              aria-selected={timeframe === tf}
              onClick={() => { setLoading(true); setAreaOpacity(0); setTimeframe(tf); }}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors duration-200 ${
                timeframe === tf
                  ? 'bg-gradient-to-r from-solana to-solana-green text-white'
                  : 'text-muted hover:bg-overlay hover:text-text'
              }`}
            >
              {tf === 'day' ? '24H' : '7D'}
            </button>
          ))}
        </div>
      </div>
      <p className="mb-3 text-xs text-muted">
        {candles.length} candles · {timeframe === 'day' ? '1h' : '4h'} intervals ·{' '}
        <span className={`font-semibold ${headerColor === 'green' ? 'text-brand' : headerColor === 'red' ? 'text-down' : 'text-muted'}`}>
          {headerArrow} {formatPriceFull(last.close)} ({headerText})
        </span>
      </p>

      {hoveredCandle && (
        <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 rounded-lg border border-border bg-overlay px-4 py-2 font-mono text-xs text-body">
          <span>{new Date(hoveredCandle.time * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
          <span>O <b className="text-text">{formatPriceFull(hoveredCandle.open)}</b></span>
          <span>H <b className="text-brand">{formatPriceFull(hoveredCandle.high)}</b></span>
          <span>L <b className="text-down">{formatPriceFull(hoveredCandle.low)}</b></span>
          <span>C <b className="text-text">{formatPriceFull(hoveredCandle.close)}</b></span>
          {hoveredCandle.volume !== undefined && <span>Vol <b className="text-text">{hoveredCandle.volume.toFixed(0)}</b></span>}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl bg-ink-2 p-3">
        {/* The svg scales to the container width via viewBox: on desktop
            (~820px) a 24-candle chart no longer leaves ~180px of empty
            space on the right. minWidth keeps the natural width on narrow
            screens, so the chart stays readable and scrolls horizontally
            instead of shrinking to an unreadable size. */}
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight + 56}`}
          style={{ display: 'block', width: '100%', minWidth: chartWidth, height: 'auto' }}
          onMouseLeave={() => setHovered(null)}
          role="img"
          aria-label={`Line chart, ${candles.length} candles`}
        >
          <defs>
            <linearGradient id="chartArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={trendColor} stopOpacity="0.25" />
              <stop offset="100%" stopColor={trendColor} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = scaleY(chartMinY + (chartMaxY - chartMinY) * ratio);
            const price = chartMinY + (chartMaxY - chartMinY) * ratio;
            return (
              <g key={ratio}>
                <line x1="20" y1={y} x2={chartWidth - 56} y2={y} stroke="#232A33" strokeWidth="0.5" />
                <text x={chartWidth - 8} y={y + 4} fontSize="10" fill="#6B7684" textAnchor="end">
                  {formatPriceFull(price)}
                </text>
              </g>
            );
          })}
          {/* Area under closes */}
          <path d={areaPath} fill="url(#chartArea)" style={{ opacity: areaOpacity, transition: 'opacity 300ms ease-out' }} />
          {/* Volume bars */}
          {maxVolume > 0 && candles.map((c, i) => (
            <rect
              key={`v-${i}`}
              x={scaleX(i) - 4}
              y={chartHeight + 16}
              width="8"
              height={Math.max(1, ((c.volume ?? 0) / maxVolume) * 22)}
              fill={trendColor}
              opacity="0.35"
            />
          ))}
          {/* Smooth line through closes */}
          <path
            key={timeframe}
            d={linePath}
            pathLength={1}
            className="chart-draw"
            fill="none"
            stroke={trendColor}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {/* Last close dot + current price label on the right edge */}
          <circle cx={scaleX(candles.length - 1)} cy={scaleY(last.close)} r="4" fill={trendColor} stroke="#0B0E11" strokeWidth="1.5" />
          <g>
            <rect
              x={chartWidth - lastLabelWidth - 2}
              y={lastLabelY - 10}
              width={lastLabelWidth}
              height="20"
              rx="4"
              fill={trendColor}
            />
            <text
              x={chartWidth - lastLabelWidth / 2 - 2}
              y={lastLabelY + 4}
              fontSize="11"
              fontWeight="700"
              fill="#0B0E11"
              textAnchor="middle"
            >
              {lastLabel}
            </text>
          </g>
          {/* Hover targets */}
          {candles.map((c, idx) => (
            <g key={idx} onMouseEnter={() => setHovered(idx)} opacity={hovered === null || hovered === idx ? 1 : 0.55}>
              {hovered === idx && (
                <circle cx={scaleX(idx)} cy={scaleY(c.close)} r="5" fill={trendColor} stroke="#0B0E11" strokeWidth="1.5" />
              )}
              <rect x={scaleX(idx) - 8} y={0} width="16" height={chartHeight + 12} fill="transparent" />
            </g>
          ))}
          <text x={chartWidth / 2} y={chartHeight + 48} fontSize="12" fill="#6B7684" textAnchor="middle">
            {timeframe === 'day' ? 'Last 24 hours' : 'Last 7 days'}
          </text>
        </svg>
      </div>

      {change24h != null && (
        <div className="mt-4 grid grid-cols-2 divide-x divide-border border-t border-border pt-4">
          {renderChange('24h', change24h)}
          {change7d != null ? (
            <div className="pl-4">{renderChange('7d', change7d)}</div>
          ) : (
            <div />
          )}
        </div>
      )}

      <p className="mt-4 text-center text-xs text-muted">Line chart powered by CoinGecko OHLCV data</p>
    </div>
  );
}
