'use client';

import { formatLargeNumber, formatPercent } from '@/lib/format';
import type { Narratives } from '@/lib/types';

export function NarrativesCard({ data, loading }: { data: Narratives | null; loading: boolean }) {
  if (loading) {
    return (
      <section aria-label="Narrative rotation loading" className="glass-card animate-pulse-soft p-6">
        <div className="h-5 w-48 rounded bg-overlay-strong" />
        <div className="mt-3 h-7 w-2/3 rounded bg-overlay-strong" />
        <div className="mt-4 space-y-2">
          <div className="h-4 w-full rounded bg-overlay" />
          <div className="h-4 w-5/6 rounded bg-overlay" />
          <div className="h-4 w-4/6 rounded bg-overlay" />
        </div>
      </section>
    );
  }

  if (!data || data.sectors.length === 0) return null;

  const leader = data.sectors[0];
  const laggard = data.sectors[data.sectors.length - 1];
  const maxShare = Math.max(...data.sectors.map((s) => s.sharePct), 1);

  return (
    <section aria-label="Narrative rotation" className="glass-card animate-fade-up p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="section-title">Narrative Rotation</p>
          <h2 className="mt-1 text-xl font-bold sm:text-2xl">
            {leader.change24h !== null
              ? `${leader.name} leads rotation at ${formatPercent(leader.change24h).text} in 24h`
              : 'Which Solana sectors are moving'}
          </h2>
          <p className="mt-1 text-xs text-muted">
            Sector moves are the market-cap-weighted 24h change of each sector&apos;s top 10 coins · Data: CoinGecko
          </p>
        </div>
        <span className="text-xs text-muted">
          {data.sectors.length} sectors · {formatLargeNumber(data.totalMarketCap)} combined
        </span>
      </div>

      <ul className="mt-4 space-y-3">
        {data.sectors.map((sector) => {
          const change = formatPercent(sector.change24h);
          return (
            <li key={sector.id} className="grid grid-cols-[1fr_auto] items-center gap-2 sm:grid-cols-[160px_1fr_auto_auto]">
              <p className="truncate text-sm font-semibold">{sector.name}</p>
              <div className="hidden h-2 overflow-hidden rounded-full bg-overlay-strong sm:block" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-brand to-brand-deep"
                  style={{ width: `${Math.max(2, (sector.sharePct / maxShare) * 100)}%` }}
                />
              </div>
              <p className="text-right text-xs text-muted">
                {formatLargeNumber(sector.marketCap)} · {sector.sharePct.toFixed(1)}% share
                {sector.topCoin ? ` · top: ${sector.topCoin.symbol}` : ''}
              </p>
              <p
                className={`w-20 text-right text-sm font-bold tabular-nums ${
                  change.color === 'green' ? 'text-brand' : change.color === 'red' ? 'text-down' : 'text-muted'
                }`}
              >
                {change.text}
              </p>
            </li>
          );
        })}
      </ul>

      <p className="mt-4 border-t border-border pt-3 text-sm text-body">
        {laggard.change24h !== null && leader.id !== laggard.id
          ? `${laggard.name} is cooling the most at ${formatPercent(laggard.change24h).text} in 24h.`
          : 'All tracked sectors are moving together today.'}
      </p>
    </section>
  );
}
