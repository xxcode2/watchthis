import type {
  CacheEntry,
  Category,
  NormalizedPool,
  OhlcvCandle,
  TokenPrice,
  TokenRef,
} from './types';

// Demo keys only work on api.coingecko.com, Pro keys only on
// pro-api.coingecko.com. Sending a Pro key to the Demo domain returns
// HTTP 400 error_code 10010 ("change your root URL to pro-api..."),
// which is exactly what the live Vercel site hit.
const DEMO_BASE_URL = 'https://api.coingecko.com/api/v3';
const PRO_BASE_URL = 'https://pro-api.coingecko.com/api/v3';
const CACHE_DURATION = 60000; // 60 seconds
const MAX_CACHE_ENTRIES = 200;

function baseUrlFor(type: 'demo' | 'pro'): string {
  return type === 'pro' ? PRO_BASE_URL : DEMO_BASE_URL;
}

// In-memory cache (per server instance). Entries are pruned on write.
const cache = new Map<string, CacheEntry<unknown>>();

function getApiKey(): string | null {
  const key = process.env.COINGECKO_API_KEY;
  return key || null;
}

function getApiKeyType(): 'demo' | 'pro' {
  const type = process.env.COINGECKO_API_KEY_TYPE?.toLowerCase();
  return type === 'pro' ? 'pro' : 'demo';
}

function getAuthHeaders(type: 'demo' | 'pro' = getApiKeyType()): Record<string, string> {
  const key = getApiKey();
  if (!key) return {};
  const headerName = type === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key';
  return { [headerName]: key };
}

export function getKeyStatus(): { present: boolean; type: string } {
  return { present: !!getApiKey(), type: getApiKeyType() };
}

export function clearCache(): void {
  cache.clear();
}

/** Solana base58 addresses are 32-44 chars, no 0/O/I/l. */
export function isValidSolanaAddress(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}

// ---------------------------------------------------------------------------
// Raw JSON:API helpers (all `unknown`, no `any` anywhere in this file)
// ---------------------------------------------------------------------------

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toNum(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function toNumOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function nestedNum(obj: unknown, key: string): number {
  if (!isRecord(obj)) return 0;
  return toNum(obj[key]);
}

function nestedNumOrNull(obj: unknown, key: string): number | null {
  if (!isRecord(obj)) return null;
  return toNumOrNull(obj[key]);
}

/** Build id -> TokenRef from the `included` array of a pool response. */
function buildTokenMap(included: unknown): Map<string, TokenRef> {
  const map = new Map<string, TokenRef>();
  if (!Array.isArray(included)) return map;
  for (const item of included) {
    if (!isRecord(item) || item.type !== 'token') continue;
    const attrs = isRecord(item.attributes) ? item.attributes : {};
    const address = toStr(attrs.address);
    if (!address) continue;
    map.set(toStr(item.id, address), {
      id: toStr(item.id, address),
      symbol: toStr(attrs.symbol, 'UNKNOWN').toUpperCase(),
      name: toStr(attrs.name, 'Unknown Token'),
      image: toStr(attrs.image_url) || undefined,
      address,
    });
  }
  return map;
}

function tokenFromRelationship(
  relId: unknown,
  map: Map<string, TokenRef>,
  fallbackSymbol: string,
  fallbackName: string,
): TokenRef | undefined {
  const id = toStr(relId);
  if (!id) return undefined;
  const found = map.get(id);
  if (found) return found;
  // Relationship id is `solana_<mint>`; the mint is the part after `solana_`.
  const mint = id.includes('_') ? id.slice(id.indexOf('_') + 1) : id;
  if (!isValidSolanaAddress(mint)) return undefined;
  return {
    id,
    symbol: fallbackSymbol || 'UNKNOWN',
    name: fallbackName || fallbackSymbol || 'Unknown Token',
    address: mint,
  };
}

function normalizePool(raw: unknown, tokenMap: Map<string, TokenRef>): NormalizedPool | null {
  if (!isRecord(raw)) return null;
  const attrs = isRecord(raw.attributes) ? raw.attributes : {};
  const rels = isRecord(raw.relationships) ? raw.relationships : {};
  const address = toStr(attrs.address);
  if (!address) return null;

  const pairName = toStr(attrs.name);
  const pairSymbol = pairName.split('/')[0]?.trim() ?? '';
  const baseRel = (rels.base_token as JsonRecord | undefined)?.data as JsonRecord | undefined;
  const quoteRel = (rels.quote_token as JsonRecord | undefined)?.data as JsonRecord | undefined;
  const dexRel = (rels.dex as JsonRecord | undefined)?.data as JsonRecord | undefined;

  const baseToken = tokenFromRelationship(baseRel?.id, tokenMap, pairSymbol, pairName);
  // A pool without a resolvable base token cannot be rendered safely.
  // Fall back to the pair name so the table never crashes on undefined.
  const safeBase: TokenRef = baseToken ?? {
    id: `solana_${address}`,
    symbol: pairSymbol || 'UNKNOWN',
    name: pairName || 'Unknown Token',
    address,
  };
  const quoteToken = tokenFromRelationship(quoteRel?.id, tokenMap, '', '');

  const tx24 = isRecord(attrs.transactions)
    ? (attrs.transactions.h24 as JsonRecord | undefined)
    : undefined;

  return {
    id: toStr(raw.id, address),
    address,
    name: pairName,
    base_token: safeBase,
    quote_token: quoteToken,
    dex: toStr(dexRel?.id) || undefined,
    price_usd: toNum(attrs.base_token_price_usd),
    price_change_percentage_24h: nestedNumOrNull(attrs.price_change_percentage, 'h24'),
    volume_usd_24h: nestedNum(attrs.volume_usd, 'h24'),
    liquidity_usd: toNum(attrs.reserve_in_usd),
    fdv_usd: toNum(attrs.fdv_usd),
    market_cap_usd: toNumOrNull(attrs.market_cap_usd) ?? undefined,
    created_at: toStr(attrs.pool_created_at) || undefined,
    tx_buys_24h: tx24 ? toNum(tx24.buys) : undefined,
    tx_sells_24h: tx24 ? toNum(tx24.sells) : undefined,
  };
}

/** Normalize a list response `{ data: [...], included: [...] }`. */
function normalizePoolList(response: unknown): NormalizedPool[] {
  if (!isRecord(response) || !Array.isArray(response.data)) return [];
  const tokenMap = buildTokenMap(response.included);
  const pools: NormalizedPool[] = [];
  for (const raw of response.data) {
    const pool = normalizePool(raw, tokenMap);
    if (pool) pools.push(pool);
  }
  return pools;
}

/** Normalize a single-pool response `{ data: {...}, included: [...] }`. */
function normalizeSinglePool(response: unknown): NormalizedPool | null {
  if (!isRecord(response)) return null;
  const tokenMap = buildTokenMap(response.included);
  return normalizePool(response.data, tokenMap);
}

// ---------------------------------------------------------------------------
// Fetch with cache
// ---------------------------------------------------------------------------

function pruneCache(): void {
  if (cache.size <= MAX_CACHE_ENTRIES) return;
  const now = Date.now();
  for (const [key, entry] of cache) {
    if (now - entry.timestamp >= CACHE_DURATION) cache.delete(key);
  }
  // Still too big: drop the oldest entries.
  if (cache.size > MAX_CACHE_ENTRIES) {
    const keys = [...cache.keys()].slice(0, cache.size - MAX_CACHE_ENTRIES);
    for (const key of keys) cache.delete(key);
  }
}

export async function fetchCoinGecko<T>(
  endpoint: string,
  params?: Record<string, string | number>,
): Promise<T> {
  const queryString = params ? new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)]),
  ).toString() : '';
  const cacheKey = `${endpoint}${queryString ? `?${queryString}` : ''}`;

  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.data as T;
  }

  const buildUrl = (baseUrl: string): URL => {
    const url = new URL(`${baseUrl}${endpoint}`);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        url.searchParams.append(key, String(value));
      }
    }
    return url;
  };

  const request = (type: 'demo' | 'pro'): Promise<Response> =>
    fetch(buildUrl(baseUrlFor(type)).toString(), {
      headers: { Accept: 'application/json', ...getAuthHeaders(type) },
      signal: AbortSignal.timeout(12000),
    });

  // CoinGecko returns errors as JSON: { status: { error_code, error_message } }.
  // Surface the real message instead of just the status code, so a
  // misconfigured key is diagnosable from the UI instead of "error: 400".
  const parseError = (bodyText: string, status: number): { message: string; code?: number } => {
    try {
      const parsed: unknown = JSON.parse(bodyText);
      if (isRecord(parsed)) {
        const statusObj = isRecord(parsed.status) ? parsed.status : parsed;
        const msg = toStr(statusObj.error_message);
        const code = typeof statusObj.error_code === 'number' ? statusObj.error_code : undefined;
        if (msg) return { message: `CoinGecko API error: ${status} — ${msg}`, code };
      }
    } catch {
      // Not JSON; fall through to the generic message.
    }
    return { message: `CoinGecko API error: ${status}` };
  };

  const isDomainMismatch = (code: number | undefined, message: string): boolean =>
    code === 10010 || /pro-api\.coingecko\.com/i.test(message);

  try {
    const primaryType = getApiKeyType();
    let response = await request(primaryType);

    if (!response.ok && response.status !== 429) {
      const bodyText = await response.text();
      const { message, code } = parseError(bodyText, response.status);
      // Pro key on the Demo domain (or vice versa): retry once on the
      // other domain with the matching header. Covers a wrong
      // COINGECKO_API_KEY_TYPE in Vercel either way.
      if (isDomainMismatch(code, message)) {
        const fallbackType = primaryType === 'pro' ? 'demo' : 'pro';
        const retry = await request(fallbackType);
        if (retry.ok) {
          response = retry;
        } else {
          const retryText = await retry.text();
          throw new Error(parseError(retryText, retry.status).message);
        }
      } else if (response.status === 404) {
        throw new Error('Not found on CoinGecko (404).');
      } else {
        throw new Error(message);
      }
    }

    if (response.status === 429) {
      if (cached) {
        cached.stale = true;
        return cached.data as T;
      }
      throw new Error('Rate limited by CoinGecko API. Please wait a minute and retry.');
    }

    const data = (await response.json()) as T;
    pruneCache();
    cache.set(cacheKey, { data: data as unknown, timestamp: Date.now(), stale: false });
    return data;
  } catch (error) {
    // Network / timeout: serve stale cache rather than failing the page.
    if (cached) {
      cached.stale = true;
      return cached.data as T;
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Public API: all returns are normalized, never raw JSON:API
// ---------------------------------------------------------------------------

export async function getTrendingPools(): Promise<NormalizedPool[]> {
  const response = await fetchCoinGecko<unknown>('/onchain/networks/solana/trending_pools', {
    include: 'base_token,quote_token',
    page: 1,
  });
  return normalizePoolList(response);
}

export async function getNewPools(): Promise<NormalizedPool[]> {
  const response = await fetchCoinGecko<unknown>('/onchain/networks/solana/new_pools', {
    include: 'base_token',
    page: 1,
  });
  return normalizePoolList(response);
}

export async function getTopGainers(): Promise<NormalizedPool[]> {
  // There is NO /onchain/networks/{network}/top_gainers endpoint in
  // CoinGecko's API — it 404s (the original repo author invented the
  // path). CoinGecko's own endpoint showcase lists trending_pools as
  // "Top gainers by price change", so derive gainers from it, sorted
  // by 24h change. Same cache key as getTrendingPools, so this costs
  // no extra API call.
  const trending = await getTrendingPools();
  return [...trending]
    .sort(
      (a, b) =>
        (b.price_change_percentage_24h ?? Number.NEGATIVE_INFINITY) -
        (a.price_change_percentage_24h ?? Number.NEGATIVE_INFINITY),
    )
    .slice(0, 20);
}

export async function getTopLosers(): Promise<NormalizedPool[]> {
  // Same story for /top_losers: it does not exist. Use the documented
  // top-pools-by-network endpoint (2 pages = 40 most active pools)
  // and take the biggest 24h drops from those.
  const pages = await Promise.all(
    [1, 2].map((page) =>
      fetchCoinGecko<unknown>('/onchain/networks/solana/pools', {
        include: 'base_token',
        page,
      }),
    ),
  );
  const pools = pages.flatMap((response) => normalizePoolList(response));
  return pools
    .filter((pool) => pool.price_change_percentage_24h !== null)
    .sort(
      (a, b) =>
        (a.price_change_percentage_24h ?? 0) - (b.price_change_percentage_24h ?? 0),
    )
    .slice(0, 20);
}

export async function searchPools(query: string): Promise<NormalizedPool[]> {
  const response = await fetchCoinGecko<unknown>('/onchain/search/pools', {
    query,
    network: 'solana',
  });
  return normalizePoolList(response);
}

export async function getPoolDetail(poolAddress: string): Promise<NormalizedPool> {
  const response = await fetchCoinGecko<unknown>(
    `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}`,
    { include: 'base_token,quote_token,dex' },
  );
  const pool = normalizeSinglePool(response);
  if (!pool) throw new Error('Pool not found on CoinGecko (404).');
  return pool;
}

async function getTopPoolsByToken(tokenAddress: string): Promise<NormalizedPool[]> {
  const response = await fetchCoinGecko<unknown>(
    `/onchain/networks/solana/tokens/${encodeURIComponent(tokenAddress)}/pools`,
    { include: 'base_token,quote_token', page: 1 },
  );
  return normalizePoolList(response);
}

/**
 * Resolve an address to a pool, for /token/[address].
 * The UI links with pool addresses, so try the pool first.
 * If it is actually a token mint, fall back to the token's top pool,
 * and finally to a synthetic pool built from the token itself.
 */
export async function getPoolForAddress(address: string): Promise<NormalizedPool> {
  try {
    return await getPoolDetail(address);
  } catch {
    // Not a pool: try it as a token mint.
  }
  const tokenResponse = await fetchCoinGecko<unknown>(
    `/onchain/networks/solana/tokens/${encodeURIComponent(address)}`,
    { include: 'top_pools' },
  );
  if (!isRecord(tokenResponse) || !isRecord(tokenResponse.data)) {
    throw new Error('Token not found on CoinGecko (404).');
  }
  const tokenAttrs = isRecord(tokenResponse.data.attributes)
    ? tokenResponse.data.attributes
    : {};
  const pools = await getTopPoolsByToken(address).catch(() => [] as NormalizedPool[]);
  if (pools.length > 0) return pools[0];

  // No pool at all: build a displayable pool from the token itself.
  const token: TokenRef = {
    id: toStr(tokenResponse.data.id, address),
    symbol: toStr(tokenAttrs.symbol, 'UNKNOWN').toUpperCase(),
    name: toStr(tokenAttrs.name, 'Unknown Token'),
    image: toStr(tokenAttrs.image_url) || undefined,
    address: toStr(tokenAttrs.address, address),
  };
  return {
    id: token.id,
    address,
    name: token.name,
    base_token: token,
    price_usd: toNum(tokenAttrs.price_usd),
    price_change_percentage_24h: nestedNumOrNull(tokenAttrs.price_change_percentage, 'h24'),
    volume_usd_24h: nestedNum(tokenAttrs.volume_usd, 'h24'),
    liquidity_usd: 0,
    fdv_usd: toNum(tokenAttrs.fdv_usd),
    market_cap_usd: toNumOrNull(tokenAttrs.market_cap_usd) ?? undefined,
  };
}

export async function getPoolOhlcv(
  poolAddress: string,
  timeframe: 'day' | 'week',
): Promise<OhlcvCandle[]> {
  // CoinGecko OHLCV timeframes are day/hour/minute/second, not "week".
  // 24H = hour candles, aggregate 1, limit 24. 7D = hour candles, aggregate 4, limit 42.
  const apiTimeframe = 'hour';
  const aggregate = timeframe === 'week' ? 4 : 1;
  const limit = timeframe === 'week' ? 42 : 24;
  const response = await fetchCoinGecko<unknown>(
    `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/${apiTimeframe}`,
    { aggregate, limit, currency: 'usd' },
  );
  if (!isRecord(response) || !isRecord(response.data)) return [];
  const attrs = isRecord(response.data.attributes) ? response.data.attributes : {};
  const list = attrs.ohlcv_list;
  if (!Array.isArray(list)) return [];
  const candles: OhlcvCandle[] = [];
  for (const row of list) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const [time, open, high, low, close, volume] = row.map((v) => toNum(v));
    if (!Number.isFinite(open) || !Number.isFinite(close)) continue;
    candles.push({ time, open, high, low, close, volume });
  }
  // CoinGecko returns newest first; charts need oldest first.
  candles.sort((a, b) => a.time - b.time);
  return candles;
}

/**
 * Batch token prices. Correct endpoint is
 * /onchain/simple/networks/solana/token_price/{addresses}
 * (the old code used /onchain/networks/... which does not exist).
 * Response: data.attributes.token_prices is a map address -> price string.
 */
export async function getTokenPrices(addresses: string[]): Promise<TokenPrice[]> {
  const clean = [...new Set(addresses.filter((a) => isValidSolanaAddress(a)))].slice(0, 30);
  if (clean.length === 0) return [];
  const response = await fetchCoinGecko<unknown>(
    `/onchain/simple/networks/solana/token_price/${clean.join(',')}`,
    {
      include_market_cap: 'true',
      include_24hr_vol: 'true',
      include_24hr_price_change: 'true',
      include_total_reserve_in_usd: 'true',
    },
  );
  if (!isRecord(response) || !isRecord(response.data)) return [];
  const attrs = isRecord(response.data.attributes) ? response.data.attributes : {};
  const prices = isRecord(attrs.token_prices) ? attrs.token_prices : {};
  const marketCaps = isRecord(attrs.market_cap_usd) ? attrs.market_cap_usd : {};
  const volumes = isRecord(attrs.h24_volume_usd) ? attrs.h24_volume_usd : {};
  const changes = isRecord(attrs.h24_price_change_percentage)
    ? attrs.h24_price_change_percentage
    : {};
  const reserves = isRecord(attrs.total_reserve_in_usd) ? attrs.total_reserve_in_usd : {};
  return clean
    .filter((addr) => prices[addr] !== undefined)
    .map((addr) => ({
      address: addr,
      price_usd: toNum(prices[addr]),
      price_change_percentage_24h: toNumOrNull(changes[addr]),
      volume_usd_24h: toNum(volumes[addr]),
      market_cap_usd: toNumOrNull(marketCaps[addr]),
      liquidity_usd: toNum(reserves[addr]),
    }));
}

export async function getTrendingCoins(): Promise<unknown[]> {
  const response = await fetchCoinGecko<unknown>('/search/trending');
  if (!isRecord(response) || !Array.isArray(response.coins)) return [];
  return response.coins;
}

export async function getCategories(): Promise<Category[]> {
  const response = await fetchCoinGecko<unknown>('/coins/categories', {
    order: 'market_cap_change_24h_desc',
  });
  if (!Array.isArray(response)) return [];
  return response
    .filter((item): item is JsonRecord => isRecord(item))
    .map((item) => ({
      id: toStr(item.id),
      name: toStr(item.name),
      market_cap_change_24h: toNumOrNull(item.market_cap_change_24h) ?? undefined,
      market_cap: toNumOrNull(item.market_cap) ?? undefined,
    }))
    .filter((c) => c.id.length > 0);
}
