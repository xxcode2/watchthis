import { formatPrice } from './format';
import type { NormalizedPool } from './types';

export type AlertRule = 'pump' | 'dump' | 'volume' | 'new-hot';

export interface PriceAlert {
  /** Stable id for dedupe: rule + pool address. */
  id: string;
  rule: AlertRule;
  symbol: string;
  name: string;
  poolAddress: string;
  tokenAddress: string;
  priceUsd: number;
  change24h: number | null;
  volume24h: number;
  liquidityUsd: number;
  /** Ready-to-send Telegram message (plain text, no markdown). */
  text: string;
}

/** Floors so dust tokens with fake percentage moves never alert. */
const MIN_LIQUIDITY_USD = 10_000;
const MIN_VOLUME_USD = 10_000;
/** A "pump" is +100% or more in 24h; a "dump" is -50% or less. */
const PUMP_CHANGE_PCT = 100;
const DUMP_CHANGE_PCT = -50;
/** A pool trading $1M+ in 24h is worth a mention on volume alone. */
const VOLUME_MILESTONE_USD = 1_000_000;
/** A launch under 24h old with serious volume is heating up. */
const NEW_HOT_MAX_AGE_HOURS = 24;
const NEW_HOT_MIN_VOLUME_USD = 50_000;
/** Never more than this many alerts per check. */
const MAX_ALERTS = 5;

function usd(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}k`;
  return `$${Math.round(value)}`;
}

function ageHours(pool: NormalizedPool): number | null {
  if (!pool.created_at) return null;
  return (Date.now() - new Date(pool.created_at).getTime()) / (1000 * 60 * 60);
}

function ageLabel(pool: NormalizedPool): string {
  const hours = ageHours(pool);
  if (hours === null) return '';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m old`;
  if (hours < 24) return `${Math.round(hours)}h old`;
  return `${Math.round(hours / 24)}d old`;
}

function baseAlert(pool: NormalizedPool, rule: AlertRule): PriceAlert {
  return {
    id: `${rule}:${pool.address}`,
    rule,
    symbol: pool.base_token.symbol,
    name: pool.base_token.name,
    poolAddress: pool.address,
    tokenAddress: pool.base_token.address,
    priceUsd: pool.price_usd,
    change24h: pool.price_change_percentage_24h,
    volume24h: pool.volume_usd_24h,
    liquidityUsd: pool.liquidity_usd,
    text: '',
  };
}

/**
 * Detect notable events from the same pool lists the dashboard already
 * fetches (trending / gainers / new pools). Pure function — every alert
 * is computed from real pool data, and the floors keep dust tokens out.
 * The caller (a cron) dedupes by alert id and caps sends per day.
 */
export function detectAlerts(input: {
  trending: NormalizedPool[];
  gainers: NormalizedPool[];
  newPools: NormalizedPool[];
}): PriceAlert[] {
  const alerts: PriceAlert[] = [];
  const seen = new Set<string>();
  const add = (alert: PriceAlert) => {
    if (seen.has(alert.id) || alerts.length >= MAX_ALERTS) return;
    seen.add(alert.id);
    alerts.push(alert);
  };

  // 1. Sudden pumps and dumps (from the gainers list + trending).
  const movers = [...input.gainers, ...input.trending];
  for (const pool of movers) {
    const change = pool.price_change_percentage_24h;
    if (change === null) continue;
    if (pool.liquidity_usd < MIN_LIQUIDITY_USD || pool.volume_usd_24h < MIN_VOLUME_USD) continue;
    if (change >= PUMP_CHANGE_PCT) {
      const a = baseAlert(pool, 'pump');
      a.text = [
        `🚀 ${pool.base_token.symbol} is pumping: +${change.toFixed(0)}% in 24h`,
        `Price: ${formatPrice(pool.price_usd)} · 24h volume: ${usd(pool.volume_usd_24h)} · Liquidity: ${usd(pool.liquidity_usd)}`,
        `WatchThis: https://watch-this-five-lac.vercel.app/token/${pool.address}`,
      ].join('\n');
      add(a);
    } else if (change <= DUMP_CHANGE_PCT) {
      const a = baseAlert(pool, 'dump');
      a.text = [
        `📉 ${pool.base_token.symbol} is dumping: ${change.toFixed(0)}% in 24h`,
        `Price: ${formatPrice(pool.price_usd)} · 24h volume: ${usd(pool.volume_usd_24h)} · Liquidity: ${usd(pool.liquidity_usd)}`,
        `WatchThis: https://watch-this-five-lac.vercel.app/token/${pool.address}`,
      ].join('\n');
      add(a);
    }
  }

  // 2. Volume milestones (trading $1M+ in 24h).
  for (const pool of input.trending) {
    if (pool.volume_usd_24h < VOLUME_MILESTONE_USD) continue;
    if (pool.liquidity_usd < MIN_LIQUIDITY_USD) continue;
    const a = baseAlert(pool, 'volume');
    const change = pool.price_change_percentage_24h;
    a.text = [
      `🔥 ${pool.base_token.symbol} is heating up: ${usd(pool.volume_usd_24h)} traded in 24h${change !== null ? ` (${change >= 0 ? '+' : ''}${change.toFixed(0)}%)` : ''}`,
      `Price: ${formatPrice(pool.price_usd)} · Liquidity: ${usd(pool.liquidity_usd)}`,
      `WatchThis: https://watch-this-five-lac.vercel.app/token/${pool.address}`,
    ].join('\n');
    add(a);
  }

  // 3. New launches gaining traction fast.
  for (const pool of input.newPools) {
    const hours = ageHours(pool);
    if (hours === null || hours >= NEW_HOT_MAX_AGE_HOURS) continue;
    if (pool.volume_usd_24h < NEW_HOT_MIN_VOLUME_USD) continue;
    const a = baseAlert(pool, 'new-hot');
    a.text = [
      `🆕 New launch heating up: ${pool.base_token.symbol} (${ageLabel(pool)})`,
      `24h volume already ${usd(pool.volume_usd_24h)} · Liquidity: ${usd(pool.liquidity_usd)}`,
      `WatchThis: https://watch-this-five-lac.vercel.app/token/${pool.address}`,
    ].join('\n');
    add(a);
  }

  // Biggest moves first.
  alerts.sort((a, b) => Math.abs(b.change24h ?? 0) - Math.abs(a.change24h ?? 0));
  return alerts;
}
