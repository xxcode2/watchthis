'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { NormalizedPool } from '@/lib/types';
import { formatAge, formatLargeNumber, formatPercent, formatPrice } from '@/lib/format';

type Pool = NormalizedPool;

interface TokenTableProps {
  pools: Pool[];
  columns: ('token' | 'price' | 'change24h' | 'volume24h' | 'liquidity' | 'fdv' | 'age')[];
  onStarClick?: (pool: Pool) => void;
  isStarred?: (poolAddress: string) => boolean;
  showAge?: boolean;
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
      className={`flex min-h-10 min-w-10 items-center justify-center rounded-md p-2 transition-all duration-200 active:scale-95 ${
        filled ? 'text-amber-400' : 'text-faint hover:text-amber-300'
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
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand/30 to-brand-glow/10 text-sm font-bold text-brand-soft ring-1 ring-brand/30">
      {initial}
    </span>
  );
}

function num(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function TokenTable({ pools, columns, onStarClick, isStarred, showAge = false }: TokenTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('price');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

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
      <button type="button" onClick={() => handleSort(key)} className="ml-auto flex items-center gap-1 transition-colors hover:text-text">
        {label}
        {isActive && <span className="text-brand">{sortDir === 'asc' ? '▲' : '▼'}</span>}
      </button>
    );
  };

  if (sortedPools.length === 0) {
    return (
      <div className="glass-card p-10 text-center">
        <span aria-hidden="true" className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-overlay ring-1 ring-border">
          <svg viewBox="0 0 24 24" className="h-5 w-5 text-muted" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.3-4.3" />
          </svg>
        </span>
        <p className="font-semibold text-text">No pools available</p>
        <p className="mt-1 text-sm text-muted">Try refreshing, or check back in a minute.</p>
      </div>
    );
  }

  return (
    <div className="glass-card animate-fade-up overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-border bg-overlay">
              {onStarClick && <th className="w-12 px-3 py-3.5" aria-label="Watchlist" />}
              {columns.includes('token') && (
                <th className="px-4 py-3.5 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Token</th>
              )}
              {columns.includes('price') && (
                <th className="px-4 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{renderHeader('Price', 'price')}</th>
              )}
              {columns.includes('change24h') && (
                <th className="px-4 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{renderHeader('24h Change', 'change24h')}</th>
              )}
              {columns.includes('volume24h') && (
                <th className="px-4 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{renderHeader('Volume 24h', 'volume24h')}</th>
              )}
              {columns.includes('liquidity') && (
                <th className="px-4 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{renderHeader('Liquidity', 'liquidity')}</th>
              )}
              {columns.includes('fdv') && (
                <th className="px-4 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{renderHeader('FDV', 'fdv')}</th>
              )}
              {columns.includes('age') && showAge && (
                <th className="px-4 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Age</th>
              )}
            </tr>
          </thead>
          <tbody>
            {sortedPools.map((pool, idx) => {
              const token = pool.base_token;
              const { text: changeText, color: changeColor } = formatPercent(pool.price_change_percentage_24h);
              const starred = isStarred?.(pool.address) ?? false;
              return (
                <tr
                  key={pool.id}
                  className="animate-fade-up border-b border-border transition-colors last:border-0 hover:bg-overlay active:bg-overlay"
                  style={{ animationDelay: `${Math.min(idx, 12) * 35}ms` }}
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
                          <span className="block truncate font-semibold text-text transition-colors group-hover:text-brand-soft">
                            {token?.name ?? 'Unknown Token'}
                          </span>
                          <span className="block text-xs text-muted">
                            {(token?.symbol ?? 'UNKNOWN').toUpperCase()}
                            {pool.dex ? ` · ${pool.dex}` : ''}
                          </span>
                        </span>
                      </Link>
                    </td>
                  )}
                  {columns.includes('price') && (
                    <td className="px-4 py-4 text-right font-medium tabular-nums text-text">{formatPrice(pool.price_usd)}</td>
                  )}
                  {columns.includes('change24h') && (
                    <td className="px-4 py-4 text-right">
                      <span className={changeColor === 'green' ? 'pill-up' : changeColor === 'red' ? 'pill-down' : 'pill-flat'}>
                        {changeText}
                      </span>
                    </td>
                  )}
                  {columns.includes('volume24h') && (
                    <td className="px-4 py-4 text-right tabular-nums text-body">{formatLargeNumber(pool.volume_usd_24h)}</td>
                  )}
                  {columns.includes('liquidity') && (
                    <td className="px-4 py-4 text-right tabular-nums text-body">{formatLargeNumber(pool.liquidity_usd)}</td>
                  )}
                  {columns.includes('fdv') && (
                    <td className="px-4 py-4 text-right tabular-nums text-body">{formatLargeNumber(pool.fdv_usd)}</td>
                  )}
                  {columns.includes('age') && showAge && (
                    <td className="px-4 py-4 text-right text-sm text-muted">{formatAge(pool.created_at)}</td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
