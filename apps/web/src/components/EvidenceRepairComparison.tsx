'use client';

import type { RepairAttemptRecord } from '@n1/sdk';
import { OutcomeBadge } from './StatusBadge';

export function EvidenceRepairComparison({ record }: { record: RepairAttemptRecord }) {
  return (
    <div className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f2ede6]/16 pb-3">
        <div>
          <h3 className="text-[14px] font-semibold text-[#f2ede6]">
            Before / After repair comparison — {record.candidateAgentName}
          </h3>
          <p className="mt-0.5 font-mono text-[11px] text-[#f2ede6]/62">Receipt: {record.receiptId}</p>
        </div>
        <span
          className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
            record.repairEffective
              ? 'border-[#4ade80]/25 bg-[#4ade80]/8 text-[#4ade80]'
              : 'border-[#ff8a3d]/25 bg-[#ff8a3d]/8 text-[#ff8a3d]'
          }`}
        >
          {record.repairEffective ? 'Resilience improved (validated)' : 'No margin improvement'}
        </span>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-md border border-[#f2ede6]/16 bg-[#101010] p-3">
          <div className="text-[11px] text-[#f2ede6]/62">Qualified evidence roots</div>
          <div className="mt-1 font-mono text-[15px] font-semibold text-[#f2ede6]">
            {record.previousQualifiedRoots.length} → {record.currentQualifiedRoots.length}
          </div>
        </div>
        <div className="rounded-md border border-[#f2ede6]/16 bg-[#101010] p-3">
          <div className="text-[11px] text-[#f2ede6]/62">Critical dependencies</div>
          <div className="mt-1 font-mono text-[15px] font-semibold text-[#f2ede6]">
            {record.previousCriticalDeps.length} → {record.remainingCriticalDeps.length}
          </div>
        </div>
        <div className="rounded-md border border-[#f2ede6]/16 bg-[#101010] p-3">
          <div className="text-[11px] text-[#f2ede6]/62">Resilience margin</div>
          <div className="mt-1 font-mono text-[15px] font-semibold text-[#f2ede6]">
            R={record.previousMargin ?? 'N/A'} → R={record.currentMargin ?? 'N/A'}
          </div>
        </div>
        <div className="rounded-md border border-[#f2ede6]/16 bg-[#101010] p-3">
          <div className="text-[11px] text-[#f2ede6]/62">Policy outcome</div>
          <div className="mt-1.5 flex items-center gap-1.5">
            <OutcomeBadge outcome={record.previousOutcome} />
            <span className="text-[#f2ede6]/62">→</span>
            <OutcomeBadge outcome={record.currentOutcome} />
          </div>
        </div>
      </div>

      <p className="mt-3 text-[12px] leading-relaxed text-[#f2ede6]/80">{record.note}</p>
    </div>
  );
}
