export function SkeletonRow() {
  return (
    <div className="px-4 py-4 border-b border-border">
      <div className="flex gap-4">
        <div className="h-4 bg-overlay rounded w-24 animate-shimmer" />
        <div className="h-4 bg-overlay rounded flex-1 animate-shimmer" />
        <div className="h-4 bg-overlay rounded w-16 animate-shimmer" />
        <div className="h-4 bg-overlay rounded w-16 animate-shimmer" />
      </div>
    </div>
  );
}

export function SkeletonTable() {
  return (
    <div className="rounded-xl border border-border bg-surface-2 overflow-hidden">
      <div className="px-4 py-3.5 border-b border-border font-semibold text-muted text-sm">
        <div className="h-4 bg-overlay rounded w-32 animate-shimmer" />
      </div>
      {Array.from({ length: 5 }).map((_, i) => (
        <SkeletonRow key={i} />
      ))}
    </div>
  );
}

export function SkeletonChart() {
  return (
    <div className="rounded-xl border border-border bg-surface-2 p-6 h-80">
      <div className="h-full bg-overlay rounded-lg animate-shimmer" />
    </div>
  );
}
