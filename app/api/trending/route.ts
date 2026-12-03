import { NextResponse } from 'next/server';
import { getTrendingPools } from '@/lib/coingecko';
import { apiError, requireApiKey } from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  const missing = requireApiKey();
  if (missing) return missing;
  try {
    const data = await getTrendingPools();
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/trending', error, 'Failed to fetch trending pools');
  }
}
