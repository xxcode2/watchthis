import { NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import { detectAlerts } from '@/lib/alerts';
import { getNewPools, getTopGainers, getTrendingPools } from '@/lib/coingecko';

export const dynamic = 'force-dynamic';

/**
 * GET /api/alerts — notable events right now (pumps, dumps, volume
 * milestones, hot new launches), computed from the same cached pool
 * lists the dashboard already fetches, so it costs zero extra
 * CoinGecko calls. A cron polls this and forwards NEW alerts (by id)
 * to Telegram; the route itself never sends anything.
 */
export async function GET() {
  const missing = requireApiKey();
  if (missing) return missing;
  try {
    const [trending, gainers, newPools] = await Promise.all([
      getTrendingPools(),
      getTopGainers(),
      getNewPools(),
    ]);
    const data = detectAlerts({ trending, gainers, newPools });
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/alerts', error, 'Failed to detect alerts');
  }
}
