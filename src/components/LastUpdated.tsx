'use client';

import { useEffect, useState } from 'react';
import { formatRelativeTime, formatAbsoluteTime } from '@/lib/format';

/**
 * Data-freshness badge for the header: Live/Stale + data age.
 *
 * Honesty boundary — this badge only states what the dashboard's own
 * refresh cycle can prove:
 * - The dashboard re-fetches every 60s (BriefProvider + page.tsx
 *   polling) and `lastUpdated` is stamped on each refresh that did not
 *   fail outright. So "Live" means "the refresh cycle is running and
 *   the newest data is at most ~2 cycles old" — not "this response
 *   came fresh from CoinGecko".
 * - It does NOT claim "Cache" vs "Live": the code cannot tell whether
 *   a response came from the server cache or a fresh upstream call,
 *   so no such distinction is shown.
 * - Age over 2 missed cycles (>120s) means refreshes are failing or
 *   throttled, so the badge flips to "Stale" (amber) instead of
 *   pretending the data is live. The per-section error banner in
 *   page.tsx remains the signal for *which* section failed.
 */
const STALE_AFTER_MS = 120_000; // 2 missed 60s refresh cycles

interface LastUpdatedProps {
  lastUpdated: number;
}

export function LastUpdated({ lastUpdated }: LastUpdatedProps) {
  const [displayTime, setDisplayTime] = useState<string>('');
  const [tooltipTime, setTooltipTime] = useState<string>('');
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const updateTime = () => {
      const now = Date.now();
      const ago = now - lastUpdated;
      setDisplayTime(formatRelativeTime(ago));
      setTooltipTime(formatAbsoluteTime(lastUpdated));
      setStale(ago > STALE_AFTER_MS);
    };

    updateTime();
    const interval = setInterval(updateTime, 10000);
    return () => clearInterval(interval);
  }, [lastUpdated]);

  return (
    <span
      className={`inline-flex cursor-help items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors duration-300 ${
        stale
          ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
          : 'border-solana/30 bg-solana/10 text-solana-soft'
      }`}
      title={
        stale
          ? `Data is stale — last successful refresh ${tooltipTime} (dashboard refreshes every 60s)`
          : `Live — last refreshed ${tooltipTime}; dashboard re-fetches every 60s`
      }
    >
      <span className="relative flex h-2 w-2">
        {!stale && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-solana opacity-60" />
        )}
        <span
          className={`relative inline-flex h-2 w-2 rounded-full ${stale ? 'bg-amber-400' : 'bg-gradient-to-br from-solana to-solana-green'}`}
        />
      </span>
      {stale ? 'Stale' : 'Live'}
      <span className="hidden font-normal text-muted sm:inline">· updated {displayTime}</span>
    </span>
  );
}
