'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useId, useState } from 'react';
import { formatLargeNumber, formatPercent } from '@/lib/format';
import { SCREEN_SCORE_CONFIG, type ScreenSegmentId } from '@/lib/screen-score';
import type { ScoredPool } from '@/lib/screener';

/** Top candidates shown in the decision log (UX study §d.3). */
const TOP_CANDIDATES = 8;

/** Segment colors: brand green for Safety, then blue / amber / violet. */
const SEGMENT_COLORS: Record<ScreenSegmentId, string> = {
  safety: '#16C784',
  smartMoney: '#58a6ff',
  momentum: '#f5b13d',
  liquidity: '#a78bfa',
};

const DECISION_STYLE: Record<string, { badge: string; label: string }> = {
  BUY: { badge: 'bg-brand text-on-brand', label: 'BUY' },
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

/** Segmented 0-100 bar: each segment is weight-wide, filled to its score. */
function SegmentedBar({ scored }: { scored: ScoredPool }) {
  return (
    <div
      className="flex h-2.5 w-full overflow-hidden rounded-full bg-overlay"
      role="img"
      aria-label={`Score ${scored.score.total} out of 100: ${scored.score.segments
        .map((s) => `${s.label} ${s.score}`)
        .join(', ')}`}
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
  );
}

function CandidateCard({ scored }: { scored: ScoredPool }) {
  const { pool, score } = scored;
  const [showLog, setShowLog] = useState(false);
  const logId = useId();
  const token = pool.base_token;
  const decision = DECISION_STYLE[score.decision];
  const { text: changeText, color: changeColor } = formatPercent(pool.price_change_percentage_24h);

  return (
    <article className="rounded-xl border border-border bg-surface-2 p-4">
      <div className="flex items-start gap-3">
        <TokenAvatar pool={pool} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/token/${pool.address}`} className="truncate font-semibold text-text hover:underline">
              {token?.name ?? 'Unknown Token'}
            </Link>
            <span className="text-xs text-muted">{(token?.symbol ?? 'UNKNOWN').toUpperCase()}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide ${decision.badge}`}
            >
              {decision.label}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {formatLargeNumber(pool.liquidity_usd)} liquidity · {formatLargeNumber(pool.volume_usd_24h)} vol
            24h ·{' '}
            <span className={changeColor === 'green' ? 'text-brand' : changeColor === 'red' ? 'text-down' : ''}>
              {changeText}
            </span>
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-xl font-bold tabular-nums text-text">{score.total}</p>
          <p className="text-[11px] text-muted">/ 100</p>
        </div>
      </div>

      <div className="mt-3">
        <SegmentedBar scored={scored} />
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

      <div className="mt-3 rounded-lg border border-border bg-overlay px-3 py-2">
        <button
          type="button"
          onClick={() => setShowLog((v) => !v)}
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
            <ul className="mt-2 space-y-1.5 text-xs text-muted">
              {score.triggeredRules.map((r, i) => (
                <li key={i} className="flex flex-wrap gap-x-2">
                  <span className="font-semibold text-text">{r.rule}</span>
                  <span className="font-mono tabular-nums">{r.effect}</span>
                  <span className="w-full text-[11px]">{r.detail}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 border-t border-border pt-2 font-mono text-[11px] tabular-nums text-muted">
              Raw: liquidity {formatLargeNumber(score.raw.liquidityUsd)} · volume 24h{' '}
              {formatLargeNumber(score.raw.volume24hUsd)} · change 24h{' '}
              {score.raw.change24hPct === null ? 'n/a' : `${score.raw.change24hPct.toFixed(2)}%`} · buy share{' '}
              {score.raw.buySharePct === null ? 'n/a' : `${score.raw.buySharePct.toFixed(0)}%`} · FDV{' '}
              {formatLargeNumber(score.raw.fdvUsd)} · age{' '}
              {score.raw.ageDays === null ? 'n/a' : `${score.raw.ageDays.toFixed(1)}d`}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              Weights: Safety {Math.round(SCREEN_SCORE_CONFIG.weights.safety * 100)}% · Smart money{' '}
              {Math.round(SCREEN_SCORE_CONFIG.weights.smartMoney * 100)}% · Momentum{' '}
              {Math.round(SCREEN_SCORE_CONFIG.weights.momentum * 100)}% · Liquidity{' '}
              {Math.round(SCREEN_SCORE_CONFIG.weights.liquidity * 100)}%. BUY ≥{' '}
              {SCREEN_SCORE_CONFIG.decisions.buyAt} · WATCH ≥ {SCREEN_SCORE_CONFIG.decisions.watchAt} · AVOID
              below that, or liquidity under{' '}
              {formatLargeNumber(SCREEN_SCORE_CONFIG.hardGate.minLiquidityUsd)}.
            </p>
          </div>
        </div>
      </div>
    </article>
  );
}

export function ScreenerVerdict({ scored }: { scored: ScoredPool[] }) {
  const [showMethod, setShowMethod] = useState(false);
  const methodId = useId();
  const top = [...scored].sort((a, b) => b.score.total - a.score.total).slice(0, TOP_CANDIDATES);
  if (top.length === 0) return null;
  const buy = top.filter((s) => s.score.decision === 'BUY').length;
  const watch = top.filter((s) => s.score.decision === 'WATCH').length;
  const avoid = top.filter((s) => s.score.decision === 'AVOID').length;

  return (
    <section aria-label="Screener decisions" className="glass-card p-6">
      <p className="section-title">Decision log</p>
      <h2 className="mt-1 text-xl font-bold">Top {top.length} candidates, scored</h2>
      <p className="mt-1 text-sm text-muted">
        <span className="font-semibold text-brand">{buy} BUY</span>
        {' · '}
        <span className="font-semibold text-amber-300">{watch} WATCH</span>
        {' · '}
        <span className="font-semibold text-down">{avoid} AVOID</span>
        {' — '}
        ranked by WatchThis score (0–100) from Safety, Smart money, Momentum and Liquidity.
      </p>
      <p className="mt-1 text-xs text-muted">
        Scores and decisions are WatchThis&apos;s own calculation from CoinGecko data — not a CoinGecko
        field, and not financial advice. Do your own research before trading.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        {top.map((s) => (
          <CandidateCard key={s.pool.id} scored={s} />
        ))}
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
                Each segment scores 0–100 from the data the CoinGecko megafilter already returns per pool —
                no extra calls. Safety starts at 100 and loses points for thin liquidity (same bands as the
                token page&apos;s Safety Check) and a young pool; mint authority, freeze authority and top-10
                holders are <strong className="text-text">not checked here</strong> because they need a
                per-token lookup — open the token page for the full Safety Check.
              </p>
              <p>
                Smart money is neutral (50) in the screener: top-trader data is per token, not per pool, so it
                is not fetched for every row. Momentum reads the 24h price change plus the buy share of 24h
                trades. Liquidity reads pool depth plus 24h volume vs liquidity.
              </p>
              <p>
                Total = Safety {Math.round(SCREEN_SCORE_CONFIG.weights.safety * 100)}% + Smart money{' '}
                {Math.round(SCREEN_SCORE_CONFIG.weights.smartMoney * 100)}% + Momentum{' '}
                {Math.round(SCREEN_SCORE_CONFIG.weights.momentum * 100)}% + Liquidity{' '}
                {Math.round(SCREEN_SCORE_CONFIG.weights.liquidity * 100)}%. BUY ≥{' '}
                {SCREEN_SCORE_CONFIG.decisions.buyAt}, WATCH ≥ {SCREEN_SCORE_CONFIG.decisions.watchAt},
                otherwise AVOID; a pool under{' '}
                {formatLargeNumber(SCREEN_SCORE_CONFIG.hardGate.minLiquidityUsd)} liquidity is always AVOID.
                All thresholds and weights live in <code>src/lib/screen-score.ts</code>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
