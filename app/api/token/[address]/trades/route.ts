import { NextRequest, NextResponse } from 'next/server';
import { getKeyStatus, getTrades, isValidSolanaAddress } from '@/lib/coingecko';

export const dynamic = 'force-dynamic';

/**
 * Latest individual trades for a token's top pool
 * (CoinGecko GET /onchain/networks/solana/pools/{pool}/trades).
 *
 * This route never fails the page: when the endpoint is not covered by
 * the plan, the key is missing, or upstream errors, it answers HTTP 200
 * with { data: [], unavailable: true, reason } so the UI can degrade
 * honestly ("Live trades tidak tersedia") instead of showing an error
 * box — or, worse, invented trades. The 24h aggregate counts
 * (tx_buys/tx_sells) are NOT used here: they are not individual trades.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ address: string }> },
) {
  const { address } = await params;
  if (!isValidSolanaAddress(address)) {
    return NextResponse.json(
      { error: 'Invalid address', message: 'Address must be a valid Solana address.' },
      { status: 400 },
    );
  }
  if (!getKeyStatus().present) {
    return NextResponse.json({
      data: [],
      unavailable: true,
      reason: 'CoinGecko API key is not configured on this deployment.',
    });
  }
  const trades = await getTrades(address);
  if (trades === null) {
    return NextResponse.json({
      data: [],
      unavailable: true,
      reason: 'Live trades are not available for this token or plan.',
    });
  }
  return NextResponse.json({ data: trades, fetchedAt: new Date().toISOString() });
}
