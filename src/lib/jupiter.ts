/**
 * Jupiter Swap API client — the trade engine behind the WatchThis
 * Solana Action / Blink and the on-site swap.
 *
 * Jupiter retired the old V6 host (quote-api.jup.ag) in 2025 — it no
 * longer resolves. The current surface is the Swap API v1:
 * keyless at lite-api.jup.ag/swap/v1, or api.jup.ag/swap/v1 with a
 * free key from developers.jup.ag (higher rate limits). Request and
 * response shapes are unchanged from v6 (drop-in).
 *
 * Flow: GET /quote (inputMint/outputMint/amount/slippage) →
 * POST /swap { quoteResponse, userPublicKey, wrapAndUnwrapSol: true }
 * → { swapTransaction } — a base64 versioned transaction the user's
 * wallet signs. This server never signs, never sends, never holds funds.
 */

export const WSOL_MINT = 'So11111111111111111111111111111111111111112';
export const DEFAULT_SLIPPAGE_BPS = 200; // 2% — Blink trades are signed seconds later.

function swapApiBase(): string {
  return process.env.JUPITER_API_KEY
    ? 'https://api.jup.ag/swap/v1'
    : 'https://lite-api.jup.ag/swap/v1';
}

function apiHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (process.env.JUPITER_API_KEY) {
    headers['x-api-key'] = process.env.JUPITER_API_KEY;
  }
  return headers;
}

export interface JupiterQuoteResponse {
  inputMint: string;
  inAmount: string;
  outputMint: string;
  outAmount: string;
  otherAmountThreshold: string;
  swapMode: string;
  slippageBps: number;
  priceImpactPct?: string;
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
    headers: { ...apiHeaders(), ...(init?.headers as Record<string, string> | undefined) },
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
  const url = new URL(`${swapApiBase()}/quote`);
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
  const payload = (await jupiterFetch(`${swapApiBase()}/swap`, {
    method: 'POST',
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
