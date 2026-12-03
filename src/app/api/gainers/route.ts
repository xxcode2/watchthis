import { NextRequest, NextResponse } from 'next/server';
import { getTopGainers, getKeyStatus } from '@/lib/coingecko';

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

    const gainers = await getTopGainers();
    return NextResponse.json({ data: gainers, cached: false });
  } catch (error) {
    console.error('[API] /gainers error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: 'Failed to fetch top gainers', message },
      { status: 500 }
    );
  }
}
