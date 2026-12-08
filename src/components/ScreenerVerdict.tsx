'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { formatLargeNumber, formatPercent } from '@/lib/format';
import {
  logEntry,
  SCREEN_SCORE_CONFIG,
  scorePoolFull,
  type FullChecksResult,
  type ScreenChecks,
  type ScreenScoreConfig,
  type ScreenSegmentId,
} from '@/lib/screen-score';
import {
  topDecisionCandidates,
  type ScoredPool,
} from '@/lib/screener';
import { detectLookalike } from '@/lib/token-quality';
import { ScreenerChecks } from '@/components/ScreenerChecks';

/** Segment colors: brand green for Safety, then blue / amber / violet. */
const SEGMENT_COLORS: Record<ScreenSegmentId, string> = {
  safety: '#16C784',
  smartMoney: '#58a6ff',
  momentum: '#f5b13d',
  liquidity: '#a78bfa',
};

const DECISION_STYLE: Record<string, { badge: string; label: string }> = {
  BUY: { badge: 'bg-gradient-to-r from-solana to-solana-green text-white', label: 'BUY' },
  WATCH: { badge: 'bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/40', label: 'WATCH' },
  AVOID: { badge: 'bg-red-500/15 text-red-400 ring-1 ring-red-500/40', label: 'AVOID' },
};

function TokenAvatar({ pool }: { pool: ScoredPool['pool'] }) {
  const [failed, setFailed] = useState(false);
  const token = pool.base_token;
  if (token?.image && !failed) {
    return (
      <Image
        src={token.image}
        alt=""
        width={36}
        height={36}
        unoptimized
        onError={() => setFailed(true)}
        className="h-9 w-9 shrink-0 rounded-full bg-surface-2 object-cover ring-1 ring-border"
      />
    );
  }
  const initial = (token?.symbol?.[0] ?? token?.name?.[0] ?? '?').toUpperCase();
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-overlay text-sm font-bold text-body ring-1 ring-border">
      {initial}
    </span>
  );
}

/**
 * Segmented 0-100 bar: each segment is weight-wide, filled to its
 * score — with the Watch (amber) and Buy (green) threshold lines on
 * top, at their % positions (recipe §3.8). The lines move with the
 * sliders, because the totals are always 0–100 whatever the weights.
 */
function SegmentedBar({ scored, buyAt, watchAt }: { scored: ScoredPool; buyAt: number; watchAt: number }) {
  return (
    <div className="relative">
      <div
        className="flex h-2.5 w-full overflow-hidden rounded-full bg-overlay"
        role="img"
        aria-label={`Score ${scored.score.total} out of 100: ${scored.score.segments
          .map((s) => `${s.label} ${s.score}`)
          .join(', ')}. Watch line ${watchAt}, Buy line ${buyAt}.`}
      >
        {scored.score.segments.map((s) => (
          <div
            key={s.id}
            className="relative h-full shrink-0"
            style={{ width: `${s.weight * 100}%`, backgroundColor: `${SEGMENT_COLORS[s.id]}33` }}
            title={`${s.label}: ${s.score}/100 (weight ${Math.round(s.weight * 100)}%)`}
          >
            <div
              className="h-full"
              style={{ width: `${s.score}%`, backgroundColor: SEGMENT_COLORS[s.id] }}
            />
          </div>
        ))}
      </div>
      <div
        className="pointer-events-none absolute -top-1 -bottom-1 w-0.5 bg-[#F0B90B]"
        style={{ left: `${watchAt}%` }}
        title={`Watch line: ${watchAt}`}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -top-1 -bottom-1 w-0.5 bg-brand"
        style={{ left: `${buyAt}%` }}
        title={`Buy line: ${buyAt}`}
        aria-hidden="true"
      />
    </div>
  );
}

/** Per-pool state of the on-demand full checks (route /api/screener/checks). */
export type ChecksStatus = 'idle' | 'loading' | 'full' | 'partial' | 'timeout' | 'unavailable' | 'error';

export interface ChecksState {
  status: ChecksStatus;
  /** Which checks calls failed (e.g. ['traders']); empty when all succeeded. */
  failed: string[];
}

const CHECKS_STATUS_LABEL: Record<Exclude<ChecksStatus, 'idle' | 'loading'>, string> = {
  full: 'Full checks',
  partial: 'Full checks (partial)',
  timeout: 'Checks timed out',
  unavailable: 'Checks unavailable',
  error: 'Checks failed to load',
};

/** Run status reported up to the page (stepper + screen tags + alert line). */
export interface VerdictStatus {
  /** Pool addresses in the decision log, in Buy → Watch → Avoid order. */
  topAddresses: string[];
  checks: { loading: number; full: number; partial: number; failed: number };
  decisions: { buy: number; watch: number; avoid: number };
}

/** The checks route returns the score plus the raw checks data. */
interface ChecksResponse {
  data?: FullChecksResult & { checksData?: ScreenChecks | null };
  error?: string;
}

function CandidateCard({
  scored,
  checks,
  buyAt,
  watchAt,
  selected,
  onSelect,
  onRunChecks,
}: {
  scored: ScoredPool;
  checks: ChecksState;
  buyAt: number;
  watchAt: number;
  selected: boolean;
  onSelect: () => void;
  onRunChecks: () => void;
}) {
  const { pool, score } = scored;
  const [showLog, setShowLog] = useState(false);
  const logId = useId();
  const token = pool.base_token;
  const symbol = (token?.symbol ?? 'UNKNOWN').toUpperCase();
  const decision = DECISION_STYLE[score.decision];
  // Impersonation flag (same check as the market table). The card stays
  // visible; the decision is AVOID via the hard gate in screen-score.ts,
  // and this badge is the visual flag.
  const lookalike = detectLookalike(token?.symbol);
  const { text: changeText, color: changeColor } = formatPercent(pool.price_change_percentage_24h);
  const entry = useMemo(() => logEntry(score, pool), [score, pool]);
  const logTime = entry.at.slice(11, 19);

  return (
    <article
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a,button')) return;
        onSelect();
      }}
      className={`rounded-xl border bg-surface-2 p-4 ${selected ? 'border-solana ring-1 ring-solana' : 'border-border'}`}
      aria-label={`${symbol} — ${score.decision} ${score.total}`}
    >
      <div className="flex items-start gap-3">
        <TokenAvatar pool={pool} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/token/${pool.address}`} className="truncate font-semibold text-text hover:underline">
              {token?.name ?? 'Unknown Token'}
            </Link>
            <span className="text-xs text-muted">{symbol}</span>
            {lookalike && (
              <span
                title="This symbol looks like a well-known token but uses non-Latin lookalike characters — possible impersonation."
                className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300 ring-1 ring-amber-400/40"
              >
                Possible impersonation
              </span>
            )}
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide ${decision.badge}`}
            >
              {decision.label}
            </span>
            {selected && (
              <span className="rounded-full bg-gradient-to-r from-solana to-solana-green px-2 py-0.5 text-[11px] font-bold tracking-wide text-white">
                Selected
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {formatLargeNumber(pool.liquidity_usd)} liquidity · {formatLargeNumber(pool.volume_usd_24h)} vol
            24h ·{' '}
            <span className={changeColor === 'green' ? 'text-brand' : changeColor === 'red' ? 'text-down' : ''}>
              {changeText}
            </span>
          </p>
          {score.headline && (
            <p className="mt-1 text-xs font-medium text-text">{score.headline}</p>
          )}
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-xl font-bold tabular-nums text-text">{score.total}</p>
          <p className="text-[11px] text-muted">/ 100</p>
        </div>
      </div>

      <div
        className="mt-3 cursor-pointer rounded"
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        aria-label={`Select ${symbol} for the Telegram preview`}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect();
          }
        }}
      >
        <SegmentedBar scored={scored} buyAt={buyAt} watchAt={watchAt} />
        <ul className="mt-2 space-y-1">
          {score.segments.map((s) => (
            <li key={s.id} className="flex items-start gap-2 text-xs">
              <span
                aria-hidden="true"
                className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: SEGMENT_COLORS[s.id] }}
              />
              <span className="w-24 shrink-0 font-semibold text-text">
                {s.label}{' '}
                <span className="font-mono tabular-nums text-muted">{s.score}</span>
              </span>
              <span className="min-w-0 text-muted">
                {s.reasons[0]}
                {!s.hasData && (
                  <span className="ml-1 rounded bg-overlay px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                    No data
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {checks.status === 'idle' && (
          <>
            <button type="button" onClick={onRunChecks} className="btn-ghost min-h-9 px-3 py-1.5 text-xs">
              Run checks
            </button>
            <span className="text-[11px] text-muted">
              Full checks verify GT score, authorities, top-10 ex-LP, wallet profiles and 6-window momentum
              (up to 6 CoinGecko calls).
            </span>
          </>
        )}
        {checks.status === 'loading' && (
          <span className="text-xs text-muted">Checking… (up to ~12s)</span>
        )}
        {(checks.status === 'full' || checks.status === 'partial') && (
          <>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide ${
                checks.status === 'full'
                  ? 'bg-brand text-on-brand'
                  : 'bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/40'
              }`}
            >
              ✓ {CHECKS_STATUS_LABEL[checks.status]}
            </span>
            {checks.failed.length > 0 && (
              <span className="text-[11px] text-muted">
                {checks.failed.join(', ')} failed — those segments scored neutral.
              </span>
            )}
          </>
        )}
        {(checks.status === 'timeout' || checks.status === 'unavailable' || checks.status === 'error') && (
          <>
            <span className="text-xs text-muted">{CHECKS_STATUS_LABEL[checks.status]} — showing the light score.</span>
            <button type="button" onClick={onRunChecks} className="btn-ghost min-h-9 px-3 py-1.5 text-xs">
              Retry checks
            </button>
          </>
        )}
      </div>

      <div className="mt-3 rounded-lg border border-border bg-overlay px-3 py-2">
        <button
          type="button"
          onClick={() => {
            setShowLog((v) => !v);
            onSelect();
          }}
          aria-expanded={showLog}
          aria-controls={logId}
          className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-xs font-semibold text-text"
        >
          Decision log — {score.triggeredRules.length} rule{score.triggeredRules.length === 1 ? '' : 's'} fired
          <svg
            viewBox="0 0 24 24"
            className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${showLog ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
          </svg>
        </button>
        <div className="collapse-panel" data-open={showLog} id={logId}>
          <div className="collapse-inner">
            <p className="mt-2 text-xs text-muted">
              <time className="font-mono tabular-nums text-text">{logTime}Z</time>
              {' — '}
              <span className="font-semibold text-text">{score.rule}</span>
            </p>
            <ul className="mt-2 space-y-1.5 text-xs text-muted">
              {score.segments.map((s) => (
                <li key={s.id}>
                  <span className="font-semibold text-text">
                    {s.label} {s.score}
                  </span>
                  {': '}
                  {s.reasons.join('; ')}
                </li>
              ))}
            </ul>
            {score.momentumFallback && (
              <p className="mt-2 text-[11px] text-muted">
                Momentum fell back to the 24h formula — this pool has no per-window data in the megafilter
                response.
              </p>
            )}
            <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded border border-border bg-surface-2 p-2 font-mono text-[11px] leading-relaxed text-muted">
              {JSON.stringify(entry)}
            </pre>
          </div>
        </div>
      </div>
    </article>
  );
}

export function ScreenerVerdict({
  scored,
  config,
  selectedPool,
  onSelect,
  onStatus,
}: {
  scored: ScoredPool[];
  /** Slider config — the effective scores below are re-computed with it. */
  config: ScreenScoreConfig;
  /** The one shared selection (page state): score rows, log and checks cards all use it. */
  selectedPool: string | null;
  onSelect: (poolAddress: string | null) => void;
  /** Reports the run status up to the page (stepper, screen tags, alert line). */
  onStatus?: (status: VerdictStatus) => void;
}) {
  const [showMethod, setShowMethod] = useState(false);
  const methodId = useId();
  /** Raw checks data per pool — kept so the full score can be
   * re-computed client-side when the sliders move, with no new call. */
  const [fullChecks, setFullChecks] = useState<Record<string, ScreenChecks>>({});
  const [checksState, setChecksState] = useState<Record<string, ChecksState>>({});

  const runChecks = useCallback(async (poolAddress: string) => {
    setChecksState((prev) => ({ ...prev, [poolAddress]: { status: 'loading', failed: [] } }));
    try {
      const res = await fetch(`/api/screener/checks?pool=${encodeURIComponent(poolAddress)}`);
      const json = (await res.json()) as ChecksResponse;
      if (!res.ok || !json.data) throw new Error(json.error ?? 'Checks failed');
      const data = json.data;
      if (data.checksData) {
        setFullChecks((prev) => ({ ...prev, [poolAddress]: data.checksData as ScreenChecks }));
      }
      setChecksState((prev) => ({
        ...prev,
        [poolAddress]: { status: data.checks, failed: data.failed ?? [] },
      }));
    } catch {
      setChecksState((prev) => ({ ...prev, [poolAddress]: { status: 'error', failed: [] } }));
    }
  }, []);

  // Effective scores: the full score (re-computed from the stored
  // checks data with the current slider config) replaces the light
  // one once its checks return. Ordered Buy → Watch → Avoid, score
  // desc in-group (shared helper — the page uses the same order).
  // `now` is fixed per mount: it only feeds raw.ageDays in the full
  // score (the total never depends on the clock), so re-renders must
  // not move it. State (not a ref) so reading it during render is
  // allowed.
  const [now] = useState(() => Date.now());
  const top = useMemo(() => {
    const effective = scored.map((s) => {
      const checksData = fullChecks[s.pool.address];
      return {
        ...s,
        score: checksData ? scorePoolFull(s.pool, checksData, now, config) : s.score,
      };
    });
    return topDecisionCandidates(effective);
  }, [scored, fullChecks, config, now]);
  const firstAddress = top[0]?.pool.address;

  // New screen results (filters/page change) reset the per-pool
  // checks — a full score from the old list must not survive.
  const scoredKey = scored.map((s) => s.pool.address).join(',');
  const prevScoredKeyRef = useRef(scoredKey);
  useEffect(() => {
    if (prevScoredKeyRef.current === scoredKey) return;
    prevScoredKeyRef.current = scoredKey;
    setFullChecks({});
    setChecksState({});
  }, [scoredKey]);

  // The #1 candidate runs its full checks automatically on open; the
  // rest wait for "Run checks". The guard (no state yet for this pool)
  // is what stops this from re-firing when a full score re-orders
  // the list and a different pool becomes #1 — that pool then gets
  // exactly one automatic run too, and no pool is ever run twice.
  useEffect(() => {
    if (firstAddress && !checksState[firstAddress] && !fullChecks[firstAddress]) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- data-load effect: auto-run the top candidate's full checks once on open, same pattern as the token detail page.
      void runChecks(firstAddress);
    }
  }, [firstAddress, checksState, fullChecks, runChecks]);

  // Report the run status up to the page. Keyed so the callback only
  // fires when the summary actually changes (the parent setState
  // would otherwise re-render this component and re-fire the effect).
  const statusSummary = useMemo<VerdictStatus>(() => {
    const checks = { loading: 0, full: 0, partial: 0, failed: 0 };
    for (const st of Object.values(checksState)) {
      if (st.status === 'loading') checks.loading += 1;
      else if (st.status === 'full') checks.full += 1;
      else if (st.status === 'partial') checks.partial += 1;
      else if (st.status === 'timeout' || st.status === 'unavailable' || st.status === 'error') {
        checks.failed += 1;
      }
    }
    return {
      topAddresses: top.map((s) => s.pool.address),
      checks,
      decisions: {
        buy: top.filter((s) => s.score.decision === 'BUY').length,
        watch: top.filter((s) => s.score.decision === 'WATCH').length,
        avoid: top.filter((s) => s.score.decision === 'AVOID').length,
      },
    };
  }, [top, checksState]);
  const statusKey = JSON.stringify(statusSummary);
  const prevStatusKeyRef = useRef('');
  useEffect(() => {
    if (!onStatus) return;
    if (prevStatusKeyRef.current === statusKey) return;
    prevStatusKeyRef.current = statusKey;
    onStatus(statusSummary);
  }, [statusKey, statusSummary, onStatus]);

  if (top.length === 0) return null;
  const { buy, watch, avoid } = statusSummary.decisions;
  const buyAt = config.decisions.buyAt;
  const watchAt = config.decisions.watchAt;
  const checkedTop = top.filter((s) => fullChecks[s.pool.address]);

  return (
    <section aria-label="Screener decisions" className="glass-card p-6">
      <p className="section-title">Decision log</p>
      <h2 className="mt-1 font-display text-xl font-bold">Top {top.length} candidates, scored</h2>
      <p className="mt-1 text-sm text-muted">
        <span className="font-semibold text-brand">{buy} BUY</span>
        {' · '}
        <span className="font-semibold text-amber-300">{watch} WATCH</span>
        {' · '}
        <span className="font-semibold text-down">{avoid} AVOID</span>
        {' — '}
        ranked by WatchThis score (0–100) from Safety, Smart money, Momentum and Liquidity. The list shows
        the light (megafilter-only) score first; run the full checks on a candidate to re-score it from
        per-token data.
      </p>
      <p className="mt-1 text-xs text-muted">
        Scores and decisions are WatchThis&apos;s own calculation from CoinGecko data — not a CoinGecko
        field, and not financial advice. Do your own research before trading.
      </p>
      <p className="mt-1 text-xs text-muted">
        On each score bar the amber line is Watch ({watchAt}) and the green line is Buy ({buyAt}). Click a
        bar or a card to select that candidate — the selection is shared with the full-checks cards below
        and with the Telegram preview (Stage 3).
      </p>

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        {top.map((s) => (
          <CandidateCard
            key={s.pool.id}
            scored={s}
            checks={checksState[s.pool.address] ?? { status: 'idle', failed: [] }}
            buyAt={buyAt}
            watchAt={watchAt}
            selected={selectedPool === s.pool.address}
            onSelect={() => onSelect(selectedPool === s.pool.address ? null : s.pool.address)}
            onRunChecks={() => void runChecks(s.pool.address)}
          />
        ))}
      </div>

      <div className="mt-6">
        <h3 className="text-base font-bold">Full checks</h3>
        {checkedTop.length === 0 ? (
          <p className="mt-1 text-sm text-muted">
            No full checks yet — the top candidate runs automatically; use “Run checks” on any card above
            to see its security, smart-money and momentum breakdown here.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {checkedTop.map((s) => (
              <ScreenerChecks
                key={s.pool.id}
                pool={s.pool}
                checks={fullChecks[s.pool.address]}
                score={s.score}
                checksStatus={
                  (checksState[s.pool.address]?.status ?? 'partial') as 'full' | 'partial'
                }
                failed={checksState[s.pool.address]?.failed ?? []}
                selected={selectedPool === s.pool.address}
                onSelect={() =>
                  onSelect(selectedPool === s.pool.address ? null : s.pool.address)
                }
              />
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 rounded-lg border border-border bg-overlay px-3 py-2">
        <button
          type="button"
          onClick={() => setShowMethod((v) => !v)}
          aria-expanded={showMethod}
          aria-controls={methodId}
          className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-xs font-semibold text-text"
        >
          How is this score calculated?
          <svg
            viewBox="0 0 24 24"
            className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${showMethod ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
          </svg>
        </button>
        <div className="collapse-panel" data-open={showMethod} id={methodId}>
          <div className="collapse-inner">
            <div className="mt-2 space-y-1 text-xs text-muted">
              <p>
                <strong className="text-text">Recorded settings (changed 8 Dec 2026, from batch-1):</strong>{' '}
                weights Safety {Math.round(SCREEN_SCORE_CONFIG.weights.safety * 100)} / Smart money{' '}
                {Math.round(SCREEN_SCORE_CONFIG.weights.smartMoney * 100)} / Momentum{' '}
                {Math.round(SCREEN_SCORE_CONFIG.weights.momentum * 100)} / Liquidity{' '}
                {Math.round(SCREEN_SCORE_CONFIG.weights.liquidity * 100)}, lines BUY ≥{' '}
                {SCREEN_SCORE_CONFIG.decisions.buyAt} / WATCH ≥ {SCREEN_SCORE_CONFIG.decisions.watchAt}.
                Smart money is now computed from real wallet profiles instead of a neutral 50, so it earns
                its full weight; the thresholds match the trading-screener recipe so scores are comparable.
                Long-tail strictness is now carried by the hard gates instead of a higher BUY line. The
                sliders above override these numbers for this run only — the recorded config in{' '}
                <code>src/lib/screen-score.ts</code> never changes. Current lines: BUY ≥ {buyAt} / WATCH ≥{' '}
                {watchAt}.
              </p>
              <p>
                <strong className="text-text">Light score (shown first, no extra calls):</strong> Safety
                starts at 100 and loses points for thin liquidity (same bands as the token page&apos;s
                Safety Check) and a young pool; Smart money is neutral (50) — top-trader data is per
                token, not per pool. Momentum reads the 24h price change plus the buy share of 24h trades.
                Liquidity reads pool depth plus 24h volume vs liquidity.
              </p>
              <p>
                <strong className="text-text">Full checks (“Run checks”, up to 6 CoinGecko calls per
                token):</strong> Safety is re-scored from Token Info — GT score (35%), mint + freeze
                authority (25%), top-10 holders excluding the LP (25%, full marks at 15%, zero at 60%),
                holder count on a log scale (15%). Smart money profiles the top 3 non-bot traders by
                lifetime PnL (proven/profitable/high-churn/unreliable/unprofitable) and their stance
                (accumulating/holding/exited), plus the share of real top traders still holding.
                Momentum uses the 6 windows from the megafilter (buyers&apos; share 1h+6h, last-hour volume
                vs the 24h hourly average, 6h price trend). Liquidity uses log depth plus turnover — over
                5× turnover scores down (possible wash trading). Pool age is <strong className="text-text">not
                scored</strong> in the full version: the recipe does not score it, and counting it in
                Safety while Liquidity already prices thin pools would double-count it.
              </p>
              <p>
                <strong className="text-text">Hard gates (any one forces AVOID):</strong> mint authority
                still live, freeze authority still live, honeypot, top-10 ex-LP over{' '}
                {SCREEN_SCORE_CONFIG.gates.top10ExLpMaxPct}%, developer holding over{' '}
                {SCREEN_SCORE_CONFIG.gates.developerMaxPct}%, or liquidity under{' '}
                {formatLargeNumber(SCREEN_SCORE_CONFIG.hardGate.minLiquidityUsd)} (a WatchThis addition).
                A check that could not run (endpoint failed or unsupported for the token) scores neutral
                and says so — it is never silently treated as a pass.
              </p>
              <p>
                <strong className="text-text">Not checked:</strong> LP token burn/lock, contract audits,
                and the Solana RPC authorities (full checks use the Token Info strings). Wallet PnL is
                best-effort — a wallet whose PnL endpoint fails simply has no profile. Total = Safety{' '}
                {Math.round(SCREEN_SCORE_CONFIG.weights.safety * 100)}% + Smart money{' '}
                {Math.round(SCREEN_SCORE_CONFIG.weights.smartMoney * 100)}% + Momentum{' '}
                {Math.round(SCREEN_SCORE_CONFIG.weights.momentum * 100)}% + Liquidity{' '}
                {Math.round(SCREEN_SCORE_CONFIG.weights.liquidity * 100)}% at the recorded weights. All thresholds and weights
                live in <code>src/lib/screen-score.ts</code>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
