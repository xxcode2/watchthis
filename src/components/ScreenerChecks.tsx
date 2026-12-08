'use client';

import Image from 'next/image';
import { useState } from 'react';
import { formatLargeNumber } from '@/lib/format';
import type { ScreenChecks, ScreenScore } from '@/lib/screen-score';
import { BOT_TRADES_IN_TOKEN, getProfiledSmartMoneyVerdict } from '@/lib/smartmoney';
import type { NormalizedPool, PoolFrameKey } from '@/lib/types';

/**
 * Full-checks card for one candidate (trading-screener study §2.4):
 * Security + Smart money + Momentum, from the on-demand checks data
 * the route /api/screener/checks already fetched. Rendered only for
 * candidates whose checks ran (status full/partial) — never for a
 * pool with no checks data.
 *
 * Honesty rule: a segment whose call failed shows "No data" and says
 * so — it never shows an invented number. The score already reflects
 * that (failed segments score neutral 50).
 */

const GATE_TOP10_PCT = 60;
const GATE_DEVELOPER_PCT = 20;

const MOMENTUM_WINDOWS: { key: PoolFrameKey; label: string }[] = [
  { key: 'm5', label: 'm5' },
  { key: 'm15', label: 'm15' },
  { key: 'm30', label: 'm30' },
  { key: 'h1', label: 'h1' },
  { key: 'h6', label: 'h6' },
  { key: 'h24', label: 'h24' },
];

const LABEL_SHORT: Record<string, string> = {
  proven_trader: 'Proven',
  profitable: 'Profitable',
  high_churn: 'High churn',
  unreliable: 'Unreliable',
  unprofitable: 'Unprofitable',
};

const VERDICT_DOT: Record<string, string> = {
  'net-buying': '#16C784',
  holding: '#16C784',
  split: '#F0B90B',
  flat: '#EA3943',
  'no-profitable': '#64748b',
};

function shortAddress(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/** GT Score as a small ring (recipe §2.1.1): green ≥75, amber ≥50, red below. */
function GtRing({ value }: { value: number | null }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const color =
    value === null ? '#64748b' : value >= 75 ? '#16C784' : value >= 50 ? '#F0B90B' : '#EA3943';
  const frac = value === null ? 0 : Math.max(0, Math.min(100, value)) / 100;
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" role="img" aria-label={`GT Score ${value === null ? 'not reported' : value.toFixed(1)}`}>
      <circle cx="20" cy="20" r={r} fill="none" stroke="#232A33" strokeWidth="4" />
      <circle
        cx="20"
        cy="20"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={`${frac * c} ${c}`}
        transform="rotate(-90 20 20)"
      />
      <text x="20" y="24" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#E6EAF0">
        {value === null ? '–' : Math.round(value)}
      </text>
    </svg>
  );
}

function NoData({ children }: { children?: React.ReactNode }) {
  return (
    <span className="ml-1 rounded bg-overlay px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
      {children ?? 'No data'}
    </span>
  );
}

function AuthorityRow({ label, value }: { label: string; value: string | null }) {
  if (value === 'yes') {
    return (
      <p className="text-xs font-semibold text-down">✕ {label} authority still live</p>
    );
  }
  if (value === 'no') {
    return <p className="text-xs text-muted">✓ {label} authority off</p>;
  }
  return (
    <p className="text-xs text-muted">
      {label} authority — not reported <NoData />
    </p>
  );
}

/** Composition of the top traders scanned (recipe §2.2.5). */
function composition(traders: NonNullable<ScreenChecks['traders']>, positions: ScreenChecks['positions']) {
  let holding = 0;
  let exited = 0;
  let bots = 0;
  let neverBought = 0;
  let other = 0;
  traders.forEach((t, i) => {
    if (t.buyCount + t.sellCount > BOT_TRADES_IN_TOKEN) {
      bots += 1;
    } else if (t.buyCount === 0 && t.sellCount > 0) {
      neverBought += 1;
    } else if (t.buyCount === 0 && t.sellCount === 0) {
      other += 1;
    } else if (positions[i]?.open) {
      holding += 1;
    } else {
      exited += 1;
    }
  });
  return { holding, exited, bots, neverBought, other, total: traders.length };
}

export function ScreenerChecks({
  pool,
  checks,
  score,
  checksStatus,
  failed,
  selected,
  onSelect,
}: {
  pool: NormalizedPool;
  checks: ScreenChecks;
  score: ScreenScore;
  checksStatus: 'full' | 'partial';
  failed: string[];
  selected: boolean;
  onSelect: () => void;
}) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const token = pool.base_token;
  const symbol = (token?.symbol ?? 'UNKNOWN').toUpperCase();
  const info = checks.info;
  const verdict = getProfiledSmartMoneyVerdict(checks.profiled, symbol);
  const gate = score.gates[0] ?? null;

  const top10 = checks.top10ShareExLp;
  const developer = info?.developerHoldingPercentage ?? null;
  const holders = info?.holderCount ?? null;

  const comp = checks.traders !== null ? composition(checks.traders, checks.positions) : null;

  const momentumReasons = score.segments.find((s) => s.id === 'momentum')?.reasons ?? [];

  return (
    <article
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a,button')) return;
        onSelect();
      }}
      className={`rounded-xl border bg-surface-2 p-4 ${selected ? 'border-solana ring-1 ring-solana' : 'border-border'}`}
      aria-label={`Full checks for ${symbol}`}
    >
      <div className="flex items-start gap-3">
        {token?.image && !avatarFailed ? (
          <Image
            src={token.image}
            alt=""
            width={36}
            height={36}
            unoptimized
            onError={() => setAvatarFailed(true)}
            className="h-9 w-9 shrink-0 rounded-full bg-surface-2 object-cover ring-1 ring-border"
          />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-overlay text-sm font-bold text-body ring-1 ring-border">
            {(token?.symbol?.[0] ?? token?.name?.[0] ?? '?').toUpperCase()}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-text">
            {token?.name ?? 'Unknown Token'}{' '}
            <span className="text-xs text-muted">{symbol}</span>
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {checksStatus === 'full' ? 'Full checks' : 'Full checks (partial)'} · score {score.total}/100
            {failed.length > 0 && ` · ${failed.join(', ')} failed — those segments scored neutral`}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide ${
            score.decision === 'BUY'
              ? 'bg-brand text-on-brand'
              : score.decision === 'WATCH'
                ? 'bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/40'
                : 'bg-red-500/15 text-red-400 ring-1 ring-red-500/40'
          }`}
        >
          {score.decision} {score.total}
        </span>
      </div>

      {/* Security */}
      <div className="mt-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Security</p>
        {info === null ? (
          <p className="mt-2 text-xs text-muted">
            Token Info did not answer — GT score, authorities, honeypot and developer holding are unknown,
            not passed. <NoData />
          </p>
        ) : (
          <div className="mt-2 flex items-start gap-3">
            <GtRing value={info.gtScore} />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs text-muted">
                GT Score {info.gtScore === null ? 'not reported' : info.gtScore.toFixed(1)}
                {info.gtVerified ? ' (GT Verified)' : ''}
              </p>
              <AuthorityRow label="Mint" value={info.mintAuthority} />
              <AuthorityRow label="Freeze" value={info.freezeAuthority} />
              {info.isHoneypot === 'yes' ? (
                <p className="text-xs font-semibold text-down">✕ Honeypot detected</p>
              ) : info.isHoneypot === 'no' ? (
                <p className="text-xs text-muted">✓ Not a honeypot</p>
              ) : (
                <p className="text-xs text-muted">
                  Honeypot — not reported <NoData />
                </p>
              )}
            </div>
          </div>
        )}

        {/* Top-10 ex-LP meter with the gate line */}
        <div className="mt-3">
          <p className="flex items-baseline justify-between text-xs">
            <span className="text-muted">Top 10 holders, excluding the LP</span>
            <span className={`font-mono font-bold tabular-nums ${top10 !== null && top10 > GATE_TOP10_PCT ? 'text-down' : 'text-text'}`}>
              {top10 === null ? 'unknown' : `${top10.toFixed(1)}%`}
            </span>
          </p>
          {top10 === null ? (
            <p className="mt-1 text-xs text-muted">
              Holders endpoint did not answer. <NoData />
            </p>
          ) : (
            <div className="relative mt-1 h-2 w-full rounded-full bg-overlay" title="Top 10 holders without the LP. Gate at 60%.">
              <div
                className={`h-full rounded-full ${top10 > GATE_TOP10_PCT ? 'bg-down' : 'bg-[#58a6ff]'}`}
                style={{ width: `${Math.min(100, top10)}%` }}
              />
              <div
                className="absolute top-[-3px] bottom-[-3px] w-px bg-down"
                style={{ left: `${GATE_TOP10_PCT}%` }}
                title={`Gate at ${GATE_TOP10_PCT}%`}
              />
            </div>
          )}
          <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted">
            <span>
              {holders === null ? (
                <>Holders unknown <NoData /></>
              ) : (
                <>{holders.toLocaleString('en-US')} holders</>
              )}
            </span>
            <span>
              Developer:{' '}
              {developer === null ? (
                <>not reported <NoData /></>
              ) : (
                <span className={developer > GATE_DEVELOPER_PCT ? 'font-semibold text-down' : ''}>
                  {developer.toFixed(1)}%{developer > GATE_DEVELOPER_PCT ? ` (gate ${GATE_DEVELOPER_PCT}%)` : ''}
                </span>
              )}
            </span>
          </p>
        </div>

        {gate && (
          <p className="mt-2 rounded-lg bg-red-500/10 px-2.5 py-1.5 text-xs font-semibold text-red-400 ring-1 ring-red-500/40">
            Gate: {gate}
          </p>
        )}
      </div>

      {/* Smart money */}
      <div className="mt-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Smart money</p>
        <p className="mt-1.5 flex items-start gap-2 text-xs font-medium text-text">
          <span
            aria-hidden="true"
            className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: VERDICT_DOT[verdict.status] ?? '#64748b' }}
          />
          {verdict.headline}
        </p>
        {comp === null ? (
          <p className="mt-2 text-xs text-muted">
            No top-trader data for this token (Beta endpoint), scored neutral. <NoData />
          </p>
        ) : (
          <>
            <div
              className="mt-2 flex h-3 w-full overflow-hidden rounded"
              role="img"
              aria-label={`${comp.holding} holding, ${comp.exited} exited, ${comp.bots} likely bots, ${comp.neverBought} never bought, ${comp.other} other, of ${comp.total} top traders`}
            >
              {comp.holding > 0 && (
                <div className="h-full bg-brand" style={{ width: `${(comp.holding / comp.total) * 100}%` }} title={`${comp.holding} still holding`} />
              )}
              {comp.exited > 0 && (
                <div className="h-full bg-down" style={{ width: `${(comp.exited / comp.total) * 100}%` }} title={`${comp.exited} exited`} />
              )}
              {comp.bots > 0 && (
                <div className="h-full bg-[#64748b]" style={{ width: `${(comp.bots / comp.total) * 100}%` }} title={`${comp.bots} likely bots`} />
              )}
              {comp.neverBought > 0 && (
                <div className="h-full bg-[#a78bfa]" style={{ width: `${(comp.neverBought / comp.total) * 100}%` }} title={`${comp.neverBought} never bought`} />
              )}
              {comp.other > 0 && (
                <div className="h-full bg-overlay-strong" style={{ width: `${(comp.other / comp.total) * 100}%` }} title={`${comp.other} other`} />
              )}
            </div>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-muted">
              {comp.holding} holding · {comp.exited} exited · {comp.bots} bots
              {comp.neverBought > 0 && ` · ${comp.neverBought} never bought`}
              {comp.other > 0 && ` · ${comp.other} other`}
            </p>
          </>
        )}
        {checks.profiled.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-2">
            {checks.profiled.slice(0, 3).map((w) => {
              const stanceColor =
                w.stance === 'exited' ? 'text-red-400' : 'text-brand';
              const winRate =
                w.profile.winRate === null ? null : `${Math.round(w.profile.winRate * 100)}% win rate`;
              const realized =
                w.profile.totalRealizedPnlUsd === null
                  ? 'lifetime PnL unreliable'
                  : `${w.profile.totalRealizedPnlUsd >= 0 ? '+' : ''}${formatLargeNumber(w.profile.totalRealizedPnlUsd)} lifetime realized`;
              return (
                <li key={w.trader.address}>
                  <a
                    href={w.trader.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    title={`${w.profile.labelReason}. ${winRate ?? 'No sold positions'}. ${realized}.`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-overlay px-2.5 py-1 font-mono text-[11px] text-text transition-colors hover:border-solana/60"
                  >
                    {shortAddress(w.trader.address)}
                    <span className="font-sans font-semibold text-muted">
                      {LABEL_SHORT[w.profile.label] ?? w.profile.label}
                    </span>
                    <span className={`font-sans font-bold uppercase ${stanceColor}`}>{w.stance}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-muted">
            No wallet profiles — the top traders were bots, never bought, or their PnL did not answer.{' '}
            <NoData />
          </p>
        )}
      </div>

      {/* Momentum */}
      <div className="mt-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
          Momentum · buyers&apos; share of unique traders
        </p>
        {!pool.frames ? (
          <p className="mt-2 text-xs text-muted">
            No per-window data in the megafilter response — momentum falls back to the 24h formula (see the
            decision log). <NoData />
          </p>
        ) : (
          <>
            <div className="mt-2 flex items-end gap-1.5">
              {MOMENTUM_WINDOWS.map(({ key, label }) => {
                const frame = pool.frames?.[key];
                const share =
                  frame && frame.buyers !== null && frame.sellers !== null && frame.buyers + frame.sellers > 0
                    ? frame.buyers / (frame.buyers + frame.sellers)
                    : null;
                const height = share === null ? 0 : Math.max(2, share * 44);
                const color =
                  share === null ? '#334155' : share >= 0.55 ? '#16C784' : share < 0.45 ? '#EA3943' : '#F0B90B';
                return (
                  <div key={key} className="flex flex-1 flex-col items-center gap-1">
                    <div className="relative flex h-11 w-full items-end justify-center">
                      <div
                        className="absolute left-0 right-0 border-t border-dashed border-border"
                        style={{ bottom: '22px' }}
                        aria-hidden="true"
                      />
                      <div
                        className="relative w-4/5 rounded-t"
                        style={{ height: `${height}px`, backgroundColor: color }}
                        title={
                          share === null
                            ? `${label}: no buyer data`
                            : `${label}: ${Math.round(share * 100)}% buyers, ${formatLargeNumber(frame?.volumeUsd ?? 0)} volume`
                        }
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-muted">{label}</span>
                    <span className="font-mono text-[10px] tabular-nums text-text">
                      {share === null ? '–' : `${Math.round(share * 100)}%`}
                    </span>
                  </div>
                );
              })}
            </div>
            {momentumReasons.length > 0 && (
              <p className="mt-1.5 text-xs text-muted">{momentumReasons[0]}</p>
            )}
          </>
        )}
      </div>
    </article>
  );
}
