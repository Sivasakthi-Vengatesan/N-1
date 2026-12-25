'use client';

import type { FailureScenario } from '@n1/sdk';

export function ContingencyResults({ scenarios }: { scenarios: FailureScenario[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-[#f2ede6]/16 bg-[#161514]">
      <table className="w-full min-w-[680px] text-left text-[12px]">
        <thead className="border-b border-[#f2ede6]/16 bg-[#101010] text-[11px] font-medium text-[#f2ede6]/62">
          <tr>
            <th className="px-3.5 py-2.5">Failure scenario</th>
            <th className="px-3.5 py-2.5">Affected evidence</th>
            <th className="px-3.5 py-2.5">Affected claims</th>
            <th className="px-3.5 py-2.5">Decision support</th>
            <th className="px-3.5 py-2.5">Analysis status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f2ede6]/12">
          {scenarios.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-3.5 py-6 text-center text-[#f2ede6]/62">
                No failure scenarios evaluated yet.
              </td>
            </tr>
          ) : (
            scenarios.map((s) => (
              <tr key={s.id} className="hover:bg-[#101010]">
                <td className="px-3.5 py-2.5 font-mono text-[11.5px] font-medium text-[#f2ede6]">
                  {s.label}
                </td>
                <td className="px-3.5 py-2.5 font-mono text-[11px] text-[#f2ede6]/62">
                  {s.affectedEvidenceIds.length} receipt(s)
                </td>
                <td className="px-3.5 py-2.5 font-mono text-[11px] text-[#f2ede6]/62">
                  {s.affectedClaimIds.join(', ') || '—'}
                </td>
                <td className="px-3.5 py-2.5">
                  <span
                    className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-medium ${
                      s.resultingSupport
                        ? 'border-[#4ade80]/25 bg-[#4ade80]/8 text-[#4ade80]'
                        : 'border-[#f87171]/25 bg-[#f87171]/8 text-[#f87171]'
                    }`}
                  >
                    {s.resultingSupport ? 'Supported' : 'Unsupported'}
                  </span>
                </td>
                <td className="px-3.5 py-2.5 font-mono text-[10.5px] text-[#f2ede6]/80">
                  {s.analysisStatus}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
