import { CacheEntry } from './types';

const BASE_URL = 'https://api.coingecko.com/api/v3';
const CACHE_DURATION = 60000; // 60 seconds

// In-memory cache
const cache = new Map<string, CacheEntry<any>>();

function getApiKey(): string | null {
  const key = process.env.COINGECKO_API_KEY;
  return key || null;
}

function getApiKeyType(): 'demo' | 'pro' {
  const type = process.env.COINGECKO_API_KEY_TYPE?.toLowerCase();
  return type === 'pro' ? 'pro' : 'demo';
}

function getAuthHeaders(): Record<string, string> {
  const key = getApiKey();
  const type = getApiKeyType();

  if (!key) {
    return {};
  }

  const headerName = type === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key';
  return {
    [headerName]: key,
  };
}

export function getCacheKey(endpoint: string, params?: Record<string, any>): string {
  const queryString = params ? new URLSearchParams(params).toString() : '';
  return `${endpoint}${queryString ? '?' + queryString : ''}`;
}

function isCacheValid(entry: CacheEntry<any>): boolean {
  return Date.now() - entry.timestamp < CACHE_DURATION;
}

export async function fetchCoinGecko<T>(
  endpoint: string,
  params?: Record<string, any>,
  skipCache = false
): Promise<T> {
  const cacheKey = getCacheKey(endpoint, params);

  // Check cache first
  if (!skipCache && cache.has(cacheKey)) {
    const entry = cache.get(cacheKey)!;
    if (isCacheValid(entry)) {
      console.log(`[CoinGecko] Cache hit: ${cacheKey}`);
      return entry.data as T;
    }
  }

  // Build request
  const url = new URL(`${BASE_URL}${endpoint}`);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.append(key, String(value));
    });
  }

  const headers: Record<string, string> = {
    'Accept': 'application/json',
    ...getAuthHeaders(),
  };

  try {
    console.log(`[CoinGecko] Fetching: ${endpoint}`);
    const response = await fetch(url.toString(), {
      headers,
      next: { revalidate: 30 },
    });

    if (response.status === 401) {
      throw new Error(
        'API key missing or invalid. Set COINGECKO_API_KEY environment variable.'
      );
    }

    if (response.status === 429) {
      // Rate limited - return cached data if available
      if (cache.has(cacheKey)) {
        const entry = cache.get(cacheKey)!;
        entry.stale = true;
        console.warn(`[CoinGecko] Rate limited, returning stale cache for ${cacheKey}`);
        return entry.data as T;
      }
      throw new Error('Rate limited by CoinGecko API');
    }

    if (!response.ok) {
      throw new Error(`CoinGecko API error: ${response.status}`);
    }

    const data: T = await response.json();

    // Cache the result
    cache.set(cacheKey, {
      data,
      timestamp: Date.now(),
      stale: false,
    });

    return data;
  } catch (error) {
    // If cache exists (even if stale), return it
    if (cache.has(cacheKey)) {
      const entry = cache.get(cacheKey)!;
      entry.stale = true;
      console.error(`[CoinGecko] Error fetching ${endpoint}, returning stale cache:`, error);
      return entry.data as T;
    }
    throw error;
  }
}

export async function getTrendingPools(): Promise<any[]> {
  const response = await fetchCoinGecko('/onchain/networks/solana/trending_pools', {
    include: 'base_token,quote_token',
    page: 1,
  });
  return (response as any).data || [];
}

export async function getNewPools(): Promise<any[]> {
  const response = await fetchCoinGecko('/onchain/networks/solana/new_pools', {
    include: 'base_token',
    page: 1,
  });
  return (response as any).data || [];
}

export async function getTopGainers(): Promise<any[]> {
  const response = await fetchCoinGecko('/onchain/networks/solana/top_gainers', {
    include: 'base_token',
    page: 1,
  });
  return (response as any).data || [];
}

export async function getTopLosers(): Promise<any[]> {
  const response = await fetchCoinGecko('/onchain/networks/solana/top_losers', {
    include: 'base_token',
    page: 1,
  });
  return (response as any).data || [];
}

export async function searchPools(query: string): Promise<any[]> {
  const response = await fetchCoinGecko('/onchain/search/pools', {
    query,
    network: 'solana',
  });
  return (response as any).data || [];
}

export async function getTokenDetail(tokenAddress: string): Promise<any> {
  const response = await fetchCoinGecko(`/onchain/networks/solana/tokens/${tokenAddress}`);
  return response;
}

export async function getPoolDetail(poolAddress: string): Promise<any> {
  const response = await fetchCoinGecko(`/onchain/networks/solana/pools/${poolAddress}`, {
    include: 'base_token,quote_token,dex',
  });
  return response;
}

export async function getPoolOhlcv(
  poolAddress: string,
  timeframe: 'day' | 'week'
): Promise<any[]> {
  const response = await fetchCoinGecko(
    `/onchain/networks/solana/pools/${poolAddress}/ohlcv/${timeframe}`,
    {
      aggregate: 1,
      limit: 100,
    }
  );
  return (response as any).data || [];
}

export async function getTokenPrices(addresses: string[]): Promise<Record<string, any>> {
  const response = await fetchCoinGecko('/onchain/networks/solana/token_price/' + addresses.join(','));
  return response as Record<string, any>;
}

export async function getTrendingCoins(): Promise<any[]> {
  const response = await fetchCoinGecko('/search/trending');
  return (response as any).coins || [];
}

export async function getCategories(): Promise<any[]> {
  const response = await fetchCoinGecko('/coins/categories', {
    order: 'market_cap_change_24h_desc',
  });
  return Array.isArray(response) ? response : [];
}

export function clearCache(): void {
  cache.clear();
  console.log('[CoinGecko] Cache cleared');
}

export function getKeyStatus(): { present: boolean; type: string } {
  const key = getApiKey();
  return {
    present: !!key,
    type: getApiKeyType(),
  };
}
