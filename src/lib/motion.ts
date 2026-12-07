/**
 * Motion helpers for the crypto-style animation batch (Des 2026).
 *
 * Rule: every JS-driven animation (rAF counters, flash re-triggers,
 * chart/ring mounts) must consult these helpers and skip animation
 * entirely when the user prefers reduced motion. CSS-only animation
 * is covered by the global reduced-motion guard in globals.css.
 */
import { useEffect, useState } from 'react';

/** True when the user has enabled "reduce motion" in their OS. SSR-safe. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Reactive version: updates if the OS setting changes while mounted. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => prefersReducedMotion());
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/** Previous render's value (undefined on first render). Used to detect
 *  price/change deltas for the flash animation.
 *  Implemented by adjusting state during render (the React-endorsed
 *  pattern for "previous value") because the hooks lint forbids
 *  reading a ref during render. */
export function usePrevious<T>(value: T): T | undefined {
  const [state, setState] = useState<{ value: T; prev: T | undefined }>({ value, prev: undefined });
  if (state.value !== value) {
    setState({ value, prev: state.value });
  }
  return state.prev;
}
