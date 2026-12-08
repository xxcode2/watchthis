/**
 * X-ray map: static element -> API source.
 *
 * Every stat that carries a pin is listed here with the CoinGecko
 * endpoint (or Solana RPC call) that produced it, the parameters used,
 * and why that endpoint was chosen. This map is STATIC — it is a
 * hand-written description of the code paths, not a live call log:
 * WatchThis serves data through server routes with a 60s cache, so a
 * number on screen may come from cache rather than a fresh call, and
 * the code cannot tell live from cached reliably. The drawer says so.
 *
 * Honesty notes baked into the map:
 * - There is NO /top_gainers or /top_losers endpoint in CoinGecko.
 *   Gainers are the trending list sorted by 24h change (same cached
 *   call); losers come from /onchain/networks/solana/pools pages 1-2.
 * - Safety and Smart Money are COMPUTED by WatchThis from several
 *   sources; their entries say so instead of naming one endpoint.
 * - A key with no entry returns { source: 'untracked' } from
 *   /api/xray and the UI shows "sumber tidak terlacak" — never faked.
 */

export type XrayPage = 'home' | 'token';

/** How the stat's value relates to its source. */
export type XraySourceKind = 'live' | 'computed' | 'mixed';

export interface XrayEntry {
  /** Stable key: the pin's id and the ?key= for /api/xray. */
  id: string;
  /** Which page the pin lives on. */
  page: XrayPage;
  /** Section heading the user sees (used by the drawer). */
  section: string;
  /** Short label for the stat. */
  label: string;
  /** CoinGecko endpoint path, or 'Solana RPC' when the primary source is the RPC. */
  endpoint: string;
  method: 'GET';
  /** Query/body parameters as the code sends them (with {placeholders}). */
  params?: string;
  /** Why this endpoint is used for this stat, in one or two sentences. */
  why: string;
  /** WatchThis server route that serves this stat. */
  internalRoute: string;
  source: XraySourceKind;
  /** True when /api/xray needs ?address= for this key. */
  needsAddress?: boolean;
  /** Extra sources the stat is computed from (RPC, second endpoint). */
  extraSources?: string[];
  /**
   * False when the entry has no pin on the page (its endpoint is still
   * used by the page — e.g. the top loser feeds the brief text — so
   * the drawer lists it, but offers no "show on page" jump).
   */
  pinned?: boolean;
}

export const XRAY_ENTRIES: XrayEntry[] = [
  // ---- Home: Daily Brief + market strip (all from /api/brief) ----
  {
    id: 'brief-volume-24h',
    page: 'home',
    section: 'Daily Brief',
    label: '24h volume tracked',
    endpoint: '/onchain/networks/solana/trending_pools',
    method: 'GET',
    params: 'include=base_token,quote_token&page=1',
    why: 'Total 24h volume is the sum of volume_usd_24h across the trending-pools list. One cached call feeds the volume, the gainers/losers counts, and the headline.',
    internalRoute: '/api/brief',
    source: 'live',
  },
  {
    id: 'brief-pools-tracked',
    page: 'home',
    section: 'Daily Brief',
    label: 'Trending pools tracked',
    endpoint: '/onchain/networks/solana/trending_pools',
    method: 'GET',
    params: 'include=base_token,quote_token&page=1',
    why: 'The count is the length of the trending-pools list itself — the same list the volume and the headline are built from.',
    internalRoute: '/api/brief',
    source: 'live',
  },
  {
    id: 'brief-gainers-losers',
    page: 'home',
    section: 'Daily Brief',
    label: 'Gainers / Losers',
    endpoint: '/onchain/networks/solana/trending_pools',
    method: 'GET',
    params: 'include=base_token,quote_token&page=1',
    why: 'Counts of trending pools with a 24h change above zero / below zero. Computed from the same trending list — no extra call.',
    internalRoute: '/api/brief',
    source: 'live',
  },
  {
    id: 'brief-top-gainer',
    page: 'home',
    section: 'Daily Brief',
    label: 'Top gainer',
    endpoint: '/onchain/networks/solana/trending_pools',
    method: 'GET',
    params: 'include=base_token,quote_token&page=1',
    why: 'There is no /top_gainers endpoint in CoinGecko — it 404s. The top gainer is the trending list sorted by 24h change, so it costs no extra call.',
    internalRoute: '/api/brief',
    source: 'live',
  },
  {
    id: 'brief-top-loser',
    page: 'home',
    section: 'Daily Brief',
    label: 'Top loser',
    endpoint: '/onchain/networks/solana/pools',
    method: 'GET',
    params: 'include=base_token&page=1,2',
    why: 'There is no /top_losers endpoint either. The deepest drop is taken from the 40 most active pools (pages 1–2), sorted by 24h change ascending.',
    internalRoute: '/api/brief',
    source: 'live',
    pinned: false,
  },
  {
    id: 'brief-new-pools',
    page: 'home',
    section: 'Daily Brief',
    label: 'New pools (24h)',
    endpoint: '/onchain/networks/solana/new_pools',
    method: 'GET',
    params: 'include=base_token&page=1',
    why: 'Pools created in the last 24h, counted from the new-pools list. The freshest pool in the list is also named in the brief text.',
    internalRoute: '/api/brief',
    source: 'live',
  },
  {
    id: 'brief-headline',
    page: 'home',
    section: 'Daily Brief',
    label: 'Headline',
    endpoint: '/onchain/networks/solana/trending_pools',
    method: 'GET',
    params: 'include=base_token,quote_token&page=1',
    why: 'The headline names the top gainer (same derived ranking as the Top gainer stat) and its 24h change — no separate call.',
    internalRoute: '/api/brief',
    source: 'live',
  },

  // ---- Token page ----
  {
    id: 'token-price',
    page: 'token',
    section: 'Token',
    label: 'Price + 24h change',
    endpoint: '/onchain/networks/solana/pools/{pool}',
    method: 'GET',
    params: 'include=base_token,quote_token,dex',
    why: 'Price and 24h change come from the pool object. If the address is a token mint instead of a pool, WatchThis falls back to /onchain/networks/solana/tokens/{mint} (include=top_pools) and uses that token’s top pool.',
    internalRoute: '/api/token/[address]',
    source: 'live',
    needsAddress: true,
    extraSources: ['/onchain/networks/solana/tokens/{mint} (fallback, include=top_pools)'],
  },
  {
    id: 'token-stats',
    page: 'token',
    section: 'Token',
    label: 'Statistics (liquidity, FDV, volume, age, trades)',
    endpoint: '/onchain/networks/solana/pools/{pool}',
    method: 'GET',
    params: 'include=base_token,quote_token,dex',
    why: 'Liquidity, FDV, market cap, 24h volume, pool age, and 24h trade count are all fields of the same pool object — no extra call beyond the one that loads the price.',
    internalRoute: '/api/token/[address]',
    source: 'live',
    needsAddress: true,
  },
  {
    id: 'token-chart',
    page: 'token',
    section: 'Token',
    label: 'Price chart (OHLCV)',
    endpoint: '/onchain/networks/solana/pools/{pool}/ohlcv/{day|week}',
    method: 'GET',
    why: 'Candles for the chart come from the pool OHLCV endpoint — day candles for the 24h view, week candles for the 7d view.',
    internalRoute: '/api/chart/[pool]',
    source: 'live',
    needsAddress: true,
  },
  {
    id: 'token-mover',
    page: 'token',
    section: 'Token',
    label: 'Why did it move?',
    endpoint: '/onchain/networks/solana/pools/{pool}/ohlcv/week',
    method: 'GET',
    why: 'The verdict is computed by WatchThis from the pool (24h change, volume, liquidity) plus its 7-day candles — position in the 7d range, volume vs. its 7d average, and whether the move is a breakout or a fade. It is not a CoinGecko field.',
    internalRoute: '/api/token/[address]/mover',
    source: 'computed',
    needsAddress: true,
    extraSources: ['/onchain/networks/solana/pools/{pool} (pool detail)'],
  },
  {
    id: 'token-safety',
    page: 'token',
    section: 'Token',
    label: 'Safety Check score',
    endpoint: '/onchain/networks/solana/tokens/{mint}/info',
    method: 'GET',
    why: 'The 0–100 score is computed by WatchThis from five checks, not returned by CoinGecko: mint/freeze authority from the Solana RPC, holder concentration from Token Info (+ top holders), and liquidity + pool age from the pool. A check the sources cannot answer reports “unknown” instead of failing.',
    internalRoute: '/api/token/[address]/safety',
    source: 'mixed',
    needsAddress: true,
    extraSources: [
      'Solana RPC getMint (mint + freeze authority)',
      '/onchain/networks/solana/tokens/{mint}/top_holders',
      '/onchain/networks/solana/pools/{pool} (liquidity + pool age)',
    ],
  },
  {
    id: 'token-holders',
    page: 'token',
    section: 'Token',
    label: 'Holders chart',
    endpoint: '/onchain/networks/solana/tokens/{mint}/holders_chart',
    method: 'GET',
    params: 'days=7|30|max',
    why: 'Holder count over time for this token (Beta endpoint, Analyst plan). The panel hides instead of erroring when the endpoint has no usable data for the token.',
    internalRoute: '/api/token/[address]/holders',
    source: 'live',
    needsAddress: true,
  },
  {
    id: 'token-smart-money',
    page: 'token',
    section: 'Token',
    label: 'Smart Money (top traders)',
    endpoint: '/onchain/networks/solana/tokens/{mint}/top_traders',
    method: 'GET',
    why: 'Top traders by realized PnL. The one-line verdict (“net buying” / “holding” / …) and the stance per wallet are computed by WatchThis from the trader list plus each wallet’s PnL — not CoinGecko fields.',
    internalRoute: '/api/token/[address]/traders',
    source: 'computed',
    needsAddress: true,
    extraSources: [
      '/onchain/networks/solana/pools/{pool} (pool detail, to resolve the mint)',
      '/onchain/wallets/{address}/pnl (profiled wallets only)',
    ],
  },
];

export function getXrayEntry(id: string): XrayEntry | undefined {
  return XRAY_ENTRIES.find((e) => e.id === id);
}

export function entriesForPage(page: XrayPage): XrayEntry[] {
  return XRAY_ENTRIES.filter((e) => e.page === page);
}

/**
 * Resolve the open key the drawer's "Tampilkan di halaman" jump
 * should open for an entry, from the keys of the pins actually
 * mounted on the page (pins register their openKey, which is
 * `pinKey ?? id`).
 *
 * Prefer the default-key pin when one is mounted; otherwise fall
 * back to a suffixed pin for the same entry. Round 3: the drawer
 * used to open `e.id` directly, but the market-strip pin for
 * 'brief-pools-tracked' is 'brief-pools-tracked:strip' and no
 * default-key pin for that entry exists — so the jump matched
 * nothing and no popover opened. Returns null when the entry has
 * no mounted pin.
 */
export function resolvePinKey(
  registeredKeys: Iterable<string>,
  id: string,
): string | null {
  let suffixed: string | null = null;
  for (const key of registeredKeys) {
    if (key === id) return id;
    if (suffixed === null && key.startsWith(`${id}:`)) suffixed = key;
  }
  return suffixed;
}

// ---------------------------------------------------------------------------
// Popover placement (pure — tested with mocks)
// ---------------------------------------------------------------------------

/** Placement of the portaled popover, computed from the pin's rect. */
export type PopoverPlacement =
  | { mode: 'sheet' }
  | { mode: 'below'; left: number; top: number; maxHeight: number }
  | { mode: 'above'; left: number; bottom: number; maxHeight: number };

/**
 * Pure placement math for the X-ray popover. Below the pin when there
 * is room (or at least as much room below as above), otherwise above
 * it; horizontally clamped to the viewport; a narrow viewport gets
 * the bottom sheet instead.
 */
export function computePopoverPlacement(
  rect: { left: number; right: number; top: number; bottom: number },
  viewport: { width: number; height: number },
  align: 'left' | 'right',
): PopoverPlacement {
  const { width: vw, height: vh } = viewport;
  if (vw < 640) return { mode: 'sheet' };
  const W = 320;
  let left = align === 'right' ? rect.right - W : rect.left;
  left = Math.max(12, Math.min(left, vw - W - 12));
  const spaceBelow = vh - rect.bottom - 8;
  const spaceAbove = rect.top - 8;
  const NEED = 300;
  if (spaceBelow >= NEED || spaceBelow >= spaceAbove) {
    return {
      mode: 'below',
      left,
      top: rect.bottom + 8,
      maxHeight: Math.max(120, Math.min(spaceBelow, vh * 0.7)),
    };
  }
  return {
    mode: 'above',
    left,
    bottom: vh - rect.top + 8,
    maxHeight: Math.max(120, Math.min(spaceAbove, vh * 0.7)),
  };
}

// ---------------------------------------------------------------------------
// Scroll-to-pin (pure — tested with mocks)
// ---------------------------------------------------------------------------

/** Gap between the sticky header and a pin scrolled into view. */
export const XRAY_PIN_SCROLL_GAP = 12;

/**
 * How far from the viewport top a pin must sit to be fully visible:
 * the sticky app header's live height plus a small gap. The height
 * is measured, not hardcoded — the header wraps on narrow screens
 * (flex-wrap), so it is 56px on desktop but taller on mobile. Falls
 * back to the desktop 56px when there is no <header> (only one
 * exists in the app: the sticky nav in Header.tsx).
 *
 * Round 4: the drawer jump used scrollIntoView({ block: 'nearest' }),
 * which aligns the pin's top edge with the viewport's top edge
 * (rect.top = 0) — exactly where the sticky header sits — so the pin
 * (and the section heading above it) ended up hidden under the
 * header and the popover floated detached.
 */
export function stickyHeaderOffset(doc: Document): number {
  const header = doc.querySelector('header');
  const height = header?.getBoundingClientRect().height ?? 56;
  return height + XRAY_PIN_SCROLL_GAP;
}

/**
 * The scrollY that lands the pin exactly `offset` px below the
 * viewport top: pin document-top minus the offset, clamped at 0
 * (a pin near the top of the page can never sit below the header).
 * `pinViewportTop` is the pin's current getBoundingClientRect().top.
 */
export function scrollTargetForPin(
  pinViewportTop: number,
  scrollY: number,
  offset: number,
): number {
  return Math.max(0, pinViewportTop + scrollY - offset);
}

/**
 * True when the pin is entirely inside the visible area: its top at
 * or below the sticky-header offset and its bottom inside the
 * viewport. A pin at rect.top = 0 is NOT visible — it sits under
 * the sticky header.
 */
export function isPinFullyVisible(
  rectTop: number,
  rectBottom: number,
  viewportHeight: number,
  offset: number,
): boolean {
  return rectTop >= offset && rectBottom <= viewportHeight;
}
