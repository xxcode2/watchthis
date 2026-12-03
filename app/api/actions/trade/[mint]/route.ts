import { NextResponse } from 'next/server';
import { createActionHeaders } from '@solana/actions';
import type { ActionGetResponse } from '@solana/actions';
import { formatPercent, formatPrice } from '@/lib/format';
import { executeTrade, getTradeCard, tradeCardDescription } from '@/lib/trade-action';

export const dynamic = 'force-dynamic';

/**
 * Solana Action — Trade {mint} (Blink).
 *
 * GET  /api/actions/trade/{mint}  → card: live price, safety score,
 *        Buy 0.1/0.5/1 SOL, Buy custom, Sell 50%/100%.
 * POST /api/actions/trade/{mint}?side=buy&amount=0.1
 *      /api/actions/trade/{mint}?side=sell&percent=50
 *      → { transaction, message }: one unsigned Jupiter swap for the
 *        user's wallet to sign. Server never signs or sends.
 *
 * Shared token links unfurl as this card too: actions.json maps
 * /token/* → /api/actions/trade/*.
 */
export async function OPTIONS() {
  return new Response(null, { status: 204, headers: createActionHeaders() });
}

export async function GET(request: Request, { params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  try {
    const card = await getTradeCard(mint);
    const base = new URL(request.url);
    base.search = '';
    const href = (query: Record<string, string>) => {
      const url = new URL(base.toString());
      for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
      return url.toString();
    };
    const change = card.change24h === null ? '—' : formatPercent(card.change24h).text;
    const payload: ActionGetResponse = {
      icon: card.icon ?? new URL('/watch.png', base.toString()).toString(),
      title: `${card.symbol} · ${formatPrice(card.priceUsd)} (${change})`,
      description: tradeCardDescription(card),
      label: `Trade ${card.symbol}`,
      links: {
        actions: [
          { type: 'transaction', label: 'Buy 0.1 SOL', href: href({ side: 'buy', amount: '0.1' }) },
          { type: 'transaction', label: 'Buy 0.5 SOL', href: href({ side: 'buy', amount: '0.5' }) },
          { type: 'transaction', label: 'Buy 1 SOL', href: href({ side: 'buy', amount: '1' }) },
          {
            type: 'transaction',
            label: 'Buy (custom SOL)',
            href: href({ side: 'buy', amount: '{amount}' }),
            parameters: [{ type: 'number', name: 'amount', label: 'Amount in SOL', required: true }],
          },
          { type: 'transaction', label: 'Sell 50%', href: href({ side: 'sell', percent: '50' }) },
          { type: 'transaction', label: 'Sell 100%', href: href({ side: 'sell', percent: '100' }) },
        ],
      },
    };
    return NextResponse.json(payload, { headers: createActionHeaders() });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load this token.';
    return NextResponse.json(
      { message },
      { status: 404, headers: createActionHeaders() },
    );
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  try {
    const body = (await request.json().catch(() => null)) as { account?: unknown } | null;
    const account = typeof body?.account === 'string' ? body.account : '';
    const url = new URL(request.url);
    const side = url.searchParams.get('side');
    const amountSol = Number(url.searchParams.get('amount') ?? Number.NaN);
    const percent = Number(url.searchParams.get('percent') ?? Number.NaN);
    if (side !== 'buy' && side !== 'sell') {
      return NextResponse.json(
        { message: 'Choose buy or sell.' },
        { status: 400, headers: createActionHeaders() },
      );
    }
    const result = await executeTrade({
      mint,
      account,
      side,
      amountSol: side === 'buy' ? amountSol : undefined,
      percent: side === 'sell' ? percent : undefined,
    });
    return NextResponse.json(
      { transaction: result.transaction, message: result.message },
      { headers: createActionHeaders() },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Trade failed.';
    return NextResponse.json(
      { message },
      { status: 400, headers: createActionHeaders() },
    );
  }
}
