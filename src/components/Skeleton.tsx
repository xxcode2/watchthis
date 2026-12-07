export function SkeletonRow() {
  return (
    <div className="px-4 py-4 border-b border-white/5 animate-pulse">
      <div className="flex gap-4">
        <div className="h-4 bg-white/[0.06] rounded w-24" />
        <div className="h-4 bg-white/[0.06] rounded flex-1" />
        <div className="h-4 bg-white/[0.06] rounded w-16" />
        <div className="h-4 bg-white/[0.06] rounded w-16" />
      </div>
    </div>
  );
}

export function SkeletonTable() {
  return (
    <div className="rounded-[20px] border border-white/[0.08] bg-gradient-to-b from-[#10161d] to-[#0c1116] overflow-hidden">
      <div className="px-4 py-3.5 border-b border-white/[0.08] font-semibold text-[#9CA3AF] text-sm animate-pulse">
        <div className="h-4 bg-white/[0.06] rounded w-32" />
      </div>
      {Array.from({ length: 5 }).map((_, i) => (
        <SkeletonRow key={i} />
      ))}
    </div>
  );
}

export function SkeletonChart() {
  return (
    <div className="rounded-[20px] border border-white/[0.08] bg-gradient-to-b from-[#10161d] to-[#0c1116] p-6 h-80 animate-pulse">
      <div className="h-full bg-white/[0.06] rounded-xl" />
    </div>
  );
}
