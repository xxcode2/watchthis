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
  /** Token decimals from CoinGecko (null when CoinGecko omits them). */
  decimals?: number | null;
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
  /**
   * Per-window activity straight from the megafilter response
   * (transactions + volume_usd + price_change_percentage). Every value
   * is nullable — a window may be missing or report null buyers /
   * sellers. Used by the trading-screener momentum segment; the
   * 24h fields above stay the canonical source for the rest of the UI.
   */
  frames?: Record<PoolFrameKey, PoolFrame>;
}

/** Time windows carried by every pool response. */
export type PoolFrameKey = 'm5' | 'm15' | 'm30' | 'h1' | 'h6' | 'h24';

/** One window of pool activity: trades, unique traders, volume, price move. */
export interface PoolFrame {
  buys: number | null;
  sells: number | null;
  buyers: number | null;
  sellers: number | null;
  volumeUsd: number | null;
  priceChangePct: number | null;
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

/** One launchpad in the survival study. Percentages are 0-100, or null when the sample was too small. */
export interface LaunchpadStats {
  dex: string;
  label: string;
  /** Pools sampled in the 7-day cohort for this launchpad. */
  sample7d: number;
  /** Pools sampled in the 30-day cohort for this launchpad. */
  sample30d: number;
  /** % of the 7-day cohort still liquid (reserve >= $1,000). */
  survived7d: number | null;
  /** % of the 30-day cohort still liquid (reserve >= $1,000). */
  survived30d: number | null;
  /** Median FDV of the 7-day survivors (USD), or null. */
  medianFdv7d: number | null;
  /** % of the 7-day cohort with any 24h volume. */
  traded7d: number | null;
}

export interface SurvivalStudy {
  generatedAt: string;
  /** How many pools were sampled in each cohort (all launchpads). */
  sample7d: number;
  sample30d: number;
  launchpads: LaunchpadStats[];
}

/** "Why did it move?" — every line is computed from the pool + its 7d candles. */
export interface MoverInsight {
  tokenAddress: string;
  symbol: string;
  change24h: number | null;
  change7d: number | null;
  /** Last-24h volume vs the average daily volume of the prior 6 days. */
  volRatio: number | null;
  /** Share of 24h trades that were buys (0-100), or null. */
  buyShare: number | null;
  /** Where the current price sits between the 7d low and high (0-100). */
  positionInRange: number | null;
  verdict: 'momentum' | 'thin-rally' | 'heavy-selling' | 'cooling' | 'flat';
  lines: string[];
}

export interface TopTrader {
  address: string;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number | null;
  tokenBalance: number | null;
  totalBuyUsd: number;
  totalSellUsd: number;
  buyCount: number;
  sellCount: number;
  explorerUrl: string;
}

/** One point of the holders-over-time series (Unix seconds). */
export interface HolderPoint {
  time: number;
  holders: number;
}

/** `days` values for the CoinGecko holders chart: 7 = all points, 30 = daily, max = weekly. */
export type HoldersChartDays = '7' | '30' | 'max';

/**
 * Holders chart for one token: holder count over time from CoinGecko
 * (Beta, Analyst+). The endpoint has no top-10-share history, so the
 * current top-10 share is included as a static snapshot from the free
 * Token Info endpoint instead.
 */
export interface HoldersChart {
  tokenAddress: string;
  days: HoldersChartDays;
  points: HolderPoint[];
  /** Current holder count from Token Info (context, not part of the series). */
  currentHolders: number | null;
  /** Current top-10 share of supply (%) from Token Info, or null. */
  top10Share: number | null;
}

/** Smart money: the wallets that made the most on this token. */
export interface SmartMoney {
  tokenAddress: string;
  traders: TopTrader[];
  /** Combined realized PnL of the listed traders (USD). */
  totalRealizedPnl: number;
  /** How many of the listed traders still hold the token. */
  stillHolding: number;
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
  /**
   * Top-10 share excluding liquidity pools (recipe rule: drop rows
   * whose label contains "LP" + the pool's own row, sum the first 10
   * remaining). Informational only — the token-page score still uses
   * `top10Share` above; the screener uses this one.
   */
  top10ShareExLp: number | null;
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
