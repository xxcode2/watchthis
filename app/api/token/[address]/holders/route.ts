import { NextRequest, NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import { getHoldersChart, isValidSolanaAddress } from '@/lib/coingecko';
import type { HoldersChartDays } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * Holders chart: holder count over time for one token (CoinGecko
 * holders_chart, Beta, Analyst+). `?days=7|30|max` (default 30).
 * Returns `{ data: null }` when the endpoint has no usable data for
 * this token — the panel hides instead of erroring.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ address: string }> },
) {
  const missing = requireApiKey();
  if (missing) return missing;
  const { address } = await params;
  if (!isValidSolanaAddress(address)) {
    return NextResponse.json(
      { error: 'Invalid address', message: 'Address must be a valid Solana address.' },
      { status: 400 },
    );
  }
  const rawDays = request.nextUrl.searchParams.get('days');
  const days: HoldersChartDays = rawDays === '7' || rawDays === 'max' ? rawDays : '30';
  try {
    const data = await getHoldersChart(address, days);
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/holders', error, 'Failed to load holders chart');
  }
}
