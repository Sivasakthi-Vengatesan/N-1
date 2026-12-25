'use client';

import { useState } from 'react';
import { ShieldCheck, Upload } from 'lucide-react';
import {
  evaluateDecision,
  validateReceiptSchema,
  verifyEvidenceReceipt,
  type DecisionRecord,
} from '@n1/sdk';
import { AppShell } from '@/components/AppShell';
import { useN1Store } from '@/lib/store';

type VerifierBadge =
  | 'VALID'
  | 'INVALID'
  | 'TAMPERED'
  | 'UNKNOWN SIGNER'
  | 'UNVERIFIABLE'
  | 'RECOMPUTATION MISMATCH';

interface ReceiptCheckRow {
  receiptId: string;
  badge: VerifierBadge;
  detail: string;
}

export default function PublicVerifierPage() {
  const { activeDecision, trustedKeys } = useN1Store();
  const [input, setInput] = useState('');
  const [overall, setOverall] = useState<VerifierBadge | null>(null);
  const [summary, setSummary] = useState<string>('');
  const [rows, setRows] = useState<ReceiptCheckRow[]>([]);
  const [recompDetail, setRecompDetail] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const handleLoadActive = () => {
    if (!activeDecision) return;
    setInput(JSON.stringify(activeDecision, null, 2));
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setOverall('INVALID');
      setSummary('Uploaded file exceeds 2 MiB safety limit.');
      return;
    }
    setInput(await file.text());
  };

  const handleVerify = async () => {
    setVerifying(true);
    setRows([]);
    setRecompDetail(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(input);
    } catch (err) {
      setOverall('INVALID');
      setSummary(`Malformed JSON: ${err instanceof Error ? err.message : String(err)}`);
      setVerifying(false);
      return;
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setOverall('INVALID');
      setSummary('Expected an exported N−1 DecisionReport JSON object.');
      setVerifying(false);
      return;
    }

    const report = parsed as Partial<DecisionRecord>;
    if (!Array.isArray(report.receipts) || !report.policy) {
      setOverall('UNVERIFIABLE');
      setSummary('JSON object is missing required `receipts` array or `policy` definition.');
      setVerifying(false);
      return;
    }

    const checkRows: ReceiptCheckRow[] = [];
    let anyTampered = false;
    let anyUnknownSigner = false;
    let anyInvalid = false;

    for (const r of report.receipts) {
      const schemaOk = validateReceiptSchema(r);
      if (!schemaOk.valid) {
        anyInvalid = true;
        checkRows.push({ receiptId: String((r as { receiptId?: string }).receiptId ?? 'unknown'), badge: 'INVALID', detail: schemaOk.errors.join('; ') });
        continue;
      }
      const ver = await verifyEvidenceReceipt(r, { trustedKeys });
      let badge: VerifierBadge = 'VALID';
      if (ver.checks.signature.status === 'FAIL' || ver.checks.artifactIntegrity.status === 'FAIL') {
        badge = 'TAMPERED';
        anyTampered = true;
      } else if (ver.checks.publisherIdentity.status === 'UNKNOWN') {
        badge = 'UNKNOWN SIGNER';
        anyUnknownSigner = true;
      } else if (!ver.admissible) {
        badge = 'INVALID';
        anyInvalid = true;
      }
      checkRows.push({
        receiptId: ver.receiptId ?? 'unnamed',
        badge,
        detail: `schema=${ver.checks.schema.status} · sig=${ver.checks.signature.status} · issuer=${ver.checks.publisherIdentity.status} · digest=${ver.checks.artifactIntegrity.status} · expiry=${ver.checks.expiry.status}`,
      });
    }

    // Independently recompute contingency & outcome from policy + receipts
    const recomputed = evaluateDecision(report.policy, report.receipts, {
      decisionId: report.id,
      decisionTitle: report.title,
      invalidatedIds: new Set(report.invalidatedRootIds ?? []),
    });

    const claimedOutcome = report.outcome;
    const claimedMargin = report.contingency?.resilienceMargin ?? null;
    const mismatch =
      (claimedOutcome !== undefined && claimedOutcome !== recomputed.outcome) ||
      (report.contingency !== undefined && claimedMargin !== recomputed.contingency.resilienceMargin);

    setRows(checkRows);
    setRecompDetail(
      `Claimed: ${claimedOutcome ?? 'none'} (R=${claimedMargin ?? 'N/A'}) · Recomputed: ${recomputed.outcome} (R=${recomputed.contingency.resilienceMargin ?? 'N/A'}, cut sets=${recomputed.contingency.minimalCutSets.length})`,
    );

    if (mismatch) {
      setOverall('RECOMPUTATION MISMATCH');
      setSummary('Claimed report outcome or resilience margin does NOT match deterministic recomputation.');
    } else if (anyTampered) {
      setOverall('TAMPERED');
      setSummary('One or more receipts failed cryptographic signature or SHA-256 digest verification.');
    } else if (anyInvalid) {
      setOverall('INVALID');
      setSummary('One or more receipts failed schema, expiry, revocation, or provenance admissibility checks.');
    } else if (anyUnknownSigner) {
      setOverall('UNKNOWN SIGNER');
      setSummary('Deterministic recomputation matches, but no matching trusted issuer keyring is loaded in this browser session (self-signed/unknown signers are NOT automatically trusted).');
    } else {
      setOverall('VALID');
      setSummary('All receipts passed signature & integrity checks and recomputed contingency results match exactly. Note: integrity does NOT prove factual truth.');
    }
    setVerifying(false);
  };

  const tone = (b: VerifierBadge) =>
    b === 'VALID'
      ? 'border-[#4ade80]/40 bg-[#4ade80]/12 text-[#4ade80]'
      : b === 'UNKNOWN SIGNER' || b === 'UNVERIFIABLE'
        ? 'border-[#ff8a3d]/40 bg-[#ff8a3d]/12 text-[#ff8a3d]'
        : 'border-[#f87171]/40 bg-[#f87171]/12 text-[#f87171]';

  return (
    <AppShell title="Public Verifier" subtitle="Standalone zero-LLM receipt & report integrity verifier">
      <div className="mx-auto max-w-5xl space-y-5">
        <div>
          <h2 className="text-[26px] font-semibold tracking-tight text-[#f2ede6]">
            Public Evidence Report Verifier
          </h2>
          <p className="mt-1 text-[13px] text-[#f2ede6]/62">
            Independently validate exported N−1 JSON decision reports: schema, SHA-256 digests, ECDSA P-256 signatures, signer trust, and deterministic contingency recomputation.
          </p>
        </div>

        <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-[#f2ede6]">Import or paste exported N−1 report JSON</span>
            <div className="flex flex-wrap gap-2">
              {activeDecision && (
                <button
                  type="button"
                  onClick={handleLoadActive}
                  className="rounded border border-[#f2ede6]/16 bg-[#1f1d1a] px-2.5 py-1 text-[11.5px] text-[#f2ede6] hover:bg-[#262320]"
                >
                  Load active session report
                </button>
              )}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#f2ede6]/16 bg-[#1f1d1a] px-2.5 py-1 text-[11.5px] text-[#f2ede6] hover:bg-[#262320]">
                <Upload className="h-3.5 w-3.5" /> Upload JSON
                <input type="file" accept="application/json,.json" onChange={handleFile} className="hidden" />
              </label>
            </div>
          </div>

          <textarea
            rows={12}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder='Paste exported DecisionReport JSON (from Decision Reports → JSON report)…'
            aria-label="Exported N-1 JSON report"
            className="w-full rounded border border-[#f2ede6]/16 bg-[#101010] p-3 font-mono text-[11.5px] text-[#f2ede6]"
          />

          <button
            type="button"
            disabled={!input.trim() || verifying}
            onClick={handleVerify}
            className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-[#ff8a3d] px-4 text-[12.5px] font-semibold text-[#101010] hover:bg-[#ff9f5e] disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" />
            {verifying ? 'Verifying & recomputing…' : 'Independently Verify & Recompute'}
          </button>
        </section>

        {overall && (
          <section className="space-y-4 rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className={`rounded border px-2.5 py-1 font-mono text-[12px] font-semibold ${tone(overall)}`}>
                {overall}
              </span>
              <p className="text-[12.5px] text-[#f2ede6]/80">{summary}</p>
            </div>
            {recompDetail && (
              <div className="rounded border border-[#f2ede6]/12 bg-[#101010] px-3 py-2 font-mono text-[11.5px] text-[#f2ede6]/80">
                {recompDetail}
              </div>
            )}
            {rows.length > 0 && (
              <div className="divide-y divide-[#f2ede6]/12 rounded border border-[#f2ede6]/12 bg-[#101010]">
                {rows.map((row) => (
                  <div key={row.receiptId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11.5px]">
                    <span className="font-mono font-medium text-[#f2ede6]">{row.receiptId}</span>
                    <span className="font-mono text-[#f2ede6]/60">{row.detail}</span>
                    <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${tone(row.badge)}`}>
                      {row.badge}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
