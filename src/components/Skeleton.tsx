export function SkeletonRow() {
  return (
    <div className="px-4 py-3 border-b border-[#1F2937] animate-pulse">
      <div className="flex gap-4">
        <div className="h-4 bg-[#1F2937] rounded w-24" />
        <div className="h-4 bg-[#1F2937] rounded flex-1" />
        <div className="h-4 bg-[#1F2937] rounded w-16" />
        <div className="h-4 bg-[#1F2937] rounded w-16" />
      </div>
    </div>
  );
}

export function SkeletonTable() {
  return (
    <div className="bg-[#111827] border border-[#1F2937] rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-[#1F2937] font-semibold text-[#9CA3AF] text-sm animate-pulse">
        <div className="h-4 bg-[#1F2937] rounded w-32" />
      </div>
      {Array.from({ length: 5 }).map((_, i) => (
        <SkeletonRow key={i} />
      ))}
    </div>
  );
}

export function SkeletonChart() {
  return (
    <div className="bg-[#111827] border border-[#1F2937] rounded-lg p-6 h-80 animate-pulse">
      <div className="h-full bg-[#1F2937] rounded" />
    </div>
  );
}
