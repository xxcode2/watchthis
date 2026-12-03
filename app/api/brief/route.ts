import { NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import { buildBrief } from '@/lib/brief';
import { getNewPools, getTopGainers, getTopLosers, getTrendingPools } from '@/lib/coingecko';

export const dynamic = 'force-dynamic';

/**
 * Daily Brief: a grounded market recap. It reuses the same cached pool
 * lists the dashboard already fetches (trending / new / gainers /
 * losers), so it costs zero extra CoinGecko calls.
 */
export async function GET() {
  const missing = requireApiKey();
  if (missing) return missing;
  try {
    const [trending, newPools, gainers, losers] = await Promise.all([
      getTrendingPools(),
      getNewPools(),
      getTopGainers(),
      getTopLosers(),
    ]);
    const brief = buildBrief({ trending, newPools, gainers, losers });
    return NextResponse.json({ data: brief });
  } catch (error) {
    return apiError('/brief', error, 'Failed to build the daily brief');
  }
}
