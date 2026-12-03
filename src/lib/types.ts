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
