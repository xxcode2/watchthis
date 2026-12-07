export function SkeletonRow() {
  return (
    <div className="px-4 py-4 border-b border-border animate-pulse-soft">
      <div className="flex gap-4">
        <div className="h-4 bg-overlay rounded w-24" />
        <div className="h-4 bg-overlay rounded flex-1" />
        <div className="h-4 bg-overlay rounded w-16" />
        <div className="h-4 bg-overlay rounded w-16" />
      </div>
    </div>
  );
}

export function SkeletonTable() {
  return (
    <div className="rounded-[20px] border border-border bg-gradient-to-b from-surface to-ink-2 overflow-hidden">
      <div className="px-4 py-3.5 border-b border-border font-semibold text-muted text-sm animate-pulse-soft">
        <div className="h-4 bg-overlay rounded w-32" />
      </div>
      {Array.from({ length: 5 }).map((_, i) => (
        <SkeletonRow key={i} />
      ))}
    </div>
  );
}

export function SkeletonChart() {
  return (
    <div className="rounded-[20px] border border-border bg-gradient-to-b from-surface to-ink-2 p-6 h-80 animate-pulse-soft">
      <div className="h-full bg-overlay rounded-xl" />
    </div>
  );
}
