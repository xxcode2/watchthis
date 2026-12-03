import { NextRequest, NextResponse } from 'next/server';
import { getTokenPrices } from '@/lib/coingecko';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const addresses = body.addresses as string[];

    if (!Array.isArray(addresses) || addresses.length === 0) {
      return NextResponse.json({ data: {} });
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
