'use client';

import type { SafetyStatus, TokenSafety } from '@/lib/types';

const VERDICT: Record<TokenSafety['verdict'], { label: string; classes: string; note: string }> = {
  healthy: {
    label: 'Looks healthy',
    classes: 'border-brand/40 bg-brand/10 text-brand-pale',
    note: 'No red flags found in the checks below. This is not investment advice — always do your own research.',
  },
  caution: {
    label: 'Proceed with caution',
    classes: 'border-amber-400/40 bg-amber-400/10 text-amber-300',
    note: 'Some risks found. Read the checks below before you buy.',
  },
  risk: {
    label: 'High risk',
    classes: 'border-down/40 bg-down-deep/10 text-down-soft',
    note: 'Several serious red flags. Think twice before putting money in.',
  },
};

const STATUS_ICON: Record<SafetyStatus, { mark: string; classes: string }> = {
  pass: { mark: '✓', classes: 'bg-brand/15 text-brand-pale' },
  warn: { mark: '!', classes: 'bg-amber-400/15 text-amber-300' },
  fail: { mark: '✕', classes: 'bg-down-deep/15 text-down-soft' },
  unknown: { mark: '?', classes: 'bg-overlay-strong text-muted' },
};

export function SafetyPanel({ safety, loading }: { safety: TokenSafety | null; loading: boolean }) {
  if (loading) {
    return (
      <section aria-label="Safety check loading" className="glass-card animate-pulse-soft p-6">
        <div className="h-5 w-44 rounded bg-overlay-strong" />
        <div className="mt-3 h-7 w-1/2 rounded bg-overlay-strong" />
        <div className="mt-4 space-y-2">
          <div className="h-4 w-full rounded bg-overlay" />
          <div className="h-4 w-5/6 rounded bg-overlay" />
          <div className="h-4 w-2/3 rounded bg-overlay" />
        </div>
      </section>
    );
  }

  if (!safety) return null;
  const verdict = VERDICT[safety.verdict];
  const unknowns = safety.checks.filter((c) => c.status === 'unknown').length;

  return (
    <section aria-label="Token safety check" className="glass-card animate-fade-up p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="section-title">Safety Check</p>
          <h2 className="mt-1 text-xl font-bold sm:text-2xl">
            Safety score: {safety.score}
            <span className="text-muted">/100</span>
          </h2>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${verdict.classes}`}>
          {verdict.label}
        </span>
      </div>

      <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-overlay-strong" aria-hidden="true">
        <div
          className={`h-full rounded-full ${
            safety.verdict === 'healthy'
              ? 'bg-gradient-to-r from-brand to-brand-deep'
              : safety.verdict === 'caution'
                ? 'bg-gradient-to-r from-amber-400 to-amber-500'
                : 'bg-gradient-to-r from-down-deep to-down-dark'
          }`}
          style={{ width: `${safety.score}%` }}
        />
      </div>

      <ul className="mt-4 divide-y divide-border">
        {safety.checks.map((check) => {
          const icon = STATUS_ICON[check.status];
          return (
            <li key={check.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
              <span
                aria-hidden="true"
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${icon.classes}`}
              >
                {icon.mark}
              </span>
              <div>
                <p className="text-sm font-semibold">{check.label}</p>
                <p className="text-sm text-body">{check.detail}</p>
              </div>
            </li>
          );
        })}
      </ul>

      {safety.topHolders.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted">Largest holders</p>
          <ul className="mt-2 space-y-1 text-sm">
            {safety.topHolders.map((h) => (
              <li key={h.address} className="flex justify-between gap-2">
                <span className="truncate font-mono text-body">
                  #{h.rank} {h.address.slice(0, 6)}…{h.address.slice(-4)}
                </span>
                <span className="shrink-0 font-semibold">{h.percentage.toFixed(2)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-4 border-t border-border pt-3 text-xs text-muted">
        {verdict.note}
        {unknowns > 0
          ? ` ${unknowns} check${unknowns === 1 ? '' : 's'} could not be verified — treat the score as incomplete.`
          : ''}
        {safety.holderCount !== null ? ` Holders: ${safety.holderCount.toLocaleString('en-US')}.` : ''}
        {' '}Sources: Solana RPC (mint authority) + CoinGecko (holders, liquidity, pool age).
      </p>
    </section>
  );
}
