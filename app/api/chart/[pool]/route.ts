import { NextRequest, NextResponse } from 'next/server';
import { getPoolOhlcv, isValidSolanaAddress } from '@/lib/coingecko';
import { apiError, requireApiKey } from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ pool: string }> },
) {
  const missing = requireApiKey();
  if (missing) return missing;
  const { pool } = await params;
  if (!isValidSolanaAddress(pool)) {
    return NextResponse.json(
      { error: 'Invalid pool address', message: 'Pool must be a valid Solana address.' },
      { status: 400 },
    );
  }
  const raw = request.nextUrl.searchParams.get('timeframe') ?? 'day';
  const timeframe = raw === 'week' ? 'week' : 'day';
  try {
    const data = await getPoolOhlcv(pool, timeframe);
    return NextResponse.json({ data, timeframe });
  } catch (error) {
    return apiError('/chart/[pool]', error, 'Failed to fetch chart data');
  }
}
