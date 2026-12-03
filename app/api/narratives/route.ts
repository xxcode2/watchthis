import { NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import { getNarratives } from '@/lib/coingecko';

export const dynamic = 'force-dynamic';

/** Narrative rotation: which sectors are gaining / cooling over 24h. */
export async function GET() {
  const missing = requireApiKey();
  if (missing) return missing;
  try {
    const data = await getNarratives();
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/narratives', error, 'Failed to load narrative rotation');
  }
}
