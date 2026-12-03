import { NextRequest, NextResponse } from 'next/server';
import { getTokenPrices, getKeyStatus } from '@/lib/coingecko';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const addresses = body.addresses as string[];

    if (!Array.isArray(addresses) || addresses.length === 0) {
      return NextResponse.json({ data: {} });
    }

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

    const prices = await getTokenPrices(addresses);
    return NextResponse.json({ data: prices });
  } catch (error) {
    console.error('[API] /prices error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: 'Failed to fetch prices', message, data: {} },
      { status: 200 }
    );
  }
}
