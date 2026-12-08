'use client';

import { useEffect, useState } from 'react';
import { formatLargeNumber, formatPercent } from '@/lib/format';
import { formatMoveSinceHeadline, formatRelativeTimeId } from '@/lib/news';
import type { SectorHeadline } from '@/lib/news';
import type { Narratives } from '@/lib/types';

/** Parse the /api/news payload defensively; anything else -> no headlines. */
function parseNewsApiResponse(
  value: unknown,
): { sectors: SectorHeadline[]; unavailable: string | null } | null {
  if (typeof value !== 'object' || value === null) return null;
  const data = (value as { data?: unknown }).data;
  if (typeof data !== 'object' || data === null) return null;
  const raw = data as { sectors?: unknown; unavailable?: unknown };
  if (!Array.isArray(raw.sectors)) return null;
  const sectors: SectorHeadline[] = [];
  for (const item of raw.sectors) {
    if (typeof item !== 'object' || item === null) continue;
    const entry = item as { sectorId?: unknown; headline?: unknown; move?: unknown };
    const headline = entry.headline as SectorHeadline['headline'] | null;
    if (typeof entry.sectorId !== 'string' || !headline || typeof headline !== 'object') continue;
    if (typeof headline.title !== 'string' || typeof headline.postedAt !== 'string') continue;
    const move = entry.move as SectorHeadline['move'];
    sectors.push({
      sectorId: entry.sectorId,
      headline: {
        title: headline.title,
        url: typeof headline.url === 'string' ? headline.url : null,
        sourceName: typeof headline.sourceName === 'string' ? headline.sourceName : 'CoinGecko',
        author: typeof headline.author === 'string' ? headline.author : null,
        postedAt: headline.postedAt,
        type: headline.type === 'insight' ? 'insight' : 'news',
        description: typeof headline.description === 'string' ? headline.description : null,
        relatedCoinIds: Array.isArray(headline.relatedCoinIds)
          ? headline.relatedCoinIds.filter((id): id is string => typeof id === 'string')
          : [],
      },
      move:
        move && typeof move === 'object' && typeof move.symbol === 'string'
          ? {
              coinId: typeof move.coinId === 'string' ? move.coinId : '',
              symbol: move.symbol,
              changePct: typeof move.changePct === 'number' ? move.changePct : null,
              sparkline: Array.isArray(move.sparkline)
                ? move.sparkline.filter((v): v is number => typeof v === 'number')
                : [],
              priceThen: typeof move.priceThen === 'number' ? move.priceThen : null,
              priceNow: typeof move.priceNow === 'number' ? move.priceNow : null,
            }
          : null,
    });
  }
  return {
    sectors,
    unavailable: typeof raw.unavailable === 'string' ? raw.unavailable : null,
  };
}

/**
 * Tiny price path since the headline (static SVG, no animation, so
 * prefers-reduced-motion needs nothing extra). Values are already
 * normalized 0..1, oldest -> newest.
 */
function HeadlineSparkline({ values, up }: { values: number[]; up: boolean }) {
  if (values.length < 2) return null;
  const w = 64;
  const h = 20;
  const points = values
    .map(
      (v, i) =>
        `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 2 - v * (h - 4)).toFixed(1)}`,
    )
    .join(' ');
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      className="shrink-0"
    >
      <polyline
        points={points}
        fill="none"
        className={up ? 'stroke-brand' : 'stroke-down'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function NarrativesCard({ data, loading }: { data: Narratives | null; loading: boolean }) {
  // Headlines are fetched separately from the narratives: the section
  // must keep rendering (without headlines) when /api/news is slow
  // or unavailable. Hooks stay above the early returns.
  const [sectorHeadlines, setSectorHeadlines] = useState<Record<string, SectorHeadline>>({});
  const [headlineAges, setHeadlineAges] = useState<Record<string, string>>({});
  const [newsUnavailable, setNewsUnavailable] = useState<string | null>(null);
  const [newsLoaded, setNewsLoaded] = useState(false);

  useEffect(() => {
    if (!data || data.sectors.length === 0) return;
    let cancelled = false;
    const ids = data.sectors.map((s) => s.id).join(',');
    fetch(`/api/news?sectors=${encodeURIComponent(ids)}`)
      .then((res) => res.json() as Promise<unknown>)
      .then((json) => {
        if (cancelled) return;
        const parsed = parseNewsApiResponse(json);
        if (!parsed) return;
        const bySector: Record<string, SectorHeadline> = {};
        const ages: Record<string, string> = {};
        for (const entry of parsed.sectors) {
          bySector[entry.sectorId] = entry;
          // Age is computed once here (inside the fetch callback),
          // never during render — react-hooks/purity forbids Date.now()
          // in render. It refreshes on the next narratives poll.
          ages[entry.sectorId] = formatRelativeTimeId(
            Date.now() - Date.parse(entry.headline.postedAt),
          );
        }
        setSectorHeadlines(bySector);
        setHeadlineAges(ages);
        setNewsUnavailable(parsed.unavailable);
        setNewsLoaded(true);
      })
      .catch(() => {
        // Transient fetch failure: stay silent, narratives render
        // without headlines exactly as before this feature.
        if (!cancelled) setSectorHeadlines({});
      });
    return () => {
      cancelled = true;
    };
  }, [data]);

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
    <section aria-label="Narrative rotation" className="glass-card card-lift flex h-full min-w-0 animate-fade-up flex-col p-5">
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
            change.color === 'green' ? 'bg-gradient-to-r from-solana to-solana-green' : change.color === 'red' ? 'bg-down' : 'bg-muted';
          const pctClass =
            change.color === 'green' ? 'text-brand' : change.color === 'red' ? 'text-down' : 'text-muted';
          const entry = sectorHeadlines[sector.id];
          const moveText = entry ? formatMoveSinceHeadline(entry.move) : null;
          const moveUp = (entry?.move?.changePct ?? 0) >= 0;
          const headlineAge = entry ? (headlineAges[sector.id] ?? null) : null;
          return (
            <li key={sector.id}>
              <div className="flex items-center gap-3">
                <p className="w-[140px] shrink-0 truncate text-sm font-semibold">{sector.name}</p>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
                  <div className={`h-full rounded-full ${fillClass}`} style={{ width: `${width}%` }} />
                </div>
                <p className={`w-20 shrink-0 text-right font-mono text-sm font-bold tabular-nums ${pctClass}`}>
                  {change.text}
                </p>
              </div>
              <p className="mt-1 pl-[152px] text-xs text-muted">
                {formatLargeNumber(sector.marketCap)} · {sector.sharePct.toFixed(1)}% share
                {sector.topCoin ? ` · top: ${sector.topCoin.symbol}` : ''}
              </p>
              {entry && (
                <div className="mt-1.5 min-w-0 pl-0 sm:pl-[152px]">
                  {entry.headline.url ? (
                    <a
                      href={entry.headline.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-[13px] leading-snug font-medium text-text underline decoration-border underline-offset-2 hover:text-solana-soft hover:decoration-solana line-clamp-2"
                    >
                      {entry.headline.title}
                    </a>
                  ) : (
                    <p className="text-[13px] leading-snug font-medium text-text line-clamp-2">
                      {entry.headline.title}
                    </p>
                  )}
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                    <span className="min-w-0 truncate">{entry.headline.sourceName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="shrink-0 whitespace-nowrap">{headlineAge}</span>
                    {moveText && (
                      <>
                        <span aria-hidden="true">·</span>
                        {/* The move text must wrap: as a nowrap
                            shrink-0 span its min-content width pushed
                            the grid column wider than the card and the
                            row was clipped at the card's right edge. */}
                        <span
                          className={`min-w-0 font-semibold break-words ${
                            moveUp ? 'text-brand' : 'text-down'
                          }`}
                        >
                          {moveText}
                        </span>
                        <HeadlineSparkline values={entry.move?.sparkline ?? []} up={moveUp} />
                      </>
                    )}
                  </p>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {newsLoaded && newsUnavailable && (
        <p className="pb-3 text-xs text-muted">
          No news headline is available right now ({newsUnavailable}). The narrative above still
          comes from CoinGecko data.
        </p>
      )}

      <p className="mt-auto border-t border-border pt-3 text-[13px] text-muted">
        {laggard.change24h !== null && leader.id !== laggard.id
          ? `${laggard.name} is cooling the most at ${formatPercent(laggard.change24h).text} in 24h.`
          : 'All tracked sectors are moving together today.'}
      </p>
    </section>
  );
}
