import { fetchCoinGecko } from './coingecko';

/**
 * News headlines attached to narrative sectors ("bergerak X% sejak
 * berita ini", ux-study §b.11).
 *
 * Endpoint contract — verified against the official CoinGecko docs on
 * 8 Dec 2026 (docs.coingecko.com/reference/news.md and
 * /reference/insights.md), NOT against live responses: this VM has no
 * CoinGecko key (the Pro key lives only in Vercel, the Analyst key is
 * held by Axell), so every live call below is untested from here and
 * must be confirmed after deploy.
 *
 *   GET /news     — Analyst plan and above. Params: page (1..20),
 *                   per_page (1..20, default 10), coin_id, language,
 *                   type (all | news | guides).
 *                   Response: array of { title, url, image, author,
 *                   posted_at (ISO 8601), type ("news" | "guide"),
 *                   source_name, related_coin_ids: string[] }.
 *   GET /insights — Analyst plan and above. Params: page, per_page,
 *                   coin_id, from / to (YYYY-MM-DD).
 *                   Response: array of { title, description,
 *                   related_coin_ids: string[], posted_at }.
 *                   NOTE: insights carry NO url and NO source name,
 *                   so an insight can only be shown as plain text,
 *                   never as a link to its source.
 *   GET /coins/{id}/market_chart/range — paid plans only
 *                   (Analyst+). Params: vs_currency, from / to
 *                   (unix seconds). Response: { prices: [[ms, price],
 *                   ...], market_caps, total_volumes }.
 *
 * Honesty rules, same as the rest of WatchThis:
 * - A headline is NEVER invented. No headline for a sector means the
 *   sector row renders without one.
 * - A "% since headline" is NEVER invented. If the price at headline
 *   time cannot be read, the headline shows its timestamp only.
 * - Every failure is best-effort: an unavailable endpoint degrades
 *   to "no headlines" plus a reason string, never a broken section.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface NewsHeadline {
  title: string;
  /** Null for /insights items: the docs schema carries no URL. */
  url: string | null;
  sourceName: string;
  author: string | null;
  /** ISO 8601 timestamp, as returned by CoinGecko. */
  postedAt: string;
  type: 'news' | 'insight';
  description: string | null;
  relatedCoinIds: string[];
}

/** Price move of one coin since a headline was posted. */
export interface PriceSinceHeadline {
  coinId: string;
  symbol: string;
  /** Percent change from the price at headline time to now, or null. */
  changePct: number | null;
  /** Price path since the headline, normalized 0..1, oldest -> newest. */
  sparkline: number[];
  priceThen: number | null;
  priceNow: number | null;
}

export interface SectorHeadline {
  sectorId: string;
  headline: NewsHeadline;
  /** Null when the price at headline time could not be read. */
  move: PriceSinceHeadline | null;
}

// ---------------------------------------------------------------------------
// Small local parsers (coingecko.ts helpers are not exported)
// ---------------------------------------------------------------------------

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function toStrOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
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

function parseRelatedCoinIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.length > 0) ids.push(item);
  }
  return ids;
}

function validHttpUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? value : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Response parsing (pure — tested with mock docs-shaped payloads)
// ---------------------------------------------------------------------------

/**
 * Parse a /news response (array of articles, docs example shape).
 * Items without a usable title or timestamp are dropped; a missing
 * URL is kept as null rather than dropping the item.
 */
export function parseNewsResponse(response: unknown): NewsHeadline[] {
  if (!Array.isArray(response)) return [];
  const out: NewsHeadline[] = [];
  for (const item of response) {
    if (!isRecord(item)) continue;
    const title = toStr(item.title);
    const postedAt = toStr(item.posted_at);
    if (!title || !postedAt || !Number.isFinite(Date.parse(postedAt))) continue;
    out.push({
      title,
      url: validHttpUrl(toStrOrNull(item.url)),
      sourceName: toStr(item.source_name, 'CoinGecko News'),
      author: toStrOrNull(item.author),
      postedAt,
      type: 'news',
      description: null,
      relatedCoinIds: parseRelatedCoinIds(item.related_coin_ids),
    });
  }
  return out;
}

/**
 * Parse an /insights response. Insights have no URL or source name in
 * the docs schema, so url is always null and the source is labelled
 * honestly as a CoinGecko insight.
 */
export function parseInsightsResponse(response: unknown): NewsHeadline[] {
  if (!Array.isArray(response)) return [];
  const out: NewsHeadline[] = [];
  for (const item of response) {
    if (!isRecord(item)) continue;
    const title = toStr(item.title);
    const postedAt = toStr(item.posted_at);
    if (!title || !postedAt || !Number.isFinite(Date.parse(postedAt))) continue;
    out.push({
      title,
      url: null,
      sourceName: 'CoinGecko Insights',
      author: null,
      postedAt,
      type: 'insight',
      description: toStrOrNull(item.description),
      relatedCoinIds: parseRelatedCoinIds(item.related_coin_ids),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Pure formatting (tested with mocks)
// ---------------------------------------------------------------------------

/** Indonesian relative time, e.g. "4 jam lalu", "32 mnt lalu". */
export function formatRelativeTimeId(msAgo: number): string {
  const seconds = Math.max(0, Math.floor(msAgo / 1000));
  if (seconds < 60) return 'baru saja';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} mnt lalu`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} jam lalu`;
  return `${Math.floor(seconds / 86400)} hari lalu`;
}

/**
 * "SOL +2,1% sejak headline ini" — the move fragment shown under a
 * headline. Returns null when there is no price move to report, so
 * the caller shows the headline time only and never invents a %.
 * One decimal, Indonesian comma separator, matching the rest of the
 * Indonesian copy on this card.
 */
export function formatMoveSinceHeadline(move: PriceSinceHeadline | null): string | null {
  if (!move || move.changePct === null || !Number.isFinite(move.changePct)) return null;
  const sign = move.changePct >= 0 ? '+' : '';
  const pct = move.changePct.toLocaleString('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return `${move.symbol} ${sign}${pct}% sejak headline ini`;
}

// ---------------------------------------------------------------------------
// Pure matching: headline -> sector (tested with mocks)
// ---------------------------------------------------------------------------

export interface SectorMatchInput {
  id: string;
  /** CoinGecko coin ids of the sector's top coins (from /coins/markets). */
  coinIds: Set<string>;
  /** Lowercase keywords / phrases that identify the sector in a title. */
  keywords: string[];
}

/** Keywords per curated sector (same ids as NARRATIVE_SECTORS). */
const SECTOR_KEYWORDS: Record<string, string[]> = {
  'artificial-intelligence': ['ai', 'artificial intelligence'],
  'ai-agents': ['ai agent', 'ai agents'],
  depin: ['depin', 'decentralized physical infrastructure'],
  'decentralized-finance-defi': ['defi', 'decentralized finance'],
  'real-world-assets-rwa': ['rwa', 'real-world asset', 'real world asset', 'tokenized'],
  'solana-meme-coins': ['meme', 'memecoin'],
  gaming: ['gaming', 'game'],
  'payment-solutions': ['payment'],
};

/** Keywords for a sector id: curated list, else the id as one phrase. */
export function keywordsForSector(sectorId: string): string[] {
  const curated = SECTOR_KEYWORDS[sectorId];
  if (curated) return curated;
  return [sectorId.replace(/-/g, ' ')];
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Does the headline text mention the sector? Single-word keywords
 * match on word boundaries ("ai" must not match "said"); phrases
 * match as substrings. 'solana' is deliberately NOT a keyword: it
 * appears in nearly every headline and would match every sector.
 */
export function headlineMatchesKeywords(headline: NewsHeadline, keywords: string[]): boolean {
  const haystack = `${headline.title} ${headline.description ?? ''}`.toLowerCase();
  for (const keyword of keywords) {
    const kw = keyword.toLowerCase().trim();
    if (!kw) continue;
    if (kw.includes(' ')) {
      if (haystack.includes(kw)) return true;
    } else if (new RegExp(`\\b${escapeRegExp(kw)}\\b`).test(haystack)) {
      return true;
    }
  }
  return false;
}

/**
 * Robust identity of a headline: the same story arrives once from
 * /news (with a URL) and once from /insights (without one), and the
 * two copies can differ in case and punctuation ("From October" vs
 * "from October.") — a plain lowercase/trim key treats them as two
 * different stories, so the same story ended up under two sectors
 * (GEODNET under DePIN and Gaming, round-2 QA). The slug keeps only
 * lowercase alphanumerics, so near-identical titles collide. An
 * empty slug (a title of pure punctuation) is unusable as an
 * identity and is skipped by the dedupe below.
 */
export function headlineSlug(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Collapse copies of the same story to one headline. The input is
 * newest-first (as getNewsHeadlines sorts it); when copies collide
 * the one WITH a URL wins (the UI links it), otherwise the newest
 * copy wins. Pure — tested with mocks.
 */
export function dedupeHeadlines(headlines: NewsHeadline[]): NewsHeadline[] {
  const sorted = [...headlines].sort(
    (a, b) => Date.parse(b.postedAt) - Date.parse(a.postedAt),
  );
  const bySlug = new Map<string, NewsHeadline>();
  for (const h of sorted) {
    const key = headlineSlug(h.title);
    if (!key) continue;
    const kept = bySlug.get(key);
    if (!kept) {
      bySlug.set(key, h);
    } else if (!kept.url && h.url) {
      // Prefer the copy the UI can link to.
      bySlug.set(key, h);
    }
  }
  return [...bySlug.values()].sort(
    (a, b) => Date.parse(b.postedAt) - Date.parse(a.postedAt),
  );
}

/**
 * Match each sector to its newest headline. Strong match first
 * (related_coin_ids intersects the sector's coin ids), then the
 * keyword fallback. A headline is used for at most one sector:
 * the same story must never appear under two sectors (it did — a
 * GEODNET burn showed under both DePIN and Gaming). Identity is
 * the headline slug (see headlineSlug), not the URL and not a
 * plain lowercase title: the same story arrives once from /news
 * (with a URL) and once from /insights (without one), and the two
 * copies can differ in case and punctuation. A sector with no
 * unused match is absent from the map — its row renders without a
 * headline; a headline is never reused for a second sector.
 */
export function matchHeadlinesToSectors(
  headlines: NewsHeadline[],
  sectors: SectorMatchInput[],
): Map<string, NewsHeadline> {
  const sorted = [...headlines].sort(
    (a, b) => Date.parse(b.postedAt) - Date.parse(a.postedAt),
  );
  const used = new Set<string>();
  const keyOf = (h: NewsHeadline): string => headlineSlug(h.title);
  const matched = new Map<string, NewsHeadline>();

  const pickUnused = (
    sector: SectorMatchInput,
    test: (h: NewsHeadline) => boolean,
  ): NewsHeadline | undefined =>
    sorted.find((h) => !used.has(keyOf(h)) && test(h));

  // Pass 1: strong match (related_coin_ids) on unused headlines.
  for (const sector of sectors) {
    const byCoin = pickUnused(sector, (h) =>
      h.relatedCoinIds.some((id) => sector.coinIds.has(id)),
    );
    if (byCoin) {
      matched.set(sector.id, byCoin);
      used.add(keyOf(byCoin));
    }
  }
  // Pass 2: keyword fallback, still only unused headlines — a
  // distinct keyword match beats showing the same headline twice.
  for (const sector of sectors) {
    if (matched.has(sector.id)) continue;
    const byKeyword = pickUnused(sector, (h) => headlineMatchesKeywords(h, sector.keywords));
    if (byKeyword) {
      matched.set(sector.id, byKeyword);
      used.add(keyOf(byKeyword));
    }
  }
  // No pass 3: a headline is never reused for a second sector.
  // A sector with no unused match stays without a headline.
  return matched;
}

// ---------------------------------------------------------------------------
// Pure price-move computation (tested with mocks)
// ---------------------------------------------------------------------------

const SPARKLINE_POINTS = 24;

/**
 * From a market_chart/range price series ([unix ms, price] pairs,
 * oldest first) plus the current price, compute the % move since the
 * first point and a downsampled sparkline normalized to 0..1.
 * Returns null when the series cannot support a move (fewer than 2
 * points, or a non-positive starting price) — the caller then shows
 * the headline time without a %.
 */
export function computePriceMove(
  prices: ReadonlyArray<readonly [number, number]>,
  currentPrice: number | null,
): { changePct: number | null; sparkline: number[]; priceThen: number | null; priceNow: number | null } | null {
  const points = prices
    .filter(
      (p): p is readonly [number, number] =>
        Array.isArray(p) &&
        p.length >= 2 &&
        Number.isFinite(p[0]) &&
        Number.isFinite(p[1]),
    )
    .sort((a, b) => a[0] - b[0]);
  if (points.length < 2) return null;
  const priceThen = points[0][1];
  const last = points[points.length - 1][1];
  const priceNow = currentPrice !== null && Number.isFinite(currentPrice) ? currentPrice : last;
  if (!(priceThen > 0) || !(priceNow > 0)) return null;

  const changePct = ((priceNow - priceThen) / priceThen) * 100;

  // Downsample to at most SPARKLINE_POINTS evenly spaced points,
  // always including the first and the last price.
  const count = Math.min(SPARKLINE_POINTS, points.length);
  const sampled: number[] = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.round((i * (points.length - 1)) / (count - 1));
    sampled.push(points[idx][1]);
  }
  const min = Math.min(...sampled);
  const max = Math.max(...sampled);
  const sparkline =
    max > min ? sampled.map((v) => (v - min) / (max - min)) : sampled.map(() => 0.5);

  return { changePct, sparkline, priceThen, priceNow };
}

// ---------------------------------------------------------------------------
// Server-side fetching (best-effort; needs a real key — untested live)
// ---------------------------------------------------------------------------

const NEWS_TTL_MS = 5 * 60 * 1000; // News moves slowly enough for 5 min.
let headlinesCache: { headlines: NewsHeadline[]; unavailable: string | null; at: number } | null =
  null;

function shortError(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Unknown error';
  // Keep the reason short enough for one UI line.
  return message.length > 120 ? `${message.slice(0, 117)}…` : message;
}

/**
 * Latest headlines from /news + /insights. Each endpoint is tried
 * independently; if one fails the other still feeds the UI. Only
 * when BOTH fail is the result marked unavailable (with the reason),
 * so the section can say so honestly instead of silently hiding.
 */
export async function getNewsHeadlines(): Promise<{
  headlines: NewsHeadline[];
  unavailable: string | null;
}> {
  if (headlinesCache && Date.now() - headlinesCache.at < NEWS_TTL_MS) {
    return { headlines: headlinesCache.headlines, unavailable: headlinesCache.unavailable };
  }

  const [news, insights] = await Promise.allSettled([
    fetchCoinGecko<unknown>('/news', { per_page: 20, type: 'news' }),
    fetchCoinGecko<unknown>('/insights', { per_page: 20 }),
  ]);

  const headlines: NewsHeadline[] = [];
  const errors: string[] = [];
  if (news.status === 'fulfilled') {
    headlines.push(...parseNewsResponse(news.value));
  } else {
    errors.push(`/news: ${shortError(news.reason)}`);
  }
  if (insights.status === 'fulfilled') {
    headlines.push(...parseInsightsResponse(insights.value));
  } else {
    errors.push(`/insights: ${shortError(insights.reason)}`);
  }

  // Newest first; collapse copies of the same story (one from /news,
  // one from /insights) by headline slug — the old URL-based key let
  // the two copies through as different headlines.
  const deduped = dedupeHeadlines(headlines);

  const unavailable = deduped.length === 0 && errors.length > 0 ? errors.join(' · ') : null;
  headlinesCache = { headlines: deduped, unavailable, at: Date.now() };
  return { headlines: deduped, unavailable };
}

const SECTOR_COIN_IDS_TTL_MS = 5 * 60 * 1000;
const sectorCoinIdsCache = new Map<string, { ids: Set<string>; at: number }>();

/**
 * CoinGecko coin ids of a sector's top 10 coins, via /coins/markets
 * with the same params getNarratives() already uses (so the 60s
 * fetchCoinGecko cache is shared when both run close together).
 * Failure returns an empty set — matching then falls back to
 * keywords instead of failing the whole section.
 */
export async function getSectorCoinIds(categoryId: string): Promise<Set<string>> {
  const cached = sectorCoinIdsCache.get(categoryId);
  if (cached && Date.now() - cached.at < SECTOR_COIN_IDS_TTL_MS) return cached.ids;

  try {
    const response = await fetchCoinGecko<unknown>('/coins/markets', {
      vs_currency: 'usd',
      category: categoryId,
      order: 'market_cap_desc',
      per_page: 10,
      price_change_percentage: '24h',
    });
    const ids = new Set<string>();
    if (Array.isArray(response)) {
      for (const item of response) {
        if (isRecord(item)) {
          const id = toStr(item.id);
          if (id) ids.add(id);
        }
      }
    }
    sectorCoinIdsCache.set(categoryId, { ids, at: Date.now() });
    return ids;
  } catch {
    return new Set<string>();
  }
}

/**
 * Price move of the headline's first related coin since the headline
 * was posted, via /coins/{id}/market_chart/range (paid plans only)
 * plus /coins/markets for the symbol + current price. Any failure —
 * unknown coin, empty range, plan error — returns null: the headline
 * is then shown with its timestamp only, never with a made-up %.
 */
export async function getPriceSinceHeadline(
  headline: NewsHeadline,
): Promise<PriceSinceHeadline | null> {
  const coinId = headline.relatedCoinIds[0];
  const postedMs = Date.parse(headline.postedAt);
  if (!coinId || !Number.isFinite(postedMs)) return null;
  const from = Math.floor(postedMs / 1000);
  const to = Math.floor(Date.now() / 1000);
  if (to - from < 60) return null; // Too fresh for a meaningful range.

  try {
    const [range, markets] = await Promise.all([
      fetchCoinGecko<unknown>(`/coins/${encodeURIComponent(coinId)}/market_chart/range`, {
        vs_currency: 'usd',
        from,
        to,
      }),
      fetchCoinGecko<unknown>('/coins/markets', {
        vs_currency: 'usd',
        ids: coinId,
        per_page: 1,
      }),
    ]);

    let symbol: string | null = null;
    let currentPrice: number | null = null;
    if (Array.isArray(markets) && isRecord(markets[0])) {
      symbol = toStr(markets[0].symbol).toUpperCase() || null;
      currentPrice = toNumOrNull(markets[0].current_price);
    }
    if (!symbol) return null;

    if (!isRecord(range) || !Array.isArray(range.prices)) return null;
    const series = range.prices as ReadonlyArray<readonly [number, number]>;
    const move = computePriceMove(series, currentPrice);
    if (!move) return null;
    return {
      coinId,
      symbol,
      changePct: move.changePct,
      sparkline: move.sparkline,
      priceThen: move.priceThen,
      priceNow: move.priceNow,
    };
  } catch {
    return null;
  }
}

export interface SectorHeadlinesResult {
  generatedAt: string;
  sectors: SectorHeadline[];
  /** Non-null when BOTH /news and /insights failed (reason included). */
  unavailable: string | null;
}

/**
 * Orchestrator for the /api/news route: fetch headlines, match one
 * per requested sector, and compute "since headline" moves for the
 * matches. Best-effort throughout — a failure anywhere degrades to
 * fewer headlines, never to a thrown error.
 */
export async function getSectorHeadlines(sectorIds: string[]): Promise<SectorHeadlinesResult> {
  const ids = [...new Set(sectorIds.map((s) => s.trim()).filter(Boolean))].slice(0, 10);
  const { headlines, unavailable } = await getNewsHeadlines();

  if (ids.length === 0 || headlines.length === 0) {
    return { generatedAt: new Date().toISOString(), sectors: [], unavailable };
  }

  const coinIdsList = await Promise.all(ids.map((id) => getSectorCoinIds(id)));
  const sectors: SectorMatchInput[] = ids.map((id, i) => ({
    id,
    coinIds: coinIdsList[i] ?? new Set<string>(),
    keywords: keywordsForSector(id),
  }));

  const matched = matchHeadlinesToSectors(headlines, sectors);
  const moves = await Promise.all(
    [...matched.entries()].map(async ([sectorId, headline]) => {
      const move = await getPriceSinceHeadline(headline).catch(() => null);
      return { sectorId, headline, move } satisfies SectorHeadline;
    }),
  );

  return { generatedAt: new Date().toISOString(), sectors: moves, unavailable };
}
