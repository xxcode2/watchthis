// Strict TypeScript interfaces for CoinGecko API responses

export interface Token {
  id: string;
  symbol: string;
  name: string;
  image?: string;
  current_price?: number;
  price_change_percentage_24h?: number;
  total_volume?: number;
  market_cap?: number;
  market_cap_rank?: number;
}

export interface TrendingPool {
  id: string;
  address: string;
  base_token: {
    id: string;
    symbol: string;
    name: string;
    image?: string;
    address: string;
  };
  quote_token?: {
    id: string;
    symbol: string;
    name: string;
    address: string;
  };
  price_usd: number;
  price_change_percentage_24h: number;
  volume_usd_24h: number;
  liquidity_usd: number;
  fdv_usd: number;
  created_at?: string;
  transactions?: {
    buys_24h: number;
    sells_24h: number;
  };
}

export interface NewPool extends TrendingPool {
  age_minutes?: number;
}

export interface PoolDetail {
  id: string;
  address: string;
  base_token: Token & { address: string };
  quote_token?: Token & { address: string };
  dex?: {
    id: string;
    name: string;
    icon?: string;
  };
  price_usd: number;
  price_change_percentage_24h: number;
  volume_usd_24h: number;
  liquidity_usd: number;
  fdv_usd: number;
  market_cap_usd?: number;
  transactions_24h?: {
    buys: number;
    sells: number;
  };
  created_at?: string;
}

export interface OhlcvCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface ChartData {
  candles: OhlcvCandle[];
  timeframe: 'day' | 'week';
}

export interface SearchResult {
  id: string;
  name: string;
  symbol: string;
  address?: string;
  image?: string;
  type?: 'pool' | 'token';
}

export interface CoinGeckoError {
  status?: number;
  message: string;
  stale?: boolean;
}

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  stale?: boolean;
}

export interface Category {
  id: string;
  name: string;
  market_cap_change_24h?: number;
  market_cap?: number;
}
