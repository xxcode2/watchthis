import { NextResponse } from 'next/server';
import { getTopLosers } from '@/lib/coingecko';
import { apiError, requireApiKey } from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  const missing = requireApiKey();
  if (missing) return missing;
  try {
    const data = await getTopLosers();
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/losers', error, 'Failed to fetch top losers');
  }
}
