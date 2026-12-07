import { getPoolForAddress, getTopTraders } from './coingecko';
import type { SmartMoney } from './types';

/**
 * Smart money for one token: the top 5 traders by realized PnL, plus
 * the combined realized PnL and how many of them still hold the token.
 * The `address` param accepts a pool or a token mint address (same as
 * the token detail page). The endpoint is Analyst+ and unsupported for
 * stablecoins / wrapped natives / pre-Sep-2023 tokens — callers treat
 * an empty list as "no data".
 */
export async function getSmartMoney(address: string): Promise<SmartMoney> {
  const pool = await getPoolForAddress(address);
  const traders = await getTopTraders(pool.base_token.address);
  return {
    tokenAddress: pool.base_token.address,
    traders,
    totalRealizedPnl: traders.reduce((s, t) => s + t.realizedPnlUsd, 0),
    stillHolding: traders.filter((t) => t.tokenBalance !== null && t.tokenBalance > 0).length,
  };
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
