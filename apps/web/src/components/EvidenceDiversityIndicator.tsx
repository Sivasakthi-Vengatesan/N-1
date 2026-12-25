'use client';

import type { DiversityBreakdown } from '@n1/sdk';

export function EvidenceDiversityIndicator({ diversity }: { diversity: DiversityBreakdown }) {
  const pct = Math.round(diversity.score * 100);
  const factors = [
    { label: 'Publisher diversity', value: diversity.publisherDiversity },
    { label: 'Method diversity', value: diversity.methodDiversity },
    { label: 'Infrastructure diversity', value: diversity.infrastructureDiversity },
    { label: 'Provenance completeness', value: diversity.provenanceCompleteness },
    { label: 'Root independence (1 − overlap)', value: Math.max(0, 1 - diversity.sourceOverlapPenalty) },
  ];

  return (
    <div className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[12px] font-medium text-[#f2ede6]">Evidence diversity heuristic</span>
        <span className="font-mono text-[13px] font-semibold text-[#f2ede6]">{diversity.score.toFixed(2)}</span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#1f1d1a]">
        <div
          className="h-full rounded-full bg-[#ff8a3d] transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="mt-3 space-y-1.5">
        {factors.map((f) => (
          <div key={f.label} className="flex items-center justify-between text-[11px] text-[#f2ede6]/62">
            <span>{f.label}</span>
            <span className="font-mono text-[#f2ede6]">{f.value.toFixed(2)}</span>
          </div>
        ))}
      </div>
      <p className="mt-2.5 border-t border-[#f2ede6]/16 pt-2 text-[11px] leading-relaxed text-[#f2ede6]/62">
        Heuristic only — does not prove statistical independence or override deterministic contingency margin.
      </p>
    </div>
  );
}
