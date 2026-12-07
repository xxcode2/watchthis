'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { DailyBrief } from '@/lib/types';

interface BriefContextValue {
  /** The single shared DailyBrief snapshot, or null until the first fetch. */
  brief: DailyBrief | null;
  /** True only while the first snapshot has not arrived yet. */
  loading: boolean;
}

const BriefContext = createContext<BriefContextValue | null>(null);

/**
 * Single source of truth for the Daily Brief numbers.
 *
 * The header market strip, the dashboard market strip card, and the
 * DailyBrief card all used to fetch /api/brief independently, so the
 * same screen could show three different top-gainer percentages and
 * volumes when the market moved between their fetches. This provider
 * fetches /api/brief once on mount and refreshes it every 60s; every
 * consumer reads the same snapshot. While the first snapshot is
 * loading, consumers show "—" (header strip) or their skeleton
 * (dashboard cards) — never a stale or different number.
 *
 * A failed refresh keeps the previous snapshot (or null, which renders
 * as "—"); it never clears the numbers to something inconsistent.
 */
export function BriefProvider({ children }: { children: ReactNode }) {
  const [brief, setBrief] = useState<DailyBrief | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function loadBrief() {
      try {
        const response = await fetch('/api/brief');
        const data: unknown = await response.json();
        if (cancelled) return;
        const next =
          typeof data === 'object' && data !== null && 'data' in data
            ? (data as { data?: DailyBrief }).data
            : undefined;
        if (next) setBrief(next);
      } catch {
        // Keep the previous brief (or null while loading).
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadBrief();
    const id = window.setInterval(() => void loadBrief(), 60000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  return <BriefContext.Provider value={{ brief, loading }}>{children}</BriefContext.Provider>;
}

export function useBrief(): BriefContextValue {
  const ctx = useContext(BriefContext);
  if (!ctx) throw new Error('useBrief must be used inside <BriefProvider>');
  return ctx;
}
