import { NextRequest, NextResponse } from 'next/server';
import { getTopLosers } from '@/lib/coingecko';

export async function GET(request: NextRequest) {
  try {
    const losers = await getTopLosers();
    return NextResponse.json({ data: losers, cached: false });
  } catch (error) {
    console.error('[API] /losers error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: 'Failed to fetch top losers', message },
      { status: 500 }
    );
  }
}
