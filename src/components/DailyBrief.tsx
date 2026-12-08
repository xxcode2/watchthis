'use client';

import { useState } from 'react';
import { formatLargeNumber, formatPercent } from '@/lib/format';
import { XrayPin } from './ApiXray';
import type { DailyBrief } from '@/lib/types';

const MOOD_STYLE: Record<DailyBrief['mood'], { label: string; classes: string; dot: string }> = {
  bullish: { label: 'Market leans green', classes: 'bg-brand/10 text-brand', dot: 'bg-brand' },
  bearish: { label: 'Market leans red', classes: 'bg-down/10 text-down', dot: 'bg-down' },
  mixed: { label: 'Market is split', classes: 'bg-overlay text-body', dot: 'bg-muted' },
  quiet: { label: 'Quiet market', classes: 'bg-overlay text-muted', dot: 'bg-muted' },
};

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard API unavailable (permissions / non-secure context): fallback.
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      return true;
    } catch {
      return false;
    }
  }
}

export function DailyBriefCard({ brief, loading }: { brief: DailyBrief | null; loading: boolean }) {
  const [copied, setCopied] = useState(false);

  if (loading) {
    return (
      <section aria-label="Daily brief loading" className="glass-card card-lift flex h-full animate-pulse flex-col p-5">
        <div className="h-4 w-24 rounded bg-overlay" />
        <div className="mt-2 h-5 w-3/4 rounded bg-overlay" />
        <div className="mt-1 h-3 w-1/2 rounded bg-overlay" />
        <div className="mt-4 space-y-3 border-y border-border py-3">
          <div className="h-4 w-full rounded bg-overlay" />
          <div className="h-4 w-full rounded bg-overlay" />
        </div>
        <div className="mt-4 flex-1 space-y-2 pb-4">
          <div className="h-4 w-full rounded bg-overlay" />
          <div className="h-4 w-5/6 rounded bg-overlay" />
          <div className="h-4 w-2/3 rounded bg-overlay" />
        </div>
        <div className="mt-auto border-t border-border pt-4">
          <div className="h-9 w-40 rounded-lg bg-overlay" />
        </div>
      </section>
    );
  }

  if (!brief) return null;
  const mood = MOOD_STYLE[brief.mood];
  const topChange = formatPercent(brief.topGainer?.price_change_percentage_24h ?? null);
  const topChangeClass =
    topChange.color === 'green' ? 'text-brand' : topChange.color === 'red' ? 'text-down' : 'text-muted';

  const handleCopy = async () => {
    const ok = await copyText(brief.shareText);
    setCopied(ok);
    if (ok) window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <section aria-label="Daily brief" className="glass-card card-lift flex h-full animate-fade-up flex-col p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="section-title">Daily Brief</p>
          <h2 className="mt-1 text-lg font-semibold">
            {brief.headline} <XrayPin id="brief-headline" />
          </h2>
          <p className="mt-1 text-xs text-muted">
            {brief.date} · Every number below comes from live CoinGecko data · refreshed every 60s
          </p>
        </div>
        <span className={`rounded-lg px-3 py-1 text-xs font-semibold ${mood.classes}`}>
          {mood.label}
        </span>
      </div>

      <div className="mt-4 divide-y divide-border border-y border-border">
        <div className="grid grid-cols-2 gap-x-6">
          <div className="flex items-center justify-between gap-2 py-3">
            <span className="flex min-w-0 flex-col">
              <span className="text-xs text-muted">24h volume tracked</span>
              <span className="font-mono text-[10px] text-faint">via /trending_pools</span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              <span className="truncate text-sm font-bold tabular-nums">{formatLargeNumber(brief.totalVolume24h)}</span>
              <XrayPin id="brief-volume-24h" align="right" />
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 py-3">
            <span className="flex min-w-0 flex-col">
              <span className="text-xs text-muted">Gainers / Losers</span>
              <span className="font-mono text-[10px] text-faint">via /trending_pools</span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              <span className="text-sm font-bold tabular-nums">
                <span className="text-brand">{brief.gainersCount}</span>
                {' / '}
                <span className="text-down">{brief.losersCount}</span>
              </span>
              <XrayPin id="brief-gainers-losers" align="right" />
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-6">
          <div className="flex items-center justify-between gap-2 py-3">
            <span className="flex min-w-0 flex-col">
              <span className="text-xs text-muted">Top gainer</span>
              <span className="font-mono text-[10px] text-faint">via /trending_pools</span>
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="min-w-0 truncate text-sm font-bold tabular-nums">
                {brief.topGainer ? brief.topGainer.base_token.symbol.toUpperCase() : '—'}{' '}
                <span className={topChangeClass}>{topChange.text}</span>
              </span>
              <XrayPin id="brief-top-gainer" align="right" />
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 py-3">
            <span className="flex min-w-0 flex-col">
              <span className="text-xs text-muted">New pools (24h)</span>
              <span className="font-mono text-[10px] text-faint">via /new_pools</span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              <span className="text-sm font-bold tabular-nums">{brief.newPoolsToday}</span>
              <XrayPin id="brief-new-pools" align="right" />
            </span>
          </div>
        </div>
      </div>

      <ul className="mt-4 flex-1 space-y-2 pb-4 text-sm leading-snug text-body">
        {brief.lines.slice(0, 4).map((line) => (
          <li key={line} className="flex gap-2">
            <span aria-hidden="true" className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${mood.dot}`} />
            <span>{line}</span>
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-border pt-4">
        <button type="button" onClick={() => void handleCopy()} className="btn-ghost btn-press !min-h-9 px-3 py-1.5 text-xs">
          {copied ? 'Copied — paste it on X' : 'Copy summary for X'}
        </button>
        <p className="text-xs text-muted">
          Shareable recap, ready to post. Sources: CoinGecko{' '}
          <span className="font-mono text-[10px] text-faint">/trending_pools · /new_pools · /pools</span>{' '}
          via /api/brief.
        </p>
      </div>
    </section>
  );
}
