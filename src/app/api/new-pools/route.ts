import { NextRequest, NextResponse } from 'next/server';
import { getNewPools, getKeyStatus } from '@/lib/coingecko';

export async function GET(request: NextRequest) {
  try {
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

    const pools = await getNewPools();
    return NextResponse.json({ data: pools, cached: false });
  } catch (error) {
    console.error('[API] /new-pools error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: 'Failed to fetch new pools', message },
      { status: 500 }
    );
  }
}
