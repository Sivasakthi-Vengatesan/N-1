'use client';

export function ResilienceIndicator({
  margin,
  threshold = 2,
  compact = false,
}: {
  margin: number | null;
  threshold?: number;
  compact?: boolean;
}) {
  if (margin === null) {
    return (
      <span className="type-evidence-id inline-flex items-center gap-1.5 rounded border border-[#f87171]/35 bg-[#f87171]/12 px-2 py-0.5 font-medium tabular-nums text-[#f87171]">
        R = 0 / Unsupported
      </span>
    );
  }

  const satisfies = margin >= threshold;
  const fragile = margin === 1;
  const cls = satisfies
    ? 'border-[#4ade80]/35 bg-[#4ade80]/12 text-[#4ade80]'
    : fragile
      ? 'border-[#ff8a3d]/40 bg-[#ff8a3d]/12 text-[#ff8a3d]'
      : 'border-[#f87171]/35 bg-[#f87171]/12 text-[#f87171]';

  const label = fragile ? 'Single-point fragile' : satisfies ? `Meets R≥${threshold}` : `Below R≥${threshold}`;

  return (
    <div className="inline-flex items-center gap-2">
      <span className={`inline-flex items-center rounded border px-2 py-0.5 font-mono font-medium tabular-nums ${compact ? 'text-[12px]' : 'type-resilience'} ${cls}`}>
        R = {margin}
      </span>
      {!compact && <span className="text-[12px] text-[#f2ede6]/70">{label}</span>}
    </div>
  );
}
