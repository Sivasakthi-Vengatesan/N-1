'use client';

export function GraphLegend() {
  return (
    <div
      className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border border-[#f2ede6]/15 bg-[#161514] px-3 py-2 text-[11px] text-[#f2ede6]/70"
      aria-label="Graph legend"
    >
      <span className="inline-flex items-center gap-1.5">
        <span className="h-0.5 w-4 bg-[#f2ede6]/75" aria-hidden="true" />
        Documented dependency
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-0 w-4 border-t border-dashed border-[#a1a1aa]" aria-hidden="true" />
        Uncertain / self-declared
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-0.5 w-4 bg-[#f87171]" aria-hidden="true" />
        Contradiction / failed path
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-0 w-4 border-t-2 border-dashed border-[#ff8a3d]" aria-hidden="true" />
        Shared failure domain
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-[#4ade80]" aria-hidden="true" />
        Verified
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-[#ff8a3d]" aria-hidden="true" />
        Partial / fragile
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-[#f87171]" aria-hidden="true" />
        Invalid
      </span>
    </div>
  );
}
