'use client';

import { useState } from 'react';
import type { NormalizedPool } from '@/lib/types';

/**
 * Scatter plot: Liquidity vs 24h volume, log-log (trading-screener
 * study §1.4). Pure SVG — no chart library. Data is the screen result
 * the page already has; no new calls.
 *
 * - Both axes are log10. Grid lines sit on each order of magnitude
 *   ($10K, $100K, $1M …).
 * - Pools under $10K on either axis are NOT drawn (they would crush
 *   the readable range) — the note under the chart says so.
 * - Pools in the top-8 decision log are drawn as the token logo with
 *   a green pick ring (#16C784) + symbol label; the rest are dots.
 * - Labels never overlap: each label is shifted down 14px at a time
 *   until its box clears the labels already placed (recipe rule).
 * - Clicking a top-8 logo selects that candidate — the same selection
 *   the score rows and the decision log use (see the build note for
 *   the shared-selection contract).
 */

export const SCATTER_WIDTH = 720;
export const SCATTER_HEIGHT = 260;
/** Pools under $10K on an axis are not drawn. */
export const SCATTER_FLOOR_USD = 10_000;

const PAD = { left: 46, right: 12, top: 12, bottom: 26 };
/** Label box used for the anti-overlap check (recipe: 70×14px). */
const LABEL_H = 14;

export interface ScatterPoint {
  pool: NormalizedPool;
  x: number;
  y: number;
  isTop: boolean;
}

export interface ScatterLabel {
  pool: NormalizedPool;
  x: number;
  y: number;
  text: string;
}

export interface ScatterTick {
  value: number;
  pos: number;
  label: string;
}

export interface ScatterLayout {
  points: ScatterPoint[];
  labels: ScatterLabel[];
  xTicks: ScatterTick[];
  yTicks: ScatterTick[];
  drawn: number;
  hidden: number;
}

function compactUsd(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toString().replace(/\.0$/, '')}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toString().replace(/\.0$/, '')}M`;
  return `$${value / 1_000}K`;
}

function log10(n: number): number {
  return Math.log10(n);
}

/**
 * Pure layout: log positions, ticks and non-overlapping labels for a
 * screen result. Returns null when nothing is drawable (no pool
 * clears $10K on both axes) — the component then shows the empty
 * note instead of an empty chart.
 */
export function scatterLayout(
  pools: NormalizedPool[],
  topAddresses: ReadonlySet<string>,
  width: number = SCATTER_WIDTH,
  height: number = SCATTER_HEIGHT,
): ScatterLayout | null {
  const plotW = width - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;
  const floorLog = log10(SCATTER_FLOOR_USD);

  const drawable = pools.filter(
    (p) => p.liquidity_usd >= SCATTER_FLOOR_USD && p.volume_usd_24h >= SCATTER_FLOOR_USD,
  );
  if (drawable.length === 0) return null;

  const maxLiq = Math.max(...drawable.map((p) => p.liquidity_usd));
  const maxVol = Math.max(...drawable.map((p) => p.volume_usd_24h));
  const xMax = Math.max(5, Math.ceil(log10(maxLiq)));
  const yMax = Math.max(5, Math.ceil(log10(maxVol)));

  const x = (v: number) => PAD.left + ((log10(v) - floorLog) / (xMax - floorLog)) * plotW;
  const y = (v: number) => PAD.top + plotH - ((log10(v) - floorLog) / (yMax - floorLog)) * plotH;

  const ticks = (max: number, pos: (v: number) => number): ScatterTick[] => {
    const out: ScatterTick[] = [];
    for (let m = Math.ceil(floorLog); m <= max; m += 1) {
      const value = 10 ** m;
      out.push({ value, pos: pos(value), label: compactUsd(value) });
    }
    return out;
  };

  const points: ScatterPoint[] = drawable.map((pool) => ({
    pool,
    x: x(pool.liquidity_usd),
    y: y(pool.volume_usd_24h),
    isTop: topAddresses.has(pool.address),
  }));

  // Labels for the top-8 only, placed right of the logo and shifted
  // down until the box clears every label placed before it.
  const placed: { x: number; y: number; w: number; h: number }[] = [];
  const labels: ScatterLabel[] = [];
  for (const point of points) {
    if (!point.isTop) continue;
    const text = (point.pool.base_token?.symbol ?? 'UNKNOWN').toUpperCase();
    const w = text.length * 7 + 4;
    const baseX = point.x + 14;
    const baseY = point.y + 4;
    const offsets = [0, LABEL_H, LABEL_H * 2, LABEL_H * 3, -LABEL_H, -LABEL_H * 2];
    for (const dy of offsets) {
      const box = { x: baseX, y: baseY + dy - 11, w, h: LABEL_H };
      const overlaps = placed.some(
        (b) => box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y,
      );
      if (!overlaps) {
        placed.push(box);
        labels.push({ pool: point.pool, x: baseX, y: baseY + dy, text });
        break;
      }
    }
    // No offset clears the neighbours: the logo stays, the label is
    // dropped rather than drawn on top of another label.
  }

  return {
    points,
    labels,
    xTicks: ticks(xMax, x),
    yTicks: ticks(yMax, y),
    drawn: drawable.length,
    hidden: pools.length - drawable.length,
  };
}

export function ScreenerScatter({
  pools,
  topAddresses,
  selected,
  onSelect,
}: {
  pools: NormalizedPool[];
  topAddresses: ReadonlySet<string>;
  selected?: string | null;
  onSelect?: (poolAddress: string) => void;
}) {
  const [failedLogos, setFailedLogos] = useState<ReadonlySet<string>>(new Set());
  const layout = scatterLayout(pools, topAddresses);

  if (layout === null) {
    return (
      <section aria-label="Liquidity vs volume" className="glass-card p-6">
        <p className="section-title">Liquidity vs volume</p>
        <p className="mt-1 text-sm text-muted">
          No pool on this page clears $10K liquidity and $10K 24h volume, so there is nothing to plot.
        </p>
      </section>
    );
  }

  const labelByPool = new Map(layout.labels.map((l) => [l.pool.address, l]));

  return (
    <section aria-label="Liquidity vs volume" className="glass-card p-6">
      <p className="section-title">Liquidity vs volume</p>
      <h2 className="mt-1 text-lg font-bold">Where the checked pools sit</h2>
      <p className="mt-1 text-sm text-muted">
        Log scale, both axes. Green rings are the top-8 candidates from the decision log — click one to
        select it. Pools under $10K on either axis are not drawn
        {layout.hidden > 0 ? ` (${layout.hidden} hidden)` : ''}.
      </p>
      <div className="mt-4 overflow-x-auto">
        <svg
          viewBox={`0 0 ${SCATTER_WIDTH} ${SCATTER_HEIGHT}`}
          className="h-auto min-w-[560px] w-full"
          role="img"
          aria-label={`Scatter plot of ${layout.drawn} pools: liquidity versus 24h volume, log scale. ${layout.labels.length} top candidates labelled.`}
        >
          {/* Grid + axis labels */}
          {layout.xTicks.map((t) => (
            <g key={`x-${t.value}`}>
              <line
                x1={t.pos}
                y1={PAD.top}
                x2={t.pos}
                y2={SCATTER_HEIGHT - PAD.bottom}
                stroke="#232A33"
                strokeWidth="1"
              />
              <text x={t.pos} y={SCATTER_HEIGHT - 8} textAnchor="middle" fontSize="10" fill="#8A94A6">
                {t.label}
              </text>
            </g>
          ))}
          {layout.yTicks.map((t) => (
            <g key={`y-${t.value}`}>
              <line
                x1={PAD.left}
                y1={t.pos}
                x2={SCATTER_WIDTH - PAD.right}
                y2={t.pos}
                stroke="#232A33"
                strokeWidth="1"
              />
              <text x={PAD.left - 6} y={t.pos + 3} textAnchor="end" fontSize="10" fill="#8A94A6">
                {t.label}
              </text>
            </g>
          ))}
          <text
            x={12}
            y={PAD.top + (SCATTER_HEIGHT - PAD.top - PAD.bottom) / 2}
            textAnchor="middle"
            fontSize="10"
            fill="#8A94A6"
            transform={`rotate(-90 12 ${PAD.top + (SCATTER_HEIGHT - PAD.top - PAD.bottom) / 2})`}
          >
            24h volume →
          </text>

          {/* Dots for the pools that were not checked */}
          {layout.points
            .filter((p) => !p.isTop)
            .map((p) => (
              <circle key={p.pool.address} cx={p.x} cy={p.y} r="3.5" fill="#64748b" opacity="0.8">
                <title>
                  {(p.pool.base_token?.symbol ?? 'UNKNOWN').toUpperCase()}: $
                  {Math.round(p.pool.liquidity_usd).toLocaleString('en-US')} liquidity, $
                  {Math.round(p.pool.volume_usd_24h).toLocaleString('en-US')} 24h volume
                </title>
              </circle>
            ))}

          {/* Top-8: logo + pick ring (+ label, anti-overlap) */}
          {layout.points
            .filter((p) => p.isTop)
            .map((p, i) => {
              const token = p.pool.base_token;
              const symbol = (token?.symbol ?? 'UNKNOWN').toUpperCase();
              const label = labelByPool.get(p.pool.address);
              const clipId = `sct-clip-${i}`;
              const logoFailed = failedLogos.has(p.pool.address);
              const isSelected = selected === p.pool.address;
              return (
                <g
                  key={p.pool.address}
                  onClick={() => onSelect?.(p.pool.address)}
                  className={onSelect ? 'cursor-pointer' : undefined}
                  role={onSelect ? 'button' : undefined}
                  aria-label={onSelect ? `Select ${symbol}` : undefined}
                >
                  <title>
                    {symbol}: ${Math.round(p.pool.liquidity_usd).toLocaleString('en-US')} liquidity, $
                    {Math.round(p.pool.volume_usd_24h).toLocaleString('en-US')} 24h volume
                    {isSelected ? ' (selected)' : ''}
                  </title>
                  <clipPath id={clipId}>
                    <circle cx={p.x} cy={p.y} r="11" />
                  </clipPath>
                  {token?.image && !logoFailed ? (
                    <image
                      href={token.image}
                      x={p.x - 11}
                      y={p.y - 11}
                      width="22"
                      height="22"
                      clipPath={`url(#${clipId})`}
                      onError={() =>
                        setFailedLogos((prev) => new Set(prev).add(p.pool.address))
                      }
                    />
                  ) : (
                    <g clipPath={`url(#${clipId})`}>
                      <rect x={p.x - 11} y={p.y - 11} width="22" height="22" fill="#1E242E" />
                      <text
                        x={p.x}
                        y={p.y + 4}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="bold"
                        fill="#E6EAF0"
                      >
                        {(token?.symbol?.[0] ?? token?.name?.[0] ?? '?').toUpperCase()}
                      </text>
                    </g>
                  )}
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="11"
                    fill="none"
                    stroke={isSelected ? '#E6EAF0' : '#16C784'}
                    strokeWidth={isSelected ? 3 : 2}
                  />
                  {label && (
                    <text x={label.x} y={label.y} fontSize="11" fontWeight="600" fill="#E6EAF0">
                      {label.text}
                    </text>
                  )}
                </g>
              );
            })}
        </svg>
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span>
          <span aria-hidden="true" className="mr-1 inline-block h-2.5 w-2.5 rounded-full border-2 border-brand align-middle" />
          Checked (top 8)
        </span>
        <span>
          <span aria-hidden="true" className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-[#64748b] align-middle" />
          Screened, not checked
        </span>
        <span>$10K floor on both axes</span>
        <span>X: Liquidity · Y: 24h volume</span>
        {layout.hidden > 0 && <span>{layout.hidden} pool{layout.hidden === 1 ? '' : 's'} hidden below the floor</span>}
      </p>
    </section>
  );
}
