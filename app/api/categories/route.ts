import { NextResponse } from 'next/server';
import { getCategories } from '@/lib/coingecko';
import { apiError, requireApiKey } from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  const missing = requireApiKey();
  if (missing) return missing;
  try {
    const data = await getCategories();
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/categories', error, 'Failed to fetch categories');
  }
}
