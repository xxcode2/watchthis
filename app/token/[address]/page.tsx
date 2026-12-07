import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getPoolForAddress } from '@/lib/coingecko';
import { formatLargeNumber, formatPercent } from '@/lib/format';
import { formatPriceFull } from '@/components/display-format';
import TokenDetailClient from './TokenDetailClient';

const SITE_URL = 'https://watch-this-five-lac.vercel.app';

/**
 * Per-token Open Graph + Twitter tags, rendered server-side so link
 * unfurlers (X, Discord, Telegram, wallets) see a rich card without
 * running any JavaScript: token name, live price, 24h change, volume,
 * liquidity and the token image.
 *
 * Data comes from the same cached CoinGecko getters as the page itself.
 * If the token cannot be resolved, a generic WatchThis card is served
 * instead of failing the page.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ address: string }>;
}): Promise<Metadata> {
  const { address } = await params;
  const url = `${SITE_URL}/token/${encodeURIComponent(address)}`;
  const fallbackImage = `${SITE_URL}/watch.png`;
  try {
    const pool = await getPoolForAddress(address);
    const token = pool.base_token;
    const change = pool.price_change_percentage_24h ?? null;
    const changeText = change === null ? '' : ` (${formatPercent(change).text})`;
    const title = `${token.symbol} · ${formatPriceFull(pool.price_usd)}${changeText} — WatchThis`;
    const description = `Price ${formatPriceFull(pool.price_usd)} · 24h volume ${formatLargeNumber(pool.volume_usd_24h)} · Liquidity ${formatLargeNumber(pool.liquidity_usd)}. Live Solana long-tail intelligence from WatchThis.`;
    const image = token.image ?? fallbackImage;
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        url,
        type: 'website',
        images: [{ url: image, alt: token.name }],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [image],
      },
    };
  } catch {
    const title = 'Token — WatchThis';
    const description = 'Live Solana long-tail token intelligence from WatchThis.';
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        url,
        type: 'website',
        images: [{ url: fallbackImage, alt: 'WatchThis' }],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [fallbackImage],
      },
    };
  }
}

export default function TokenDetail() {
  return (
    <Suspense fallback={<div className="bg-ink" />}>
      <TokenDetailClient />
    </Suspense>
  );
}
