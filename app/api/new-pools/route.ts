import { NextResponse } from 'next/server';
import { getNewPools } from '@/lib/coingecko';
import { apiError, requireApiKey } from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  const missing = requireApiKey();
  if (missing) return missing;
  try {
    const data = await getNewPools();
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/new-pools', error, 'Failed to fetch new pools');
  }
}
