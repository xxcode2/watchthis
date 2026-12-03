import { NextRequest, NextResponse } from 'next/server';
import { getPoolOhlcv } from '@/lib/coingecko';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ pool: string }> }
) {
  try {
    const { pool } = await params;
    const timeframe = (request.nextUrl.searchParams.get('timeframe') || 'day') as 'day' | 'week';

    const candles = await getPoolOhlcv(pool, timeframe);
    return NextResponse.json({ data: candles, timeframe });
  } catch (error) {
    console.error('[API] /chart/[pool] error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: 'Failed to fetch chart data', message },
      { status: 500 }
    );
  }
}
