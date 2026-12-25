'use client';

import { CheckCircle2, HelpCircle, XCircle, AlertTriangle } from 'lucide-react';
import type { ReceiptVerificationResult, ValidationCheckResult } from '@n1/sdk';

function checkIcon(status: ValidationCheckResult['status']) {
  if (status === 'PASS') return <CheckCircle2 className="h-4 w-4 text-[#4ade80]" aria-hidden="true" />;
  if (status === 'FAIL') return <XCircle className="h-4 w-4 text-[#f87171]" aria-hidden="true" />;
  if (status === 'WARN') return <AlertTriangle className="h-4 w-4 text-[#ff8a3d]" aria-hidden="true" />;
  return <HelpCircle className="h-4 w-4 text-[#f2ede6]/62" aria-hidden="true" />;
}

export function ReceiptInspector({ result }: { result: ReceiptVerificationResult }) {
  const rows: Array<[string, ValidationCheckResult]> = [
    ['Schema validity', result.checks.schema],
    ['Protocol compatibility', result.checks.protocolCompatibility],
    ['Signature validity', result.checks.signature],
    ['Publisher identity', result.checks.publisherIdentity],
    ['Artifact integrity', result.checks.artifactIntegrity],
    ['Expiry status', result.checks.expiry],
    ['Provenance completeness', result.checks.provenanceCompleteness],
    ['Replay / conflict check', result.checks.replay],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
        <div>
          <div className="text-[11px] font-medium text-[#f2ede6]/62 uppercase tracking-wider">
            Verification result (individual checks — no single trust score)
          </div>
          <div className="mt-1 font-mono text-[14px] font-semibold text-[#f2ede6]">
            {result.receiptId ?? 'Unnamed receipt'}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
              result.admissible
                ? 'border-[#4ade80]/30 bg-[#4ade80]/8 text-[#4ade80]'
                : 'border-[#f87171]/30 bg-[#f87171]/8 text-[#f87171]'
            }`}
          >
            {result.admissible ? 'ADMISSIBLE' : 'NOT ADMISSIBLE'}
          </span>
          <span className="rounded border border-[#f2ede6]/16 bg-[#1f1d1a] px-2 py-0.5 font-mono text-[11px] text-[#f2ede6]">
            {result.ancestryState}
          </span>
        </div>
      </div>

      <div className="divide-y divide-[#f2ede6]/12 rounded-lg border border-[#f2ede6]/16 bg-[#161514]">
        {rows.map(([label, check]) => (
          <div key={label} className="flex items-start gap-3 px-4 py-2.5 text-[12px]">
            <div className="mt-0.5 shrink-0">{checkIcon(check.status)}</div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#f2ede6]">{label}</span>
                <span className="font-mono text-[10.5px] text-[#f2ede6]/62">{check.status}</span>
              </div>
              <p className="mt-0.5 text-[11.5px] text-[#f2ede6]/62">{check.detail}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-[#4ade80]/25 bg-[#4ade80]/5 p-3.5">
          <h4 className="text-[12px] font-semibold text-[#4ade80]">What this receipt establishes</h4>
          <ul className="mt-2 space-y-1 text-[11.5px] text-[#f2ede6]">
            {result.establishes.length === 0 ? (
              <li className="text-[#f2ede6]/62">Nothing established.</li>
            ) : (
              result.establishes.map((e, i) => <li key={i}>• {e}</li>)
            )}
          </ul>
        </div>
        <div className="rounded-lg border border-[#ff8a3d]/25 bg-[#ff8a3d]/5 p-3.5">
          <h4 className="text-[12px] font-semibold text-[#ff8a3d]">What remains unverified</h4>
          <ul className="mt-2 space-y-1 text-[11.5px] text-[#f2ede6]">
            {result.unverified.map((u, i) => (
              <li key={i}>• {u}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
