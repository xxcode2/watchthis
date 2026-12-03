/**
 * Jupiter Swap API (v6) client — the trade engine behind the WatchThis
 * Solana Action / Blink. No API key needed; the free public endpoints
 * are enough for quote + swap.
 *
 * Flow: GET /v6/quote (inputMint/outputMint/amount/slippage) →
 * POST /v6/swap { quoteResponse, userPublicKey, wrapAndUnwrapSol: true }
 * → { swapTransaction } — a base64 versioned transaction the user's
 * wallet signs. This server never signs, never sends, never holds funds.
 */

export const WSOL_MINT = 'So11111111111111111111111111111111111111112';
export const JUPITER_QUOTE_URL = 'https://quote-api.jup.ag/v6/quote';
export const JUPITER_SWAP_URL = 'https://quote-api.jup.ag/v6/swap';
export const DEFAULT_SLIPPAGE_BPS = 200; // 2% — Blink trades are signed seconds later.

export interface JupiterQuoteResponse {
  inputMint: string;
  inAmount: string;
  outputMint: string;
  outAmount: string;
  otherAmountThreshold: string;
  swapMode: string;
  slippageBps: number;
  [key: string]: unknown;
}

export interface JupiterSwapResponse {
  swapTransaction: string;
  lastValidBlockHeight: number;
  [key: string]: unknown;
}

const FETCH_TIMEOUT_MS = 15000;

async function jupiterFetch(url: string, init?: RequestInit): Promise<unknown> {
  const response = await globalThis.fetch(url, {
    ...init,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    // Non-JSON error body from Jupiter.
  }
  if (!response.ok) {
    const message =
      (payload as { error?: string } | null)?.error ||
      (payload as { message?: string } | null)?.message ||
      `Jupiter request failed (${response.status})`;
    throw new Error(String(message));
  }
  return payload;
}

/** Best route for swapping `amount` base units of inputMint into outputMint. */
export async function getJupiterQuote(args: {
  inputMint: string;
  outputMint: string;
  amount: string;
  slippageBps?: number;
}): Promise<JupiterQuoteResponse> {
  const url = new URL(JUPITER_QUOTE_URL);
  url.searchParams.set('inputMint', args.inputMint);
  url.searchParams.set('outputMint', args.outputMint);
  url.searchParams.set('amount', args.amount);
  url.searchParams.set('slippageBps', String(args.slippageBps ?? DEFAULT_SLIPPAGE_BPS));
  const quote = (await jupiterFetch(url.toString())) as JupiterQuoteResponse;
  if (!quote || typeof quote.outAmount !== 'string') {
    throw new Error('Jupiter returned no route for this trade.');
  }
  return quote;
}

/**
 * Build the unsigned swap transaction for `userPublicKey` from a quote.
 * Returns the base64 transaction exactly as Jupiter produced it.
 */
export async function buildJupiterSwap(args: {
  quote: JupiterQuoteResponse;
  userPublicKey: string;
}): Promise<string> {
  const payload = (await jupiterFetch(JUPITER_SWAP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      quoteResponse: args.quote,
      userPublicKey: args.userPublicKey,
      wrapAndUnwrapSol: true,
    }),
  })) as JupiterSwapResponse;
  if (!payload || typeof payload.swapTransaction !== 'string') {
    throw new Error('Jupiter returned no transaction for this trade.');
  }
  return payload.swapTransaction;
}
