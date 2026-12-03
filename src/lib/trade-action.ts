/**
 * The WatchThis trade Action (Blink): a Solana Action that lets anyone
 * buy or sell a token straight from a shared link — on X, in a wallet,
 * anywhere a Blink client renders.
 *
 * GET  → card metadata (live price + safety score + Buy/Sell buttons).
 * POST → one unsigned Jupiter swap transaction for the user's wallet
 *        to sign. The server never signs, never sends, never holds funds.
 *
 * Slippage is 2% (200 bps) — Blink trades are signed seconds after the
 * card renders, so a wider band than the on-site default is honest.
 * Buy amounts are capped at 0.001–50 SOL per trade; sells at 1–100% of
 * the wallet's balance of that token.
 */
import { PublicKey } from '@solana/web3.js';
import { getMint } from '@solana/spl-token';
import { getPoolForAddress } from './coingecko';
import { formatLargeNumber, formatPrice } from './format';
import { buildJupiterSwap, getJupiterQuote, WSOL_MINT } from './jupiter';
import { createWorkingConnection } from './rpc';
import { getTokenSafety } from './safety';
import type { NormalizedPool } from './types';

export const BUY_MIN_SOL = 0.001;
export const BUY_MAX_SOL = 50;
export const SELL_MIN_PERCENT = 1;
export const SELL_MAX_PERCENT = 100;

const RPC_TIMEOUT_MS = 8000;
const SAFETY_TIMEOUT_MS = 6000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) =>
      globalThis.setTimeout(() => reject(new Error('timeout')), ms),
    ),
  ]);
}

export interface TradeCard {
  poolAddress: string;
  tokenAddress: string;
  symbol: string;
  name: string;
  icon: string | undefined;
  priceUsd: number;
  change24h: number | null;
  volume24h: number;
  liquidityUsd: number;
  safetyScore: number | null;
  safetyVerdict: string | null;
}

function safetyVerdictLabel(score: number): string {
  if (score >= 80) return 'healthy';
  if (score >= 50) return 'caution';
  return 'risk';
}

/** Live card data for the Blink: pool stats + safety score (best-effort). */
export async function getTradeCard(mint: string): Promise<TradeCard> {
  const pool: NormalizedPool = await getPoolForAddress(mint);
  const token = pool.base_token;
  let safetyScore: number | null = null;
  let safetyVerdict: string | null = null;
  try {
    const safety = await withTimeout(getTokenSafety(token.address), SAFETY_TIMEOUT_MS);
    safetyScore = safety.score;
    safetyVerdict = safetyVerdictLabel(safety.score);
  } catch {
    // Safety is a bonus line on the card, never a reason to break it.
  }
  return {
    poolAddress: pool.address,
    tokenAddress: token.address,
    symbol: token.symbol,
    name: token.name,
    icon: token.image,
    priceUsd: pool.price_usd,
    change24h: pool.price_change_percentage_24h ?? null,
    volume24h: pool.volume_usd_24h,
    liquidityUsd: pool.liquidity_usd,
    safetyScore,
    safetyVerdict,
  };
}

/** Human amount from base units: 1234567 @ 6dp → "1.23". */
export function formatBaseUnits(amount: string, decimals: number): string {
  const value = Number(amount) / 10 ** decimals;
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 1000) return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (value >= 1) return value.toFixed(4).replace(/\.?0+$/, '');
  return value.toPrecision(3);
}

/** Sell amount in base units for `percent`% of a `total` balance (BigInt math). */
export function computeSellAmount(total: bigint, percent: number): bigint {
  if (total <= BigInt(0)) return BigInt(0);
  return (total * BigInt(percent)) / BigInt(100);
}

export async function getMintDecimals(mintAddress: string): Promise<number | null> {
  try {
    const connection = await createWorkingConnection();
    const mint = await withTimeout(getMint(connection, new PublicKey(mintAddress)), RPC_TIMEOUT_MS);
    return mint.decimals;
  } catch {
    return null;
  }
}

export async function getWalletTokenBalance(owner: string, mintAddress: string): Promise<bigint> {
  const connection = await createWorkingConnection();
  const accounts = await withTimeout(
    connection.getParsedTokenAccountsByOwner(new PublicKey(owner), {
      mint: new PublicKey(mintAddress),
    }),
    RPC_TIMEOUT_MS,
  );
  let total = BigInt(0);
  for (const { account } of accounts.value) {
    const parsed = account.data.parsed as {
      info?: { tokenAmount?: { amount?: string } };
    };
    const raw = parsed?.info?.tokenAmount?.amount;
    if (typeof raw === 'string') {
      try {
        total += BigInt(raw);
      } catch {
        // Skip a malformed account rather than failing the trade.
      }
    }
  }
  return total;
}

export interface ExecuteTradeArgs {
  mint: string;
  account: string;
  side: 'buy' | 'sell';
  amountSol?: number;
  percent?: number;
}

export interface ExecuteTradeResult {
  transaction: string;
  message: string;
}

/**
 * Build the unsigned swap for one Blink button press.
 * Throws an Error with a user-facing message on any invalid input.
 */
export async function executeTrade(args: ExecuteTradeArgs): Promise<ExecuteTradeResult> {
  let owner: PublicKey;
  try {
    owner = new PublicKey(args.account);
  } catch {
    throw new Error('Invalid wallet address.');
  }
  const pool = await getPoolForAddress(args.mint);
  const token = pool.base_token;

  if (args.side === 'buy') {
    const amountSol = args.amountSol;
    if (amountSol === undefined || !Number.isFinite(amountSol)) {
      throw new Error('Choose an amount in SOL.');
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
    const transaction = await buildJupiterSwap({
      quote,
      userPublicKey: owner.toBase58(),
    });
    const decimals = await getMintDecimals(token.address);
    const received =
      decimals === null
        ? `${token.symbol}`
        : `~${formatBaseUnits(quote.outAmount, decimals)} ${token.symbol}`;
    return {
      transaction,
      message: `Buy ${received} for ${amountSol} SOL — review and sign in your wallet.`,
    };
  }

  // side === 'sell'
  const percent = args.percent;
  if (percent === undefined || !Number.isFinite(percent)) {
    throw new Error('Choose a percentage of your balance to sell.');
  }
  if (percent < SELL_MIN_PERCENT || percent > SELL_MAX_PERCENT) {
    throw new Error(`Sell percentage must be between ${SELL_MIN_PERCENT} and ${SELL_MAX_PERCENT}%.`);
  }
  const balance = await getWalletTokenBalance(owner.toBase58(), token.address);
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
  const transaction = await buildJupiterSwap({
    quote,
    userPublicKey: owner.toBase58(),
  });
  return {
    transaction,
    message: `Sell ${percent}% of ${token.symbol} for ~${formatBaseUnits(quote.outAmount, 9)} SOL — review and sign in your wallet.`,
  };
}

/** One-line card description, shared by the route and the token page. */
export function tradeCardDescription(card: TradeCard): string {
  const lines = [
    `Price ${formatPrice(card.priceUsd)} · 24h volume ${formatLargeNumber(card.volume24h)} · Liquidity ${formatLargeNumber(card.liquidityUsd)}`,
  ];
  if (card.safetyScore !== null) {
    lines.push(`Safety ${card.safetyScore}/100 (${card.safetyVerdict})`);
  }
  lines.push('Trade on Solana via Jupiter — your wallet signs, WatchThis never holds funds.');
  return lines.join('\n');
}
