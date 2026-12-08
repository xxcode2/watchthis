'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { formatPercent } from '@/lib/format';
import { formatPriceFull } from '@/components/display-format';
import type { MoverInsight, NormalizedPool } from '@/lib/types';

function MoverAvatar({ pool }: { pool: NormalizedPool }) {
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

/**
 * Top Movers: the 5 biggest gainers already on the dashboard, each with
 * one short insight line from the same mover endpoint the token page
 * uses (/api/token/{address}/mover — same response shape as
 * TokenDetailClient's fetchMover). If one coin's insight fails to load,
 * its row still renders with price and 24h change only; the section
 * never breaks. Every row links to that token's detail page.
 */
export function TopMovers({ gainers }: { gainers: NormalizedPool[] }) {
  const top = gainers.slice(0, 5);
  // Memoized on the gainers array identity (stable between the page's
  // 60s refreshes), so the insight effect does not re-run every render.
  const addresses = useMemo(() => gainers.slice(0, 5).map((p) => p.address), [gainers]);
  const [insights, setInsights] = useState<Record<string, MoverInsight | null>>({});

  useEffect(() => {
    if (addresses.length === 0) return;
    let cancelled = false;
    async function loadInsights() {
      const results = await Promise.allSettled(
        addresses.map(async (addr) => {
          const response = await fetch(`/api/token/${encodeURIComponent(addr)}/mover`);
          const data = (await response.json()) as { data?: MoverInsight; error?: string };
          return { addr, insight: data.error || !data.data ? null : data.data };
        }),
      );
      if (cancelled) return;
      const next: Record<string, MoverInsight | null> = {};
      for (const result of results) {
        if (result.status === 'fulfilled') next[result.value.addr] = result.value.insight;
      }
      setInsights(next);
    }
    void loadInsights();
    return () => {
      cancelled = true;
    };
  }, [addresses]);

  if (top.length === 0) return null;

  return (
    <section aria-label="Top movers" className="glass-card card-lift animate-fade-up p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title">Top Movers</h2>
        <span className="text-xs text-muted">Top 5 gainers · 24h</span>
      </div>
      <ol className="mt-2 divide-y divide-border">
        {top.map((pool, i) => {
          const token = pool.base_token;
          const { text: changeText, color: changeColor } = formatPercent(pool.price_change_percentage_24h);
          const insight = insights[pool.address]?.lines?.[0] ?? null;
          return (
            <li key={pool.address} className="last:border-0">
              <Link
                href={`/token/${pool.address}`}
                className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 transition-colors duration-200 hover:bg-overlay"
              >
                <span className="w-5 shrink-0 font-display text-sm font-bold tabular-nums text-muted">{i + 1}</span>
                <MoverAvatar pool={pool} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-text">
                    {token?.name ?? 'Unknown Token'}{' '}
                    <span className="font-normal text-muted">
                      {(token?.symbol ?? 'UNKNOWN').toUpperCase()}
                      {pool.dex ? ` · ${pool.dex}` : ''}
                    </span>
                  </span>
                  {insight && (
                    <span className="mt-0.5 block truncate text-xs leading-snug text-body">{insight}</span>
                  )}
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-mono text-sm font-semibold tabular-nums text-text">
                    {formatPriceFull(pool.price_usd)}
                  </span>
                  <span
                    className={`mt-0.5 block text-xs font-semibold tabular-nums ${
                      changeColor === 'green' ? 'text-brand' : changeColor === 'red' ? 'text-down' : 'text-muted'
                    }`}
                  >
                    {changeColor === 'green' ? '▲ ' : changeColor === 'red' ? '▼ ' : ''}
                    {changeText}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
