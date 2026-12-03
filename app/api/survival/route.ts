import { NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import { getSurvivalStudy } from '@/lib/coingecko';

export const dynamic = 'force-dynamic';

/**
 * Launchpad survival study: what share of tokens launched 7 / 30 days
 * ago on each launchpad still holds liquidity. Needs the CoinGecko
 * megafilter (Analyst plan and above).
 */
export async function GET() {
  const missing = requireApiKey();
  if (missing) return missing;
  try {
    const data = await getSurvivalStudy();
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/survival', error, 'Failed to load launchpad survival study');
  }
}
