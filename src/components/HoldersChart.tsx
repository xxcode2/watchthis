'use client';

import { useCallback, useEffect, useState } from 'react';
import type { HoldersChart, HoldersChartDays } from '@/lib/types';
import { SkeletonChart } from './Skeleton';

interface HoldersChartProps {
  /** Token mint address (a pool address also works — the route resolves it). */
  tokenAddress: string;
}

const DAY_OPTIONS: { value: HoldersChartDays; label: string; hint: string }[] = [
  { value: '7', label: '7D', hint: 'all points' },
  { value: '30', label: '30D', hint: 'daily' },
  { value: 'max', label: 'Max', hint: 'weekly' },
];

/** Compact holder counts: 52,800 -> "52.8K", 1,250,000 -> "1.25M". */
function formatHolders(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(1).replace(/\.?0+$/, '')}K`;
  return `${Math.round(value).toLocaleString('en-US')}`;
}

function formatDay(timestampSeconds: number): string {
  return new Date(timestampSeconds * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Holder growth over time, from the CoinGecko holders chart (Beta,
 * Analyst+). Hides entirely when the endpoint has no data for this
 * token — same graceful pattern as SmartMoneyPanel.
 */
export function HoldersChart({ tokenAddress }: HoldersChartProps) {
  const [days, setDays] = useState<HoldersChartDays>('30');
  const [chart, setChart] = useState<HoldersChart | null>(null);
  const [loading, setLoading] = useState(true);
  const [hovered, setHovered] = useState<number | null>(null);
  // Area fill fades in (opacity transition) each time new points arrive;
  // the line itself replays .chart-draw via key={days} below.
  const [areaOpacity, setAreaOpacity] = useState(0);

  const fetchChart = useCallback(async (d: HoldersChartDays) => {
    try {
      const response = await fetch(
        `/api/token/${encodeURIComponent(tokenAddress)}/holders?days=${d}`,
      );
      const data: unknown = await response.json();
      if (
        typeof data !== 'object' ||
        data === null ||
        !('data' in data) ||
        typeof (data as { data?: unknown }).data !== 'object' ||
        (data as { data?: unknown }).data === null
      ) {
        setChart(null);
        return;
      }
      const parsed = (data as { data: HoldersChart }).data;
      const points = Array.isArray(parsed.points)
        ? parsed.points.filter(
            (p) => p && Number.isFinite(p.time) && Number.isFinite(p.holders) && p.holders >= 0,
          )
        : [];
      setChart(points.length >= 2 ? { ...parsed, points } : null);
    } catch {
      setChart(null);
    } finally {
      setLoading(false);
    }
  }, [tokenAddress]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chart fetch: all setState calls happen after the awaited network response, not synchronously.
    void fetchChart(days);
  }, [fetchChart, days]);

  // Area fade-in: once new points are in, fade the fill from 0 to 1.
  // The opacity is reset to 0 in the range button below, so switching
  // 7D/30D/Max replays the fade (the skeleton covers the gap in between).
  useEffect(() => {
    if (!chart) return;
    const raf = requestAnimationFrame(() => setAreaOpacity(1));
    return () => cancelAnimationFrame(raf);
  }, [chart]);

  if (loading) return <SkeletonChart />;

  // No data (unsupported token, wrong plan, or empty series): hide the
  // whole panel instead of showing an error box.
  if (!chart) return null;

  const { points } = chart;
  const first = points[0];
  const last = points[points.length - 1];
  const delta = last.holders - first.holders;
  const changePct = first.holders > 0 ? (delta / first.holders) * 100 : null;
  const trendUp = delta >= 0;
  const hoveredPoint = hovered !== null ? points[hovered] : null;

  const allHolders = points.map((p) => p.holders);
  const minHolders = Math.min(...allHolders);
  const maxHolders = Math.max(...allHolders);
  const range = maxHolders - minHolders || maxHolders || 1;
  const padding = range * 0.1;
  const chartMinY = Math.max(0, minHolders - padding);
  const chartMaxY = maxHolders + padding;
  const chartHeight = 220;
  const chartWidth = Math.max(640, points.length * 24);

  const scaleX = (index: number) =>
    48 + (index / Math.max(points.length - 1, 1)) * (chartWidth - 68);
  const scaleY = (holders: number) =>
    12 + (1 - (holders - chartMinY) / (chartMaxY - chartMinY)) * (chartHeight - 24);

  const activeDays = DAY_OPTIONS.find((o) => o.value === days) ?? DAY_OPTIONS[1];
  const lineColor = trendUp ? '#16C784' : '#EA3943';

  return (
    <section aria-label="Holders chart" className="glass-card animate-fade-up p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="section-title">Holders</p>
          <h2 className="mt-1 text-lg font-semibold">Holder growth</h2>
        </div>
        <div className="flex gap-2" role="tablist" aria-label="Holders chart range">
          {DAY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={days === opt.value}
              onClick={() => { setLoading(true); setAreaOpacity(0); setDays(opt.value); }}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors duration-200 ${
                days === opt.value
                  ? 'bg-gradient-to-r from-solana to-solana-green text-white'
                  : 'text-muted hover:bg-overlay hover:text-text'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-2 text-sm text-body">
        <span className="font-bold text-text tabular-nums">
          {formatHolders(chart.currentHolders ?? last.holders)} holders
        </span>{' '}
        {changePct !== null && (
          <span className={trendUp ? 'pill-up' : 'pill-down'}>
            {trendUp ? '▲' : '▼'} {Math.abs(changePct).toFixed(1)}% ({delta >= 0 ? '+' : ''}
            {formatHolders(delta)})
          </span>
        )}{' '}
        <span className="text-muted">
          over {days === 'max' ? 'the full history' : `the last ${days} days`}
        </span>
        {chart.top10Share !== null && (
          <span className="text-muted">
            {' '}· Top 10 hold {chart.top10Share.toFixed(1)}% of supply today.
          </span>
        )}
      </p>

      {hoveredPoint && (
        <div className="mb-3 mt-3 flex flex-wrap gap-x-5 gap-y-1 rounded-lg border border-border bg-overlay px-4 py-2 text-xs text-body">
          <span>{formatDay(hoveredPoint.time)}</span>
          <span>
            Holders <b className="text-text tabular-nums">{formatHolders(hoveredPoint.holders)}</b>
          </span>
        </div>
      )}

      <div className="mt-4 overflow-x-auto rounded-xl bg-ink-2 p-3">
        <svg
          width={chartWidth}
          height={chartHeight + 56}
          style={{ display: 'block' }}
          onMouseLeave={() => setHovered(null)}
          role="img"
          aria-label={`Holders chart, ${points.length} points over ${activeDays.hint}`}
        >
          <defs>
            <linearGradient id="holdersArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={lineColor} stopOpacity="0.25" />
              <stop offset="100%" stopColor={lineColor} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = scaleY(chartMinY + (chartMaxY - chartMinY) * ratio);
            const value = chartMinY + (chartMaxY - chartMinY) * ratio;
            return (
              <g key={ratio}>
                <line x1="48" y1={y} x2={chartWidth - 20} y2={y} stroke="#232A33" strokeWidth="0.5" />
                <text x="42" y={y + 4} fontSize="10" fill="#6B7684" textAnchor="end">
                  {formatHolders(value)}
                </text>
              </g>
            );
          })}
          {/* Area under the line */}
          <path
            d={`M ${scaleX(0)} ${scaleY(points[0].holders)} ${points.map((p, i) => `L ${scaleX(i)} ${scaleY(p.holders)}`).join(' ')} L ${scaleX(points.length - 1)} ${chartHeight + 12} L ${scaleX(0)} ${chartHeight + 12} Z`}
            fill="url(#holdersArea)"
            style={{ opacity: areaOpacity, transition: 'opacity 300ms ease-out' }}
          />
          {/* Line */}
          <path
            key={days}
            d={`M ${scaleX(0)} ${scaleY(points[0].holders)} ${points.map((p, i) => `L ${scaleX(i)} ${scaleY(p.holders)}`).join(' ')}`}
            pathLength={1}
            className="chart-draw"
            fill="none"
            stroke={lineColor}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {/* Hover targets + points */}
          {points.map((p, idx) => {
            const x = scaleX(idx);
            const y = scaleY(p.holders);
            return (
              <g key={idx} onMouseEnter={() => setHovered(idx)} opacity={hovered === null || hovered === idx ? 1 : 0.55}>
                <circle cx={x} cy={y} r={hovered === idx ? 5 : 3} fill={lineColor} stroke="#0B0E11" strokeWidth="1.5" />
                <rect x={x - 10} y={0} width="20" height={chartHeight + 12} fill="transparent" />
              </g>
            );
          })}
          <text x="48" y={chartHeight + 30} fontSize="11" fill="#6B7684">
            {formatDay(first.time)}
          </text>
          <text x={chartWidth - 20} y={chartHeight + 30} fontSize="11" fill="#6B7684" textAnchor="end">
            {formatDay(last.time)}
          </text>
          <text x={chartWidth / 2} y={chartHeight + 48} fontSize="12" fill="#6B7684" textAnchor="middle">
            {days === 'max' ? 'Full history (weekly)' : `Last ${days} days (${activeDays.hint})`}
          </text>
        </svg>
      </div>

      <p className="mt-4 text-center text-xs text-muted">
        Source: CoinGecko holders chart (Beta, Analyst plan or above). Growing holders usually means
        the community is widening — but a rising count alone is not a buy signal.
      </p>
    </section>
  );
}
