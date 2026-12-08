'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import {
  entriesForPage,
  getXrayEntry,
  computePopoverPlacement,
  resolvePinKey,
  stickyHeaderOffset,
  scrollTargetForPin,
  isPinFullyVisible,
  type PopoverPlacement,
  type XrayPage,
} from '@/lib/xray';

/**
 * "Show the API" (X-ray) — data transparency overlay.
 *
 * One toggle in the header turns on small pins next to the stats that
 * have a mapped source (see src/lib/xray.ts). Clicking a pin opens a
 * popover with the endpoint, parameters, and why it is used, plus a
 * "raw JSON" view served by /api/xray (server-side getters only —
 * the browser never calls CoinGecko directly).
 *
 * The "API calls" drawer lists the endpoints used on this page, grouped
 * by section. It is a STATIC list from the map, not a live call log:
 * the server caches CoinGecko responses for 60s, so a number on screen
 * may come from cache, and the code cannot tell live from cached
 * reliably. The drawer says so.
 *
 * No animation beyond .animate-fade-up, which globals.css already
 * disables under prefers-reduced-motion.
 */

interface XrayContextValue {
  enabled: boolean;
  toggle: () => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  /** Id of the pin whose popover is open, or null. */
  openId: string | null;
  setOpenId: (id: string | null) => void;
  /** Open keys of the pins currently mounted on this page. */
  registerPin: (key: string) => void;
  unregisterPin: (key: string) => void;
  /**
   * The mounted pin key the drawer's "Tampilkan di halaman" jump
   * should open for an entry id (default-key pin when one exists,
   * else a suffixed pin for the same entry), or null when the entry
   * has no mounted pin.
   */
  resolvePinKey: (id: string) => string | null;
}

const XrayContext = createContext<XrayContextValue | null>(null);

export function XrayProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  // Keys of the pins mounted on this page (openKey = pinKey ?? id).
  // A ref, not state: the drawer reads it at click/render time, and
  // pin mount/unmount must not re-render the whole tree.
  const pinsRef = useRef<Set<string>>(new Set());
  const registerPin = useCallback((key: string) => {
    pinsRef.current.add(key);
  }, []);
  const unregisterPin = useCallback((key: string) => {
    pinsRef.current.delete(key);
  }, []);
  const resolveMountedPinKey = useCallback(
    (id: string) => resolvePinKey(pinsRef.current, id),
    [],
  );

  const toggle = useCallback(() => {
    setEnabled((prev) => {
      if (prev) {
        // Turning X-ray off closes any popover and the drawer too.
        setOpenId(null);
        setDrawerOpen(false);
      }
      return !prev;
    });
  }, []);

  return (
    <XrayContext.Provider
      value={{
        enabled,
        toggle,
        drawerOpen,
        setDrawerOpen,
        openId,
        setOpenId,
        registerPin,
        unregisterPin,
        resolvePinKey: resolveMountedPinKey,
      }}
    >
      {children}
      <XrayDrawer />
    </XrayContext.Provider>
  );
}

export function useXray(): XrayContextValue {
  const ctx = useContext(XrayContext);
  if (!ctx) throw new Error('useXray must be used inside <XrayProvider>');
  return ctx;
}

const SOURCE_BADGE: Record<string, string> = {
  live: 'Live · via server (cache 60 dtk)',
  computed: 'Dihitung WatchThis dari data CoinGecko',
  mixed: 'Campuran: CoinGecko + Solana RPC',
};

/** Header controls: the "Show the API" toggle + the "API calls" drawer button. */
export function XrayHeaderControls() {
  const { enabled, toggle, setDrawerOpen } = useXray();
  return (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={enabled}
        title="Show the API — reveal which endpoint feeds each number"
        className={`btn-ghost btn-press !min-h-10 px-3 py-1.5 text-xs ${enabled ? '!border-brand/60 text-brand' : ''}`}
      >
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${enabled ? 'bg-brand' : 'bg-muted'}`} />
        <span className="hidden sm:inline">{enabled ? 'Hide the API' : 'Show the API'}</span>
        <span className="sm:hidden">API</span>
      </button>
      {enabled && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="btn-ghost btn-press !min-h-10 px-3 py-1.5 text-xs"
          title="List the API calls used on this page"
        >
          API calls
        </button>
      )}
    </>
  );
}

interface XrayPinProps {
  /** Key into XRAY_ENTRIES (and ?key= for /api/xray). */
  id: string;
  /** Token mint or pool address, for token-page entries. */
  address?: string;
  /** OHLCV timeframe for the chart entry. */
  timeframe?: 'day' | 'week';
  /** Holders-chart range for the holders entry. */
  days?: '7' | '30' | 'max';
  /** Which side the popover aligns to on desktop. */
  align?: 'left' | 'right';
  /**
   * Distinguishes two pins for the same entry on one page (e.g. the
   * market strip and the Daily Brief both pin brief-volume-24h).
   * The open key defaults to `id`; the ?key= for /api/xray always
   * uses `id`. Pins register their open key in the X-ray context,
   * and the drawer's "Tampilkan di halaman" jump resolves the
   * mounted pin for the entry — the default-key pin when one
   * exists, else the suffixed one (e.g. brief-pools-tracked only
   * has the strip pin, 'brief-pools-tracked:strip').
   */
  pinKey?: string;
}

/** A pin on one stat. Renders nothing while X-ray mode is off. */
export function XrayPin({ id, address, timeframe, days, align = 'left', pinKey }: XrayPinProps) {
  const { enabled, openId, setOpenId, registerPin, unregisterPin } = useXray();
  const [json, setJson] = useState<string | null>(null);
  const [jsonState, setJsonState] = useState<'idle' | 'loading' | 'error' | 'done'>('idle');

  const entry = getXrayEntry(id);
  const openKey = pinKey ?? id;
  const open = enabled && openId === openKey;

  // Register this pin's open key so the drawer's "Tampilkan di
  // halaman" jump opens the pin that actually exists on the page.
  // (Round 3: the drawer used to setOpenId(e.id), but pins that
  // share an entry with another pin use a suffixed pinKey — the
  // market-strip pin for brief-pools-tracked is
  // 'brief-pools-tracked:strip' and no default-key pin exists —
  // so the jump matched nothing and no popover opened.)
  useEffect(() => {
    if (!enabled) return;
    registerPin(openKey);
    return () => unregisterPin(openKey);
  }, [enabled, openKey, registerPin, unregisterPin]);

  /**
   * Popover placement, computed from the pin's viewport rect. The
   * popover used to be absolutely positioned inside the pin's span,
   * which put it inside the stacking context of the section that
   * contains the pin (sections use `animate-fade-up`, i.e. a
   * transform) — later cards in the DOM painted over it, and a pin
   * near the bottom opened downward off-viewport. It now renders
   * through a portal to document.body with `position: fixed`, flips
   * above the pin when there is not enough room below, and clamps
   * horizontally to the viewport.
   *
   * Two subtleties (round-2 QA):
   * - The page scrolls smoothly (globals.css `scroll-behavior:
   *   smooth`), so scrolling a below-fold pin into view takes
   *   ~300-500ms. The old code retried the measurement only 3
   *   animation frames (~50ms) and then placed the popover from a
   *   mid-scroll rect — the drawer "Tampilkan di halaman" jump
   *   could land the popover off-viewport. The ensure-visible loop
   *   below scrolls ONCE and then polls the rect until it settles
   *   (or a 1s deadline), and only then places the popover.
   * - Scroll/resize listeners only REPOSITION the popover, never
   *   scroll: the old shared handler called scrollIntoView on
   *   every scroll event while the pin was out of view, yanking
   *   the page back while the user was scrolling away.
   */
  const pinRef = useRef<HTMLSpanElement | null>(null);
  const [placement, setPlacement] = useState<PopoverPlacement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpenId]);

  useEffect(() => {
    if (!open) return;
    const el = pinRef.current;
    if (!el) return;
    let raf = 0;
    let cancelled = false;

    // Place the popover from the pin's current rect. Never scrolls —
    // used by the scroll/resize listeners and after ensure-visible.
    const place = () => {
      const rect = el.getBoundingClientRect();
      setPlacement(
        computePopoverPlacement(
          rect,
          { width: window.innerWidth, height: window.innerHeight },
          align,
        ),
      );
    };
    // The pin may be below the fold when opened from the drawer's
    // "Tampilkan di halaman" — scroll it into view ONCE, then poll
    // the rect until it settles (smooth scrolling takes a few
    // hundred ms) or the deadline passes, and only then place.
    //
    // Round 4: the scroll target lands the pin BELOW the sticky
    // header, not at the viewport's top edge. scrollIntoView({
    // block: 'nearest' }) aligned the pin's top with rect.top = 0 —
    // exactly where the sticky header sits — so the pin (and the
    // section heading above it) ended up hidden under the header
    // and the popover floated detached. The header height is
    // measured live on every poll (it wraps on narrow screens) and
    // the visibility check treats "under the header" as
    // not-visible. window.scrollTo inherits the page's
    // scroll-behavior (smooth, or auto under
    // prefers-reduced-motion) from globals.css.
    const ensureVisible = (deadline: number, scrolled: boolean) => {
      if (cancelled) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const offset = stickyHeaderOffset(document);
      if (!isPinFullyVisible(rect.top, rect.bottom, vh, offset) && Date.now() < deadline) {
        if (!scrolled) {
          window.scrollTo({ top: scrollTargetForPin(rect.top, window.scrollY, offset) });
        }
        raf = requestAnimationFrame(() => ensureVisible(deadline, true));
        return;
      }
      place();
    };

    ensureVisible(Date.now() + 1000, false);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, align]);

  // Reset the raw-JSON view when this pin opens (stale JSON from a
  // previous open must not show without a fresh fetch).
  const openPin = () => {
    setJson(null);
    setJsonState('idle');
    setOpenId(openKey);
  };

  if (!enabled) return null;

  const fetchRaw = async () => {
    if (!entry) return;
    setJsonState('loading');
    try {
      const params = new URLSearchParams({ key: id });
      if (address) params.set('address', address);
      if (timeframe) params.set('timeframe', timeframe);
      if (days) params.set('days', days);
      const res = await fetch(`/api/xray?${params.toString()}`);
      const body: unknown = await res.json();
      if (!res.ok) throw new Error('Request failed');
      const text = JSON.stringify(body, null, 2) ?? '';
      setJson(text.length > 6000 ? `${text.slice(0, 6000)}\n… (dipotong, ${text.length} karakter)` : text);
      setJsonState('done');
    } catch {
      setJsonState('error');
    }
  };

  // The popover only renders once placement is known (one frame
  // after opening), so it never flashes unpositioned.
  const popoverClass =
    placement?.mode === 'sheet'
      ? 'animate-fade-up fixed inset-x-3 bottom-3 z-50 max-h-[70vh] overflow-y-auto rounded-xl border border-border bg-surface-2 p-4 text-left shadow-xl'
      : 'animate-fade-up fixed z-50 w-80 overflow-y-auto rounded-xl border border-border bg-surface-2 p-4 text-left shadow-xl';
  const popoverStyle: CSSProperties | undefined =
    placement?.mode === 'below'
      ? { left: placement.left, top: placement.top, maxHeight: placement.maxHeight }
      : placement?.mode === 'above'
        ? { left: placement.left, bottom: placement.bottom, maxHeight: placement.maxHeight }
        : undefined;

  return (
    <span ref={pinRef} data-xray-pin={openKey} className="inline-flex shrink-0 items-center">
      <button
        type="button"
        onClick={() => (open ? setOpenId(null) : openPin())}
        aria-expanded={open}
        aria-label={entry ? `API source for ${entry.label}` : `API source (untracked)`}
        title={entry ? `${entry.endpoint} — ${entry.why}` : 'Sumber tidak terlacak'}
        className={`flex h-5 min-w-5 items-center justify-center rounded-full border px-1 font-mono text-[10px] font-bold leading-none transition-colors ${
          open
            ? 'border-brand bg-brand text-on-brand'
            : 'border-brand/50 bg-ink text-brand hover:bg-brand/15'
        }`}
      >
        API
      </button>

      {open && placement && typeof document !== 'undefined' && createPortal(
        <>
          <button
            type="button"
            aria-label="Close API details"
            onClick={() => setOpenId(null)}
            className="fixed inset-0 z-40 cursor-default bg-black/40"
          />
          <span
            role="dialog"
            aria-label={entry ? `API source for ${entry.label}` : 'API source'}
            className={popoverClass}
            style={popoverStyle}
          >
            <span className="flex items-start justify-between gap-3">
              <span className="text-sm font-semibold text-text">
                {entry ? entry.label : 'Sumber tidak terlacak'}
              </span>
              <button
                type="button"
                onClick={() => setOpenId(null)}
                aria-label="Close"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted hover:bg-overlay hover:text-text"
              >
                ✕
              </button>
            </span>

            {!entry ? (
              <span className="mt-2 block text-xs leading-relaxed text-muted">
                Stat ini belum dipetakan ke sumber datanya, jadi WatchThis tidak bisa menunjukkan
                endpoint-nya dengan jujur. Sumber tidak terlacak.
              </span>
            ) : (
              <>
                <span className="mt-1 block text-[11px] font-semibold text-brand">
                  {SOURCE_BADGE[entry.source] ?? entry.source}
                </span>
                <span className="mt-3 block font-mono text-xs leading-relaxed text-text break-words">
                  {entry.method} {entry.endpoint}
                </span>
                {entry.params && (
                  <span className="mt-1 block font-mono text-[11px] leading-relaxed text-muted break-words">
                    {entry.params}
                  </span>
                )}
                {entry.extraSources && entry.extraSources.length > 0 && (
                  <span className="mt-2 block text-[11px] leading-relaxed text-muted">
                    Juga dipakai: {entry.extraSources.join(' · ')}
                  </span>
                )}
                <span className="mt-2 block text-xs leading-relaxed text-body">{entry.why}</span>
                <span className="mt-2 block font-mono text-[11px] text-faint">
                  via {entry.internalRoute}
                </span>

                <span className="mt-3 block border-t border-border pt-3">
                  {jsonState === 'idle' && (
                    <button
                      type="button"
                      onClick={() => void fetchRaw()}
                      className="btn-ghost !min-h-8 px-3 py-1 text-xs"
                    >
                      Lihat JSON mentah
                    </button>
                  )}
                  {jsonState === 'loading' && (
                    <span className="text-xs text-muted">Memuat JSON…</span>
                  )}
                  {jsonState === 'error' && (
                    <span className="block text-xs text-down">
                      JSON mentah gagal dimuat.{' '}
                      <button type="button" onClick={() => void fetchRaw()} className="font-semibold underline">
                        Coba lagi
                      </button>
                    </span>
                  )}
                  {jsonState === 'done' && json !== null && (
                    <>
                      <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-ink p-3 font-mono text-[11px] leading-relaxed text-body">
                        {json}
                      </pre>
                      <button
                        type="button"
                        onClick={() => void fetchRaw()}
                        className="mt-2 text-xs font-semibold text-text underline hover:text-brand"
                      >
                        Muat ulang JSON
                      </button>
                    </>
                  )}
                </span>
              </>
            )}
          </span>
        </>,
        document.body,
      )}
    </span>
  );
}

function pageFromPathname(pathname: string): XrayPage | null {
  if (pathname === '/') return 'home';
  if (pathname.startsWith('/token/')) return 'token';
  return null;
}

/**
 * "API calls" drawer: the endpoints used on this page, grouped by
 * section. STATIC list from the map — not a live call log. The server
 * caches CoinGecko responses for 60s, so a number on screen may come
 * from cache rather than a fresh call.
 */
export function XrayDrawer() {
  const { drawerOpen, setDrawerOpen, setOpenId, resolvePinKey } = useXray();
  const pathname = usePathname();
  const page = pageFromPathname(pathname);
  const entries = page ? entriesForPage(page) : [];

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen, setDrawerOpen]);

  if (!drawerOpen) return null;

  const sections = [...new Set(entries.map((e) => e.section))];

  return (
    <>
      <button
        type="button"
        aria-label="Close API calls panel"
        onClick={() => setDrawerOpen(false)}
        className="fixed inset-0 z-40 cursor-default bg-black/40"
      />
      <aside
        aria-label="API calls used on this page"
        className="animate-fade-up fixed inset-y-0 right-0 z-50 flex w-[min(420px,100vw)] flex-col border-l border-border bg-surface-2 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border p-4">
          <div>
            <h2 className="text-base font-semibold text-text">API calls</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              {page === 'home'
                ? 'Endpoints behind the numbers on the dashboard.'
                : page === 'token'
                  ? 'Endpoints behind the numbers on this token page.'
                  : 'This page has no mapped endpoints yet.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-overlay hover:text-text"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {entries.length === 0 ? (
            <p className="text-sm leading-relaxed text-muted">
              Belum ada pin X-ray yang dipetakan untuk halaman ini. Pin baru mencakup
              dashboard dan halaman token dulu.
            </p>
          ) : (
            sections.map((section) => (
              <div key={section} className="mb-5 last:mb-0">
                <h3 className="section-title">{section}</h3>
                <ul className="mt-2 space-y-3">
                  {entries
                    .filter((e) => e.section === section)
                    .map((e) => {
                      // The mounted pin for this entry (default-key pin
                      // when one exists, else the suffixed pin, e.g.
                      // 'brief-pools-tracked:strip'). Null when the
                      // entry has no pin on this page — then there is
                      // no jump to offer.
                      const jumpKey = resolvePinKey(e.id);
                      return (
                      <li key={e.id} className="rounded-lg border border-border bg-surface p-3">
                        <p className="text-sm font-semibold text-text">{e.label}</p>
                        <p className="mt-1 font-mono text-xs leading-relaxed text-brand break-words">
                          {e.method} {e.endpoint}
                        </p>
                        {e.params && (
                          <p className="mt-0.5 font-mono text-[11px] leading-relaxed text-muted break-words">
                            {e.params}
                          </p>
                        )}
                        <p className="mt-1.5 text-xs leading-relaxed text-body">{e.why}</p>
                        <p className="mt-1.5 font-mono text-[11px] text-faint">via {e.internalRoute}</p>
                        {e.pinned !== false && jumpKey !== null && (
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerOpen(false);
                              setOpenId(jumpKey);
                            }}
                            className="mt-2 text-xs font-semibold text-text underline hover:text-brand"
                          >
                            Tampilkan di halaman →
                          </button>
                        )}
                      </li>
                      );
                    })}
                </ul>
              </div>
            ))
          )}
        </div>

        <p className="border-t border-border p-4 text-[11px] leading-relaxed text-muted">
          Daftar statis dari peta X-ray — bukan log panggilan live. Angka di layar bisa berasal
          dari cache server 60 detik, bukan panggilan baru. Skor dan verdict dihitung WatchThis
          dari data CoinGecko, bukan field CoinGecko.
        </p>
      </aside>
    </>
  );
}
