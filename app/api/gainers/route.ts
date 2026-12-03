import { NextRequest, NextResponse } from 'next/server';
import { getTopGainers } from '@/lib/coingecko';

export async function GET(request: NextRequest) {
  try {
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
