import { NextRequest, NextResponse } from 'next/server';
import { getPoolForAddress, isValidSolanaAddress } from '@/lib/coingecko';
import { apiError, requireApiKey } from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';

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
    const data = await getPoolForAddress(address);
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/token/[address]', error, 'Failed to fetch token detail');
  }
}
