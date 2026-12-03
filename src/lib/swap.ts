/**
 * On-site swap engine: the same Jupiter flow as the Blink, but driven
 * from the website UI.
 *
 * The browser never touches a public RPC directly (public RPCs 403
 * browser calls — see the 403 saga in the portfolio work). The flow is:
 *   1. quote   — server asks Jupiter for the expected output (read-only).
 *   2. build   — server asks Jupiter for the unsigned swap transaction.
 *   3. sign    — the user's wallet signs it in the browser (no RPC).
 *   4. send    — the server broadcasts the signed transaction via the
 *                server-side working RPC connection and confirms it.
 * The server never holds funds and cannot alter a signed transaction
 * (any change would invalidate the signature).
 */
import { VersionedTransaction } from '@solana/web3.js';
import { getPoolForAddress } from './coingecko';
import { getJupiterQuote, WSOL_MINT, DEFAULT_SLIPPAGE_BPS } from './jupiter';
import { createWorkingConnection } from './rpc';
import {
  BUY_MAX_SOL,
  BUY_MIN_SOL,
  SELL_MAX_PERCENT,
  SELL_MIN_PERCENT,
  computeSellAmount,
  formatBaseUnits,
  getMintDecimals,
  getWalletTokenBalance,
} from './trade-action';

export interface SwapQuote {
  side: 'buy' | 'sell';
  symbol: string;
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  /** Human-readable expected output, or null when decimals are unknown. */
  outAmountUi: string | null;
  priceImpactPct: string | null;
  slippageBps: number;
}

/** Expected output for a buy (SOL in) or sell (% of balance out). */
export async function getSwapQuote(args: {
  address: string;
  side: 'buy' | 'sell';
  amountSol?: number;
  percent?: number;
  owner?: string;
}): Promise<SwapQuote> {
  const pool = await getPoolForAddress(args.address);
  const token = pool.base_token;

  if (args.side === 'buy') {
    const amountSol = args.amountSol;
    if (amountSol === undefined || !Number.isFinite(amountSol)) {
      throw new Error('Enter an amount in SOL.');
    }
    if (amountSol < BUY_MIN_SOL || amountSol > BUY_MAX_SOL) {
      throw new Error(`Buy amount must be between ${BUY_MIN_SOL} and ${BUY_MAX_SOL} SOL.`);
    }
    const lamports = String(Math.round(amountSol * 1_000_000_000));
    const quote = await getJupiterQuote({
      inputMint: WSOL_MINT,
      outputMint: token.address,
      amount: lamports,
    });
    // Decimals from CoinGecko first — the RPC decimals lookup can fail
    // from Vercel (public RPCs 403 some IPs), which would leave the
    // panel showing no expected amount. RPC stays as the fallback.
    const decimals = token.decimals ?? (await getMintDecimals(token.address));
    return {
      side: 'buy',
      symbol: token.symbol,
      inputMint: WSOL_MINT,
      outputMint: token.address,
      inAmount: lamports,
      outAmount: quote.outAmount,
      outAmountUi: decimals === null ? null : formatBaseUnits(quote.outAmount, decimals),
      priceImpactPct: (quote as { priceImpactPct?: string }).priceImpactPct ?? null,
      slippageBps: DEFAULT_SLIPPAGE_BPS,
    };
  }

  const percent = args.percent;
  const owner = args.owner;
  if (percent === undefined || !Number.isFinite(percent)) {
    throw new Error('Choose a percentage of your balance to sell.');
  }
  if (percent < SELL_MIN_PERCENT || percent > SELL_MAX_PERCENT) {
    throw new Error(`Sell percentage must be between ${SELL_MIN_PERCENT} and ${SELL_MAX_PERCENT}%.`);
  }
  if (!owner) {
    throw new Error('Connect a wallet to sell.');
  }
  const balance = await getWalletTokenBalance(owner, token.address);
  if (balance <= BigInt(0)) {
    throw new Error(`No ${token.symbol} in this wallet to sell.`);
  }
  const sellAmount = computeSellAmount(balance, percent);
  if (sellAmount <= BigInt(0)) {
    throw new Error(`Balance too small to sell ${percent}%.`);
  }
  const quote = await getJupiterQuote({
    inputMint: token.address,
    outputMint: WSOL_MINT,
    amount: sellAmount.toString(),
  });
  return {
    side: 'sell',
    symbol: token.symbol,
    inputMint: token.address,
    outputMint: WSOL_MINT,
    inAmount: sellAmount.toString(),
    outAmount: quote.outAmount,
    outAmountUi: formatBaseUnits(quote.outAmount, 9),
    priceImpactPct: (quote as { priceImpactPct?: string }).priceImpactPct ?? null,
    slippageBps: DEFAULT_SLIPPAGE_BPS,
  };
}

/**
 * Broadcast a wallet-signed transaction and wait for confirmation.
 * Throws on malformed input (before any network call) or on RPC errors.
 */
export async function broadcastSignedTransaction(
  signedBase64: string,
): Promise<{ signature: string }> {
  if (typeof signedBase64 !== 'string' || signedBase64.length === 0) {
    throw new Error('Missing signed transaction.');
  }
  let raw: Buffer;
  try {
    raw = Buffer.from(signedBase64, 'base64');
  } catch {
    throw new Error('Invalid signed transaction encoding.');
  }
  if (raw.length === 0 || raw.length > 128_000) {
    throw new Error('Invalid signed transaction.');
  }
  try {
    VersionedTransaction.deserialize(raw);
  } catch {
    throw new Error('Invalid signed transaction.');
  }
  const connection = await createWorkingConnection();
  const signature = await connection.sendRawTransaction(raw, {
    skipPreflight: false,
    preflightCommitment: 'confirmed',
  });
  // Confirm by polling getSignatureStatus over plain HTTP. The stock
  // web3.js confirmTransaction waits on a websocket subscription, which
  // is unreliable from serverless functions — and untestable with HTTP
  // stubs. Polling is deterministic in both places.
  const deadline = Date.now() + 30_000;
  for (;;) {
    const status = await connection.getSignatureStatus(signature);
    const value = status?.value;
    if (value?.err) {
      throw new Error(`Transaction failed on-chain: ${JSON.stringify(value.err)}`);
    }
    if (
      value &&
      (value.confirmationStatus === 'confirmed' || value.confirmationStatus === 'finalized')
    ) {
      return { signature };
    }
    if (Date.now() >= deadline) {
      throw new Error(
        `Transaction was not confirmed in 30 seconds. Check ${signature} on Solscan.`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}
