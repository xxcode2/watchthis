'use client';

import { useCallback, useEffect, useState } from 'react';
import type { OhlcvCandle } from '@/lib/types';
import { formatPrice } from '@/lib/format';
import { SkeletonChart } from './Skeleton';

interface PriceChartProps {
  poolAddress: string;
}

export function PriceChart({ poolAddress }: PriceChartProps) {
  const [timeframe, setTimeframe] = useState<'day' | 'week'>('day');
  const [candles, setCandles] = useState<OhlcvCandle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);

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

  if (loading) return <SkeletonChart />;

  if (error || candles.length === 0) {
    return (
      <div className="flex h-80 items-center justify-center rounded-[20px] border border-white/[0.08] bg-gradient-to-b from-[#10161d] to-[#0c1116] p-6 text-center">
        <p className="text-[#9CA3AF]">{error ?? 'Chart data not available. Live prices above are real-time.'}</p>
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

  const scaleX = (index: number) => 44 + (index / Math.max(candles.length - 1, 1)) * (chartWidth - 64);
  const scaleY = (price: number) => 12 + (1 - (price - chartMinY) / (chartMaxY - chartMinY)) * (chartHeight - 24);
  const first = candles[0];
  const last = candles[candles.length - 1];
  const trendUp = last.close >= first.open;
  const hoveredCandle = hovered !== null ? candles[hovered] : null;

  return (
    <div className="glass-card p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" role="tablist" aria-label="Chart timeframe">
          {(['day', 'week'] as const).map((tf) => (
            <button
              key={tf}
              type="button"
              role="tab"
              aria-selected={timeframe === tf}
              onClick={() => { setLoading(true); setTimeframe(tf); }}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-all ${
                timeframe === tf
                  ? 'bg-[#10B981] text-[#0B0F14] shadow-lg shadow-[#10B981]/30'
                  : 'bg-white/5 text-[#9CA3AF] hover:bg-white/10 hover:text-[#F3F4F6]'
              }`}
            >
              {tf === 'day' ? '24H' : '7D'}
            </button>
          ))}
        </div>
        <p className="text-xs text-[#9CA3AF]">
          {candles.length} candles · {timeframe === 'day' ? '1h' : '4h'} intervals ·{' '}
          <span className={trendUp ? 'font-semibold text-[#10B981]' : 'font-semibold text-[#EF4444]'}>
            {trendUp ? '▲' : '▼'} {formatPrice(last.close)} ({(((last.close - first.open) / first.open) * 100).toFixed(2)}%)
          </span>
        </p>
      </div>

      {hoveredCandle && (
        <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2 font-mono text-xs text-[#D1D5DB]">
          <span>{new Date(hoveredCandle.time * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
          <span>O <b className="text-[#F3F4F6]">{formatPrice(hoveredCandle.open)}</b></span>
          <span>H <b className="text-[#10B981]">{formatPrice(hoveredCandle.high)}</b></span>
          <span>L <b className="text-[#EF4444]">{formatPrice(hoveredCandle.low)}</b></span>
          <span>C <b className="text-[#F3F4F6]">{formatPrice(hoveredCandle.close)}</b></span>
          {hoveredCandle.volume !== undefined && <span>Vol <b className="text-[#F3F4F6]">{hoveredCandle.volume.toFixed(0)}</b></span>}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl bg-[#0F1419] p-3">
        <svg
          width={chartWidth}
          height={chartHeight + 56}
          style={{ display: 'block' }}
          onMouseLeave={() => setHovered(null)}
          role="img"
          aria-label={`Candlestick chart, ${candles.length} candles`}
        >
          <defs>
            <linearGradient id="chartArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={trendUp ? '#10B981' : '#EF4444'} stopOpacity="0.25" />
              <stop offset="100%" stopColor={trendUp ? '#10B981' : '#EF4444'} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = scaleY(chartMinY + (chartMaxY - chartMinY) * ratio);
            const price = chartMinY + (chartMaxY - chartMinY) * ratio;
            return (
              <g key={ratio}>
                <line x1="44" y1={y} x2={chartWidth - 20} y2={y} stroke="#1F2937" strokeWidth="0.5" />
                <text x="38" y={y + 4} fontSize="10" fill="#9CA3AF" textAnchor="end">
                  ${price.toFixed(price < 0.01 ? 6 : price < 1 ? 4 : 2)}
                </text>
              </g>
            );
          })}
          {/* Area under closes */}
          <path
            d={`M ${scaleX(0)} ${scaleY(candles[0].close)} ${candles.map((c, i) => `L ${scaleX(i)} ${scaleY(c.close)}`).join(' ')} L ${scaleX(candles.length - 1)} ${chartHeight + 12} L ${scaleX(0)} ${chartHeight + 12} Z`}
            fill="url(#chartArea)"
          />
          {/* Volume bars */}
          {maxVolume > 0 && candles.map((c, i) => (
            <rect
              key={`v-${i}`}
              x={scaleX(i) - 4}
              y={chartHeight + 16}
              width="8"
              height={Math.max(1, ((c.volume ?? 0) / maxVolume) * 22)}
              fill={c.close >= c.open ? '#10B981' : '#EF4444'}
              opacity="0.35"
            />
          ))}
          {/* Candles */}
          {candles.map((candle, idx) => {
            const x = scaleX(idx);
            const isGreen = candle.close >= candle.open;
            const color = isGreen ? '#10B981' : '#EF4444';
            return (
              <g key={idx} onMouseEnter={() => setHovered(idx)} opacity={hovered === null || hovered === idx ? 1 : 0.55}>
                <line x1={x} y1={scaleY(candle.high)} x2={x} y2={scaleY(candle.low)} stroke={color} strokeWidth="1.2" />
                <rect
                  x={x - 3.5}
                  y={Math.min(scaleY(candle.open), scaleY(candle.close))}
                  width="7"
                  height={Math.max(Math.abs(scaleY(candle.close) - scaleY(candle.open)), 1.5)}
                  fill={color}
                  rx="1"
                />
                <rect x={x - 8} y={0} width="16" height={chartHeight + 12} fill="transparent" />
              </g>
            );
          })}
          <text x={chartWidth / 2} y={chartHeight + 48} fontSize="12" fill="#9CA3AF" textAnchor="middle">
            {timeframe === 'day' ? 'Last 24 hours' : 'Last 7 days'}
          </text>
        </svg>
      </div>
      <p className="mt-4 text-center text-xs text-[#9CA3AF]">Candlestick chart powered by CoinGecko OHLCV data</p>
    </div>
  );
}
