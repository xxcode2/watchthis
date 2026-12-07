/**
 * useAnimatedNumber — smooth rAF counter for live-data values.
 *
 * Interpolates from the previous value to the new one with an
 * ease-out cubic over ~400ms (Binance/CoinGecko-style counters).
 * Cancels the in-flight animation when the value changes again or
 * the component unmounts. Returns the final value immediately when
 * the user prefers reduced motion, and '' for null/undefined.
 */
import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '@/lib/motion';

export interface UseAnimatedNumberOpts {
  durationMs?: number;
  format?: (n: number) => string;
}

const DEFAULT_DURATION_MS = 400;

function defaultFormat(n: number): string {
  return n.toLocaleString('en-US');
}

export function useAnimatedNumber(
  value: number | null | undefined,
  opts?: UseAnimatedNumberOpts,
): string {
  const durationMs = opts?.durationMs ?? DEFAULT_DURATION_MS;
  const format = opts?.format ?? defaultFormat;
  // Latest format fn without retriggering the effect on identity change.
  // Assigned in an effect: writing a ref during render is forbidden.
  const formatRef = useRef(format);
  useEffect(() => {
    formatRef.current = format;
  });

  const [display, setDisplay] = useState<string>(() =>
    value == null ? '' : format(value),
  );
  const currentRef = useRef<number | null>(value ?? null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (value == null) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      currentRef.current = null;
      // No setDisplay here: the hook returns '' directly for null below.
      return;
    }
    const from = currentRef.current;
    if (from === null || from === value || prefersReducedMotion()) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      currentRef.current = value;
      setDisplay(formatRef.current(value));
      return;
    }
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic
      const current = from + (value - from) * eased;
      currentRef.current = current;
      setDisplay(formatRef.current(current));
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        currentRef.current = value;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [value, durationMs]);

  if (value == null) return '';
  return display;
}
