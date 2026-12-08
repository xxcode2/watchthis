import { NextRequest, NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import {
  getHoldersChart,
  getNewPools,
  getPoolForAddress,
  getPoolOhlcv,
  getTopGainers,
  getTopLosers,
  getTrendingPools,
  isValidSolanaAddress,
} from '@/lib/coingecko';
import { getMoverInsight } from '@/lib/mover';
import { getSmartMoney } from '@/lib/smartmoney';
import { getTokenSafety } from '@/lib/safety';
import { getXrayEntry } from '@/lib/xray';
import type { HoldersChartDays } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * /api/xray?key=<xray-id>&address=<mint-or-pool>&timeframe=&days=
 *
 * Returns the raw JSON behind one pinned stat, reusing the exact
 * server-side getters the page itself uses — the browser never calls
 * CoinGecko. Those getters share the 60s server cache, so this costs
 * no new CoinGecko call while the page's own fetch is still cached.
 *
 * - Unknown key: { source: 'untracked' } — the UI shows
 *   "sumber tidak terlacak" instead of a faked source.
 * - 'live' keys return the getter output as-is.
 * - 'computed' / 'mixed' keys (mover, safety, smart money) return the
 *   computed object with source 'computed'/'mixed' and a note naming
 *   the underlying sources — the value is derived, and the response
 *   says so instead of pretending it is a raw endpoint payload.
 */
export async function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get('key') ?? '';
  const entry = getXrayEntry(key);

  if (!entry) {
    return NextResponse.json({ key, source: 'untracked' });
  }

  const missing = requireApiKey();
  if (missing) return missing;

  const address = request.nextUrl.searchParams.get('address') ?? '';
  if (entry.needsAddress && !isValidSolanaAddress(address)) {
    return NextResponse.json(
      { error: 'Invalid address', message: 'Address must be a valid Solana address.' },
      { status: 400 },
    );
  }

  try {
    const base = {
      key: entry.id,
      label: entry.label,
      endpoint: entry.endpoint,
      internalRoute: entry.internalRoute,
    };

    switch (entry.id) {
      case 'brief-volume-24h':
      case 'brief-pools-tracked':
      case 'brief-gainers-losers':
      case 'brief-top-gainer':
      case 'brief-headline': {
        // getTopGainers derives from the same trending list (same cache
        // key, no extra call); the headline names the top gainer.
        const data = entry.id === 'brief-top-gainer' || entry.id === 'brief-headline'
          ? await getTopGainers()
          : await getTrendingPools();
        return NextResponse.json({ ...base, source: 'live', data });
      }
      case 'brief-top-loser': {
        const data = await getTopLosers();
        return NextResponse.json({ ...base, source: 'live', data });
      }
      case 'brief-new-pools': {
        const data = await getNewPools();
        return NextResponse.json({ ...base, source: 'live', data });
      }
      case 'token-price':
      case 'token-stats': {
        const data = await getPoolForAddress(address);
        return NextResponse.json({ ...base, source: 'live', data });
      }
      case 'token-chart': {
        const raw = request.nextUrl.searchParams.get('timeframe') ?? 'day';
        const timeframe = raw === 'week' ? 'week' : 'day';
        const data = await getPoolOhlcv(address, timeframe);
        return NextResponse.json({ ...base, source: 'live', timeframe, data });
      }
      case 'token-mover': {
        const data = await getMoverInsight(address);
        return NextResponse.json({
          ...base,
          source: 'computed',
          note: 'Verdict computed by WatchThis from the pool + 7d OHLCV candles — not a CoinGecko field.',
          data,
        });
      }
      case 'token-safety': {
        const data = await getTokenSafety(address);
        return NextResponse.json({
          ...base,
          source: 'mixed',
          note: 'Score computed by WatchThis from Solana RPC (mint/freeze authority) + CoinGecko Token Info, top holders, and the pool — not a CoinGecko field.',
          data,
        });
      }
      case 'token-holders': {
        const rawDays = request.nextUrl.searchParams.get('days');
        const days: HoldersChartDays = rawDays === '7' || rawDays === 'max' ? rawDays : '30';
        const data = await getHoldersChart(address, days);
        return NextResponse.json({ ...base, source: 'live', days, data });
      }
      case 'token-smart-money': {
        const data = await getSmartMoney(address);
        return NextResponse.json({
          ...base,
          source: 'computed',
          note: 'Verdict and wallet stances computed by WatchThis from the top-traders list + wallet PnL — not CoinGecko fields.',
          data,
        });
      }
      default:
        return NextResponse.json({ key, source: 'untracked' });
    }
  } catch (error) {
    return apiError('/xray', error, 'Failed to fetch raw data for this stat');
  }
}
