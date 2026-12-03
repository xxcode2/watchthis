import { NextRequest, NextResponse } from 'next/server';
import { getTrendingPools } from '@/lib/coingecko';

export async function GET(request: NextRequest) {
  try {
    const pools = await getTrendingPools();
    return NextResponse.json({ data: pools, cached: false });
  } catch (error) {
    console.error('[API] /trending error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: 'Failed to fetch trending pools', message },
      { status: 500 }
    );
  }
}
