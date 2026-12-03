import { NextResponse } from 'next/server';
import { getTopGainers } from '@/lib/coingecko';
import { apiError, requireApiKey } from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  const missing = requireApiKey();
  if (missing) return missing;
  try {
    const data = await getTopGainers();
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/gainers', error, 'Failed to fetch top gainers');
  }
}
