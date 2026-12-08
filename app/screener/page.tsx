'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { ScreenerScatter } from '@/components/ScreenerScatter';
import { ScreenerTelegramPreview } from '@/components/ScreenerTelegramPreview';
import { ScreenerVerdict, type VerdictStatus } from '@/components/ScreenerVerdict';
import { SkeletonTable } from '@/components/Skeleton';
import { TokenTable } from '@/components/TokenTable';
import { formatPriceFull } from '@/components/display-format';
import {
  DEFAULT_BUY_AT,
  DEFAULT_SCORE_WEIGHTS_PCT,
  DEFAULT_SCREENER_FILTERS,
  DEFAULT_WATCH_AT,
  SCREENER_DEXES,
  SCREENER_SORTS,
  SCREEN_ROW_TAG,
  buildScoreConfig,
  clampThresholds,
  scoreScreenedPools,
  screenRows,
  topDecisionCandidates,
  type ScoreWeightsPct,
  type ScoredPool,
  type ScreenerCheck,
  type ScreenerFilters,
  type ScreenerSort,
} from '@/lib/screener';
import { formatAge, formatLargeNumber, formatPercent } from '@/lib/format';
import type { NormalizedPool, WatchlistEntry } from '@/lib/types';
import { entryFromPool, isInWatchlist, loadWatchlist, toggleEntry } from '@/lib/watchlist';

const LIQUIDITY_OPTIONS = [0, 1_000, 10_000, 50_000, 100_000, 500_000];
const VOLUME_OPTIONS = [0, 1_000, 10_000, 50_000, 100_000, 1_000_000];
const FDV_OPTIONS = [0, 10_000, 100_000, 1_000_000, 10_000_000];
const AGE_OPTIONS = [
  { value: 0, label: 'Any age' },
  { value: 24, label: 'Last 24 hours' },
  { value: 168, label: 'Last 7 days' },
  { value: 720, label: 'Last 30 days' },
];

/** Megafilter page size is ~20 pools per page. */
const PAGE_SIZE = 20;

function money(value: number): string {
  if (value === 0) return 'Any';
  if (value >= 1_000_000) return `$${value / 1_000_000}M+`;
  if (value >= 1_000) return `$${value / 1_000}k+`;
  return `$${value}+`;
}

const selectClass =
  'w-full rounded-lg border border-border bg-overlay px-3 py-2.5 text-base text-text transition-colors focus:border-brand/60 focus:outline-none sm:py-2 sm:text-sm';

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wider text-muted">{label}</span>
      {children}
    </label>
  );
}

/** Token avatar for the mobile card list (same fallback as TokenTable). */
function CardAvatar({ pool }: { pool: NormalizedPool }) {
  const [failed, setFailed] = useState(false);
  const token = pool.base_token;
  if (token?.image && !failed) {
    return (
      <Image
        src={token.image}
        alt=""
        width={40}
        height={40}
        unoptimized
        onError={() => setFailed(true)}
        className="h-10 w-10 shrink-0 rounded-full bg-surface-2 object-cover ring-1 ring-border"
      />
    );
  }
  const initial = (token?.symbol?.[0] ?? token?.name?.[0] ?? '?').toUpperCase();
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-overlay text-base font-bold text-body ring-1 ring-border">
      {initial}
    </span>
  );
}

function StarButton({ filled, onClick, label }: { filled: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={filled}
      className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg p-2 transition-colors ${
        filled ? 'text-amber-400' : 'text-faint hover:text-amber-300'
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path strokeLinejoin="round" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9 2.9-6z" />
      </svg>
    </button>
  );
}

/** One step of the 5-stage run stepper (study §1.1). This is a live
 * run status, not a replay: each step lights up as the page's own
 * work reaches it. The Alert step is stateless and honest — the
 * screener never sends Telegram itself; the cron decides. Its
 * circle shows an envelope, not a step number: the "5" it used to
 * show was read as a count ("5 to send") while Decide said 8 BUY. */
type StepState = 'done' | 'current' | 'waiting' | 'info';

function RunStepper({
  steps,
  statusLine,
}: {
  steps: { label: string; state: StepState; note: string }[];
  statusLine: string;
}) {
  return (
    <section aria-label="Run status" className="glass-card p-4 sm:p-6">
      <ol className="grid grid-cols-5 gap-1 sm:gap-2">
        {steps.map((step, i) => (
          <li
            key={step.label}
            className={`flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-center ${
              step.state === 'current'
                ? 'bg-brand/10 ring-1 ring-brand/40'
                : step.state === 'info'
                  ? 'bg-overlay'
                  : step.state === 'waiting'
                    ? 'opacity-50'
                    : ''
            }`}
          >
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                step.state === 'done' || step.state === 'current'
                  ? 'bg-brand text-on-brand'
                  : 'bg-overlay text-muted ring-1 ring-border'
              }`}
              aria-hidden="true"
            >
              {step.state === 'done' ? '✓' : step.state === 'info' ? '✉' : i + 1}
            </span>
            <span className="text-[11px] font-semibold text-text sm:text-xs">{step.label}</span>
            <span className="hidden text-[10px] leading-tight text-muted sm:block">{step.note}</span>
          </li>
        ))}
      </ol>
      <p
        className="mt-3 font-mono text-[11px] leading-relaxed text-muted sm:text-xs"
        aria-live="polite"
      >
        {statusLine}
      </p>
    </section>
  );
}

function WeightSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex items-baseline justify-between text-xs font-medium">
        <span className="uppercase tracking-wider text-muted">{label}</span>
        <output className="font-mono text-sm font-bold tabular-nums text-text">{value}%</output>
      </span>
      <input
        type="range"
        min={0}
        max={50}
        step={5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={`${label} weight, percent`}
        className="w-full accent-brand"
      />
    </label>
  );
}

function ThresholdSlider({
  label,
  value,
  min,
  max,
  hint,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  hint: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex items-baseline justify-between text-xs font-medium">
        <span className="uppercase tracking-wider text-muted">{label}</span>
        <output className="font-mono text-sm font-bold tabular-nums text-text">{value}</output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={`${label}, score threshold`}
        className="w-full accent-brand"
      />
      <span className="text-[11px] text-muted">{hint}</span>
    </label>
  );
}

export default function ScreenerPage() {
  const [filters, setFilters] = useState<ScreenerFilters>(DEFAULT_SCREENER_FILTERS);
  const [pools, setPools] = useState<NormalizedPool[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState(0);
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(() => loadWatchlist());
  // Filters start open on desktop, collapsed on phones so the results
  // are visible without scrolling past six selects.
  const [filtersOpen, setFiltersOpen] = useState(true);
  // Score-settings sliders (Stage 2): weights in percent + Buy/Watch
  // lines. The recorded config never changes — these build a per-call
  // override (buildScoreConfig) and the page re-scores client-side.
  const [weightsPct, setWeightsPct] = useState<ScoreWeightsPct>(DEFAULT_SCORE_WEIGHTS_PCT);
  const [buyAt, setBuyAt] = useState<number>(DEFAULT_BUY_AT);
  const [watchAt, setWatchAt] = useState<number>(DEFAULT_WATCH_AT);
  // The one shared candidate selection (score rows ↔ decision log ↔
  // checks cards ↔ scatter ↔ Telegram preview in Stage 3).
  const [selectedPool, setSelectedPool] = useState<string | null>(null);
  // Run status reported up by ScreenerVerdict (stepper, screen tags).
  const [verdictStatus, setVerdictStatus] = useState<VerdictStatus | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time viewport check on mount: collapse the filter panel on phones.
    if (window.matchMedia('(max-width: 639px)').matches) setFiltersOpen(false);
  }, []);

  const fetchPools = useCallback(async (f: ScreenerFilters) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('minLiquidity', String(f.minLiquidity ?? 0));
      params.set('minVolume24h', String(f.minVolume24h ?? 0));
      params.set('minFdv', String(f.minFdv ?? 0));
      params.set('maxAgeHours', String(f.maxAgeHours ?? 0));
      params.set('sort', f.sort ?? DEFAULT_SCREENER_FILTERS.sort);
      if (f.dex) params.set('dex', f.dex);
      if (f.checks !== undefined && f.checks.length > 0) params.set('checks', f.checks.join(','));
      params.set('page', String(f.page ?? 1));
      const res = await fetch(`/api/screener?${params.toString()}`);
      const json = (await res.json()) as { data?: NormalizedPool[]; error?: string; message?: string };
      if (json.error || !json.data) throw new Error(json.message || json.error || 'No data');
      setPools(json.data);
      setLastUpdated(Date.now());
    } catch (err) {
      setPools([]);
      setError(err instanceof Error ? err.message : 'Failed to load pools');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data-load fetch: setState here drives the loading/results state for the awaited megafilter response, same pattern as the token detail page.
    void fetchPools(filters);
  }, [filters, fetchPools]);

  const update = useCallback((patch: Partial<ScreenerFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch, page: patch.page ?? 1 }));
  }, []);

  const toggleCheck = useCallback((check: ScreenerCheck) => {
    setFilters((prev) => {
      const checks = prev.checks ?? [];
      return {
        ...prev,
        checks: checks.includes(check) ? checks.filter((c) => c !== check) : [...checks, check],
        page: 1,
      };
    });
  }, []);

  const onStarClick = useCallback((pool: NormalizedPool) => {
    setWatchlist((prev) => toggleEntry(prev, entryFromPool(pool)));
  }, []);

  const isStarred = useCallback((addr: string) => isInWatchlist(watchlist, addr), [watchlist]);

  const customConfig = useMemo(
    () => buildScoreConfig(weightsPct, buyAt, watchAt),
    [weightsPct, buyAt, watchAt],
  );

  const scoreDirty =
    JSON.stringify(weightsPct) !== JSON.stringify(DEFAULT_SCORE_WEIGHTS_PCT) ||
    buyAt !== DEFAULT_BUY_AT ||
    watchAt !== DEFAULT_WATCH_AT;

  const onBuyChange = useCallback(
    (value: number) => {
      const next = clampThresholds({ buyAt: value, watchAt }, 'buy');
      setBuyAt(next.buyAt);
      setWatchAt(next.watchAt);
    },
    [watchAt],
  );

  const onWatchChange = useCallback(
    (value: number) => {
      const next = clampThresholds({ buyAt, watchAt: value }, 'watch');
      setBuyAt(next.buyAt);
      setWatchAt(next.watchAt);
    },
    [buyAt],
  );

  const resetScoreSettings = useCallback(() => {
    setWeightsPct(DEFAULT_SCORE_WEIGHTS_PCT);
    setBuyAt(DEFAULT_BUY_AT);
    setWatchAt(DEFAULT_WATCH_AT);
  }, []);

  const handleVerdictStatus = useCallback((status: VerdictStatus) => {
    setVerdictStatus(status);
  }, []);

  // A new screen result clears the selection and the run status —
  // they belong to the previous page of pools.
  const poolsKey = pools.map((p) => p.address).join(',');
  const prevPoolsKeyRef = useRef(poolsKey);
  useEffect(() => {
    if (prevPoolsKeyRef.current === poolsKey) return;
    prevPoolsKeyRef.current = poolsKey;
    setSelectedPool(null);
    setVerdictStatus(null);
  }, [poolsKey]);

  const hasMore = pools.length >= PAGE_SIZE;

  // Decision scores for the current page, computed client-side from
  // the fields the megafilter already returned — no extra calls.
  // The slider config is the override; the defaults are the recorded
  // config, so with untouched sliders this is exactly the old score.
  const scoredPools = useMemo(
    () => scoreScreenedPools(pools, customConfig),
    [pools, customConfig],
  );

  // Screen-row statuses for the current page (pick / dupe / cap /
  // base), from the decision-log addresses the verdict reported up.
  const rows = useMemo(
    () => screenRows(pools, new Set(verdictStatus?.topAddresses ?? [])),
    [pools, verdictStatus],
  );

  // Top-8 for the Telegram preview, in the same decision-log order
  // as the verdict (Buy → Watch → Avoid, score desc). Light scores
  // from this page — the preview shares the selection, not a copy.
  // The verdict's top-8 is the authority (it re-scores with full
  // checks and dedupes per token): the preview defaults to its
  // first candidate and lists exactly its pools, in its order.
  // Before the verdict reports, fall back to the light top-8.
  const telegramTop = useMemo(() => {
    const light = topDecisionCandidates(scoredPools);
    const topAddrs = verdictStatus?.topAddresses;
    if (topAddrs && topAddrs.length > 0) {
      const byAddr = new Map(light.map((s) => [s.pool.address, s]));
      const fromVerdict = topAddrs
        .map((a) => byAddr.get(a))
        .filter((s): s is ScoredPool => s !== undefined);
      if (fromVerdict.length > 0) return fromVerdict;
    }
    return light;
  }, [scoredPools, verdictStatus]);
  const rowByAddress = useMemo(
    () => new Map(rows.map((r) => [r.pool.address, r.status])),
    [rows],
  );

  // Stepper state (live run status, not a replay).
  const checksSummary = verdictStatus?.checks ?? { loading: 0, full: 0, partial: 0, failed: 0 };
  const decisions = verdictStatus?.decisions ?? null;
  // What the Alert step means, with the BUY count it acts on: the
  // number here is a count of BUY candidates, never a count of
  // messages — the cron sends BUY only (6h cooldown per token,
  // cap 20/day) and the screener itself never sends anything.
  const alertNote =
    verdictStatus === null
      ? 'Waiting for the run…'
      : decisions !== null && decisions.buy > 0
        ? `${decisions.buy} BUY — cron mengirim BUY saja (cooldown 6 jam, cap 20/hari)`
        : 'Tidak ada BUY di run ini — tidak ada yang dikirim';
  const steps: { label: string; state: StepState; note: string }[] = [
    {
      label: 'Screen',
      state: loading ? 'current' : error || pools.length === 0 ? 'waiting' : 'done',
      note: loading ? 'Fetching megafilter…' : pools.length > 0 ? `${pools.length} pools` : 'No pools',
    },
    {
      label: 'Checks',
      state:
        checksSummary.loading > 0
          ? 'current'
          : checksSummary.full + checksSummary.partial > 0
            ? 'done'
            : 'waiting',
      note:
        checksSummary.full + checksSummary.partial > 0
          ? `${checksSummary.full} full · ${checksSummary.partial} partial`
          : 'Auto-runs for the top candidate',
    },
    {
      label: 'Score',
      state: loading ? 'current' : scoredPools.length > 0 ? 'done' : 'waiting',
      note: scoredPools.length > 0 ? `${scoredPools.length} scored` : '—',
    },
    {
      label: 'Decide',
      state:
        verdictStatus !== null && verdictStatus.topAddresses.length > 0
          ? 'done'
          : loading
            ? 'current'
            : 'waiting',
      note: decisions
        ? `${decisions.buy} BUY · ${decisions.watch} WATCH · ${decisions.avoid} AVOID`
        : '—',
    },
    { label: 'Alert', state: 'info', note: alertNote },
  ];
  const statusLine = loading
    ? 'Screening… fetching the megafilter.'
    : error
      ? 'Screen failed — see the error below.'
      : `Screen done · ${pools.length} pools · Checks: ${checksSummary.full} full, ${checksSummary.partial} partial, ${checksSummary.loading} running · Score: ${scoredPools.length} scored · Decide: ${
          decisions ? `${decisions.buy} BUY · ${decisions.watch} WATCH · ${decisions.avoid} AVOID` : '—'
        } · Alert: ${alertNote}`;

  // Filters that differ from the defaults, for the collapsed summary.
  const activeFilters: string[] = [];
  if ((filters.minLiquidity ?? 0) > 0 && filters.minLiquidity !== DEFAULT_SCREENER_FILTERS.minLiquidity) {
    activeFilters.push(`Liq ${money(filters.minLiquidity ?? 0)}`);
  }
  if ((filters.minVolume24h ?? 0) > 0 && filters.minVolume24h !== DEFAULT_SCREENER_FILTERS.minVolume24h) {
    activeFilters.push(`Vol ${money(filters.minVolume24h ?? 0)}`);
  }
  if ((filters.minFdv ?? 0) > 0) activeFilters.push(`FDV ${money(filters.minFdv ?? 0)}`);
  if ((filters.maxAgeHours ?? 0) > 0) {
    activeFilters.push(AGE_OPTIONS.find((o) => o.value === filters.maxAgeHours)?.label ?? 'Age');
  }
  if (filters.dex) activeFilters.push(SCREENER_DEXES.find((d) => d.value === filters.dex)?.label ?? filters.dex);
  if (filters.sort && filters.sort !== DEFAULT_SCREENER_FILTERS.sort) {
    activeFilters.push(SCREENER_SORTS.find((s) => s.value === filters.sort)?.label ?? filters.sort);
  }
  if ((filters.checks ?? []).length > 0) activeFilters.push(`${filters.checks?.length} check${(filters.checks?.length ?? 0) > 1 ? 's' : ''}`);

  return (
    <div className="min-h-screen">
      <Header
        onRefresh={() => void fetchPools(filters)}
        lastUpdated={lastUpdated}
        watchlistCount={watchlist.length}
      />
      <main className="mx-auto max-w-7xl space-y-4 overflow-x-hidden px-4 py-6 sm:space-y-6 sm:px-6">
        <section aria-label="Screener" className="glass-card p-6">
          <p className="section-title">Screener</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Find pools that match your rules</h1>
          <p className="mt-1 text-sm text-muted">
            Filter Solana pools by liquidity, volume, FDV, age and safety checks — powered by the CoinGecko
            megafilter. Results update as you change a filter.
          </p>

          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            aria-controls="screener-filters"
            className="mt-5 flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-border bg-overlay px-4 py-2.5 text-left text-sm font-semibold text-text transition-colors hover:bg-surface-2"
          >
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <span>Filters</span>
              {activeFilters.length > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-bold text-on-brand">
                  {activeFilters.length}
                </span>
              )}
              {!filtersOpen && activeFilters.length > 0 && (
                <span className="truncate text-xs font-normal text-muted">{activeFilters.join(' · ')}</span>
              )}
              {!filtersOpen && activeFilters.length === 0 && (
                <span className="truncate text-xs font-normal text-muted">Liq $10k+ · Vol $10k+ · 24h volume</span>
              )}
            </span>
            <span aria-hidden="true" className="shrink-0 text-muted">{filtersOpen ? '▲' : '▼'}</span>
          </button>

          <div id="screener-filters" hidden={!filtersOpen}>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <FilterField label="Min liquidity">
              <select
                className={selectClass}
                value={filters.minLiquidity ?? 0}
                onChange={(e) => update({ minLiquidity: Number(e.target.value) })}
                aria-label="Minimum liquidity"
              >
                {LIQUIDITY_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {money(v)}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Min 24h volume">
              <select
                className={selectClass}
                value={filters.minVolume24h ?? 0}
                onChange={(e) => update({ minVolume24h: Number(e.target.value) })}
                aria-label="Minimum 24h volume"
              >
                {VOLUME_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {money(v)}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Min FDV">
              <select
                className={selectClass}
                value={filters.minFdv ?? 0}
                onChange={(e) => update({ minFdv: Number(e.target.value) })}
                aria-label="Minimum FDV"
              >
                {FDV_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {money(v)}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Pool age">
              <select
                className={selectClass}
                value={filters.maxAgeHours ?? 0}
                onChange={(e) => update({ maxAgeHours: Number(e.target.value) })}
                aria-label="Maximum pool age"
              >
                {AGE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Sort by">
              <select
                className={selectClass}
                value={filters.sort ?? DEFAULT_SCREENER_FILTERS.sort}
                onChange={(e) => update({ sort: e.target.value as ScreenerSort })}
                aria-label="Sort results by"
              >
                {SCREENER_SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Launchpad / DEX">
              <select
                className={selectClass}
                value={filters.dex ?? ''}
                onChange={(e) => update({ dex: e.target.value })}
                aria-label="Filter by launchpad or DEX"
              >
                {SCREENER_DEXES.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </FilterField>
          </div>

          <div className="mt-4 flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={(filters.checks ?? []).includes('no_honeypot')}
                onChange={() => toggleCheck('no_honeypot')}
                className="h-5 w-5 shrink-0 accent-brand"
              />
              No honeypot
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={(filters.checks ?? []).includes('good_gt_score')}
                onChange={() => toggleCheck('good_gt_score')}
                className="h-5 w-5 shrink-0 accent-brand"
              />
              Good GT score
            </label>
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_SCREENER_FILTERS)}
              className="btn-ghost mt-2 min-h-11 justify-center sm:ml-auto sm:mt-0"
            >
              Reset filters
            </button>
          </div>
          </div>
        </section>

        <RunStepper steps={steps} statusLine={statusLine} />

        {loading ? (
          <SkeletonTable />
        ) : error ? (
          <section className="glass-card p-6" aria-label="Screener error">
            <p className="font-semibold text-down">Could not load pools</p>
            <p className="mt-1 text-sm text-muted">{error}</p>
            <p className="mt-2 text-xs text-muted">
              The screener needs the CoinGecko megafilter (Analyst plan and above). If the key on the server
              does not include it, this section stays unavailable.
            </p>
          </section>
        ) : pools.length === 0 ? (
          <section className="glass-card p-6 text-center" aria-label="No results">
            <p className="font-semibold">No pools match these filters</p>
            <p className="mt-1 text-sm text-muted">Loosen a filter — lower the minimums or widen the age range.</p>
          </section>
        ) : (
          <section aria-label="Screener results" className="space-y-4 sm:space-y-6">
            <section aria-label="Score settings" className="glass-card p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="section-title">Score settings</p>
                  <h2 className="mt-1 text-lg font-bold">Tune the weights and lines</h2>
                  <p className="mt-1 text-sm text-muted">
                    Re-scores instantly from the data already on the page — no new CoinGecko calls. Weights
                    are normalised, so they don&apos;t have to add up to 100. The recorded settings in{' '}
                    <code>src/lib/screen-score.ts</code> never change.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetScoreSettings}
                  disabled={!scoreDirty}
                  className="btn-ghost min-h-11 px-4 disabled:opacity-40"
                >
                  Reset
                </button>
              </div>
              <p className="mt-2 text-xs font-semibold" aria-live="polite">
                {scoreDirty ? (
                  <span className="text-amber-300">Changed from the recorded settings</span>
                ) : (
                  <span className="text-muted">Recorded settings</span>
                )}
              </p>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <WeightSlider
                  label="Safety"
                  value={weightsPct.safety}
                  onChange={(v) => setWeightsPct((p) => ({ ...p, safety: v }))}
                />
                <WeightSlider
                  label="Smart money"
                  value={weightsPct.smartMoney}
                  onChange={(v) => setWeightsPct((p) => ({ ...p, smartMoney: v }))}
                />
                <WeightSlider
                  label="Momentum"
                  value={weightsPct.momentum}
                  onChange={(v) => setWeightsPct((p) => ({ ...p, momentum: v }))}
                />
                <WeightSlider
                  label="Liquidity"
                  value={weightsPct.liquidity}
                  onChange={(v) => setWeightsPct((p) => ({ ...p, liquidity: v }))}
                />
              </div>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <ThresholdSlider
                  label="Buy from"
                  value={buyAt}
                  min={30}
                  max={95}
                  hint="BUY at or above this score. Dragging it below Watch moves Watch down with it."
                  onChange={onBuyChange}
                />
                <ThresholdSlider
                  label="Watch from"
                  value={watchAt}
                  min={10}
                  max={90}
                  hint="WATCH at or above this score. Dragging it above Buy moves Buy up with it."
                  onChange={onWatchChange}
                />
              </div>
            </section>

            <ScreenerVerdict
              scored={scoredPools}
              config={customConfig}
              selectedPool={selectedPool}
              onSelect={setSelectedPool}
              onStatus={handleVerdictStatus}
            />
            <ScreenerTelegramPreview
              scored={telegramTop}
              selectedPool={selectedPool}
              onSelect={setSelectedPool}
            />
            <ScreenerScatter
              pools={pools}
              topAddresses={new Set(verdictStatus?.topAddresses ?? [])}
              selected={selectedPool}
              onSelect={setSelectedPool}
            />
            {/* Desktop: the full sortable table. */}
            <div className="hidden sm:block">
              <TokenTable
                pools={pools}
                columns={['token', 'price', 'change24h', 'volume24h', 'liquidity', 'fdv', 'age']}
                onStarClick={onStarClick}
                isStarred={isStarred}
              />
            </div>
            {/* Mobile: one card per pool — a wide table is unreadable on a phone. */}
            <ul className="space-y-3 sm:hidden">
              {pools.map((pool) => {
                const token = pool.base_token;
                const { text: changeText, color: changeColor } = formatPercent(pool.price_change_percentage_24h);
                const starred = isStarred(pool.address);
                const rowStatus = rowByAddress.get(pool.address);
                return (
                  <li key={pool.id} className="rounded-xl border border-border bg-surface-2 p-4">
                    <div className="flex items-center gap-3">
                      <CardAvatar pool={pool} />
                      <Link href={`/token/${pool.address}`} className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-text">{token?.name ?? 'Unknown Token'}</span>
                        <span className="block text-xs text-muted">
                          {(token?.symbol ?? 'UNKNOWN').toUpperCase()}
                          {pool.dex ? ` · ${pool.dex}` : ''}
                        </span>
                      </Link>
                      {rowStatus && (
                        <span
                          title={SCREEN_ROW_TAG[rowStatus].hint}
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide ${
                            rowStatus === 'pick'
                              ? 'bg-brand text-on-brand'
                              : rowStatus === 'dupe'
                                ? 'bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/40'
                                : 'bg-overlay text-muted ring-1 ring-border'
                          }`}
                        >
                          {SCREEN_ROW_TAG[rowStatus].label}
                        </span>
                      )}
                      <StarButton
                        filled={starred}
                        onClick={() => onStarClick(pool)}
                        label={starred ? `Remove ${token?.symbol ?? 'token'} from watchlist` : `Add ${token?.symbol ?? 'token'} to watchlist`}
                      />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                      <div>
                        <p className="text-xs uppercase tracking-wider text-muted">Price</p>
                        <p className="font-mono tabular-nums text-text">{formatPriceFull(pool.price_usd)}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wider text-muted">24h change</p>
                        <p className="mt-1">
                          <span className={changeColor === 'green' ? 'pill-up' : changeColor === 'red' ? 'pill-down' : 'pill-flat'}>
                            {changeColor === 'green' ? '▲ ' : changeColor === 'red' ? '▼ ' : ''}
                            {changeText}
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wider text-muted">Volume 24h</p>
                        <p className="font-mono tabular-nums text-body">{formatLargeNumber(pool.volume_usd_24h)}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wider text-muted">Liquidity</p>
                        <p className="font-mono tabular-nums text-body">{formatLargeNumber(pool.liquidity_usd)}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wider text-muted">FDV</p>
                        <p className="font-mono tabular-nums text-body">{formatLargeNumber(pool.fdv_usd)}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wider text-muted">Age</p>
                        <p className="text-body">{formatAge(pool.created_at)}</p>
                      </div>
                    </div>
                    <Link href={`/token/${pool.address}`} className="mt-3 flex min-h-11 items-center justify-center rounded-lg border border-border text-sm font-semibold text-text transition-colors hover:bg-overlay">
                      View token →
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-center text-xs text-muted sm:text-left">
                Page {filters.page ?? 1} · {pools.length} pools
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-ghost min-h-11 flex-1 justify-center px-5 sm:flex-none"
                  disabled={(filters.page ?? 1) <= 1}
                  onClick={() => setFilters((prev) => ({ ...prev, page: (prev.page ?? 1) - 1 }))}
                >
                  ← Previous
                </button>
                <button
                  type="button"
                  className="btn-ghost min-h-11 flex-1 justify-center px-5 sm:flex-none"
                  disabled={!hasMore}
                  onClick={() => setFilters((prev) => ({ ...prev, page: (prev.page ?? 1) + 1 }))}
                >
                  Next →
                </button>
              </div>
            </div>

            <section aria-label="Screen — why these pools" className="glass-card p-6">
              <p className="section-title">Screen</p>
              <h2 className="mt-1 text-lg font-bold">Why these pools were — or weren&apos;t — checked</h2>
              <p className="mt-1 text-sm text-muted">
                Every row of this page, in screen order. “Checked” means the pool is in the top-8 decision
                log above; the rest were skipped for the reason on the tag — not silently.
              </p>
              <ul className="mt-3 divide-y divide-border">
                {rows.map(({ pool, status }) => (
                  <li key={pool.address} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate font-medium text-text">
                      {pool.base_token?.name ?? 'Unknown Token'}{' '}
                      <span className="text-muted">
                        {(pool.base_token?.symbol ?? 'UNKNOWN').toUpperCase()}
                      </span>
                    </span>
                    {pool.dex && <span className="text-xs text-muted">{pool.dex}</span>}
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide ${
                        status === 'pick'
                          ? 'bg-brand text-on-brand'
                          : status === 'dupe'
                            ? 'bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/40'
                            : 'bg-overlay text-muted ring-1 ring-border'
                      }`}
                    >
                      {SCREEN_ROW_TAG[status].label}
                    </span>
                    <span className="w-full text-xs text-muted sm:w-auto">{SCREEN_ROW_TAG[status].hint}</span>
                  </li>
                ))}
              </ul>
            </section>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
