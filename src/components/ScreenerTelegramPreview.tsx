'use client';

import Image from 'next/image';
import { useMemo, useState } from 'react';
import { telegramText } from '@/lib/screen-score';
import type { ScoredPool } from '@/lib/screener';

/**
 * "Telegram alert" preview panel (deep study §5.2, Stage 3).
 *
 * Chips per top-8 candidate (shared selection: the page owns
 * `selectedPool`, this panel only reads it and calls `onSelect` —
 * it never keeps its own copy), a phone mockup with the message
 * rendered as HTML, the stateless send status (Buy only — the real
 * 6h cooldown and 20/day cap are checked by the cron, not here),
 * and the raw sendMessage request with placeholder ids.
 *
 * The preview uses the LIGHT score from the page (the same score the
 * decisions route returns by default). If a candidate already ran
 * its full checks, the score on its card can differ — the panel says
 * so below instead of pretending otherwise.
 *
 * This panel NEVER sends anything. No animations, native <details>
 * only, so prefers-reduced-motion needs no special handling.
 */

const DECISION_DOT: Record<string, string> = {
  BUY: '#16C784',
  WATCH: '#F0B90B',
  AVOID: '#ef4444',
};

function ChipAvatar({ pool }: { pool: ScoredPool['pool'] }) {
  const [failed, setFailed] = useState(false);
  const token = pool.base_token;
  if (token?.image && !failed) {
    return (
      <Image
        src={token.image}
        alt=""
        width={20}
        height={20}
        unoptimized
        onError={() => setFailed(true)}
        className="h-5 w-5 shrink-0 rounded-full bg-surface-2 object-cover ring-1 ring-border"
      />
    );
  }
  const initial = (token?.symbol?.[0] ?? token?.name?.[0] ?? '?').toUpperCase();
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-overlay text-[11px] font-bold text-body ring-1 ring-border">
      {initial}
    </span>
  );
}

/** "8 Dec 2026 07:52 WIB" — same shape as telegramText's own `when`
 * (formatWhenWib in screen-score.ts is not exported, so the shape is
 * reproduced here for the mount-stable timestamp; the message text
 * itself still comes from telegramText). */
function formatWhenWib(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('day')} ${get('month')} ${get('year')} ${get('hour')}:${get('minute')} WIB`;
}

export function ScreenerTelegramPreview({
  scored,
  selectedPool,
  onSelect,
}: {
  /** Top-8 candidates in decision-log order (Buy → Watch → Avoid). */
  scored: ScoredPool[];
  /** The one shared selection (page state). Never copied locally. */
  selectedPool: string | null;
  onSelect: (poolAddress: string | null) => void;
}) {
  // Mount-stable clock: the preview text and the bubble time must
  // not move on every re-render (same pattern as the verdict's `now`).
  const [mountedAt] = useState(() => new Date());
  const whenText = useMemo(() => formatWhenWib(mountedAt), [mountedAt]);
  const bubbleTime = useMemo(
    () =>
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(mountedAt),
    [mountedAt],
  );

  const candidate = useMemo(
    () => scored.find((s) => s.pool.address === selectedPool) ?? scored[0] ?? null,
    [scored, selectedPool],
  );
  const text = useMemo(
    () => (candidate ? telegramText(candidate.score, candidate.pool, whenText) : ''),
    [candidate, whenText],
  );
  const payload = useMemo(
    () =>
      JSON.stringify(
        {
          chat_id: '<TELEGRAM_CHAT_ID>',
          text,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        },
        null,
        2,
      ),
    [text],
  );

  if (!candidate) return null;
  const { pool, score } = candidate;
  const symbol = (pool.base_token.symbol ?? 'UNKNOWN').toUpperCase();
  const willSend = score.decision === 'BUY';
  const statusText = willSend
    ? `Will be sent. ${symbol} is BUY and the runner sends BUY.`
    : score.decision === 'WATCH'
      ? `Not sent. ${symbol} is WATCH, the runner only sends Buy.`
      : `Not sent. ${symbol} is AVOID, the runner only sends Buy.`;

  return (
    <section aria-label="Telegram alert preview" className="glass-card p-6">
      <p className="section-title">Telegram alert</p>
      <h2 className="mt-1 text-xl font-bold">What the Screener bot would send</h2>
      <p className="mt-1 text-sm text-muted">
        Preview of the decision alert for the selected candidate — the same text the cron sends via{' '}
        <code>/api/screener/decisions</code>. This panel never sends anything itself.
      </p>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Choose a candidate to preview">
        {scored.map((s) => {
          const sym = (s.pool.base_token.symbol ?? 'UNKNOWN').toUpperCase();
          const selected = selectedPool === s.pool.address;
          return (
            <button
              key={s.pool.address}
              type="button"
              onClick={() => onSelect(selected ? null : s.pool.address)}
              aria-pressed={selected}
              aria-label={`Preview Telegram alert for ${sym}, ${s.score.decision} ${s.score.total}`}
              className={`flex min-h-9 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                selected
                  ? 'bg-solana/15 text-text ring-1 ring-solana'
                  : 'bg-overlay text-body ring-1 ring-border hover:bg-surface-2'
              }`}
            >
              <ChipAvatar pool={s.pool} />
              <span>{sym}</span>
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: DECISION_DOT[s.score.decision] ?? '#888' }}
              />
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Phone mockup — dark by design in both themes, like the recipe's .ts-phone. */}
        <div
          className={`w-full max-w-[380px] rounded-[14px] bg-[#0e1621] p-3 ${willSend ? '' : 'opacity-85'}`}
          aria-label={`Phone preview of the Telegram message for ${symbol}`}
        >
          <div className="flex items-center gap-2.5 px-1 pb-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-solana to-solana-green text-base font-bold text-white">
              S
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-white">Screener bot</span>
              <span className="block text-[11px] text-white/50">bot</span>
            </span>
          </div>
          <div className="rounded-xl rounded-bl-sm bg-[#182533] p-3">
            <div
              className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[#e6edf3] [&_a]:text-[#58a6ff] [&_a]:underline [&_code]:rounded [&_code]:bg-white/10 [&_code]:px-1 [&_code]:font-mono [&_code]:text-[12px] [&_i]:text-white/60"
              dangerouslySetInnerHTML={{ __html: text }}
            />
            <p className="mt-1 text-right text-[11px] text-white/40">
              <time>{bubbleTime}</time>
            </p>
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          <div
            className={`rounded-lg border px-3 py-2 text-sm font-semibold ${
              willSend
                ? 'border-brand/40 bg-brand/10 text-brand'
                : 'border-amber-400/40 bg-amber-400/10 text-amber-300'
            }`}
            role="status"
          >
            {statusText}
            {score.decision === 'AVOID' && score.gates.length > 0 && (
              <span className="mt-0.5 block text-xs font-normal">Gate: {score.gates[0]}</span>
            )}
          </div>
          <p className="text-xs leading-relaxed text-muted">
            This status is stateless (decision + send_on Buy only). The 6-hour per-token
            cooldown and the daily cap of 20 are checked by the cron while it runs — this panel
            never sends anything and does not know whether this token was already sent in the
            last 6 hours.
          </p>
          <p className="text-xs leading-relaxed text-muted">
            The preview uses the light score (megafilter-only) from this page — the same as the
            default <code>/api/screener/decisions</code> route. If the candidate has already run
            full checks, the score on its card may differ from this preview.
          </p>

          <details className="rounded-lg border border-border bg-overlay">
            <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-text">
              sendMessage request
            </summary>
            <div className="border-t border-border px-3 py-2">
              <p className="font-mono text-[11px] break-all text-muted">
                POST https://api.telegram.org/bot&lt;TELEGRAM_BOT_TOKEN&gt;/sendMessage
              </p>
              <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-muted">
                {payload}
              </pre>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                <code>chat_id</code> and the bot token above are placeholders — their real values
                never appear on this page.
              </p>
            </div>
          </details>
        </div>
      </div>
    </section>
  );
}
