import { NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import { getSwapQuote } from '@/lib/swap';

export const dynamic = 'force-dynamic';

/**
 * GET /api/swap/quote?address={poolOrMint}&side=buy&amountSol=0.1
 * GET /api/swap/quote?address={poolOrMint}&side=sell&percent=50&owner={wallet}
 * Expected swap output from Jupiter, computed server-side. Read-only.
 */
export async function GET(request: Request) {
  const missing = requireApiKey();
  if (missing) return missing;
  try {
    const url = new URL(request.url);
    const address = url.searchParams.get('address') ?? '';
    const side = url.searchParams.get('side');
    if (!address) {
      return NextResponse.json({ message: 'Missing token address.' }, { status: 400 });
    }
    if (side !== 'buy' && side !== 'sell') {
      return NextResponse.json({ message: 'Choose buy or sell.' }, { status: 400 });
    }
    const quote = await getSwapQuote({
      address,
      side,
      amountSol: Number(url.searchParams.get('amountSol') ?? Number.NaN),
      percent: Number(url.searchParams.get('percent') ?? Number.NaN),
      owner: url.searchParams.get('owner') ?? undefined,
    });
    return NextResponse.json({ data: quote });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch a quote.';
    const validation =
      message.includes('Enter an amount') ||
      message.includes('between') ||
      message.includes('Choose a percentage') ||
      message.includes('Connect a wallet') ||
      message.includes('No ') ||
      message.includes('Balance too small');
    return validation
      ? NextResponse.json({ message }, { status: 400 })
      : apiError('/swap/quote', error, 'Failed to fetch a quote');
  }
}
