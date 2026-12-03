import { NextResponse } from 'next/server';
import { apiError } from '@/lib/api-helpers';
import { broadcastSignedTransaction } from '@/lib/swap';

export const dynamic = 'force-dynamic';

/**
 * POST /api/swap/send { signedTransaction }
 * Broadcast a wallet-signed swap transaction via the server-side RPC
 * connection and wait for confirmation. The server cannot alter the
 * transaction — any change would invalidate the user's signature.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      signedTransaction?: unknown;
    } | null;
    const signed = typeof body?.signedTransaction === 'string' ? body.signedTransaction : '';
    const { signature } = await broadcastSignedTransaction(signed);
    return NextResponse.json({
      data: { signature, explorerUrl: `https://solscan.io/tx/${signature}` },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to send the transaction.';
    const validation =
      message.includes('Missing signed') || message.includes('Invalid signed');
    return validation
      ? NextResponse.json({ message }, { status: 400 })
      : apiError('/swap/send', error, 'Failed to send the transaction');
  }
}
