import { NextRequest, NextResponse } from 'next/server';
import { getCategories, getKeyStatus } from '@/lib/coingecko';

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

    const categories = await getCategories();
    return NextResponse.json({ data: categories });
  } catch (error) {
    console.error('[API] /categories error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: 'Failed to fetch categories', message, data: [] },
      { status: 200 }
    );
  }
}
