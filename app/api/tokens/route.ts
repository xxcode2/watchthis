import { NextRequest, NextResponse } from 'next/server';
import { getTokenMeta, isValidSolanaAddress } from '@/lib/coingecko';
import { apiError, requireApiKey } from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';

/** POST { addresses: string[] } — token mint addresses, max 30. Returns TokenMeta[]. */
export async function POST(request: NextRequest) {
  const missing = requireApiKey();
  if (missing) return missing;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ data: [] });
  }
  const addresses =
    typeof body === 'object' && body !== null && Array.isArray((body as { addresses?: unknown }).addresses)
      ? ((body as { addresses: unknown[] }).addresses.filter(
          (a): a is string => typeof a === 'string' && isValidSolanaAddress(a),
        ).slice(0, 30))
      : [];
  if (addresses.length === 0) return NextResponse.json({ data: [] });
  try {
    const data = await getTokenMeta(addresses);
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/tokens', error, 'Failed to fetch token metadata');
  }
}
