import { NextRequest, NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import { isValidSolanaAddress } from '@/lib/coingecko';
import { getWalletBalances } from '@/lib/wallet';

export const dynamic = 'force-dynamic';

/**
 * GET /api/wallet/[address]/balances — SOL balance + SPL token balances
 * for one wallet, read server-side. The browser must not call a public
 * Solana RPC directly: some browsers/IPs get 403 from the public RPCs,
 * and web3.js turns those 403s into uncaught TypeErrors.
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
    const data = await getWalletBalances(address);
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/balances', error, 'Failed to load wallet balances');
  }
}
