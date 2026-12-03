import { NextRequest, NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import { isValidSolanaAddress } from '@/lib/coingecko';
import { getSmartMoney } from '@/lib/smartmoney';

export const dynamic = 'force-dynamic';

/**
 * Smart money: the wallets that made the most on this token (top 5 by
 * realized PnL), with combined PnL and how many still hold. Analyst+
 * only; returns an empty list for unsupported tokens instead of an
 * error.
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
    const data = await getSmartMoney(address);
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/traders', error, 'Failed to load top traders');
  }
}
