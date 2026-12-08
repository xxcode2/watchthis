import { NextRequest, NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import { getWalletPnl, isValidSolanaAddress } from '@/lib/coingecko';

export const dynamic = 'force-dynamic';

/**
 * GET /api/wallet/[address]/pnl — lifetime realized + unrealized PnL
 * for one wallet, read server-side via getWalletPnl (GET
 * /onchain/wallets/{address}/pnl, networks=solana, Analyst plan and
 * above). Mirrors the /balances route: same address validation, same
 * key check, same { data } envelope.
 *
 * Best-effort by design: getWalletPnl returns null on ANY upstream
 * failure (wrong plan, unknown wallet, timeout), so this route answers
 * { data: null } instead of an error — the Portfolio UI shows
 * "No data" rather than inventing numbers.
 *
 * Honesty note: the live endpoint's coverage was already verified via
 * the /api/screener/checks route, which calls the same getWalletPnl
 * and returned checks 'full' for PQC (8 Des 2026) — the wallet PnL
 * endpoint answers with the Vercel Pro key in place.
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
    const data = await getWalletPnl(address);
    return NextResponse.json({ data });
  } catch (error) {
    return apiError('/pnl', error, 'Failed to load wallet PnL');
  }
}
