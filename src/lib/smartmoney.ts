import { getPoolForAddress, getTopTraders } from './coingecko';
import type { TopHolderRow, WalletPnl } from './coingecko';
import type { SmartMoney, TopTrader } from './types';

/**
 * Smart money for one token: the top 5 traders by realized PnL, plus
 * the combined realized PnL and how many of them still hold the token.
 * The `address` param accepts a pool or a token mint address (same as
 * the token detail page). The endpoint is Analyst+ and unsupported for
 * stablecoins / wrapped natives / pre-Sep-2023 tokens — callers treat
 * an empty list as "no data".
 *
 * getTopTraders fetches 20 rows (the screener recipe needs 20); this
 * function still returns the first 5, so the token page is unchanged.
 */
export async function getSmartMoney(address: string): Promise<SmartMoney> {
  const pool = await getPoolForAddress(address);
  const traders = await getTopTraders(pool.base_token.address);
  const top5 = traders.slice(0, 5);
  return {
    tokenAddress: pool.base_token.address,
    traders: top5,
    totalRealizedPnl: top5.reduce((s, t) => s + t.realizedPnlUsd, 0),
    stillHolding: top5.filter((t) => t.tokenBalance !== null && t.tokenBalance > 0).length,
  };
}

// ---------------------------------------------------------------------------
// Wallet profiling (trading-screener recipe, ported from score.js)
// ---------------------------------------------------------------------------

/** Lifetime-trading labels, checked in this order — first match wins. */
export type WalletLabel =
  | 'high_churn'
  | 'proven_trader'
  | 'unreliable'
  | 'profitable'
  | 'unprofitable';

export const WALLET_LABELS: Record<WalletLabel, string> = {
  high_churn: 'High churn: traded thousands of tokens, likely automated',
  proven_trader:
    'Proven trader: 5+ tokens sold, 60%+ of them at a profit, positive realized PnL',
  unreliable: 'Unreliable: the lifetime PnL is too large to trust (likely a mispriced token)',
  profitable: 'Profitable: positive realized PnL, not enough wins to call it proven',
  unprofitable: 'Unprofitable: realized PnL at or below zero',
};

/** How much each label counts in the smart-money score (recipe). */
export const WALLET_WEIGHT: Record<WalletLabel, number> = {
  proven_trader: 1,
  profitable: 0.6,
  high_churn: 0.3,
  unreliable: 0.2,
  unprofitable: 0.2,
};

/** Recipe cutoffs (token lane). */
export const BOT_TRADES_IN_TOKEN = 1500;
export const WALLETS_TO_PROFILE = 3;

/** Outlier + sanity rules from the recipe's walletProfile(). */
const OUTLIER_MIN_USD = 250_000;
const OUTLIER_VOLUME_MULTIPLE = 25;
const OUTLIER_VOLUME_FLOOR_USD = 2_000_000;
const REALIZED_SANITY_CEILING_USD = 500_000_000;
const HIGH_CHURN_TOKENS = 3000;
const PROVEN_MIN_SOLD = 5;
const PROVEN_MIN_WIN_RATE = 0.6;

/**
 * From the top traders, pick the wallets worth profiling: drop likely
 * bots (buys + sells > 1500 trades in this token) and wallets that
 * never bought (buys === 0, e.g. airdrop/insider sellers). Take the
 * first 3 remaining. Pure function — no fetch.
 */
export function pickWallets(traders: TopTrader[]): TopTrader[] {
  return traders
    .filter((t) => t.buyCount + t.sellCount <= BOT_TRADES_IN_TOKEN && t.buyCount > 0)
    .slice(0, WALLETS_TO_PROFILE);
}

export interface WalletProfile {
  address: string;
  label: WalletLabel;
  /** Human-readable explanation of the label (from WALLET_LABELS). */
  labelReason: string;
  /** Lifetime tokens traded (from the wallet PnL totals). */
  totalTokens: number;
  /** Positions sold at least once, after outlier removal. */
  soldCount: number;
  /** wins / soldCount, null when nothing was sold. */
  winRate: number | null;
  /**
   * Sum of realized PnL over non-outlier positions; null when
   * |total| > $500M (sanity ceiling — mispriced-token PnL).
   */
  totalRealizedPnlUsd: number | null;
  outliersExcluded: number;
}

/**
 * Profile one wallet from its lifetime PnL (positions ranked by buy
 * size, up to 50 — see getWalletPnl). Outliers are dropped: a position
 * whose |realized| > max(volume x 25, $2M) AND > $250k, where volume =
 * total_buy_usd + total_sell_usd (the API has no total_volume field).
 * Win rate counts sold positions only (total_sell_count > 0) with
 * realized > 0. Label order: high_churn -> proven_trader ->
 * unreliable -> profitable -> unprofitable. Pure function.
 */
export function walletProfile(pnl: WalletPnl): WalletProfile {
  let outliersExcluded = 0;
  let totalRealized = 0;
  let soldCount = 0;
  let wins = 0;
  for (const pos of pnl.positions) {
    const volume = pos.totalBuyUsd + pos.totalSellUsd;
    const absRealized = Math.abs(pos.realizedPnlUsd);
    if (
      absRealized > Math.max(volume * OUTLIER_VOLUME_MULTIPLE, OUTLIER_VOLUME_FLOOR_USD) &&
      absRealized > OUTLIER_MIN_USD
    ) {
      outliersExcluded += 1;
      continue;
    }
    totalRealized += pos.realizedPnlUsd;
    if (pos.totalSellCount > 0) {
      soldCount += 1;
      if (pos.realizedPnlUsd > 0) wins += 1;
    }
  }
  const totalRealizedPnlUsd =
    Math.abs(totalRealized) > REALIZED_SANITY_CEILING_USD ? null : totalRealized;
  const winRate = soldCount > 0 ? wins / soldCount : null;

  let label: WalletLabel;
  if (pnl.totalTokens > HIGH_CHURN_TOKENS) {
    label = 'high_churn';
  } else if (
    soldCount >= PROVEN_MIN_SOLD &&
    winRate !== null &&
    winRate >= PROVEN_MIN_WIN_RATE &&
    totalRealizedPnlUsd !== null &&
    totalRealizedPnlUsd > 0
  ) {
    label = 'proven_trader';
  } else if (totalRealizedPnlUsd === null) {
    label = 'unreliable';
  } else if (totalRealizedPnlUsd > 0) {
    label = 'profitable';
  } else {
    label = 'unprofitable';
  }

  return {
    address: pnl.walletAddress,
    label,
    labelReason: WALLET_LABELS[label],
    totalTokens: pnl.totalTokens,
    soldCount,
    winRate,
    totalRealizedPnlUsd,
    outliersExcluded,
  };
}

/** A wallet's position in one token: accumulating / holding / exited. */
export type WalletStance = 'accumulating' | 'holding' | 'exited';

/**
 * Stance of one wallet in one token (recipe). Holding or open (balance
 * > 0 or an open PnL position) + buys > sells x 1.5 = accumulating;
 * holding/open otherwise = holding; fully out + any sells = exited;
 * no trades at all = holding. Pure function.
 */
export function stance(row: {
  balance: number | null;
  open: boolean;
  buys: number;
  sells: number;
}): WalletStance {
  if ((row.balance !== null && row.balance > 0) || row.open) {
    return row.buys > row.sells * 1.5 ? 'accumulating' : 'holding';
  }
  return row.sells > 0 ? 'exited' : 'holding';
}

export type TraderBalanceSource = 'top_traders' | 'top_holders' | 'wallet_pnl' | 'none';

export interface TraderPosition {
  balance: number | null;
  /** True when the wallet still holds the token (balance > 0, or an open PnL position). */
  open: boolean;
  balanceFrom: TraderBalanceSource;
}

/**
 * Resolve one top trader's balance in one token, in order (recipe):
 * 1. token_balance from the Top Traders row (null = unknown, fall
 *    through; 0 = sold out, stop here);
 * 2. matching top-holders row amount;
 * 3. the wallet's own PnL position for this token — a non-null
 *    unrealized PnL means the position is still open (balance unknown).
 * Pure function.
 */
export function resolveTraderPosition(
  trader: TopTrader,
  holders: TopHolderRow[],
  pnl: WalletPnl | null,
  tokenAddress: string,
): TraderPosition {
  if (trader.tokenBalance !== null) {
    return {
      balance: trader.tokenBalance,
      open: trader.tokenBalance > 0,
      balanceFrom: 'top_traders',
    };
  }
  const holder = holders.find((h) => h.address === trader.address);
  if (holder !== undefined && holder.amount !== null) {
    return { balance: holder.amount, open: holder.amount > 0, balanceFrom: 'top_holders' };
  }
  const position = pnl?.positions.find((p) => p.tokenAddress === tokenAddress);
  if (position !== undefined && position.unrealizedPnlUsd !== null) {
    return { balance: null, open: true, balanceFrom: 'wallet_pnl' };
  }
  return { balance: null, open: false, balanceFrom: 'none' };
}

export type SmartMoneyVerdictStatus = 'net-buying' | 'holding' | 'split' | 'flat' | 'no-profitable';

export interface SmartMoneyVerdict {
  status: SmartMoneyVerdictStatus;
  /** One-sentence headline, e.g. "Smart money is net buying: 2 of 3 profitable top traders are adding." */
  headline: string;
  profitableCount: number;
  addingCount: number;
  holdingCount: number;
  exitedCount: number;
}

/**
 * One-sentence verdict over the top traders already fetched by
 * `getSmartMoney` — no extra endpoint or call. Only traders with a
 * positive realized PnL count as "profitable top traders". A profitable
 * trader counts as "adding" when they still hold the token and have
 * bought more USD than they sold (totalBuyUsd > totalSellUsd); as
 * "holding" when they still hold it without net adding; and as
 * "exited" when their balance is zero or unknown.
 */
export function getSmartMoneyVerdict(data: SmartMoney): SmartMoneyVerdict {
  const profitable = data.traders.filter((t) => t.realizedPnlUsd > 0);
  const adding = profitable.filter(
    (t) => t.tokenBalance !== null && t.tokenBalance > 0 && t.totalBuyUsd > t.totalSellUsd,
  );
  const holding = profitable.filter((t) => t.tokenBalance !== null && t.tokenBalance > 0);
  const exited = profitable.filter((t) => t.tokenBalance === null || t.tokenBalance <= 0);

  const base = {
    profitableCount: profitable.length,
    addingCount: adding.length,
    holdingCount: holding.length,
    exitedCount: exited.length,
  };

  if (profitable.length === 0) {
    return { ...base, status: 'no-profitable', headline: 'No profitable top traders to follow for this token.' };
  }
  if (adding.length > profitable.length / 2) {
    return {
      ...base,
      status: 'net-buying',
      headline: `Smart money is net buying: ${adding.length} of ${profitable.length} profitable top traders are adding.`,
    };
  }
  if (holding.length === 0) {
    return {
      ...base,
      status: 'flat',
      headline: `Smart money is flat: none of the ${profitable.length} profitable top traders still hold this token.`,
    };
  }
  if (adding.length > 0 && exited.length > 0) {
    return {
      ...base,
      status: 'split',
      headline: `Smart money is split: ${adding.length} of ${profitable.length} profitable top traders are adding while ${exited.length} have exited.`,
    };
  }
  return {
    ...base,
    status: 'holding',
    headline: `Smart money is holding: ${holding.length} of ${profitable.length} profitable top traders still hold this token.`,
  };
}

// ---------------------------------------------------------------------------
// Recipe verdict from wallet profiles (screener path, Tahap 1 item 1.6)
// ---------------------------------------------------------------------------

/** One profiled wallet: its lifetime label plus its stance in this token. */
export interface ProfiledWallet {
  trader: TopTrader;
  profile: WalletProfile;
  stance: WalletStance;
}

/**
 * One-sentence verdict from profiled wallets (trading-screener recipe
 * §2.2.4). Only wallets labelled `proven_trader` or `profitable` count
 * as "good" — the label comes from lifetime PnL (walletProfile), and
 * "adding" means stance `accumulating` (still holding + buys > sells ×
 * 1.5). This is the screener-path verdict; `getSmartMoneyVerdict`
 * above stays untouched for the token page, which has no wallet
 * profiles (its simpler realized-PnL definition still applies there).
 *
 * Status names reuse the WatchThis enum so the token page and the
 * screener render the same badges: buying → 'net-buying', out →
 * 'flat', none → 'no-profitable'.
 */
export function getProfiledSmartMoneyVerdict(
  items: ProfiledWallet[],
  symbol: string,
): SmartMoneyVerdict {
  const good = items.filter(
    (w) => w.profile.label === 'proven_trader' || w.profile.label === 'profitable',
  );
  const inn = good.filter((w) => w.stance !== 'exited');
  const adding = good.filter((w) => w.stance === 'accumulating');
  const out = good.length - inn.length;

  const base = {
    profitableCount: good.length,
    addingCount: adding.length,
    holdingCount: inn.length,
    exitedCount: out,
  };

  if (good.length === 0) {
    return {
      ...base,
      status: 'no-profitable',
      headline: `No profitable top traders to follow in ${symbol}.`,
    };
  }
  if (inn.length > 0 && out === 0 && adding.length > 0) {
    return {
      ...base,
      status: 'net-buying',
      headline: `Smart money is net buying ${symbol}: ${adding.length} of ${good.length} profitable top traders are adding.`,
    };
  }
  if (inn.length > 0 && out === 0) {
    return {
      ...base,
      status: 'holding',
      headline: `Smart money is holding ${symbol}: ${inn.length} of ${good.length} profitable top traders still in, none adding.`,
    };
  }
  if (inn.length > 0 && out > 0) {
    return {
      ...base,
      status: 'split',
      headline: `Smart money is split on ${symbol}: ${inn.length} of ${good.length} still in, ${out} out.`,
    };
  }
  return {
    ...base,
    status: 'flat',
    headline: `Smart money has exited ${symbol}.`,
  };
}
