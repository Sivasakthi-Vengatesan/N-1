'use client';

import type { RankedCandidate } from '@n1/sdk';
import { CandidateStatusBadge } from './StatusBadge';

export function AgentCandidateTable({
  candidates,
  selectedId,
  onSelect,
}: {
  candidates: RankedCandidate[];
  selectedId: string | null;
  onSelect: (candidate: RankedCandidate) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-[#f2ede6]/16 bg-[#161514]">
      <table className="w-full min-w-[820px] text-left text-[12px]">
        <thead className="border-b border-[#f2ede6]/16 bg-[#101010] text-[11px] font-medium text-[#f2ede6]/62">
          <tr>
            <th className="px-3.5 py-2.5">Agent name</th>
            <th className="px-3.5 py-2.5">Published capability</th>
            <th className="px-3.5 py-2.5">Publisher</th>
            <th className="px-3.5 py-2.5">Evidence overlap</th>
            <th className="px-3.5 py-2.5">Pred. R delta</th>
            <th className="px-3.5 py-2.5">Diagnostic</th>
            <th className="px-3.5 py-2.5">Est. cost</th>
            <th className="px-3.5 py-2.5">Selection status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f2ede6]/12">
          {candidates.map((c) => {
            const active = selectedId === c.id;
            return (
              <tr
                key={c.id}
                onClick={() => onSelect(c)}
                className={`cursor-pointer transition-colors ${
                  active ? 'bg-[#ff8a3d]/10' : 'hover:bg-[#101010]'
                }`}
              >
                <td className="px-3.5 py-2.5 font-medium text-[#f2ede6]">{c.name}</td>
                <td className="px-3.5 py-2.5 font-mono text-[11px] text-[#f2ede6]/80">{c.capability}</td>
                <td className="px-3.5 py-2.5 font-mono text-[11px] text-[#f2ede6]/62">{c.publisher}</td>
                <td className="px-3.5 py-2.5 font-mono text-[11.5px] text-[#f2ede6]">
                  {Math.round(c.knownEvidenceOverlap * 100)}%
                </td>
                <td className="px-3.5 py-2.5 font-mono text-[11.5px] font-semibold">
                  <span
                    className={
                      c.predictedResilienceImprovement > 0 ? 'text-[#4ade80]' : 'text-[#f2ede6]/62'
                    }
                  >
                    {c.predictedResilienceImprovement > 0
                      ? `+${c.predictedResilienceImprovement}`
                      : '0'}
                  </span>
                </td>
                <td className="px-3.5 py-2.5 font-mono text-[11.5px] text-[#f2ede6]">
                  {c.diagnosticValue.toFixed(2)}
                </td>
                <td className="px-3.5 py-2.5 font-mono text-[11.5px] text-[#f2ede6]/62">
                  ${c.estimatedCostUsd.toFixed(2)}
                </td>
                <td className="px-3.5 py-2.5">
                  <CandidateStatusBadge status={c.status} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
