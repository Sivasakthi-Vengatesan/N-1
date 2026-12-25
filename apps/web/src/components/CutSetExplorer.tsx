'use client';

import type { MinimalCutSet } from '@n1/sdk';

export function CutSetExplorer({
  cutSets,
  selectedCutSetId,
  onSelectCutSet,
  completeness,
}: {
  cutSets: MinimalCutSet[];
  selectedCutSetId: string | null;
  onSelectCutSet: (cutSet: MinimalCutSet | null) => void;
  completeness: 'COMPLETE' | 'BOUNDED_INCOMPLETE' | 'INVALID_INPUT';
}) {
  return (
    <div className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-semibold text-[#f2ede6]">Minimal cut sets</h3>
          <p className="mt-0.5 text-[12px] text-[#f2ede6]/62">
            Inclusion-minimal failure combinations that remove baseline policy support. Select one to highlight affected nodes.
          </p>
        </div>
        <span
          className={`rounded border px-2 py-0.5 font-mono text-[10.5px] font-medium ${
            completeness === 'COMPLETE'
              ? 'border-[#4ade80]/25 bg-[#4ade80]/8 text-[#4ade80]'
              : 'border-[#ff8a3d]/25 bg-[#ff8a3d]/8 text-[#ff8a3d]'
          }`}
        >
          {completeness}
        </span>
      </div>

      {cutSets.length === 0 ? (
        <p className="mt-3 rounded-md border border-[#f2ede6]/16 bg-[#101010] px-3 py-2.5 text-[12px] text-[#f2ede6]/62">
          No cut sets computed (decision is either unsupported at baseline or no failing combinations exist within the search bound).
        </p>
      ) : (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {cutSets.map((cs) => {
            const active = selectedCutSetId === cs.id;
            return (
              <button
                key={cs.id}
                type="button"
                onClick={() => onSelectCutSet(active ? null : cs)}
                className={`rounded-md border p-3 text-left transition-colors ${
                  active
                    ? 'border-[#f87171] bg-[#f87171]/6'
                    : 'border-[#f2ede6]/16 bg-[#101010] hover:border-[#ff8a3d]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#f2ede6]">
                    {`{${cs.members.join(', ')}}`}
                  </span>
                  <span className="rounded bg-[#161514] border border-[#f2ede6]/16 px-1.5 py-0.5 font-mono text-[10px] text-[#f2ede6]/80">
                    size {cs.size}
                  </span>
                </div>
                <div className="mt-1.5 text-[11px] text-[#f2ede6]/62">
                  Type: <span className="font-mono">{cs.memberKind}</span>
                </div>
                {cs.unsupportedPolicyBranches.length > 0 && (
                  <div className="mt-1 text-[11px] text-[#ff8a3d]">
                    Breaks: {cs.unsupportedPolicyBranches[0]}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
