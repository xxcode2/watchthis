'use client';

import Link from 'next/link';
import { useState, useMemo } from 'react';
import { formatPrice, formatLargeNumber, formatPercent, formatRelativeTime, getPoolAgeMinutes } from '@/lib/format';

interface Pool {
  id: string;
  address: string;
  base_token: {
    id: string;
    symbol: string;
    name: string;
    image?: string;
  };
  price_usd: number;
  price_change_percentage_24h: number;
  volume_usd_24h: number;
  liquidity_usd: number;
  fdv_usd: number;
  created_at?: string;
}

interface TokenTableProps {
  pools: Pool[];
  columns: ('token' | 'price' | 'change24h' | 'volume24h' | 'liquidity' | 'fdv' | 'age')[];
  sortable?: boolean;
  onStarClick?: (address: string) => void;
  isStarred?: (address: string) => boolean;
  showAge?: boolean;
}

type SortKey = 'token' | 'price' | 'change24h' | 'volume24h' | 'liquidity' | 'fdv';
type SortDir = 'asc' | 'desc';

export function TokenTable({
  pools,
  columns,
  sortable = true,
  onStarClick,
  isStarred,
  showAge = false,
}: TokenTableProps) {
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
    const sorted = [...pools];
    sorted.sort((a, b) => {
      let aVal: number, bVal: number;

      switch (sortKey) {
        case 'price':
          aVal = a.price_usd;
          bVal = b.price_usd;
          break;
        case 'change24h':
          aVal = a.price_change_percentage_24h;
          bVal = b.price_change_percentage_24h;
          break;
        case 'volume24h':
          aVal = a.volume_usd_24h;
          bVal = b.volume_usd_24h;
          break;
        case 'liquidity':
          aVal = a.liquidity_usd;
          bVal = b.liquidity_usd;
          break;
        case 'fdv':
          aVal = a.fdv_usd;
          bVal = b.fdv_usd;
          break;
        default:
          return 0;
      }

      return sortDir === 'asc' ? aVal - bVal : bVal - aVal;
    });

    return sorted;
  }, [pools, sortKey, sortDir]);

  const renderHeader = (label: string, key: SortKey) => {
    const isActive = sortKey === key;
    return (
      <button
        onClick={() => handleSort(key)}
        className="flex items-center gap-1 hover:text-[#F3F4F6] transition-colors"
      >
        {label}
        {sortable && isActive && (
          <span className="text-[#10B981]">{sortDir === 'asc' ? '▲' : '▼'}</span>
        )}
      </button>
    );
  };

  if (sortedPools.length === 0) {
    return (
      <div className="glass-card bg-gradient-to-br from-[#111827]/50 to-[#0F1419]/50 p-8 text-center">
        <p className="text-[#9CA3AF]">No pools available</p>
      </div>
    );
  }

  return (
    <div className="glass-card overflow-hidden fade-in">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-[#1F2937] bg-gradient-to-r from-[#0F1419]/50 to-[#111827]/50">
              {onStarClick && <th className="w-10 px-4 py-3" />}
              {columns.includes('token') && (
                <th className="text-left px-4 py-3 text-[#9CA3AF] text-sm font-semibold uppercase tracking-wider">
                  Token
                </th>
              )}
              {columns.includes('price') && (
                <th className="text-right px-4 py-3 text-[#9CA3AF] text-sm font-semibold uppercase tracking-wider">
                  {renderHeader('Price', 'price')}
                </th>
              )}
              {columns.includes('change24h') && (
                <th className="text-right px-4 py-3 text-[#9CA3AF] text-sm font-semibold uppercase tracking-wider">
                  {renderHeader('24h Change', 'change24h')}
                </th>
              )}
              {columns.includes('volume24h') && (
                <th className="text-right px-4 py-3 text-[#9CA3AF] text-sm font-semibold uppercase tracking-wider">
                  {renderHeader('Volume 24h', 'volume24h')}
                </th>
              )}
              {columns.includes('liquidity') && (
                <th className="text-right px-4 py-3 text-[#9CA3AF] text-sm font-semibold uppercase tracking-wider">
                  {renderHeader('Liquidity', 'liquidity')}
                </th>
              )}
              {columns.includes('fdv') && (
                <th className="text-right px-4 py-3 text-[#9CA3AF] text-sm font-semibold uppercase tracking-wider">
                  {renderHeader('FDV', 'fdv')}
                </th>
              )}
              {columns.includes('age') && showAge && (
                <th className="text-right px-4 py-3 text-[#9CA3AF] text-sm font-semibold uppercase tracking-wider">
                  Age
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {sortedPools.map((pool, idx) => {
              const ageMinutes = getPoolAgeMinutes(pool.created_at);
              const { text: changeText, color: changeColor } = formatPercent(
                pool.price_change_percentage_24h
              );

              return (
                <tr
                  key={pool.id}
                  className="border-b border-[#1F2937]/50 hover:bg-gradient-to-r hover:from-[#10B981]/5 hover:to-[#059669]/5 transition-all duration-300 hover:shadow-md hover:shadow-[#10B981]/10 group"
                  style={{ animationDelay: `${idx * 50}ms` }}
                >
                  {onStarClick && (
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => onStarClick(pool.address)}
                        className="text-lg hover:scale-125 transition-transform duration-300 group-hover:animate-bounce"
                      >
                        {isStarred?.(pool.address) ? '⭐' : '☆'}
                      </button>
                    </td>
                  )}
                  {columns.includes('token') && (
                    <td className="px-4 py-3">
                      <Link
                        href={`/token/${pool.address}`}
                        className="flex items-center gap-2 hover:underline group/token"
                      >
                        {pool.base_token.image && (
                          <img
                            src={pool.base_token.image}
                            alt={pool.base_token.name}
                            className="w-6 h-6 rounded-full group-hover/token:scale-110 transition-transform duration-300"
                          />
                        )}
                        <div>
                          <div className="font-semibold text-[#F3F4F6] group-hover/token:text-[#10B981] transition-colors">
                            {pool.base_token.name}
                          </div>
                          <div className="text-xs text-[#9CA3AF]">
                            {pool.base_token.symbol?.toUpperCase()}
                          </div>
                        </div>
                      </Link>
                    </td>
                  )}
                  {columns.includes('price') && (
                    <td className="text-right px-4 py-3 text-[#F3F4F6] font-mono tabular-nums group-hover:text-[#10B981] transition-colors">
                      {formatPrice(pool.price_usd)}
                    </td>
                  )}
                  {columns.includes('change24h') && (
                    <td
                      className={`text-right px-4 py-3 font-mono tabular-nums font-semibold transition-all duration-300 ${
                        changeColor === 'green'
                          ? 'text-[#10B981]'
                          : changeColor === 'red'
                            ? 'text-[#EF4444]'
                            : 'text-[#9CA3AF]'
                      }`}
                    >
                      {changeText}
                    </td>
                  )}
                  {columns.includes('volume24h') && (
                    <td className="text-right px-4 py-3 text-[#F3F4F6] font-mono tabular-nums group-hover:text-[#10B981] transition-colors">
                      {formatLargeNumber(pool.volume_usd_24h)}
                    </td>
                  )}
                  {columns.includes('liquidity') && (
                    <td className="text-right px-4 py-3 text-[#F3F4F6] font-mono tabular-nums group-hover:text-[#10B981] transition-colors">
                      {formatLargeNumber(pool.liquidity_usd)}
                    </td>
                  )}
                  {columns.includes('fdv') && (
                    <td className="text-right px-4 py-3 text-[#F3F4F6] font-mono tabular-nums group-hover:text-[#10B981] transition-colors">
                      {formatLargeNumber(pool.fdv_usd)}
                    </td>
                  )}
                  {columns.includes('age') && showAge && (
                    <td className="text-right px-4 py-3 text-[#9CA3AF] text-sm">
                      {ageMinutes ? `${ageMinutes}m ago` : 'N/A'}
                    </td>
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
