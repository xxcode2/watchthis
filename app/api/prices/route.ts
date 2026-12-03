import { NextRequest, NextResponse } from 'next/server';
import { getTokenPrices, isValidSolanaAddress } from '@/lib/coingecko';
import { apiError, requireApiKey } from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';

/**
 * POST { addresses: string[] } where addresses are TOKEN MINT addresses
 * (from watchlist entries), NOT pool addresses. Returns TokenPrice[].
 */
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
    const data = await getTokenPrices(addresses);
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/prices', error, 'Failed to fetch prices');
  }
}
