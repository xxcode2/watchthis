import { formatLargeNumber, formatPercent, formatPrice } from './format';
import type { DailyBrief, NormalizedPool } from './types';

const SITE_URL = 'https://watch-this-five-lac.vercel.app';

export interface BriefInput {
  trending: NormalizedPool[];
  newPools: NormalizedPool[];
  gainers: NormalizedPool[];
  losers: NormalizedPool[];
  /** Injectable for tests; defaults to now. */
  now?: Date;
}

function sym(pool: NormalizedPool | null): string {
  return pool?.base_token.symbol.toUpperCase() ?? '—';
}

function pct(pool: NormalizedPool | null): string {
  return formatPercent(pool?.price_change_percentage_24h ?? null).text;
}

/** Build the daily recap from live pool lists. Pure function: no I/O, no AI. */
export function buildBrief(input: BriefInput): DailyBrief {
  const { trending, newPools, gainers, losers } = input;
  const now = input.now ?? new Date();
  const date = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(now);

  const topGainer = gainers[0] ?? null;
  const topLoser = losers[0] ?? null;
  const volumeLeader =
    trending.reduce<NormalizedPool | null>(
      (best, pool) =>
        !best || (pool.volume_usd_24h || 0) > (best.volume_usd_24h || 0) ? pool : best,
      null,
    ) ?? null;
  const totalVolume24h = trending.reduce((sum, p) => sum + (p.volume_usd_24h || 0), 0);

  const changes = trending
    .map((p) => p.price_change_percentage_24h)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const gainersCount = changes.filter((v) => v > 0).length;
  const losersCount = changes.filter((v) => v < 0).length;

  const newestPool = newPools[0] ?? null;
  const dayAgo = now.getTime() - 24 * 60 * 60 * 1000;
  const newPoolsToday = newPools.filter((p) => {
    if (!p.created_at) return false;
    const t = new Date(p.created_at).getTime();
    return Number.isFinite(t) && t >= dayAgo;
  }).length;

  let mood: DailyBrief['mood'] = 'quiet';
  if (gainersCount + losersCount > 0) {
    const share = gainersCount / (gainersCount + losersCount);
    mood = share >= 0.6 ? 'bullish' : share <= 0.4 ? 'bearish' : 'mixed';
  }

  const headline = topGainer
    ? `${sym(topGainer)} leads the day at ${pct(topGainer)}`
    : 'Quiet day on the Solana long tail';

  const lines: string[] = [];
  if (topGainer) {
    lines.push(
      `${sym(topGainer)} is today's biggest mover, up ${pct(topGainer)} in 24h to ${formatPrice(topGainer.price_usd)}.`,
    );
  }
  if (topLoser) {
    lines.push(
      `${sym(topLoser)} is the deepest drop among active pools, down ${pct(topLoser)} in 24h.`,
    );
  }
  if (volumeLeader) {
    lines.push(
      `24h volume tracked: ${formatLargeNumber(totalVolume24h)} — led by ${sym(volumeLeader)} at ${formatLargeNumber(volumeLeader.volume_usd_24h)}.`,
    );
  }
  if (newestPool) {
    const age = newestPool.created_at
      ? new Date(newestPool.created_at).getTime()
      : Number.NaN;
    const ageText = Number.isFinite(age)
      ? (() => {
          const minutes = Math.max(0, Math.floor((now.getTime() - age) / 60000));
          if (minutes < 60) return `${minutes}m ago`;
          if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
          return `${Math.floor(minutes / 1440)}d ago`;
        })()
      : 'recently';
    lines.push(
      `${newPoolsToday} new pool${newPoolsToday === 1 ? '' : 's'} appeared in the last 24h; the freshest is ${sym(newestPool)}, launched ${ageText}.`,
    );
  }
  if (trending.length > 0) {
    const lean =
      mood === 'bullish'
        ? 'the market leans green'
        : mood === 'bearish'
          ? 'the market leans red'
          : mood === 'mixed'
            ? 'the market is split'
            : 'the market is quiet';
    lines.push(
      `Of ${trending.length} trending pools, ${gainersCount} rose and ${losersCount} fell — ${lean}.`,
    );
  }
  if (lines.length === 0) {
    lines.push('No pools loaded yet — retry in a minute and the brief will build itself from live data.');
  }

  const shareText = [
    `WatchThis Daily Brief — ${date}`,
    '',
    `Top gainer: ${sym(topGainer)} ${pct(topGainer)}`,
    `Top loser: ${sym(topLoser)} ${pct(topLoser)}`,
    `24h volume: ${formatLargeNumber(totalVolume24h)} (led by ${sym(volumeLeader)})`,
    `New pools (24h): ${newPoolsToday}`,
    '',
    trending.length > 0
      ? `${gainersCount} of ${trending.length} trending pools rose — the market leans ${mood === 'bullish' ? 'green' : mood === 'bearish' ? 'red' : 'mixed'}.`
      : 'No pools loaded yet.',
    '',
    `Data: CoinGecko · ${SITE_URL}`,
  ].join('\n');

  return {
    date,
    generatedAt: now.toISOString(),
    headline,
    mood,
    trackedCount: trending.length,
    gainersCount,
    losersCount,
    totalVolume24h,
    topGainer,
    topLoser,
    volumeLeader,
    newestPool,
    newPoolsToday,
    lines,
    shareText,
  };
}
