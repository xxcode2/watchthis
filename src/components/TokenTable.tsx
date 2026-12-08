'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { NormalizedPool } from '@/lib/types';
import { formatAge, formatLargeNumber, formatPercent } from '@/lib/format';
import { formatPriceFull } from '@/components/display-format';
import { usePrevious } from '@/lib/motion';
import { detectLookalike } from '@/lib/token-quality';

type Pool = NormalizedPool;

interface TokenTableProps {
  pools: Pool[];
  columns: ('token' | 'price' | 'change24h' | 'volume24h' | 'liquidity' | 'fdv' | 'age')[];
  onStarClick?: (pool: Pool) => void;
  isStarred?: (poolAddress: string) => boolean;
  showAge?: boolean;
  // Initial sort when the table mounts. The Market section passes a
  // per-tab default (Top Gainers: biggest change first, Top Losers:
  // deepest drop first) and remounts the table per tab via key, so the
  // default applies on every tab switch. Without this the table always
  // falls back to price desc and silently overrides the caller's order.
  defaultSortKey?: SortKey;
  defaultSortDir?: SortDir;
}

type SortKey = 'price' | 'change24h' | 'volume24h' | 'liquidity' | 'fdv';
type SortDir = 'asc' | 'desc';

function StarButton({ filled, onClick, label }: { filled: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={filled}
      className={`flex min-h-10 min-w-10 items-center justify-center rounded-md p-2 transition-colors duration-200 ${
        filled ? 'text-amber-400' : 'text-muted hover:text-amber-300'
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path strokeLinejoin="round" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9 2.9-6z" />
      </svg>
    </button>
  );
}

function TokenAvatar({ pool }: { pool: Pool }) {
  const token = pool.base_token;
  const [failed, setFailed] = useState(false);
  if (token?.image && !failed) {
    return (
      <Image
        src={token.image}
        alt=""
        width={32}
        height={32}
        unoptimized
        onError={() => setFailed(true)}
        className="h-8 w-8 shrink-0 rounded-full bg-surface-2 object-cover ring-1 ring-border"
      />
    );
  }
  const initial = (token?.symbol?.[0] ?? token?.name?.[0] ?? '?').toUpperCase();
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-solana/10 text-sm font-bold text-solana-soft ring-1 ring-solana/25">
      {initial}
    </span>
  );
}

function num(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/**
 * Flash direction for a value vs its previous render: 'up' / 'down' /
 * null (first mount, unchanged, or either side missing). Only the cell
 * whose value actually changed flashes.
 */
function flashClass(
  value: number | null | undefined,
  prev: number | null | undefined,
): 'animate-flash-up' | 'animate-flash-down' | undefined {
  if (prev === undefined || prev === null || value === null || value === undefined) return undefined;
  if (value === prev) return undefined;
  return value > prev ? 'animate-flash-up' : 'animate-flash-down';
}

function TokenRow({
  pool,
  index,
  columns,
  onStarClick,
  isStarred,
  showAge,
}: {
  pool: Pool;
  index: number;
  columns: TokenTableProps['columns'];
  onStarClick?: (pool: Pool) => void;
  isStarred?: (poolAddress: string) => boolean;
  showAge: boolean;
}) {
  const token = pool.base_token;
  const { text: changeText, color: changeColor } = formatPercent(pool.price_change_percentage_24h);
  const starred = isStarred?.(pool.address) ?? false;
  // Impersonation flag: the symbol looks like a protected one (USDT,
  // SOL, ...) but uses non-Latin lookalike characters. The row stays
  // visible — the badge is the warning.
  const lookalike = detectLookalike(token?.symbol);
  const prevPrice = usePrevious(pool.price_usd);
  const prevChange = usePrevious(pool.price_change_percentage_24h);
  const priceFlash = flashClass(pool.price_usd, prevPrice);
  const changeFlash = flashClass(pool.price_change_percentage_24h, prevChange);
  return (
    <tr
      className="animate-row-in border-b border-border transition-colors duration-200 last:border-0 hover:bg-overlay"
      style={{ animationDelay: `${Math.min(index, 9) * 25}ms` }}
    >
      {onStarClick && (
        <td className="px-3 py-4 text-center">
          <StarButton
            filled={starred}
            onClick={() => onStarClick(pool)}
            label={starred ? `Remove ${token?.symbol ?? 'token'} from watchlist` : `Add ${token?.symbol ?? 'token'} to watchlist`}
          />
        </td>
      )}
      {columns.includes('token') && (
        <td className="px-4 py-4">
          <Link href={`/token/${pool.address}`} className="group flex items-center gap-3">
            <TokenAvatar pool={pool} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-text group-hover:underline">
                {token?.name ?? 'Unknown Token'}
              </span>
              <span className="block text-xs text-muted">
                {(token?.symbol ?? 'UNKNOWN').toUpperCase()}
                {pool.dex ? ` · ${pool.dex}` : ''}
                {lookalike && (
                  <span
                    title="This symbol looks like a well-known token but uses non-Latin lookalike characters — possible impersonation."
                    className="ml-1.5 rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-400"
                  >
                    Possible impersonation
                  </span>
                )}
              </span>
            </span>
          </Link>
        </td>
      )}
      {columns.includes('price') && (
        <td className="px-4 py-4 text-right font-mono font-medium tabular-nums text-text">
          {/* key remounts the span on value change so the flash
              animation re-triggers; unchanged cells never flash.
              flash-cell gives the tint a visible chip to sit on. */}
          <span key={String(pool.price_usd)} className={`flash-cell ${priceFlash ?? ''}`}>
            {formatPriceFull(pool.price_usd)}
          </span>
        </td>
      )}
      {columns.includes('change24h') && (
        <td className="px-4 py-4 text-right">
          <span key={String(pool.price_change_percentage_24h)} className={`flash-cell ${changeFlash ?? ''}`}>
            <span className={changeColor === 'green' ? 'pill-up' : changeColor === 'red' ? 'pill-down' : 'text-xs font-bold tabular-nums text-muted'}>
              {changeColor === 'green' ? '▲ ' : changeColor === 'red' ? '▼ ' : ''}
              {changeText}
            </span>
          </span>
        </td>
      )}
      {columns.includes('volume24h') && (
        <td className="px-4 py-4 text-right font-mono tabular-nums text-muted">{formatLargeNumber(pool.volume_usd_24h)}</td>
      )}
      {columns.includes('liquidity') && (
        <td className="px-4 py-4 text-right font-mono tabular-nums text-muted">{formatLargeNumber(pool.liquidity_usd)}</td>
      )}
      {columns.includes('fdv') && (
        <td className="px-4 py-4 text-right font-mono tabular-nums text-muted">{formatLargeNumber(pool.fdv_usd)}</td>
      )}
      {columns.includes('age') && showAge && (
        <td className="px-4 py-4 text-right text-sm text-muted">{formatAge(pool.created_at)}</td>
      )}
    </tr>
  );
}

export function TokenTable({ pools, columns, onStarClick, isStarred, showAge = false, defaultSortKey = 'price', defaultSortDir = 'desc' }: TokenTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>(defaultSortKey);
  const [sortDir, setSortDir] = useState<SortDir>(defaultSortDir);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const sortedPools = useMemo(() => {
    const sorted = [...(pools ?? [])];
    const valueFor = (p: Pool, key: SortKey): number => {
      switch (key) {
        case 'price': return num(p.price_usd);
        case 'change24h': return num(p.price_change_percentage_24h);
        case 'volume24h': return num(p.volume_usd_24h);
        case 'liquidity': return num(p.liquidity_usd);
        case 'fdv': return num(p.fdv_usd);
      }
    };
    sorted.sort((a, b) => {
      const diff = valueFor(a, sortKey) - valueFor(b, sortKey);
      return sortDir === 'asc' ? diff : -diff;
    });
    return sorted;
  }, [pools, sortKey, sortDir]);

  const renderHeader = (label: string, key: SortKey) => {
    const isActive = sortKey === key;
    return (
      <button
        type="button"
        onClick={() => handleSort(key)}
        className="ml-auto flex items-center gap-1 whitespace-nowrap uppercase transition-colors hover:text-text"
      >
        {label}
        {isActive && (
          <svg viewBox="0 0 24 24" className="h-3 w-3 text-solana" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {sortDir === 'asc' ? <path d="M6 15l6-6 6 6" /> : <path d="M6 9l6 6 6-6" />}
          </svg>
        )}
      </button>
    );
  };

  if (sortedPools.length === 0) {
    return (
      <div className="glass-card p-4">
        <p className="text-sm text-muted">No data yet — check back in a minute</p>
      </div>
    );
  }

  return (
    <div className="glass-card overflow-hidden">
      <div className="overflow-x-auto">
        {/* min-w keeps every column readable and the horizontal scroll
            well-defined on narrow screens; on desktop the table is w-full.
            Root cause of the clipped Volume column: in the old half-width
            layout the table's intrinsic width (~618px for the losers list,
            driven by the untruncated token-name min-content) exceeded the
            ~604px column, so the last column sat past the card edge. */}
        <table className="w-full min-w-[600px] border-collapse">
          <thead className="bg-ink-2">
            <tr className="border-b border-border">
              {onStarClick && <th className="sticky top-14 z-10 w-12 bg-ink-2 px-3 py-3.5" aria-label="Watchlist" />}
              {columns.includes('token') && (
                <th className="sticky top-14 z-10 whitespace-nowrap bg-ink-2 px-4 py-3.5 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Token</th>
              )}
              {columns.includes('price') && (
                <th className="sticky top-14 z-10 whitespace-nowrap bg-ink-2 px-4 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{renderHeader('Price', 'price')}</th>
              )}
              {columns.includes('change24h') && (
                <th className="sticky top-14 z-10 whitespace-nowrap bg-ink-2 px-4 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{renderHeader('24h Change', 'change24h')}</th>
              )}
              {columns.includes('volume24h') && (
                <th className="sticky top-14 z-10 whitespace-nowrap bg-ink-2 px-4 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{renderHeader('Volume 24h', 'volume24h')}</th>
              )}
              {columns.includes('liquidity') && (
                <th className="sticky top-14 z-10 whitespace-nowrap bg-ink-2 px-4 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{renderHeader('Liquidity', 'liquidity')}</th>
              )}
              {columns.includes('fdv') && (
                <th className="sticky top-14 z-10 whitespace-nowrap bg-ink-2 px-4 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{renderHeader('FDV', 'fdv')}</th>
              )}
              {columns.includes('age') && showAge && (
                <th className="sticky top-14 z-10 whitespace-nowrap bg-ink-2 px-4 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Age</th>
              )}
            </tr>
          </thead>
          <tbody>
            {/* Rows stay keyed by pool id, so the 60s refresh does NOT
                replay the row-in animation — only mount / tab switch does. */}
            {sortedPools.map((pool, i) => (
              <TokenRow
                key={pool.id}
                pool={pool}
                index={i}
                columns={columns}
                onStarClick={onStarClick}
                isStarred={isStarred}
                showAge={showAge}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
