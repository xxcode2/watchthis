// Normalized types used by the whole UI.
// CoinGecko Onchain returns JSON:API envelopes
// (data[].attributes + included[]). The lib layer normalizes
// those envelopes into these flat types, so no component ever
// touches `attributes`, `included`, or string-number fields.

export interface TokenRef {
  id: string;
  symbol: string;
  name: string;
  image?: string;
  address: string;
}

export interface NormalizedPool {
  id: string;
  /** Pool (pair) address on Solana. */
  address: string;
  name: string;
  base_token: TokenRef;
  quote_token?: TokenRef;
  dex?: string;
  price_usd: number;
  price_change_percentage_24h: number | null;
  volume_usd_24h: number;
  liquidity_usd: number;
  fdv_usd: number;
  market_cap_usd?: number;
  created_at?: string;
  tx_buys_24h?: number;
  tx_sells_24h?: number;
}

export interface OhlcvCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface TokenPrice {
  address: string;
  price_usd: number;
  price_change_percentage_24h: number | null;
  volume_usd_24h: number;
  market_cap_usd: number | null;
  liquidity_usd: number;
}

export interface Category {
  id: string;
  name: string;
  market_cap_change_24h?: number;
  market_cap?: number;
}

/** One sector in the narrative rotation tracker. */
export interface SectorRotation {
  id: string;
  name: string;
  /** Sector market cap from /coins/categories (USD). */
  marketCap: number;
  /** Share of the tracked sectors' combined market cap (0-100). */
  sharePct: number;
  /** Market-cap-weighted 24h change of the sector's top 10 coins, or null. */
  change24h: number | null;
  topCoin: { symbol: string; change24h: number | null } | null;
}

export interface Narratives {
  generatedAt: string;
  sectors: SectorRotation[];
  /** Combined market cap of the tracked sectors (USD). */
  totalMarketCap: number;
}

export type SafetyStatus = 'pass' | 'warn' | 'fail' | 'unknown';

export interface SafetyCheck {
  id: string;
  label: string;
  status: SafetyStatus;
  detail: string;
}

export interface TopHolder {
  rank: number;
  address: string;
  percentage: number;
}

/**
 * Token safety check, in plain language. Score starts at 100 and loses
 * points for live mint/freeze authority, concentrated holders, thin
 * liquidity and a very young pool. A check that could not be verified
 * (RPC down, Analyst-only endpoint on a Demo key) scores 0 and is
 * marked 'unknown' instead of failing the token.
 */
export interface TokenSafety {
  tokenAddress: string;
  score: number;
  verdict: 'healthy' | 'caution' | 'risk';
  checks: SafetyCheck[];
  top10Share: number | null;
  holderCount: number | null;
  topHolders: TopHolder[];
  /** Mint authority address, null = renounced, undefined = could not verify. */
  mintAuthority: string | null | undefined;
  /** Freeze authority address, null = renounced, undefined = could not verify. */
  freezeAuthority: string | null | undefined;
}

/**
 * Daily Brief: a data-grounded market recap, computed server-side from
 * the same pool lists the dashboard already fetches. Every sentence in
 * `lines` and every number in `shareText` comes from a real pool in the
 * input lists — nothing is invented or hallucinated.
 */
export interface DailyBrief {
  /** e.g. "4 December 2026" (UTC). */
  date: string;
  /** ISO timestamp the brief was generated. */
  generatedAt: string;
  headline: string;
  mood: 'bullish' | 'bearish' | 'mixed' | 'quiet';
  trackedCount: number;
  gainersCount: number;
  losersCount: number;
  totalVolume24h: number;
  topGainer: NormalizedPool | null;
  topLoser: NormalizedPool | null;
  volumeLeader: NormalizedPool | null;
  newestPool: NormalizedPool | null;
  /** New pools created in the last 24h. */
  newPoolsToday: number;
  /** Grounded recap sentences, in reading order. */
  lines: string[];
  /** X-ready copy of the brief, for sharing. */
  shareText: string;
}

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  stale?: boolean;
}

/** One watchlist entry: pool for navigation, mint for pricing. */
export interface WatchlistEntry {
  poolAddress: string;
  tokenAddress: string;
  symbol: string;
  name: string;
  image?: string;
}
