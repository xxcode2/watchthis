import { NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import { getSectorHeadlines } from '@/lib/news';

export const dynamic = 'force-dynamic';

/**
 * GET /api/news?sectors=<comma-separated CoinGecko category ids>
 *
 * One related headline per requested narrative sector, plus the
 * "moved X% since this headline" figure for the headline's first
 * related coin. Best-effort by design: when CoinGecko's /news and
 * /insights are both unavailable the route still answers 200 with an
 * empty list and an `unavailable` reason, so the Narratives section
 * falls back to its current no-headline rendering instead of
 * breaking. A missing CoinGecko key is the only hard failure
 * (same as every other CoinGecko-backed route).
 *
 * Live coverage is NOT verified from this VM (no CoinGecko key
 * here): /news and /insights need an Analyst+ key, and
 * /coins/{id}/market_chart/range needs a paid plan. Confirm after
 * deploy — see build note in ~/workspace/watchthis-ui/.
 */
export async function GET(request: Request) {
  const missing = requireApiKey();
  if (missing) return missing;
  const url = new URL(request.url);
  const sectors = (url.searchParams.get('sectors') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);
  try {
    const data = await getSectorHeadlines(sectors);
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/news', error, 'Failed to load news headlines');
  }
}
