'use client';

import { ShieldCheck, X } from 'lucide-react';
import type { RankedCandidate } from '@n1/sdk';

export function ConsentDialog({
  candidate,
  onApprove,
  onDeny,
}: {
  candidate: RankedCandidate;
  onApprove: () => void;
  onDeny: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[#ff8a3d]/15 text-[#ff8a3d]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="consent-dialog-title" className="text-[15px] font-semibold text-[#f2ede6]">
                External agent invocation consent
              </h2>
              <p className="text-[12px] text-[#f2ede6]/62">
                Open Agentic Web origin &amp; privacy boundary check
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDeny}
            aria-label="Close consent dialog"
            className="rounded p-1 text-[#f2ede6]/62 hover:bg-[#1f1d1a]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5 rounded-md border border-[#f2ede6]/16 bg-[#101010] p-3 text-[12px]">
          <div className="flex justify-between gap-3">
            <span className="text-[#f2ede6]/62">Destination origin</span>
            <code className="font-mono text-[#f2ede6]">{candidate.origin}</code>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-[#f2ede6]/62">Agent / Publisher</span>
            <code className="font-mono text-[#f2ede6]">{candidate.publisher}</code>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-[#f2ede6]/62">Purpose</span>
            <span className="font-mono text-[#f2ede6]">{candidate.capability}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-[#f2ede6]/62">Declared roots</span>
            <span className="font-mono text-[#f2ede6]">
              {candidate.declaredRoots.length > 0 ? candidate.declaredRoots.join(', ') : 'None declared'}
            </span>
          </div>
        </div>

        <ul className="mt-3 space-y-1 text-[11.5px] text-[#f2ede6]/80">
          <li>• No inference API keys or credentials will be transmitted to the peer publisher.</li>
          <li>• Private local session context is stripped before request dispatch.</li>
          <li>• Returned evidence receipts will be cryptographically verified before admission.</li>
        </ul>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onDeny}
            className="h-9 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-3.5 text-[12.5px] font-medium text-[#f2ede6] hover:bg-[#1f1d1a]"
          >
            Deny
          </button>
          <button
            type="button"
            onClick={onApprove}
            className="h-9 rounded-md bg-[#ff8a3d] px-4 text-[12.5px] font-medium text-[#101010] hover:bg-[#ff9f5e]"
          >
            Approve &amp; Acquire Evidence
          </button>
        </div>
      </div>
    </div>
  );
}
