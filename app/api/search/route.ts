import { NextRequest, NextResponse } from 'next/server';
import { searchPools } from '@/lib/coingecko';
import { apiError, requireApiKey } from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const missing = requireApiKey();
  if (missing) return missing;
  const query = request.nextUrl.searchParams.get('q')?.trim() ?? '';
  if (query.length === 0 || query.length > 100) {
    return NextResponse.json({ data: [] });
  }
  try {
    const data = await searchPools(query);
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/search', error, 'Failed to search pools');
  }
}
