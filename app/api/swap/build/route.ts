import { NextResponse } from 'next/server';
import { apiError } from '@/lib/api-helpers';
import { executeTrade } from '@/lib/trade-action';

export const dynamic = 'force-dynamic';

/**
 * POST /api/swap/build { mint, account, side, amountSol?, percent? }
 * One unsigned Jupiter swap transaction for the user's wallet to sign.
 * Same engine as the Blink action; the server never signs or sends.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      mint?: unknown;
      account?: unknown;
      side?: unknown;
      amountSol?: unknown;
      percent?: unknown;
    } | null;
    const mint = typeof body?.mint === 'string' ? body.mint : '';
    const account = typeof body?.account === 'string' ? body.account : '';
    const side = body?.side;
    if (!mint) {
      return NextResponse.json({ message: 'Missing token address.' }, { status: 400 });
    }
    if (side !== 'buy' && side !== 'sell') {
      return NextResponse.json({ message: 'Choose buy or sell.' }, { status: 400 });
    }
    const result = await executeTrade({
      mint,
      account,
      side,
      amountSol: side === 'buy' ? Number(body?.amountSol ?? Number.NaN) : undefined,
      percent: side === 'sell' ? Number(body?.percent ?? Number.NaN) : undefined,
    });
    return NextResponse.json({ transaction: result.transaction, message: result.message });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Trade failed.';
    const validation =
      message.includes('Invalid wallet') ||
      message.includes('Choose an amount') ||
      message.includes('between') ||
      message.includes('Choose a percentage') ||
      message.includes('No ') ||
      message.includes('Balance too small');
    return validation
      ? NextResponse.json({ message }, { status: 400 })
      : apiError('/swap/build', error, 'Failed to build the trade');
  }
}
