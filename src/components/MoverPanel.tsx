'use client';

import type { MoverInsight } from '@/lib/types';

const VERDICT: Record<MoverInsight['verdict'], { label: string; classes: string }> = {
  momentum: { label: 'Momentum with volume', classes: 'border-brand/40 bg-brand/10 text-brand-pale' },
  'thin-rally': { label: 'Thin rally — low volume', classes: 'border-amber-400/40 bg-amber-400/10 text-amber-300' },
  'heavy-selling': { label: 'Heavy selling', classes: 'border-down/40 bg-down-deep/10 text-down-soft' },
  cooling: { label: 'Cooling off', classes: 'border-down/40 bg-down-deep/10 text-down-soft' },
  flat: { label: 'Flat', classes: 'border-border-strong bg-overlay text-muted' },
};

export function MoverPanel({ insight, loading }: { insight: MoverInsight | null; loading: boolean }) {
  if (loading) {
    return (
      <section aria-label="Why did it move loading" className="glass-card animate-pulse-soft p-6">
        <div className="h-5 w-44 rounded bg-overlay-strong" />
        <div className="mt-3 h-7 w-1/2 rounded bg-overlay-strong" />
        <div className="mt-4 space-y-2">
          <div className="h-4 w-full rounded bg-overlay" />
          <div className="h-4 w-5/6 rounded bg-overlay" />
        </div>
      </section>
    );
  }

  if (!insight || insight.lines.length === 0) return null;
  const verdict = VERDICT[insight.verdict];

  return (
    <section aria-label="Why did it move" className="glass-card animate-fade-up p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="section-title">Why did it move?</p>
          <h2 className="mt-1 text-xl font-bold sm:text-2xl">What&apos;s behind the {insight.symbol} move</h2>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${verdict.classes}`}>
          {verdict.label}
        </span>
      </div>
      <ul className="mt-4 space-y-2">
        {insight.lines.map((line, i) => (
          <li key={i} className="flex items-start gap-2 text-sm text-body">
            <span aria-hidden="true" className="mt-0.5 text-brand">▸</span>
            {line}
          </li>
        ))}
      </ul>
      <p className="mt-4 border-t border-border pt-3 text-xs text-muted">
        Computed from this token&apos;s own pool and 7-day candles — 24h change, volume vs its 7-day average,
        buy/sell split, position in the 7-day range, liquidity and pool age. Not investment advice.
      </p>
    </section>
  );
}
