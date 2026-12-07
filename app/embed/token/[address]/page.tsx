import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { getPoolForAddress } from '@/lib/coingecko';
import { formatLargeNumber, formatPercent } from '@/lib/format';
import { formatPriceFull } from '@/components/display-format';
import { parseEmbedChart } from '@/lib/embeds';
import { HoldersChart } from '@/components/HoldersChart';
import { PriceChart } from '@/components/PriceChart';

export const dynamic = 'force-dynamic';

/**
 * Embeddable live chart page: /embed/token/{poolAddress}?chart=all|price|holders
 *
 * A minimal, chromeless page (no site header/nav) meant to be framed by
 * newsletters and blogs. It renders the same PriceChart / HoldersChart
 * components as the token page, so the chart stays live after publishing.
 * The iframe document is same-origin with the /api/* routes it fetches,
 * and the site sets no X-Frame-Options header, so any site may frame it.
 * Deliberately noindex: embeds are not content pages.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ address: string }>;
}): Promise<Metadata> {
  const { address } = await params;
  const robots = { index: false, follow: false };
  try {
    const pool = await getPoolForAddress(address);
    return { title: `${pool.base_token.symbol} live chart — WatchThis`, robots };
  } catch {
    return { title: 'Live chart — WatchThis', robots };
  }
}

export default async function EmbedTokenPage({
  params,
  searchParams,
}: {
  params: Promise<{ address: string }>;
  searchParams: Promise<{ chart?: string | string[] }>;
}) {
  const { address } = await params;
  const sp = await searchParams;
  const chart = parseEmbedChart(sp.chart);

  let pool: Awaited<ReturnType<typeof getPoolForAddress>> | null = null;
  try {
    pool = await getPoolForAddress(address);
  } catch {
    pool = null;
  }

  if (!pool) {
    return (
      <div className="min-h-screen bg-ink px-4 py-6 text-text">
        <div className="mx-auto max-w-3xl">
          <div className="glass-card p-6 text-center">
            <p className="font-bold">Chart unavailable</p>
            <p className="mt-1 text-sm text-body">This token could not be resolved right now.</p>
            <Link href="/" target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm font-semibold text-brand-soft hover:underline">
              Open WatchThis →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const token = pool.base_token;
  const { text: changeText, color: changeColor } = formatPercent(pool.price_change_percentage_24h);

  return (
    <div className="min-h-screen bg-ink px-4 py-5 text-text">
      <div className="mx-auto max-w-3xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {token.image ? (
              <Image src={token.image} alt="" width={40} height={40} unoptimized className="h-10 w-10 rounded-full bg-surface-2 object-cover ring-2 ring-brand/30" />
            ) : (
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-overlay text-lg font-bold text-muted ring-1 ring-border">
                {(token.symbol?.[0] ?? '?').toUpperCase()}
              </span>
            )}
            <div>
              <p className="text-lg font-extrabold tracking-tight">
                {token.name} <span className="text-muted">({token.symbol.toUpperCase()})</span>
              </p>
              <p className="text-sm tabular-nums">
                <span className="font-bold">{formatPriceFull(pool.price_usd)}</span>{' '}
                <span className={changeColor === 'green' ? 'font-semibold text-brand' : changeColor === 'red' ? 'font-semibold text-down' : 'font-semibold text-muted'}>
                  {changeText}
                </span>
              </p>
            </div>
          </div>
          <Link
            href={`/token/${pool.address}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold text-brand-soft hover:underline"
          >
            View on WatchThis →
          </Link>
        </header>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Liquidity', value: formatLargeNumber(pool.liquidity_usd) },
            { label: '24h Volume', value: formatLargeNumber(pool.volume_usd_24h) },
            { label: 'FDV', value: formatLargeNumber(pool.fdv_usd) },
            { label: 'Market Cap', value: formatLargeNumber(pool.market_cap_usd ?? pool.fdv_usd) },
          ].map((s) => (
            <div key={s.label} className="rounded-xl border border-border bg-surface px-3 py-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{s.label}</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums">{s.value}</p>
            </div>
          ))}
        </div>

        {chart !== 'holders' && <PriceChart poolAddress={pool.address} />}
        {chart !== 'price' && <HoldersChart tokenAddress={token.address} />}

        <footer className="pb-2 text-center text-xs text-muted">
          Live chart by <Link href="/" target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-soft hover:underline">WatchThis</Link>
          {' · Data: CoinGecko'}
        </footer>
      </div>
    </div>
  );
}
