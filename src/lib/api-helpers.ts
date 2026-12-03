import { NextResponse } from 'next/server';
import { getKeyStatus } from '@/lib/coingecko';

/** All CoinGecko-backed routes need a key; fail fast with a clear message. */
export function requireApiKey(): NextResponse | null {
  if (getKeyStatus().present) return null;
  return NextResponse.json(
    {
      error: 'COINGECKO_API_KEY not configured',
      message: 'Set COINGECKO_API_KEY environment variable to use this endpoint',
    },
    { status: 500 },
  );
}

export function apiError(route: string, error: unknown, message: string, status = 500): NextResponse {
  console.error(`[API] ${route} error:`, error);
  const detail = error instanceof Error ? error.message : 'Unknown error';
  return NextResponse.json({ error: message, message: detail }, { status });
}
