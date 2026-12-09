'use client';

import { useEffect, useState } from 'react';
import type { SafetyCheck, SafetyStatus, TokenSafety } from '@/lib/types';
import { prefersReducedMotion, useReducedMotion } from '@/lib/motion';

const VERDICT: Record<TokenSafety['verdict'], { label: string; classes: string }> = {
  healthy: {
    label: 'Looks healthy',
    classes: 'bg-brand/10 text-brand',
  },
  caution: {
    label: 'Proceed with caution',
    classes: 'bg-amber-400/10 text-amber-300',
  },
  risk: {
    label: 'High risk',
    classes: 'bg-down/10 text-down',
  },
};

/**
 * Verdict note, computed from the actual checks — never claim a clean
 * bill of health when a check warned or failed. A healthy score (80–100)
 * can still carry warnings or even a single −20 fail, so "no red flags"
 * is only true when no check warned or failed.
 */
function verdictNote(verdict: TokenSafety['verdict'], warns: number, fails: number): string {
  const advice = 'This is not investment advice — always do your own research.';
  if (fails > 0) {
    return `${fails} check${fails === 1 ? '' : 's'} failed${warns > 0 ? ` and ${warns} flagged a warning` : ''} — serious red flags in the checks below. Do not ignore them. ${advice}`;
  }
  if (warns > 0) {
    return `No critical failures, but ${warns} check${warns === 1 ? '' : 's'} flagged a warning — read ${warns === 1 ? 'it' : 'them'} below. ${advice}`;
  }
  if (verdict === 'healthy') {
    return `No red flags found in the checks below. ${advice}`;
  }
  if (verdict === 'caution') {
    return `Some risks found. Read the checks below before you buy. ${advice}`;
  }
  return `Several serious red flags. Think twice before putting money in. ${advice}`;
}

const STATUS_ICON: Record<SafetyStatus, { mark: string; classes: string }> = {
  pass: { mark: '✓', classes: 'bg-brand/10 text-brand' },
  warn: { mark: '!', classes: 'bg-amber-400/10 text-amber-300' },
  fail: { mark: '✕', classes: 'bg-down/10 text-down' },
  unknown: { mark: '?', classes: 'bg-overlay text-muted' },
};

const STATUS_WORD: Record<SafetyStatus, string> = {
  pass: 'Pass',
  warn: 'Warning',
  fail: 'Fail',
  unknown: 'Unknown',
};

/**
 * The scoring rules, kept next to the panel so the methodology shown to
 * the user can never drift from what safety.ts actually deducts.
 * Every token starts at 100; a check that cannot be verified deducts 0.
 */
const METHOD_RULES: Record<string, { question: string; deductions: string }> = {
  mint: {
    question: 'Can the creator mint new tokens?',
    deductions: 'Live authority −25 · Renounced 0',
  },
  freeze: {
    question: 'Can the creator freeze token accounts?',
    deductions: 'Live authority −20 · Renounced 0',
  },
  holders: {
    question: 'How much of the supply do the top 10 holders own?',
    deductions: '≤30% 0 · 30–50% −10 · >50% −20',
  },
  liquidity: {
    question: 'How deep is the pool?',
    deductions: '≥$100k 0 · $10k–$100k −10 · <$10k −20',
  },
  age: {
    question: 'How old is the pool?',
    deductions: '≥30 days 0 · 7–30 days −5 · <7 days −10',
  },
};

/** Score ring: pure SVG, no chart library. */
const RING_SIZE = 76;
const RING_RADIUS = 32;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Ring colour by score, aligned with the verdict bands in safety.ts
 * (green 80–100 healthy, amber 50–79 caution, red below 50), so the
 * ring never disagrees with the badge next to it. Colours are the
 * ones already in use: brand green #16C784, the amber #F0B90B the old
 * progress bar used, and down red #EA3943. No new colour tokens.
 */
function ringStroke(score: number): string {
  if (score >= 80) return '#16C784';
  if (score >= 50) return '#F0B90B';
  return '#EA3943';
}

/**
 * Points at stake per check, mirroring the deductions in safety.ts
 * (mint −25, freeze −20, holders −20, liquidity −20, age −10).
 * The five weights add up to 95 — the score starts at 100, so 5 points
 * can never be deducted and the segmented bar is scaled to 95.
 */
const COMPONENT_WEIGHTS: Record<string, number> = {
  mint: 25,
  freeze: 20,
  holders: 20,
  liquidity: 20,
  age: 10,
};
const TOTAL_WEIGHT = Object.values(COMPONENT_WEIGHTS).reduce((a, b) => a + b, 0);

/** Segment fill by check outcome — same palette as the status icons. */
const SEGMENT_FILL: Record<SafetyStatus, string> = {
  pass: 'bg-brand',
  warn: 'bg-[#F0B90B]',
  fail: 'bg-down',
  unknown: 'bg-overlay-strong',
};

/**
 * Deduction fixed by (check, status) in safety.ts. Age is excluded: its
 * warn is −5 or −10 depending on pool age, so it is resolved from the
 * total score in buildSegments instead of guessed here.
 */
function fixedDeduction(id: string, status: SafetyStatus): number {
  switch (id) {
    case 'mint':
      return status === 'fail' ? 25 : 0;
    case 'freeze':
      return status === 'fail' ? 20 : 0;
    case 'holders':
    case 'liquidity':
      return status === 'fail' ? 20 : status === 'warn' ? 10 : 0;
    default:
      return 0;
  }
}

interface ScoreSegment extends SafetyCheck {
  weight: number;
  deduction: number;
  kept: number;
}

/** Per-component score breakdown, derived from safety.checks + the total. */
function buildSegments(safety: TokenSafety): ScoreSegment[] {
  const totalDeduction = 100 - safety.score;
  const knownDeduction = safety.checks.reduce(
    (sum, c) => (c.id === 'age' ? sum : sum + fixedDeduction(c.id, c.status)),
    0,
  );
  // Age warn is −5 (7–30 days) or −10 (<7 days); the remainder of the
  // total deduction is exactly that number. Clamped for safety.
  const ageDeduction = Math.min(10, Math.max(0, totalDeduction - knownDeduction));
  return safety.checks.map((check) => {
    const weight = COMPONENT_WEIGHTS[check.id] ?? 0;
    const deduction =
      check.id === 'age'
        ? check.status === 'warn'
          ? ageDeduction
          : 0
        : fixedDeduction(check.id, check.status);
    return { ...check, weight, deduction, kept: Math.max(0, weight - deduction) };
  });
}

export function SafetyPanel({ safety, loading }: { safety: TokenSafety | null; loading: boolean }) {
  const [showMethod, setShowMethod] = useState(false);
  const reducedMotion = useReducedMotion();
  // Ring animates 0 -> score on mount (and when the score changes for a
  // new token). Reduced motion starts at the final score: the global
  // guard kills the transition, and the ring must never sit empty.
  const [animatedScore, setAnimatedScore] = useState(() =>
    prefersReducedMotion() ? safety?.score ?? 0 : 0,
  );

  useEffect(() => {
    const target = safety?.score ?? 0;
    if (reducedMotion) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reduced motion / ring start: jump straight to the final score so the ring is never left empty; the visible change is the stroke-dashoffset transition.
      setAnimatedScore(target);
      return;
    }
    setAnimatedScore(0);
    // Double rAF: a single rAF fires before the browser's first paint
    // of the ring (React flushes passive effects before painting), so
    // the empty state was never painted and the 0.8s
    // stroke-dashoffset transition had no starting frame — the ring
    // appeared full instantly on every load. The second rAF
    // guarantees a paint of the empty ring in between, so the sweep
    // 0 -> score actually plays.
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setAnimatedScore(target));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [safety?.score, reducedMotion]);

  if (loading) {
    return (
      <section aria-label="Safety check loading" className="glass-card h-full animate-pulse-soft p-5">
        <div className="flex items-center gap-4">
          <div className="h-[76px] w-[76px] shrink-0 rounded-full bg-overlay-strong" />
          <div className="flex-1">
            <div className="h-5 w-44 rounded bg-overlay-strong" />
            <div className="mt-3 h-7 w-1/2 rounded bg-overlay-strong" />
          </div>
        </div>
        <div className="mt-4 space-y-2">
          <div className="h-4 w-full rounded bg-overlay" />
          <div className="h-4 w-5/6 rounded bg-overlay" />
          <div className="h-4 w-2/3 rounded bg-overlay" />
        </div>
      </section>
    );
  }

  if (!safety) return null;
  const verdict = VERDICT[safety.verdict];
  const warns = safety.checks.filter((c) => c.status === 'warn').length;
  const fails = safety.checks.filter((c) => c.status === 'fail').length;
  const note = verdictNote(safety.verdict, warns, fails);
  const unknowns = safety.checks.filter((c) => c.status === 'unknown').length;
  const segments = buildSegments(safety);
  const breakdownLabel = segments
    .map((s) => `${s.label}: ${s.kept} of ${s.weight} points kept`)
    .join(', ');

  return (
    <section aria-label="Token safety check" className="glass-card flex h-full animate-fade-up flex-col p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-4">
          <svg
            width={RING_SIZE}
            height={RING_SIZE}
            viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
            role="img"
            aria-label={`Safety score ${safety.score} out of 100`}
            className="shrink-0"
          >
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke="#232a33"
              strokeWidth="7"
            />
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke={ringStroke(safety.score)}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              style={{
                strokeDashoffset: RING_CIRCUMFERENCE * (1 - animatedScore / 100),
                transition: 'stroke-dashoffset 0.8s ease-out',
              }}
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          </svg>
          <div>
            <p className="section-title">Safety Check</p>
            <h2 className="mt-1 text-lg font-semibold">
              Safety score: {safety.score}
              <span className="text-muted">/100</span>
            </h2>
          </div>
        </div>
        <span className={`rounded-lg px-3 py-1 text-xs font-semibold ${verdict.classes}`}>
          {verdict.label}
        </span>
      </div>

      <div className="mt-4">
        <div
          className="flex h-2.5 overflow-hidden rounded-full bg-overlay"
          role="img"
          aria-label={`Score breakdown — ${breakdownLabel}`}
        >
          {segments.map(
            (s) =>
              s.kept > 0 && (
                <div
                  key={s.id}
                  className={`h-full shrink-0 ${SEGMENT_FILL[s.status]}`}
                  style={{ width: `${(s.kept / TOTAL_WEIGHT) * 100}%` }}
                />
              ),
          )}
        </div>
        <ul className="mt-3 space-y-1.5">
          {segments.map((s) => (
            <li key={s.id} className="flex items-center gap-2 text-xs">
              <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-sm ${SEGMENT_FILL[s.status]}`} />
              <span className="font-semibold">{s.label}</span>
              <span className="text-muted">max {s.weight} pts</span>
              <span
                className={`ml-auto shrink-0 font-semibold tabular-nums ${
                  s.deduction > 0 ? (s.status === 'fail' ? 'text-down' : 'text-amber-300') : 'text-muted'
                }`}
              >
                {s.deduction === 0 ? '0' : `−${s.deduction}`}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">
          Segments show points kept per check, out of {TOTAL_WEIGHT} points at stake (the score
          starts at 100).
        </p>
      </div>

      <ul className="mt-4 divide-y divide-border">
        {safety.checks.map((check) => {
          const icon = STATUS_ICON[check.status];
          return (
            <li key={check.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
              <span
                aria-hidden="true"
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${icon.classes}`}
              >
                {icon.mark}
              </span>
              <div>
                <p className="text-sm font-semibold">{check.label}</p>
                <p className="text-sm text-body">{check.detail}</p>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 border-t border-border pt-3">
        <button
          type="button"
          onClick={() => setShowMethod((v) => !v)}
          aria-expanded={showMethod}
          className="flex w-full items-center justify-between gap-2 rounded-lg py-1 text-left text-sm font-semibold text-body transition-colors duration-200 hover:text-text"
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
        <div className="collapse-panel" data-open={showMethod}>
          <div className="collapse-inner">
            <div className="mt-2">
              <p className="text-sm text-body">
                Every token starts at 100. Each of the 5 checks deducts points when it finds risk.
                A check that cannot be verified deducts nothing and is marked unknown, so treat the
                score as a floor, not a guarantee. Verdicts: 80–100 healthy · 50–79 caution · below 50 high risk.
              </p>
              <ul className="mt-3 space-y-3">
                {safety.checks.map((check) => {
                  const rule = METHOD_RULES[check.id];
                  const icon = STATUS_ICON[check.status];
                  return (
                    <li key={check.id} className="flex items-start gap-3">
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${icon.classes}`}
                      >
                        {icon.mark}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                          <span className="font-semibold">{check.label}</span>
                          <span className="text-xs font-semibold text-muted">{STATUS_WORD[check.status]}</span>
                        </p>
                        {rule && (
                          <>
                            <p className="text-sm text-body">{rule.question}</p>
                            <p className="text-xs text-muted">{rule.deductions}</p>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {safety.topHolders.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted">Largest holders</p>
          <ul className="mt-2 space-y-1 text-sm">
            {safety.topHolders.map((h) => (
              <li key={h.address} className="flex justify-between gap-2">
                <span className="truncate font-mono text-body">
                  #{h.rank} {h.address.slice(0, 6)}…{h.address.slice(-4)}
                </span>
                <span className="shrink-0 font-semibold">{h.percentage.toFixed(2)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-4 border-t border-border pt-3 text-xs text-muted">
        {note}
        {unknowns > 0
          ? ` ${unknowns} check${unknowns === 1 ? '' : 's'} could not be verified — treat the score as incomplete.`
          : ''}
        {safety.holderCount !== null ? ` Holders: ${safety.holderCount.toLocaleString('en-US')}.` : ''}
        {' '}Sources: Solana RPC (mint authority) + CoinGecko (holders, liquidity, pool age).
      </p>
    </section>
  );
}
