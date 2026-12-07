'use client';

import { formatLargeNumber, formatPercent } from '@/lib/format';
import type { Narratives } from '@/lib/types';

export function NarrativesCard({ data, loading }: { data: Narratives | null; loading: boolean }) {
  if (loading) {
    return (
      <section aria-label="Narrative rotation loading" className="glass-card card-lift flex h-full animate-pulse flex-col p-5">
        <div className="h-4 w-40 rounded bg-overlay" />
        <div className="mt-2 h-5 w-2/3 rounded bg-overlay" />
        <div className="mt-1 h-3 w-1/2 rounded bg-overlay" />
        <div className="mt-4 flex-1 space-y-3 pb-4">
          <div className="h-4 w-full rounded bg-overlay" />
          <div className="h-4 w-full rounded bg-overlay" />
          <div className="h-4 w-5/6 rounded bg-overlay" />
          <div className="h-4 w-4/6 rounded bg-overlay" />
        </div>
        <div className="mt-auto border-t border-border pt-3">
          <div className="h-3 w-2/3 rounded bg-overlay" />
        </div>
      </section>
    );
  }

  if (!data || data.sectors.length === 0) return null;

  const leader = data.sectors[0];
  const laggard = data.sectors[data.sectors.length - 1];
  const maxAbsChange = Math.max(...data.sectors.map((s) => Math.abs(s.change24h ?? 0)), 0);

  return (
    <section aria-label="Narrative rotation" className="glass-card card-lift flex h-full animate-fade-up flex-col p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="section-title">Narrative Rotation</p>
          <h2 className="mt-1 text-lg font-semibold">
            {leader.change24h !== null
              ? `${leader.name} leads rotation at ${formatPercent(leader.change24h).text} in 24h`
              : 'Which Solana sectors are moving'}
          </h2>
          <p className="mt-1 text-xs text-muted">
            Sector moves are the market-cap-weighted 24h change of each sector&apos;s top 10 coins ·{' '}
            <span className="whitespace-nowrap">Data: CoinGecko</span>
          </p>
        </div>
        <span className="text-xs text-muted">
          {data.sectors.length} sectors · {formatLargeNumber(data.totalMarketCap)} combined
        </span>
      </div>

      <ul className="mt-4 flex-1 space-y-3 pb-4">
        {data.sectors.map((sector) => {
          const change = formatPercent(sector.change24h);
          const width =
            sector.change24h === null || maxAbsChange === 0
              ? 0
              : Math.max(2, (Math.abs(sector.change24h) / maxAbsChange) * 100);
          const fillClass =
            change.color === 'green' ? 'bg-brand' : change.color === 'red' ? 'bg-down' : 'bg-muted';
          const pctClass =
            change.color === 'green' ? 'text-brand' : change.color === 'red' ? 'text-down' : 'text-muted';
          return (
            <li key={sector.id}>
              <div className="flex items-center gap-3">
                <p className="w-[140px] shrink-0 truncate text-sm font-semibold">{sector.name}</p>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
                  <div className={`h-full rounded-full ${fillClass}`} style={{ width: `${width}%` }} />
                </div>
                <p className={`w-20 shrink-0 text-right text-sm font-bold tabular-nums ${pctClass}`}>
                  {change.text}
                </p>
              </div>
              <p className="mt-1 pl-[152px] text-xs text-muted">
                {formatLargeNumber(sector.marketCap)} · {sector.sharePct.toFixed(1)}% share
                {sector.topCoin ? ` · top: ${sector.topCoin.symbol}` : ''}
              </p>
            </li>
          );
        })}
      </ul>

      <p className="mt-auto border-t border-border pt-3 text-[13px] text-muted">
        {laggard.change24h !== null && leader.id !== laggard.id
          ? `${laggard.name} is cooling the most at ${formatPercent(laggard.change24h).text} in 24h.`
          : 'All tracked sectors are moving together today.'}
      </p>
    </section>
  );
}
