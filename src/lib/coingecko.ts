import type {
  CacheEntry,
  Category,
  HolderPoint,
  HoldersChart,
  HoldersChartDays,
  LaunchpadStats,
  Narratives,
  NormalizedPool,
  OhlcvCandle,
  PoolFrame,
  PoolFrameKey,
  SectorRotation,
  SurvivalStudy,
  TokenPrice,
  TokenRef,
  TopTrader,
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

function toStrOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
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
      decimals: toNumOrNull(attrs.decimals),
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
    frames: parsePoolFrames(attrs),
  };
}

/** Time windows present in every pool response (m5 … h24). */
const FRAME_KEYS = ['m5', 'm15', 'm30', 'h1', 'h6', 'h24'] as const;

/**
 * Per-window activity from one pool's attributes. Every value is
 * nullable: a window can be absent, and `buyers` / `sellers` are null
 * on some networks. Values arrive as strings ("12.5") or numbers.
 */
function parsePoolFrames(attrs: JsonRecord): Record<PoolFrameKey, PoolFrame> {
  const tx = isRecord(attrs.transactions) ? attrs.transactions : {};
  const vol = isRecord(attrs.volume_usd) ? attrs.volume_usd : {};
  const chg = isRecord(attrs.price_change_percentage) ? attrs.price_change_percentage : {};
  const frames = {} as Record<PoolFrameKey, PoolFrame>;
  for (const key of FRAME_KEYS) {
    const t = isRecord(tx[key]) ? tx[key] : {};
    frames[key] = {
      buys: toNumOrNull(t.buys),
      sells: toNumOrNull(t.sells),
      buyers: toNumOrNull(t.buyers),
      sellers: toNumOrNull(t.sellers),
      volumeUsd: toNumOrNull(vol[key]),
      priceChangePct: toNumOrNull(chg[key]),
    };
  }
  return frames;
}

/** Normalize a list response `{ data: [...], included: [...] }`. */
export function normalizePoolList(response: unknown): NormalizedPool[] {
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

// ---------------------------------------------------------------------------
// Narrative rotation: which Solana-relevant sectors are gaining share?
// ---------------------------------------------------------------------------

/** Curated Solana-relevant sectors. IDs verified against live /coins/categories. */
const NARRATIVE_SECTORS: { id: string; name: string }[] = [
  { id: 'artificial-intelligence', name: 'AI' },
  { id: 'ai-agents', name: 'AI Agents' },
  { id: 'depin', name: 'DePIN' },
  { id: 'decentralized-finance-defi', name: 'DeFi' },
  { id: 'real-world-assets-rwa', name: 'RWA' },
  { id: 'solana-meme-coins', name: 'Solana Meme' },
  { id: 'gaming', name: 'Gaming' },
  { id: 'payment-solutions', name: 'Payments' },
];

const NARRATIVES_TTL_MS = 5 * 60 * 1000; // Sector rotation moves slowly: refresh every 5 min.
let narrativesCache: { data: Narratives; at: number } | null = null;

interface CoinMarketRow {
  symbol: string;
  marketCap: number;
  change24h: number | null;
}

function parseMarketRows(response: unknown): CoinMarketRow[] {
  if (!Array.isArray(response)) return [];
  const rows: CoinMarketRow[] = [];
  for (const item of response) {
    if (!isRecord(item)) continue;
    const marketCap = toNum(item.market_cap);
    if (!Number.isFinite(marketCap) || marketCap <= 0) continue;
    rows.push({
      symbol: toStr(item.symbol).toUpperCase(),
      marketCap,
      change24h: toNumOrNull(item.price_change_percentage_24h),
    });
  }
  return rows;
}

/**
 * Narrative rotation tracker. /coins/categories' own 24h change field is
 * unusable (nearly every category reports ~0.00%), so each sector's 24h
 * move is computed honestly from its top 10 coins via /coins/markets:
 * market-cap-weighted average 24h change. Per-sector failures are
 * skipped instead of failing the whole tracker.
 */
export async function getNarratives(): Promise<Narratives> {
  if (narrativesCache && Date.now() - narrativesCache.at < NARRATIVES_TTL_MS) {
    return narrativesCache.data;
  }

  const categories = await getCategories();
  const marketCapById = new Map<string, number>();
  for (const c of categories) {
    if (c.market_cap && Number.isFinite(c.market_cap)) marketCapById.set(c.id, c.market_cap);
  }

  const results = await Promise.allSettled(
    NARRATIVE_SECTORS.map(async (sector) => {
      const rows = parseMarketRows(
        await fetchCoinGecko<unknown>('/coins/markets', {
          vs_currency: 'usd',
          category: sector.id,
          order: 'market_cap_desc',
          per_page: 10,
          price_change_percentage: '24h',
        }),
      );
      return { sector, rows };
    }),
  );

  const sectors: SectorRotation[] = [];
  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    const { sector, rows } = result.value;
    const marketCap = marketCapById.get(sector.id) ?? rows.reduce((s, r) => s + r.marketCap, 0);
    let weightedSum = 0;
    let weightTotal = 0;
    for (const row of rows) {
      if (row.change24h === null || !Number.isFinite(row.change24h)) continue;
      weightedSum += row.marketCap * row.change24h;
      weightTotal += row.marketCap;
    }
    sectors.push({
      id: sector.id,
      name: sector.name,
      marketCap,
      sharePct: 0, // filled below once the total is known
      change24h: weightTotal > 0 ? weightedSum / weightTotal : null,
      topCoin:
        rows[0] !== undefined
          ? { symbol: rows[0].symbol, change24h: rows[0].change24h }
          : null,
    });
  }

  if (sectors.length === 0) {
    throw new Error('No sector data available from CoinGecko.');
  }

  const totalMarketCap = sectors.reduce((sum, s) => sum + s.marketCap, 0);
  for (const s of sectors) {
    s.sharePct = totalMarketCap > 0 ? (s.marketCap / totalMarketCap) * 100 : 0;
  }
  sectors.sort((a, b) => (b.change24h ?? Number.NEGATIVE_INFINITY) - (a.change24h ?? Number.NEGATIVE_INFINITY));

  const data: Narratives = { generatedAt: new Date().toISOString(), sectors, totalMarketCap };
  narrativesCache = { data, at: Date.now() };
  return data;
}

// ---------------------------------------------------------------------------
// Token holder data (safety check)
// ---------------------------------------------------------------------------

export interface TokenHolderInfo {
  /** Total holder count, from the free Token Info endpoint. */
  holderCount: number | null;
  /** Top-10 share of supply (%), from Token Info distribution. */
  top10Share: number | null;
}

/**
 * Token Info is free on every plan and carries holder count plus the
 * top-10 / 11-30 / 31-50 / rest distribution — the primary source for
 * the concentration check, so safety works even on a Demo key.
 */
export async function getTokenHolderInfo(tokenAddress: string): Promise<TokenHolderInfo> {
  const response = await fetchCoinGecko<unknown>(
    `/onchain/networks/solana/tokens/${tokenAddress}/info`,
  );
  if (!isRecord(response) || !isRecord(response.data) || !isRecord(response.data.attributes)) {
    return { holderCount: null, top10Share: null };
  }
  const attrs = response.data.attributes;
  const holders = isRecord(attrs.holders) ? attrs.holders : {};
  const distribution = isRecord(holders.distribution_percentage)
    ? holders.distribution_percentage
    : {};
  return {
    holderCount: toNumOrNull(holders.count),
    top10Share: toNumOrNull(distribution.top_10),
  };
}

export interface TokenInfo {
  tokenAddress: string;
  /** GeckoTerminal trust score 0-100, or null when CoinGecko omits it. */
  gtScore: number | null;
  gtVerified: boolean | null;
  /** "yes" / "no" / null (null = CoinGecko did not report it). */
  mintAuthority: string | null;
  freezeAuthority: string | null;
  /** "yes" / "no" / "unknown" / null. */
  isHoneypot: string | null;
  developerHoldingPercentage: number | null;
  developerAddress: string | null;
  holderCount: number | null;
  /**
   * Holder distribution bands. Solana reports top_10 / 11_20 / 21_40 /
   * rest; other chains report 11_30 / 31_50 instead, so the 11_20 and
   * 21_40 bands stay null there.
   */
  distribution: {
    top10: number | null;
    band11_20: number | null;
    band21_40: number | null;
    rest: number | null;
  };
}

/**
 * Full Token Info for one token — the security fields the trading
 * screener needs (GT score, authorities, honeypot, developer holding)
 * plus the holder distribution. Same endpoint as
 * getTokenHolderInfo (free on every plan, cached 60s by
 * fetchCoinGecko), parsed wider. Missing fields come back null, never
 * thrown — callers treat null as "unknown".
 *
 * Field shapes verified against the official docs example response
 * (docs.coingecko.com/reference/token-info-contract-address): gt_score
 * is a number, developer_holding_percentage a numeric string,
 * mint/freeze_authority "yes"/"no"/null, is_honeypot
 * "yes"/"no"/"unknown". Live values still need a real key — the
 * endpoint 401s without one.
 */
export async function getTokenInfo(tokenAddress: string): Promise<TokenInfo> {
  const response = await fetchCoinGecko<unknown>(
    `/onchain/networks/solana/tokens/${encodeURIComponent(tokenAddress)}/info`,
  );
  const empty: TokenInfo = {
    tokenAddress,
    gtScore: null,
    gtVerified: null,
    mintAuthority: null,
    freezeAuthority: null,
    isHoneypot: null,
    developerHoldingPercentage: null,
    developerAddress: null,
    holderCount: null,
    distribution: { top10: null, band11_20: null, band21_40: null, rest: null },
  };
  if (!isRecord(response) || !isRecord(response.data) || !isRecord(response.data.attributes)) {
    return empty;
  }
  const attrs = response.data.attributes;
  const holders = isRecord(attrs.holders) ? attrs.holders : {};
  const distribution = isRecord(holders.distribution_percentage)
    ? holders.distribution_percentage
    : {};
  return {
    tokenAddress,
    gtScore: toNumOrNull(attrs.gt_score),
    gtVerified: typeof attrs.gt_verified === 'boolean' ? attrs.gt_verified : null,
    mintAuthority: toStrOrNull(attrs.mint_authority),
    freezeAuthority: toStrOrNull(attrs.freeze_authority),
    isHoneypot: toStrOrNull(attrs.is_honeypot),
    developerHoldingPercentage: toNumOrNull(attrs.developer_holding_percentage),
    developerAddress: toStrOrNull(attrs.developer_address),
    holderCount: toNumOrNull(holders.count),
    distribution: {
      top10: toNumOrNull(distribution.top_10),
      band11_20: toNumOrNull(distribution['11_20']),
      band21_40: toNumOrNull(distribution['21_40']),
      rest: toNumOrNull(distribution.rest),
    },
  };
}

export interface TopHolderRow {
  rank: number;
  address: string;
  percentage: number;
  /** CoinGecko label (e.g. "Raydium LP", "Wallet 1") — null when unlabeled. */
  label: string | null;
  /** Token amount held (raw units), or null when omitted. */
  amount: number | null;
}

/**
 * Top holders list. Analyst plan and above only — callers must treat
 * failure as "unknown", never as a failed token. Fetches 20 rows (the
 * screener recipe needs 20 to compute a top-10 excluding LPs); the
 * token page still shows the first 5 via safety.ts.
 */
export async function getTopHolders(tokenAddress: string): Promise<TopHolderRow[]> {
  const response = await fetchCoinGecko<unknown>(
    `/onchain/networks/solana/tokens/${tokenAddress}/top_holders`,
    { holders: 20 },
  );
  if (!isRecord(response) || !isRecord(response.data) || !isRecord(response.data.attributes)) {
    return [];
  }
  const holders = response.data.attributes.holders;
  if (!Array.isArray(holders)) return [];
  const rows: TopHolderRow[] = [];
  for (const item of holders) {
    if (!isRecord(item)) continue;
    const percentage = toNumOrNull(item.percentage);
    if (percentage === null) continue;
    rows.push({
      rank: toNum(item.rank),
      address: toStr(item.address),
      percentage,
      label: toStrOrNull(item.label),
      amount: toNumOrNull(item.amount),
    });
  }
  return rows.sort((a, b) => a.rank - b.rank).slice(0, 20);
}

// ---------------------------------------------------------------------------
// Token metadata (portfolio page)
// ---------------------------------------------------------------------------

export interface TokenMeta {
  address: string;
  name: string;
  symbol: string;
  image: string;
}

/**
 * Batch token metadata via the multi-token endpoint (up to 30 mints per
 * call). Returns only the tokens CoinGecko knows; unknown mints are
 * skipped, never fatal.
 */
export async function getTokenMeta(addresses: string[]): Promise<TokenMeta[]> {
  const clean = [...new Set(addresses)].filter((a) => isValidSolanaAddress(a)).slice(0, 30);
  if (clean.length === 0) return [];
  const response = await fetchCoinGecko<unknown>(
    `/onchain/networks/solana/tokens/multi/${clean.join(',')}`,
  );
  if (!isRecord(response) || !Array.isArray(response.data)) return [];
  const metas: TokenMeta[] = [];
  for (const item of response.data) {
    if (!isRecord(item) || !isRecord(item.attributes)) continue;
    const attrs = item.attributes;
    const address = toStr(attrs.address);
    if (!address) continue;
    metas.push({
      address,
      name: toStr(attrs.name) || toStr(attrs.symbol) || address.slice(0, 8),
      symbol: toStr(attrs.symbol).toUpperCase(),
      image: toStr(attrs.image_url),
    });
  }
  return metas;
}

// ---------------------------------------------------------------------------
// Launchpad survival study (megafilter, Analyst plan and above)
// ---------------------------------------------------------------------------

const SURVIVAL_DEXES: { id: string; label: string }[] = [
  { id: 'pump-fun', label: 'Pump.fun' },
  { id: 'raydium', label: 'Raydium' },
  { id: 'moonshot', label: 'Moonshot' },
  { id: 'orca', label: 'Orca' },
  { id: 'meteora', label: 'Meteora' },
];

/** A pool counts as "still alive" if it holds at least this much liquidity. */
const SURVIVAL_LIQUIDITY_USD = 1000;
/** Pages of megafilter results sampled per cohort (page size is ~20). */
const SURVIVAL_PAGES = 5;
/** Survival stats move slowly: refresh at most once an hour. */
const SURVIVAL_TTL_MS = 60 * 60 * 1000;
let survivalCache: { data: SurvivalStudy; at: number } | null = null;

function median(values: number[]): number | null {
  const sorted = values.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

async function fetchCohort(hourMin: number, hourMax: number): Promise<NormalizedPool[]> {
  const pages = await Promise.allSettled(
    Array.from({ length: SURVIVAL_PAGES }, (_, i) =>
      fetchCoinGecko<unknown>('/onchain/pools/megafilter', {
        networks: 'solana',
        dexes: SURVIVAL_DEXES.map((d) => d.id).join(','),
        pool_created_hour_min: hourMin,
        pool_created_hour_max: hourMax,
        sort: 'pool_created_at_desc',
        include: 'base_token,dex',
        page: i + 1,
      }),
    ),
  );
  const pools: NormalizedPool[] = [];
  for (const result of pages) {
    if (result.status !== 'fulfilled') continue;
    pools.push(...normalizePoolList(result.value));
  }
  return pools;
}

/**
 * Launchpad survival study. Two cohorts — pools created 7 days ago and
 * 30 days ago (each a 24h window) — sampled from the megafilter and
 * grouped by launchpad/DEX. A pool "survived" if it still holds at
 * least $1,000 of liquidity now. Everything is computed from real
 * pools; the sample size is reported so the numbers stay honest.
 * Throws if the megafilter is unavailable (it needs an Analyst+ key).
 */
export async function getSurvivalStudy(): Promise<SurvivalStudy> {
  if (survivalCache && Date.now() - survivalCache.at < SURVIVAL_TTL_MS) {
    return survivalCache.data;
  }

  const [cohort7d, cohort30d] = await Promise.all([
    fetchCohort(168, 192),
    fetchCohort(720, 744),
  ]);

  if (cohort7d.length === 0 && cohort30d.length === 0) {
    throw new Error('No pool data returned by the CoinGecko megafilter.');
  }

  const byDex = (pools: NormalizedPool[]): Map<string, NormalizedPool[]> => {
    const map = new Map<string, NormalizedPool[]>();
    for (const pool of pools) {
      const dex = SURVIVAL_DEXES.find(
        (d) => pool.dex === d.id || (pool.dex !== undefined && pool.dex.includes(d.id)),
      );
      if (!dex) continue;
      const list = map.get(dex.id) ?? [];
      list.push(pool);
      map.set(dex.id, list);
    }
    return map;
  };

  const map7d = byDex(cohort7d);
  const map30d = byDex(cohort30d);

  const launchpads: LaunchpadStats[] = [];
  for (const dex of SURVIVAL_DEXES) {
    const pools7d = map7d.get(dex.id) ?? [];
    const pools30d = map30d.get(dex.id) ?? [];
    // A launchpad needs at least 5 sampled pools in total to rank;
    // per-cohort rates need at least 3 in that cohort (the sample size
    // is shown next to every number so the noise stays visible).
    if (pools7d.length + pools30d.length < 5) continue;
    const survivors7d = pools7d.filter((p) => p.liquidity_usd >= SURVIVAL_LIQUIDITY_USD);
    const survivors30d = pools30d.filter((p) => p.liquidity_usd >= SURVIVAL_LIQUIDITY_USD);
    const traded7d = pools7d.filter((p) => p.volume_usd_24h > 0);
    launchpads.push({
      dex: dex.id,
      label: dex.label,
      sample7d: pools7d.length,
      sample30d: pools30d.length,
      survived7d: pools7d.length >= 3 ? (survivors7d.length / pools7d.length) * 100 : null,
      survived30d: pools30d.length >= 3 ? (survivors30d.length / pools30d.length) * 100 : null,
      medianFdv7d: median(survivors7d.map((p) => p.fdv_usd)),
      traded7d: pools7d.length >= 3 ? (traded7d.length / pools7d.length) * 100 : null,
    });
  }

  launchpads.sort((a, b) => (b.survived7d ?? -1) - (a.survived7d ?? -1));

  const data: SurvivalStudy = {
    generatedAt: new Date().toISOString(),
    sample7d: cohort7d.length,
    sample30d: cohort30d.length,
    launchpads,
  };
  survivalCache = { data, at: Date.now() };
  return data;
}

// ---------------------------------------------------------------------------
// Top traders (smart money, Analyst plan and above)
// ---------------------------------------------------------------------------

/**
 * Top traders by realized PnL. Analyst+ only, Beta, and unsupported for
 * stablecoins / wrapped natives / tokens created before Sep 2023 —
 * callers must treat failure as "no data", never as a broken page.
 * Fetches 20 rows (the screener recipe composes from the top 20);
 * the token page still shows the first 5 via getSmartMoney.
 */
export async function getTopTraders(tokenAddress: string): Promise<TopTrader[]> {
  const response = await fetchCoinGecko<unknown>(
    `/onchain/networks/solana/tokens/${tokenAddress}/top_traders`,
    { traders: 20, sort: 'realized_pnl_usd_desc' },
  );
  if (!isRecord(response) || !isRecord(response.data) || !isRecord(response.data.attributes)) {
    return [];
  }
  const traders = response.data.attributes.traders;
  if (!Array.isArray(traders)) return [];
  const rows: TopTrader[] = [];
  for (const item of traders) {
    if (!isRecord(item)) continue;
    const address = toStr(item.address);
    const realized = toNumOrNull(item.realized_pnl_usd);
    if (!address || realized === null) continue;
    rows.push({
      address,
      realizedPnlUsd: realized,
      unrealizedPnlUsd: toNumOrNull(item.unrealized_pnl_usd),
      tokenBalance: toNumOrNull(item.token_balance),
      totalBuyUsd: toNum(item.total_buy_usd),
      totalSellUsd: toNum(item.total_sell_usd),
      buyCount: toNum(item.total_buy_count),
      sellCount: toNum(item.total_sell_count),
      explorerUrl: toStr(item.explorer_url),
    });
  }
  return rows.slice(0, 20);
}

// ---------------------------------------------------------------------------
// Wallet PnL (smart-money profiling, Analyst plan and above)
// ---------------------------------------------------------------------------

/** One token position inside a wallet's lifetime PnL. */
export interface WalletPnlPosition {
  tokenAddress: string;
  network: string;
  name: string;
  symbol: string;
  realizedPnlUsd: number;
  /** Null = fully sold (no open position in this token). */
  unrealizedPnlUsd: number | null;
  totalBuyCount: number;
  totalSellCount: number;
  totalBuyUsd: number;
  totalSellUsd: number;
  totalBuyTokenAmount: number;
  totalSellTokenAmount: number;
}

/** Lifetime PnL of one wallet, Solana positions only. */
export interface WalletPnl {
  walletAddress: string;
  totalRealizedPnlUsd: number | null;
  totalUnrealizedPnlUsd: number | null;
  totalTokens: number;
  /** Solana positions, ranked by buy size (sort=total_buy_usd_desc, up to 50). */
  positions: WalletPnlPosition[];
}

/**
 * PnL of one wallet address (GET /onchain/wallets/{address}/pnl,
 * networks=solana, sort=total_buy_usd_desc, per_page=50). Analyst plan
 * and above, Beta. Best-effort by design: returns null on ANY failure
 * (wrong plan, old/unknown wallet, timeout, malformed response) so the
 * caller treats the wallet as "no profile" instead of breaking the
 * run. Response shape verified against the official docs
 * (docs.coingecko.com/reference/wallet-pnl): token_stats[] carry
 * realized/unrealized PnL (numeric strings), total_buy/sell_count and
 * total_buy/sell_usd per token; there is NO total_volume field, so
 * profiling uses total_buy_usd + total_sell_usd as the position's
 * volume. Live values still need a real Analyst key — untested live
 * from this VM.
 */
export async function getWalletPnl(walletAddress: string): Promise<WalletPnl | null> {
  try {
    const response = await fetchCoinGecko<unknown>(
      `/onchain/wallets/${encodeURIComponent(walletAddress)}/pnl`,
      { networks: 'solana', sort: 'total_buy_usd_desc', per_page: 50 },
    );
    if (!isRecord(response) || !isRecord(response.data) || !isRecord(response.data.attributes)) {
      return null;
    }
    const attrs = response.data.attributes;
    const stats = attrs.token_stats;
    const positions: WalletPnlPosition[] = [];
    if (Array.isArray(stats)) {
      for (const item of stats) {
        if (!isRecord(item)) continue;
        const address = toStr(item.address);
        const realized = toNumOrNull(item.realized_pnl_usd);
        if (!address || realized === null) continue;
        positions.push({
          tokenAddress: address,
          network: toStr(item.network, 'solana'),
          name: toStr(item.name),
          symbol: toStr(item.symbol),
          realizedPnlUsd: realized,
          unrealizedPnlUsd: toNumOrNull(item.unrealized_pnl_usd),
          totalBuyCount: toNum(item.total_buy_count),
          totalSellCount: toNum(item.total_sell_count),
          totalBuyUsd: toNum(item.total_buy_usd),
          totalSellUsd: toNum(item.total_sell_usd),
          totalBuyTokenAmount: toNum(item.total_buy_token_amount),
          totalSellTokenAmount: toNum(item.total_sell_token_amount),
        });
      }
    }
    return {
      walletAddress: toStr(attrs.wallet_address, walletAddress),
      totalRealizedPnlUsd: toNumOrNull(attrs.total_realized_pnl_usd),
      totalUnrealizedPnlUsd: toNumOrNull(attrs.total_unrealized_pnl_usd),
      totalTokens: toNum(attrs.total_tokens),
      positions,
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Holders chart (historical holder count, Analyst plan and above)
// ---------------------------------------------------------------------------

/**
 * Historical holder count for one token. Verified contract (CoinGecko
 * docs, "Historical Token Holders Chart by Token Address",
 * docs.coingecko.com/reference/token-holders-chart-token-address,
 * updated 2026-11-20):
 *   GET /onchain/networks/solana/tokens/{token_address}/holders_chart?days={7|30|max}
 *   -> { data: { id, type: "token_holders_snapshot",
 *        attributes: { token_holders_list: [[ISO-timestamp, holder_count], ...] } },
 *        meta: { token: { name, symbol, coingecko_coin_id, address } } }
 * `days`: '7' = all points, '30' = daily (30 intervals), 'max' = weekly.
 * Beta, Analyst plan or above; cache/update every 60s. The endpoint
 * carries holder counts only — there is no top-10-share history, so
 * the current top-10 share is attached as a static snapshot from the
 * free Token Info endpoint.
 *
 * Accepts a pool or a token mint address (resolved like safety / smart
 * money). Returns null on any failure — unsupported token, wrong plan,
 * or upstream error — so callers hide the panel instead of breaking
 * the page. Results are memoised by fetchCoinGecko's 60s cache.
 */
export async function getHoldersChart(
  address: string,
  days: HoldersChartDays = '30',
): Promise<HoldersChart | null> {
  try {
    const pool = await getPoolForAddress(address);
    const mint = pool.base_token.address;
    const response = await fetchCoinGecko<unknown>(
      `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/holders_chart`,
      { days },
    );
    if (!isRecord(response) || !isRecord(response.data) || !isRecord(response.data.attributes)) {
      return null;
    }
    const list = response.data.attributes.token_holders_list;
    if (!Array.isArray(list)) return null;
    const points: HolderPoint[] = [];
    for (const row of list) {
      if (!Array.isArray(row) || row.length < 2) continue;
      const rawTime = row[0];
      const timeMs =
        typeof rawTime === 'string' ? Date.parse(rawTime) : toNum(rawTime) * 1000;
      const holders = toNumOrNull(row[1]);
      if (!Number.isFinite(timeMs) || holders === null || holders < 0) continue;
      points.push({ time: Math.floor(timeMs / 1000), holders });
    }
    points.sort((a, b) => a.time - b.time);
    // A one-point series is not a trend; treat it as no data.
    if (points.length < 2) return null;
    const info = await getTokenHolderInfo(mint).catch(() => ({
      holderCount: null,
      top10Share: null,
    }));
    return {
      tokenAddress: mint,
      days,
      points,
      currentHolders: info.holderCount,
      top10Share: info.top10Share,
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Live trades (pool trades, real-time / cacheless per CoinGecko docs)
// ---------------------------------------------------------------------------

/** One individual trade on a pool, normalized from the /trades endpoint. */
export interface PoolTrade {
  id: string;
  kind: 'buy' | 'sell';
  /** Epoch seconds of the trade (from block_timestamp). */
  time: number;
  txHash: string;
  wallet: string;
  /** Base-token amount traded. */
  amount: number;
  /** Base-token price in USD at trade time, null when CoinGecko omits it. */
  priceUsd: number | null;
  /** Total trade value in USD. */
  volumeUsd: number;
}

/**
 * Latest individual trades for a token's top pool.
 *
 * Verified contract (CoinGecko docs, "Trades by Pool Address",
 * docs.coingecko.com/reference/pool-trades-contract-address):
 *   GET /onchain/networks/solana/pools/{pool_address}/trades
 *   -> { data: [{ id, type, attributes: {
 *        block_number, block_timestamp, tx_hash, tx_from_address,
 *        from_token_amount, to_token_amount,
 *        price_from_in_currency_token, price_to_in_currency_token,
 *        price_from_in_usd, price_to_in_usd,
 *        kind: "buy" | "sell", volume_in_usd } }],
 *        meta: { next_cursor } }
 * `kind` is relative to the base token (default token=base): a buy
 * receives base (to_token_amount / price_to_in_usd), a sell sends base
 * (from_token_amount / price_from_in_usd). Without params the endpoint
 * returns the last 300 trades from the past 24h; trading_period /
 * cursor / per_page need Analyst+ — this getter passes none of them,
 * so it works on any plan that covers the endpoint at all.
 * Docs say the endpoint itself is real-time (cacheless), but this
 * getter goes through fetchCoinGecko's shared 60s cache, so the feed
 * effectively refreshes at most once a minute — the UI footnote says
 * so. Best-effort by design: returns null on ANY failure (wrong plan,
 * unknown token, upstream error) so callers hide the feed instead of
 * breaking the page. Live values still need a real key — untested live
 * from this VM (no key here; without one the endpoint 401s).
 */
export async function getTrades(address: string): Promise<PoolTrade[] | null> {
  try {
    const pool = await getPoolForAddress(address);
    const response = await fetchCoinGecko<unknown>(
      `/onchain/networks/solana/pools/${encodeURIComponent(pool.address)}/trades`,
    );
    if (!isRecord(response) || !Array.isArray(response.data)) return null;
    const trades: PoolTrade[] = [];
    for (const item of response.data) {
      if (!isRecord(item) || !isRecord(item.attributes)) continue;
      const attrs = item.attributes;
      const kind = toStr(attrs.kind);
      if (kind !== 'buy' && kind !== 'sell') continue;
      const timeMs =
        typeof attrs.block_timestamp === 'string'
          ? Date.parse(attrs.block_timestamp)
          : Number.NaN;
      if (!Number.isFinite(timeMs)) continue;
      const amount =
        kind === 'buy'
          ? toNumOrNull(attrs.to_token_amount)
          : toNumOrNull(attrs.from_token_amount);
      const priceUsd =
        kind === 'buy'
          ? toNumOrNull(attrs.price_to_in_usd)
          : toNumOrNull(attrs.price_from_in_usd);
      const volumeUsd = toNumOrNull(attrs.volume_in_usd);
      if (amount === null || amount <= 0 || volumeUsd === null) continue;
      trades.push({
        id: toStr(item.id) || `${toStr(attrs.tx_hash)}:${timeMs}`,
        kind,
        time: Math.floor(timeMs / 1000),
        txHash: toStr(attrs.tx_hash),
        wallet: toStr(attrs.tx_from_address),
        amount,
        priceUsd,
        volumeUsd,
      });
    }
    // Newest first; the feed only shows the latest 20.
    trades.sort((a, b) => b.time - a.time);
    return trades.slice(0, 20);
  } catch {
    return null;
  }
}
