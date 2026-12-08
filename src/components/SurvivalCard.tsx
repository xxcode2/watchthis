'use client';

import { formatLargeNumber } from '@/lib/format';
import type { LaunchpadStats, SurvivalStudy } from '@/lib/types';

function pct(value: number | null): string {
  return value === null ? '—' : `${value.toFixed(0)}%`;
}

/** A launchpad row with no sampled pools and no computed values. */
function isEmptyRow(lp: LaunchpadStats): boolean {
  return (
    lp.sample7d === 0 &&
    lp.sample30d === 0 &&
    lp.survived7d === null &&
    lp.survived30d === null &&
    lp.traded7d === null &&
    lp.medianFdv7d === null
  );
}

export function SurvivalCard({ data, loading }: { data: SurvivalStudy | null; loading: boolean }) {
  if (loading) {
    return (
      <section aria-label="Launchpad survival loading" className="glass-card card-lift animate-pulse p-5">
        <div className="h-4 w-44 rounded bg-overlay" />
        <div className="mt-2 h-5 w-2/3 rounded bg-overlay" />
        <div className="mt-1 h-3 w-1/2 rounded bg-overlay" />
        <div className="mt-4 space-y-2">
          <div className="h-4 w-full rounded bg-overlay" />
          <div className="h-4 w-5/6 rounded bg-overlay" />
          <div className="h-4 w-4/6 rounded bg-overlay" />
        </div>
      </section>
    );
  }

  if (!data || data.launchpads.length === 0) return null;

  const leader = data.launchpads[0];
  const allEmpty = data.launchpads.every(isEmptyRow);

  return (
    <section aria-label="Launchpad survival study" className="glass-card card-lift animate-fade-up p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="section-title">Launchpad Survival</p>
          <h2 className="mt-1 text-lg font-semibold">
            {leader.survived7d !== null
              ? `Only ${leader.survived7d.toFixed(0)}% of ${leader.label} launches from 7 days ago are still liquid`
              : 'Which launchpads produce tokens that survive?'}
          </h2>
          <p className="mt-1 text-xs text-muted">
            A launch &ldquo;survived&rdquo; if its pool still holds at least $1,000 of liquidity today · Data: CoinGecko&rsquo;s megafilter
          </p>
        </div>
        <span className="text-xs text-muted">
          {data.sample7d} pools sampled (7d) · {data.sample30d} pools (30d)
        </span>
      </div>

      {allEmpty ? (
        <p className="mt-4 text-sm text-muted">No data yet — check back in a minute</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-[11px] uppercase tracking-[0.08em] text-muted">
                <th className="py-3 pr-2 font-semibold">Launchpad</th>
                <th className="px-2 py-3 text-right font-semibold">Alive after 7d</th>
                <th className="px-2 py-3 text-right font-semibold">Alive after 30d</th>
                <th className="px-2 py-3 text-right font-semibold">Traded in 24h (7d)</th>
                <th className="py-3 pl-2 text-right font-semibold">Median FDV of survivors</th>
              </tr>
            </thead>
            <tbody>
              {data.launchpads.map((lp) => (
                <tr
                  key={lp.dex}
                  className={`border-b border-border transition-colors duration-200 last:border-0 hover:bg-overlay ${
                    isEmptyRow(lp) ? 'opacity-60' : ''
                  }`}
                >
                  <td className="py-3 pr-2">
                    <p className="font-semibold">{lp.label}</p>
                    <p className="text-xs text-muted">
                      {lp.sample7d} sampled (7d) · {lp.sample30d} (30d)
                    </p>
                  </td>
                  <td
                    className={`px-2 py-3 text-right font-mono font-bold tabular-nums ${
                      lp.survived7d === null ? 'text-muted' : lp.survived7d >= 50 ? 'text-brand' : lp.survived7d >= 20 ? 'text-amber-300' : 'text-down'
                    }`}
                  >
                    {pct(lp.survived7d)}
                  </td>
                  <td
                    className={`px-2 py-3 text-right font-mono font-bold tabular-nums ${
                      lp.survived30d === null ? 'text-muted' : lp.survived30d >= 50 ? 'text-brand' : lp.survived30d >= 20 ? 'text-amber-300' : 'text-down'
                    }`}
                  >
                    {pct(lp.survived30d)}
                  </td>
                  <td className="px-2 py-3 text-right tabular-nums">{pct(lp.traded7d)}</td>
                  <td className="py-3 pl-2 text-right font-mono font-medium tabular-nums">
                    {lp.medianFdv7d !== null ? formatLargeNumber(lp.medianFdv7d) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-3 text-xs text-muted">
        Method: pools created 7 days ago (168–192h) and 30 days ago (720–744h) were sampled from the CoinGecko
        megafilter (up to 5 pages per cohort) and grouped by launchpad. Launchpads with fewer than 5 sampled pools
        in both cohorts are not ranked. Survival is a snapshot of liquidity today, not a guarantee.
      </p>
    </section>
  );
}
