import { NextRequest, NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import {
  getTokenInfo,
  getTopHolders,
  getTopTraders,
  getWalletPnl,
  type TopHolderRow,
  type WalletPnl,
} from '@/lib/coingecko';
import { calcTop10ExLp } from '@/lib/safety';
import {
  logEntry,
  scorePool,
  scorePoolFull,
  telegramText,
  type ScreenChecks,
  type ScreenDecision,
  type ScreenLogEntry,
  type ScreenScore,
} from '@/lib/screen-score';
import {
  DEFAULT_SCREENER_FILTERS,
  MAX_DECISION_CANDIDATES,
  scoreScreenedPools,
  screenPools,
  sortScoredForLog,
  type ScoredPool,
} from '@/lib/screener';
import {
  pickWallets,
  resolveTraderPosition,
  stance,
  walletProfile,
  type ProfiledWallet,
} from '@/lib/smartmoney';
import type { NormalizedPool } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Backstop for one candidate's full-checks pipeline (same 20s as /api/screener/checks). */
const DECISIONS_CHECKS_TIMEOUT_MS = 20_000;

/** Checks flavour behind one decision item. */
export type DecisionChecks = 'light' | 'full' | 'partial' | 'timeout' | 'unavailable';

/** One decision, ready for the cron runner and the Telegram preview. */
export interface ScreenerDecisionItem {
  pool: NormalizedPool;
  score: ScreenScore;
  decision: ScreenDecision;
  rule: string;
  headline: string | null;
  /** The decision-log entry — the cron appends this (plus its alert fields) to decisions.jsonl. */
  log: ScreenLogEntry;
  telegramText: string;
  telegramPayload: {
    chat_id: '<TELEGRAM_CHAT_ID>';
    text: string;
    parse_mode: 'HTML';
    disable_web_page_preview: true;
  };
  /** Stateless: decision + send_on (Buy only). Cooldown (6h) and the
   * 20/day cap are checked by the cron when it runs — this route
   * cannot see the VM state files, so it never claims them. */
  wouldSend: boolean;
  wouldSendReason: string;
  checks: DecisionChecks;
}

/**
 * Stateless send rule (recipe §5.3, send_on: ["Buy"]): only a BUY
 * would be sent. WATCH/AVOID never are — no matter the score.
 * Exported so the unit harness can test the exact strings the UI
 * and the cron both display.
 */
export function wouldSendForDecision(
  decision: ScreenDecision,
  gates: string[] = [],
): { wouldSend: boolean; wouldSendReason: string } {
  if (decision === 'BUY') {
    return { wouldSend: true, wouldSendReason: 'Buy — runner mengirim Buy' };
  }
  if (decision === 'WATCH') {
    return { wouldSend: false, wouldSendReason: 'Watch — runner hanya mengirim Buy' };
  }
  const gate = gates.length > 0 ? ` (gate: ${gates[0]})` : '';
  return { wouldSend: false, wouldSendReason: `Avoid — runner hanya mengirim Buy${gate}` };
}

function buildDecisionItem(
  pool: NormalizedPool,
  score: ScreenScore,
  checks: DecisionChecks,
): ScreenerDecisionItem {
  const text = telegramText(score, pool);
  const { wouldSend, wouldSendReason } = wouldSendForDecision(score.decision, score.gates);
  return {
    pool,
    score,
    decision: score.decision,
    rule: score.rule,
    headline: score.headline,
    log: logEntry(score, pool),
    telegramText: text,
    telegramPayload: {
      chat_id: '<TELEGRAM_CHAT_ID>',
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    },
    wouldSend,
    wouldSendReason,
    checks,
  };
}

function timeoutAfter(ms: number): Promise<never> {
  return new Promise((_resolve, reject) =>
    globalThis.setTimeout(() => reject(new Error('checks timeout')), ms),
  );
}

/**
 * Per-token full checks for one pool — the same pipeline as
 * GET /api/screener/checks (Token Info + top holders + top traders +
 * up to 3 wallet PnLs, all best-effort, max 6 CoinGecko calls).
 * Duplicated here rather than imported because the checks route does
 * not export its runner and this worker may not touch that file;
 * the SCORING itself is not duplicated — both call scorePoolFull in
 * src/lib/screen-score.ts, the single source of scoring truth.
 */
async function runFullChecksForDecision(pool: NormalizedPool): Promise<{
  score: ScreenScore;
  checks: 'full' | 'partial';
  failed: string[];
}> {
  const tokenAddress = pool.base_token.address;
  const failed: string[] = [];

  const [infoRes, holdersRes, tradersRes] = await Promise.allSettled([
    getTokenInfo(tokenAddress),
    getTopHolders(tokenAddress),
    getTopTraders(tokenAddress),
  ]);
  const info = infoRes.status === 'fulfilled' ? infoRes.value : null;
  if (infoRes.status === 'rejected') failed.push('info');
  const holders: TopHolderRow[] = holdersRes.status === 'fulfilled' ? holdersRes.value : [];
  if (holdersRes.status === 'rejected') failed.push('holders');
  const traders = tradersRes.status === 'fulfilled' ? tradersRes.value : null;
  if (tradersRes.status === 'rejected') failed.push('traders');

  const picked = traders !== null ? pickWallets(traders) : [];
  const pnlResults = await Promise.allSettled(picked.map((t) => getWalletPnl(t.address)));
  const pnlByAddress = new Map<string, WalletPnl>();
  let pnlFailed = false;
  pnlResults.forEach((r, i) => {
    if (r.status === 'fulfilled' && r.value !== null) {
      pnlByAddress.set(picked[i].address, r.value);
    } else {
      pnlFailed = true;
    }
  });
  if (pnlFailed && picked.length > 0) failed.push('wallet_pnl');

  const positions =
    traders !== null
      ? traders.map((t) =>
          resolveTraderPosition(t, holders, pnlByAddress.get(t.address) ?? null, tokenAddress),
        )
      : [];

  const profiled: ProfiledWallet[] = [];
  for (const trader of picked) {
    const pnl = pnlByAddress.get(trader.address);
    if (!pnl) continue;
    const position = resolveTraderPosition(trader, holders, pnl, tokenAddress);
    profiled.push({
      trader,
      profile: walletProfile(pnl),
      stance: stance({
        balance: position.balance,
        open: position.open,
        buys: trader.buyCount,
        sells: trader.sellCount,
      }),
    });
  }

  const checksData: ScreenChecks = {
    info,
    holders,
    traders,
    top10ShareExLp: calcTop10ExLp(holders, pool.address),
    positions,
    profiled,
  };

  return {
    score: scorePoolFull(pool, checksData),
    checks: failed.length === 0 ? 'full' : 'partial',
    failed,
  };
}

/**
 * GET /api/screener/decisions — READ-ONLY. Never sends Telegram.
 *
 * Mini pipeline, server-side: screen with the default filters
 * (page 1, same megafilter cache as /api/screener) → light score for
 * every pool → top-8 in decision-log order (Buy → Watch → Avoid,
 * score desc) → one item per candidate with its score, rule,
 * headline, logEntry, telegramText + telegramPayload, and the
 * stateless wouldSend flag.
 *
 * Default is the light score only (cheap: 1 megafilter call, 0 extra
 * calls). With ?checks=full each top-8 candidate runs its full
 * checks on demand, in parallel, with a 20s backstop per candidate:
 * a timeout (or any failure) falls back to the light score with
 * checks "timeout"/"unavailable" — the route never fails outright
 * because one candidate's checks failed.
 *
 * wouldSend is STATELESS (decision + send_on Buy only). The 6-hour
 * per-token cooldown and the shared 20/day cap are enforced by the
 * cron runner (~/workspace/watchthis-telegram/check_alerts.py),
 * which owns the VM state files this route cannot read from Vercel.
 */
export async function GET(request: NextRequest) {
  const missing = requireApiKey();
  if (missing) return missing;
  const fullChecks = request.nextUrl.searchParams.get('checks') === 'full';
  try {
    const pools = await screenPools(DEFAULT_SCREENER_FILTERS);
    const top: ScoredPool[] = sortScoredForLog(scoreScreenedPools(pools)).slice(
      0,
      MAX_DECISION_CANDIDATES,
    );

    let items: ScreenerDecisionItem[];
    if (!fullChecks) {
      items = top.map((s) => buildDecisionItem(s.pool, s.score, 'light'));
    } else {
      const results = await Promise.allSettled(
        top.map(async (s) => {
          try {
            const full = await Promise.race([
              runFullChecksForDecision(s.pool),
              timeoutAfter(DECISIONS_CHECKS_TIMEOUT_MS),
            ]);
            return buildDecisionItem(s.pool, full.score, full.checks);
          } catch (error) {
            const isTimeout = error instanceof Error && error.message === 'checks timeout';
            return buildDecisionItem(s.pool, scorePool(s.pool), isTimeout ? 'timeout' : 'unavailable');
          }
        }),
      );
      items = results.map((r, i) =>
        r.status === 'fulfilled'
          ? r.value
          : buildDecisionItem(top[i].pool, top[i].score, 'timeout'),
      );
    }

    return NextResponse.json({
      data: items,
      checks: fullChecks ? 'full' : 'light',
      generatedAt: new Date().toISOString(),
      note: 'wouldSend is stateless (decision + send_on Buy only). Cooldown 6 jam per token dan cap harian 20 diperiksa cron saat berjalan.',
    });
  } catch (error) {
    return apiError('/screener/decisions', error, 'Failed to build screener decisions');
  }
}
