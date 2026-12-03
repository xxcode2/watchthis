import { NextRequest, NextResponse } from 'next/server';
import { getPoolOhlcv, getKeyStatus } from '@/lib/coingecko';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ pool: string }> }
) {
  try {
    const { pool } = await params;
    const timeframe = (request.nextUrl.searchParams.get('timeframe') || 'day') as
      | 'day'
      | 'week';

    const keyStatus = getKeyStatus();
    if (!keyStatus.present) {
      return NextResponse.json(
        {
          error: 'COINGECKO_API_KEY not configured',
          message:
            'Set COINGECKO_API_KEY environment variable to use this endpoint',
        },
        { status: 500 }
      );
    }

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
