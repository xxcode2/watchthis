import { NextRequest, NextResponse } from 'next/server';
import { searchPools } from '@/lib/coingecko';

export async function GET(request: NextRequest) {
  try {
    const query = request.nextUrl.searchParams.get('q');

    if (!query || query.trim().length === 0) {
      return NextResponse.json({ data: [] });
    }

    const results = await searchPools(query);
    return NextResponse.json({ data: results });
  } catch (error) {
    console.error('[API] /search error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: 'Failed to search pools', message, data: [] },
      { status: 200 }
    );
  }
}
