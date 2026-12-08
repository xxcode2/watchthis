import { NextRequest, NextResponse } from 'next/server';
import { apiError, requireApiKey } from '@/lib/api-helpers';
import {
  getPoolForAddress,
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
  type FullChecksResult,
  type ScreenChecks,
} from '@/lib/screen-score';
import {
  pickWallets,
  resolveTraderPosition,
  stance,
  walletProfile,
  type ProfiledWallet,
} from '@/lib/smartmoney';
import type { NormalizedPool } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Backstop for the whole checks pipeline (each CoinGecko call already times out at 12s). */
const CHECKS_TIMEOUT_MS = 20_000;

function timeoutAfter(ms: number): Promise<never> {
  return new Promise((_resolve, reject) =>
    globalThis.setTimeout(() => reject(new Error('checks timeout')), ms),
  );
}

/**
 * FullChecksResult plus the raw checks data, so the client can
 * re-score this pool with a custom config (the weight/threshold
 * sliders) via scorePoolFull — without a new call. Every field of
 * ScreenChecks is plain JSON (numbers, strings, booleans, nulls).
 * The light fallback has no checks data (checksData: null).
 */
export interface ChecksRouteResult extends FullChecksResult {
  checksData: ScreenChecks | null;
}

function lightFallback(
  pool: NormalizedPool,
  checks: FullChecksResult['checks'],
  failed: string[],
): ChecksRouteResult {
  const score = scorePool(pool);
  return {
    pool,
    score,
    log: logEntry(score, pool),
    telegramText: telegramText(score, pool),
    checks,
    failed,
    checksData: null,
  };
}

/**
 * Run the per-token checks pipeline for one pool (max 6 CoinGecko
 * calls: Token Info + top holders + top traders + up to 3 wallet
 * PnLs, all in parallel). Every call is best-effort: a failed call
 * makes its segment neutral 50 with an explicit reason — it never
 * fails the whole response.
 */
async function runFullChecks(pool: NormalizedPool): Promise<ChecksRouteResult> {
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

  // Wallet PnLs for the picked wallets (max 3), in parallel. A null
  // PnL means that wallet simply has no profile — it is skipped.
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

  const checks: ScreenChecks = {
    info,
    holders,
    traders,
    top10ShareExLp: calcTop10ExLp(holders, pool.address),
    positions,
    profiled,
  };

  const score = scorePoolFull(pool, checks);
  return {
    pool,
    score,
    log: logEntry(score, pool),
    telegramText: telegramText(score, pool),
    checks: failed.length === 0 ? 'full' : 'partial',
    failed,
    checksData: checks,
  };
}

/**
 * GET /api/screener/checks?pool={pool address} — on-demand full checks
 * for ONE token: Token Info + top holders + top traders + up to 3
 * wallet PnLs (max 6 CoinGecko calls, cached 60s by fetchCoinGecko).
 * Returns the full score + decision-log entry + Telegram text + the
 * raw checks data (`checksData`, so the client can re-score with a
 * custom slider config without calling again). If the
 * pipeline times out or fails outright, returns the light
 * (megafilter-only) score with checks "timeout" / "unavailable"
 * instead of an error — the UI keeps showing the light score.
 * This route NEVER sends Telegram (same as /api/alerts).
 */
export async function GET(request: NextRequest) {
  const missing = requireApiKey();
  if (missing) return missing;
  const poolAddress = request.nextUrl.searchParams.get('pool');
  if (!poolAddress) {
    return NextResponse.json(
      { error: 'Missing pool parameter', message: 'Pass ?pool={pool address}' },
      { status: 400 },
    );
  }
  let pool: NormalizedPool;
  try {
    pool = await getPoolForAddress(poolAddress);
  } catch (error) {
    return apiError('/screener/checks', error, 'Pool not found');
  }
  try {
    const result = await Promise.race([runFullChecks(pool), timeoutAfter(CHECKS_TIMEOUT_MS)]);
    return NextResponse.json({ data: result });
  } catch (error) {
    const isTimeout = error instanceof Error && error.message === 'checks timeout';
    return NextResponse.json({
      data: lightFallback(pool, isTimeout ? 'timeout' : 'unavailable', ['checks']),
    });
  }
}
