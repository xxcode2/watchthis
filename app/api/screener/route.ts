import { NextRequest, NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import { parseScreenerParams, screenPools } from '@/lib/screener';

export const dynamic = 'force-dynamic';

/**
 * GET /api/screener — screen Solana pools via the CoinGecko megafilter.
 * Query params: minLiquidity, minVolume24h, minFdv, maxAgeHours, sort,
 * dex, checks (comma-separated), page. Invalid values fall back to
 * defaults, so a bad URL can never break the page. Needs an Analyst+
 * CoinGecko key (megafilter).
 */
export async function GET(request: NextRequest) {
  const missing = requireApiKey();
  if (missing) return missing;
  try {
    const filters = parseScreenerParams(request.nextUrl.searchParams);
    const data = await screenPools(filters);
    return NextResponse.json({ data, filters });
  } catch (error) {
    return apiError('/screener', error, 'Failed to screen pools');
  }
}
