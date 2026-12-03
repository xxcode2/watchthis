import { NextRequest, NextResponse } from 'next/server';
import { getCategories } from '@/lib/coingecko';

export async function GET(request: NextRequest) {
  try {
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
