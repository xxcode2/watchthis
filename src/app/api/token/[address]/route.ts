import { NextRequest, NextResponse } from 'next/server';
import { getTokenDetail, getPoolDetail, getKeyStatus } from '@/lib/coingecko';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    const { address } = await params;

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

    // Try to get token detail first, then pool detail
    let data;
    try {
      data = await getTokenDetail(address);
    } catch {
      // If token detail fails, try pool detail
      data = await getPoolDetail(address);
    }

    return NextResponse.json({ data });
  } catch (error) {
    console.error('[API] /token/[address] error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: 'Failed to fetch token detail', message },
      { status: 500 }
    );
  }
}
