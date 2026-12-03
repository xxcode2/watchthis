'use client';

import { useState } from 'react';
import { formatLargeNumber, formatPercent } from '@/lib/format';
import type { DailyBrief } from '@/lib/types';

const MOOD_STYLE: Record<DailyBrief['mood'], { label: string; classes: string }> = {
  bullish: { label: 'Market leans green', classes: 'border-[#10B981]/40 bg-[#10B981]/10 text-[#6EE7B7]' },
  bearish: { label: 'Market leans red', classes: 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#FCA5A5]' },
  mixed: { label: 'Market is split', classes: 'border-white/20 bg-white/5 text-[#D1D5DB]' },
  quiet: { label: 'Quiet market', classes: 'border-white/20 bg-white/5 text-[#9CA3AF]' },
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
      <section aria-label="Daily brief loading" className="glass-card animate-pulse p-5 sm:p-6">
        <div className="h-5 w-40 rounded bg-white/10" />
        <div className="mt-3 h-7 w-3/4 rounded bg-white/10" />
        <div className="mt-4 space-y-2">
          <div className="h-4 w-full rounded bg-white/5" />
          <div className="h-4 w-5/6 rounded bg-white/5" />
          <div className="h-4 w-2/3 rounded bg-white/5" />
        </div>
      </section>
    );
  }

  if (!brief) return null;
  const mood = MOOD_STYLE[brief.mood];

  const handleCopy = async () => {
    const ok = await copyText(brief.shareText);
    setCopied(ok);
    if (ok) window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <section aria-label="Daily brief" className="glass-card animate-fade-up p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="section-title">Daily Brief</p>
          <h2 className="mt-1 text-xl font-bold sm:text-2xl">{brief.headline}</h2>
          <p className="mt-1 text-xs text-[#9CA3AF]">
            {brief.date} · Every number below comes from live CoinGecko data
          </p>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${mood.classes}`}>
          {mood.label}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="stat-card">
          <p className="text-xs text-[#9CA3AF]">24h volume tracked</p>
          <p className="mt-1 text-lg font-bold">{formatLargeNumber(brief.totalVolume24h)}</p>
        </div>
        <div className="stat-card">
          <p className="text-xs text-[#9CA3AF]">Gainers / Losers</p>
          <p className="mt-1 text-lg font-bold">
            <span className="text-[#10B981]">{brief.gainersCount}</span>
            {' / '}
            <span className="text-[#EF4444]">{brief.losersCount}</span>
          </p>
        </div>
        <div className="stat-card">
          <p className="text-xs text-[#9CA3AF]">Top gainer</p>
          <p className="mt-1 truncate text-lg font-bold">
            {brief.topGainer ? brief.topGainer.base_token.symbol.toUpperCase() : '—'}{' '}
            <span className="text-[#10B981]">
              {formatPercent(brief.topGainer?.price_change_percentage_24h ?? null).text}
            </span>
          </p>
        </div>
        <div className="stat-card">
          <p className="text-xs text-[#9CA3AF]">New pools (24h)</p>
          <p className="mt-1 text-lg font-bold">{brief.newPoolsToday}</p>
        </div>
      </div>

      <ul className="mt-4 space-y-2 text-sm leading-relaxed text-[#D1D5DB]">
        {brief.lines.map((line) => (
          <li key={line} className="flex gap-2">
            <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
            <span>{line}</span>
          </li>
        ))}
      </ul>

      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/10 pt-4">
        <button type="button" onClick={() => void handleCopy()} className="btn-primary">
          {copied ? 'Copied — paste it on X' : 'Copy summary for X'}
        </button>
        <p className="text-xs text-[#9CA3AF]">
          Shareable recap, ready to post. Data: CoinGecko.
        </p>
      </div>
    </section>
  );
}
