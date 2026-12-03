import { NextRequest, NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import { isValidSolanaAddress } from '@/lib/coingecko';
import { getMoverInsight } from '@/lib/mover';

export const dynamic = 'force-dynamic';

/**
 * "Why did it move?" — a grounded explanation of a token's 24h move,
 * computed from its pool and 7-day candles. Every line is derived from
 * real data; lines without data are omitted.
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
    const data = await getMoverInsight(address);
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/mover', error, 'Failed to explain the move');
  }
}
