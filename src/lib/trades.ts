import type { PoolTrade } from './coingecko';

/**
 * Merge a freshly polled trades snapshot into the trades already shown
 * (LiveTrades panel). Pure — the component keeps the merged list in a
 * ref and renders it.
 *
 * Why merge instead of replace: the CoinGecko server cache is 60s and
 * Vercel runs several instances, so a poll can return an older
 * snapshot than the one already on screen. Replacing with it made a
 * fresh trade vanish and the list flip back to the old top row. Merging
 * by trade id keeps every trade already shown (newest-first, capped)
 * and never regresses on an older snapshot.
 *
 * Known limit (round-2 QA): the cap is applied AFTER the union, so if
 * a snapshot brings 20+ trades all newer than a shown one, that shown
 * trade is pushed out of the top 20. For one pool that is correct
 * latest-20 behaviour — the trade is genuinely no longer among the
 * latest 20. It is only wrong when the snapshot comes from a DIFFERENT
 * pool (the top pool flipping between polls), which the feed prevents
 * by polling a fixed pool address (LiveTrades `poolAddress` prop) —
 * the merge itself cannot tell pools apart.
 */
export function mergeTrades(
  prev: readonly PoolTrade[],
  incoming: readonly PoolTrade[],
  maxRows: number,
): { trades: PoolTrade[]; fresh: PoolTrade[] } {
  const prevIds = new Set(prev.map((t) => t.id));
  const merged = new Map<string, PoolTrade>();
  for (const t of prev) merged.set(t.id, t);
  for (const t of incoming) if (!merged.has(t.id)) merged.set(t.id, t);
  const trades = [...merged.values()].sort((a, b) => b.time - a.time).slice(0, maxRows);
  const fresh = incoming.filter((t) => !prevIds.has(t.id));
  return { trades, fresh };
}
