/** Allocation bar for the Portfolio page (UX study §b.5, after the
 * consumer-wallet recipe): one stacked bar, top 6 holdings by value +
 * "Other", with a wrapping % legend.
 *
 * Colors are all WatchThis theme tokens from app/globals.css (brand
 * greens, amber, down reds, muted grey for "Other") — NOT the kit lime
 * (#4bcc00); WatchThis brand stays #16C784. No animation, so
 * prefers-reduced-motion needs no extra handling here.
 */

export interface AllocationInput {
  symbol: string;
  value: number;
}

export interface AllocationSegment {
  label: string;
  value: number;
  /** Share of the counted total, 0–100. Segments sum to exactly 100. */
  share: number;
  color: string;
}

/** One color per rank (top 6), in value order. Adjacent ranks alternate
 * hue families so neighbouring segments stay distinguishable. */
export const ALLOCATION_COLORS = [
  '#16c784', // brand
  '#f0b90b', // amber
  '#34d399', // brand-soft
  '#ea3943', // down
  '#6ee7b7', // brand-pale
  '#f27a82', // down-soft
] as const;

export const ALLOCATION_OTHER_COLOR = '#6b7684'; // muted

export const ALLOCATION_TOP_N = 6;

/**
 * Split holdings into top-N segments + "Other". Only holdings with a
 * live price (value > 0) are counted — unpriced holdings are reported
 * via `unpricedCount` so the UI can say so honestly instead of silently
 * dropping them. Shares are drift-corrected so they sum to exactly 100.
 */
export function computeAllocation(holdings: AllocationInput[]): {
  segments: AllocationSegment[];
  unpricedCount: number;
} {
  const priced = holdings.filter((h) => Number.isFinite(h.value) && h.value > 0);
  const unpricedCount = holdings.length - priced.length;
  const total = priced.reduce((s, h) => s + h.value, 0);
  if (total <= 0) return { segments: [], unpricedCount };
  const sorted = [...priced].sort((a, b) => b.value - a.value);
  const top = sorted.slice(0, ALLOCATION_TOP_N);
  const rest = sorted.slice(ALLOCATION_TOP_N);
  const segments: AllocationSegment[] = top.map((h, i) => ({
    label: h.symbol,
    value: h.value,
    share: (h.value / total) * 100,
    color: ALLOCATION_COLORS[i % ALLOCATION_COLORS.length],
  }));
  if (rest.length > 0) {
    const otherValue = rest.reduce((s, h) => s + h.value, 0);
    segments.push({
      label: `Other (${rest.length})`,
      value: otherValue,
      share: (otherValue / total) * 100,
      color: ALLOCATION_OTHER_COLOR,
    });
  }
  // Floating-point drift: fold the remainder into the largest segment
  // so the shares sum to exactly 100.
  const drift = 100 - segments.reduce((s, seg) => s + seg.share, 0);
  if (segments.length > 0 && drift !== 0) {
    segments[0].share += drift;
  }
  return { segments, unpricedCount };
}

export function AllocationBar({ holdings }: { holdings: AllocationInput[] }) {
  const { segments, unpricedCount } = computeAllocation(holdings);
  if (segments.length === 0) return null;
  const summary = segments.map((s) => `${s.label} ${s.share.toFixed(1)}%`).join(', ');
  return (
    <section aria-label="Portfolio allocation" className="glass-card p-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Allocation</p>
      <div
        className="mt-3 flex h-3 w-full overflow-hidden rounded-full"
        role="img"
        aria-label={`Allocation by value: ${summary}`}
      >
        {segments.map((s) => (
          <div
            key={s.label}
            style={{ width: `${s.share}%`, backgroundColor: s.color }}
            title={`${s.label}: ${s.share.toFixed(1)}%`}
          />
        ))}
      </div>
      {/* Legend wraps (flex-wrap) so it stays readable at 390px. */}
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
        {segments.map((s) => (
          <li key={s.label} className="flex min-w-0 items-center gap-1.5 text-sm">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-sm"
              style={{ backgroundColor: s.color }}
            />
            <span className="truncate font-semibold">{s.label}</span>
            <span className="tabular-nums text-muted">{s.share.toFixed(1)}%</span>
          </li>
        ))}
      </ul>
      {unpricedCount > 0 && (
        <p className="mt-3 text-xs text-muted">
          Not counted: {unpricedCount} holding{unpricedCount === 1 ? '' : 's'} without a live price.
        </p>
      )}
    </section>
  );
}
