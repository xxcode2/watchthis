import { getPoolForAddress, getPoolOhlcv } from './coingecko';
import type { MoverInsight } from './types';

const DAY_SECONDS = 24 * 60 * 60;

function pct(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
}

function usd(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}k`;
  return `$${Math.round(value)}`;
}

/**
 * "Why did it move?" — explains a token's 24h move from its own data:
 * 7-day candles (volume spike, 7d change, position in the 7d range),
 * 24h buy/sell split, liquidity and pool age. Every line is computed,
 * nothing is invented. If there is not enough candle history, the
 * lines that need it are simply omitted.
 */
export async function getMoverInsight(address: string): Promise<MoverInsight> {
  const pool = await getPoolForAddress(address);
  const candles = await getPoolOhlcv(pool.address, 'week');
  const now = Date.now() / 1000;

  const change24h = pool.price_change_percentage_24h;
  const first = candles[0];
  const last = candles[candles.length - 1];
  const change7d =
    first !== undefined && last !== undefined && first.open > 0
      ? ((last.close - first.open) / first.open) * 100
      : null;

  const last24h = candles.filter((c) => c.time > now - DAY_SECONDS);
  const prior = candles.filter((c) => c.time <= now - DAY_SECONDS);
  const vol24h = last24h.reduce((s, c) => s + (c.volume ?? 0), 0);
  const priorVol = prior.reduce((s, c) => s + (c.volume ?? 0), 0);
  // Prior candles cover ~6 days (42 x 4h candles = 7d total).
  const priorDays = prior.length > 0 ? Math.max(1, (prior.length * 4) / 24) : 0;
  const avgDailyVol = priorDays > 0 ? priorVol / priorDays : 0;
  const volRatio = avgDailyVol > 0 && vol24h > 0 ? vol24h / avgDailyVol : null;

  const buys = pool.tx_buys_24h ?? 0;
  const sells = pool.tx_sells_24h ?? 0;
  const buyShare = buys + sells > 0 ? (buys / (buys + sells)) * 100 : null;

  const highs = candles.map((c) => c.high).filter((v) => Number.isFinite(v) && v > 0);
  const lows = candles.map((c) => c.low).filter((v) => Number.isFinite(v) && v > 0);
  const high7d = highs.length > 0 ? Math.max(...highs) : null;
  const low7d = lows.length > 0 ? Math.min(...lows) : null;
  const positionInRange =
    high7d !== null && low7d !== null && high7d > low7d && pool.price_usd > 0
      ? ((pool.price_usd - low7d) / (high7d - low7d)) * 100
      : null;

  const lines: string[] = [];

  if (change24h !== null) {
    const direction = change24h >= 0 ? 'Up' : 'Down';
    let line = `${direction} ${pct(change24h)} in the last 24 hours`;
    if (change7d !== null) line += `, and ${pct(change7d)} over the last 7 days`;
    lines.push(`${line}.`);
  }

  if (volRatio !== null) {
    if (volRatio >= 2) {
      lines.push(`Trading volume is ${volRatio.toFixed(1)}× its 7-day daily average — the move has real activity behind it.`);
    } else if (volRatio >= 0.5) {
      lines.push(`Volume is roughly in line with its 7-day average (${volRatio.toFixed(1)}×).`);
    } else {
      lines.push(`Volume is only ${volRatio.toFixed(1)}× its 7-day average — the move is happening on thin trading.`);
    }
  }

  if (buyShare !== null) {
    if (buyShare >= 60) {
      lines.push(`Buyers dominate the last 24 hours: ${buyShare.toFixed(0)}% of trades were buys.`);
    } else if (buyShare <= 40) {
      lines.push(`Sellers dominate the last 24 hours: ${(100 - buyShare).toFixed(0)}% of trades were sells.`);
    } else {
      lines.push(`Buys and sells are roughly balanced at ${buyShare.toFixed(0)}% buys over the last 24 hours.`);
    }
  }

  if (positionInRange !== null) {
    if (positionInRange >= 85) {
      lines.push(`Price is near its 7-day high (${positionInRange.toFixed(0)}% of the way up the 7-day range).`);
    } else if (positionInRange <= 15) {
      lines.push(`Price is near its 7-day low (${positionInRange.toFixed(0)}% of the way up the 7-day range).`);
    } else {
      lines.push(`Price sits mid-range, ${positionInRange.toFixed(0)}% of the way between its 7-day low and high.`);
    }
  }

  const ageDays = pool.created_at
    ? Math.max(0, (Date.now() - new Date(pool.created_at).getTime()) / (DAY_SECONDS * 1000))
    : null;
  if (pool.liquidity_usd > 0 && pool.liquidity_usd < 10_000) {
    lines.push(`Thin liquidity (${usd(pool.liquidity_usd)}) — moves this size can reverse fast.`);
  } else if (ageDays !== null && ageDays < 7) {
    lines.push(`This pool is only ${Math.floor(ageDays)} days old — very young, treat big moves with care.`);
  } else if (pool.liquidity_usd >= 100_000) {
    lines.push(`Liquidity of ${usd(pool.liquidity_usd)} gives the move some depth.`);
  }

  let verdict: MoverInsight['verdict'] = 'flat';
  if (change24h !== null && change24h > 0) {
    verdict = volRatio !== null && volRatio < 0.7 ? 'thin-rally' : 'momentum';
  } else if (change24h !== null && change24h < 0) {
    verdict = volRatio !== null && volRatio >= 2 ? 'heavy-selling' : 'cooling';
  }

  return {
    tokenAddress: pool.base_token.address,
    symbol: pool.base_token.symbol,
    change24h,
    change7d,
    volRatio,
    buyShare,
    positionInRange,
    verdict,
    lines,
  };
}
