import { NextRequest, NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import { isValidSolanaAddress } from '@/lib/coingecko';
import { getTokenSafety } from '@/lib/safety';

export const dynamic = 'force-dynamic';

/**
 * Token safety check: mint/freeze authority from the Solana RPC, holder
 * concentration from CoinGecko Token Info (+ top holders list when the
 * key's plan allows it), liquidity and pool age from the pool itself.
 * Every source is best-effort — an unverifiable check reports
 * 'unknown' instead of failing the request.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ address: string }> },
) {
  const missing = requireApiKey();
  if (missing) return missing;
  const { address } = await params;
  if (!isValidSolanaAddress(address)) {
    return NextResponse.json(
      { error: 'Invalid address', message: 'Address must be a valid Solana address.' },
      { status: 400 },
    );
  }
  try {
    const data = await getTokenSafety(address);
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/safety', error, 'Failed to check token safety');
  }
}
