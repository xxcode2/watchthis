import type { NormalizedPool } from './types';

/**
 * Token quality filter — scam / implausible-data guard for the homepage
 * market lists and the Screener.
 *
 * Why this exists: a live check found the top Screener candidate was a
 * FAKE "USDT" (its symbol used Cyrillic/Greek/Cherokee lookalike
 * characters, not ASCII) with a 24h change of +95,325,377,213% and
 * $894.4M liquidity — a data artifact / impersonation token that
 * wrecked the credibility of the whole list. Two cheap, honest checks
 * catch that class of garbage without ever touching a real token:
 *
 * - Implausible change: |24h change| > 1,000,000% is not a real move.
 *   A legitimate long-tail pump tops out around +1,000–2,000%; a
 *   million percent is bad data (broken price feed, dead pool, or a
 *   manipulated quote). Null / NaN / missing change is NOT implausible
 *   — unknown is unknown, not a fail.
 * - Lookalike symbol: the symbol normalizes (via a confusables map)
 *   to a protected symbol (USDT, USDC, SOL, ...) but the raw string
 *   differs — i.e. it only LOOKS like the real thing because it uses
 *   non-Latin characters. Pure-ASCII "USDT" is never flagged.
 *
 * The filter is deliberately narrow: it only guards well-known symbols
 * and absurd numbers. It does not judge whether a token is "good".
 */

/** A 24h move bigger than this (in percent) is treated as bad data. */
export const IMPLAUSIBLE_CHANGE_PCT = 1_000_000;

/**
 * Cyrillic / Greek / Armenian / Cherokee characters that look like a
 * Latin letter, mapped to that letter. Only the letters that appear in
 * the protected symbols (plus the usual suspects) are listed — this is
 * a small, auditable map, not a full Unicode confusables table.
 * Fullwidth Latin (Ａ–Ｚ, ａ–ｚ) is handled by code range in
 * normalizeSymbol below.
 */
const CONFUSABLES: Record<string, string> = {
  // Cyrillic uppercase
  'А': 'A',
  'В': 'B',
  'Е': 'E',
  'К': 'K',
  'М': 'M',
  'Н': 'H',
  'О': 'O',
  'Р': 'P',
  'С': 'C',
  'Т': 'T',
  'Х': 'X',
  'Ѕ': 'S',
  'І': 'I',
  'Ј': 'J',
  // Cyrillic lowercase
  'а': 'A',
  'в': 'B',
  'е': 'E',
  'к': 'K',
  'м': 'M',
  'н': 'H',
  'о': 'O',
  'р': 'P',
  'с': 'C',
  'т': 'T',
  'х': 'X',
  'ѕ': 'S',
  'і': 'I',
  'ј': 'J',
  // Greek uppercase
  'Α': 'A',
  'Β': 'B',
  'Ε': 'E',
  'Ζ': 'Z',
  'Η': 'H',
  'Ι': 'I',
  'Κ': 'K',
  'Μ': 'M',
  'Ν': 'N',
  'Ο': 'O',
  'Ρ': 'P',
  'Τ': 'T',
  'Χ': 'X',
  // Greek lowercase
  'α': 'A',
  'β': 'B',
  'ε': 'E',
  'ζ': 'Z',
  'η': 'H',
  'ι': 'I',
  'κ': 'K',
  'μ': 'M',
  'ν': 'N',
  'ο': 'O',
  'ρ': 'P',
  'τ': 'T',
  'χ': 'X',
  // Armenian — the observed fake "USDT" used Ս (SEH) for U.
  'Ս': 'U',
  'ս': 'U',
  // Cherokee — the observed fake "USDT" used Ꭰ for D.
  'Ꭰ': 'D',
};

/** Symbols that impersonators copy. Exact match after normalization only. */
export const PROTECTED_SYMBOLS: readonly string[] = [
  'USDT',
  'USDC',
  'DAI',
  'USDS',
  'USD',
  'SOL',
  'BTC',
  'ETH',
  'WBTC',
] as const;

/** Map confusable characters to Latin and uppercase the result. */
export function normalizeSymbol(symbol: string): string {
  let out = '';
  for (const ch of symbol) {
    const mapped = CONFUSABLES[ch];
    if (mapped) {
      out += mapped;
      continue;
    }
    const code = ch.codePointAt(0) ?? 0;
    // Fullwidth Latin A-Z (U+FF21–FF3A) and a-z (U+FF41–FF5A).
    if (code >= 0xff21 && code <= 0xff3a) {
      out += String.fromCharCode(code - 0xff21 + 65);
    } else if (code >= 0xff41 && code <= 0xff5a) {
      out += String.fromCharCode(code - 0xff41 + 65);
    } else {
      out += ch;
    }
  }
  return out.toUpperCase();
}

/**
 * True when the symbol only LOOKS like a protected symbol: it
 * normalizes to one, but the raw string is different (i.e. it uses
 * non-Latin lookalike characters). Pure-ASCII symbols are never
 * flagged, and non-protected symbols are never flagged.
 */
export function detectLookalike(symbol: string | null | undefined): boolean {
  if (!symbol) return false;
  const raw = symbol.toUpperCase();
  const normalized = normalizeSymbol(symbol);
  return normalized !== raw && (PROTECTED_SYMBOLS as readonly string[]).includes(normalized);
}

/**
 * True when the 24h change is too big to be real data. Null, undefined
 * and NaN are NOT implausible — unknown is unknown.
 */
export function isImplausibleChange(change24h: number | null | undefined): boolean {
  if (change24h === null || change24h === undefined || !Number.isFinite(change24h)) {
    return false;
  }
  return Math.abs(change24h) > IMPLAUSIBLE_CHANGE_PCT;
}

export interface TokenQuality {
  implausible: boolean;
  lookalike: boolean;
  /** Plain-language reasons, one per problem found (empty when clean). */
  reasons: string[];
}

function formatChangePct(change: number): string {
  const sign = change >= 0 ? '+' : '';
  return `${sign}${Math.round(change).toLocaleString('en-US')}%`;
}

/** Both checks for one pool, from the fields the lists already carry. */
export function assessTokenQuality(pool: NormalizedPool): TokenQuality {
  const reasons: string[] = [];
  const change = pool.price_change_percentage_24h;
  const implausible = isImplausibleChange(change);
  if (implausible && change !== null && change !== undefined) {
    reasons.push(
      `24h change ${formatChangePct(change)} is not plausible — likely bad data`,
    );
  }
  const symbol = pool.base_token?.symbol ?? null;
  const lookalike = detectLookalike(symbol);
  if (lookalike && symbol) {
    reasons.push(
      `Symbol looks like ${normalizeSymbol(symbol)} but uses non-Latin lookalike characters — possible impersonation`,
    );
  }
  return { implausible, lookalike, reasons };
}
