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
