'use client';

import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import {
  N1_PROTOCOL_VERSION,
  verifyEvidenceReceipt,
  type ReceiptVerificationResult,
} from '@n1/sdk';
import { AppShell } from '@/components/AppShell';
import { ReceiptInspector } from '@/components/ReceiptInspector';
import { useN1Store } from '@/lib/store';

const SCHEMA_SUMMARY = [
  ['protocolVersion', 'const "1.0.0"', 'Protocol version identifier'],
  ['receiptId', 'string', 'Unique receipt identifier for replay protection'],
  ['agentId', 'string', 'Originating agent identifier'],
  ['publisherId', 'string', 'Entity bound to the signing key'],
  ['claimId', 'string', 'Structured claim target'],
  ['proposition', 'object', 'statement, polarity (SUPPORTS | CONTRADICTS | NEUTRAL)'],
  ['claimScope', 'string', 'Bounded scope of validity'],
  ['sourceLocator', 'string', 'Locator or URL of the observed source'],
  ['artifactId', 'string', 'Canonical artifact identifier'],
  ['observationMethod', 'enum', 'DIRECT_INSPECTION, AUTOMATED_TEST, CRYPTOGRAPHIC_ATTESTATION, …'],
  ['evidenceRoots', 'string[]', 'Declared upstream primary evidence roots'],
  ['parentReceiptIds', 'string[]', 'Parent receipt chain for derived observations'],
  ['observedAt / issuedAt / expiresAt', 'ISO-8601', 'Observation and validity window timestamps'],
  ['contentDigest', 'sha256:hex64', 'SHA-256 digest of canonical payload'],
  ['failureDomains', 'string[]', 'Known shared infrastructure or publisher domains'],
  ['signingAlgorithm', 'ECDSA_P256_SHA256', 'Standard Web Crypto signature algorithm'],
  ['publicKeyId / signature', 'string', 'Key binding ID and Base64URL ECDSA signature'],
];

export default function EvidenceProtocolPage() {
  const { activeDecision, trustedKeys, sampleInvalidReceipt, runControlledFixtureAnalysis, isRunning } =
    useN1Store();

  const [jsonInput, setJsonInput] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [result, setResult] = useState<ReceiptVerificationResult | null>(null);
  const [validating, setValidating] = useState(false);

  const handleLoadValid = () => {
    const first = activeDecision?.receipts[0];
    if (!first) return;
    setJsonInput(JSON.stringify(first, null, 2));
    setParseError(null);
  };

  const handleLoadTampered = () => {
    if (!sampleInvalidReceipt) return;
    setJsonInput(JSON.stringify(sampleInvalidReceipt, null, 2));
    setParseError(null);
  };

  const handleValidate = async () => {
    setParseError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonInput);
    } catch (err) {
      setParseError(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
      setResult(null);
      return;
    }
    setValidating(true);
    const ver = await verifyEvidenceReceipt(parsed, { trustedKeys });
    setResult(ver);
    setValidating(false);
  };

  return (
    <AppShell
      title="Evidence Protocol"
      subtitle={`N−1 Evidence Exchange Protocol v${N1_PROTOCOL_VERSION}`}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[26px] font-semibold tracking-tight text-[#f2ede6]">
              Evidence Protocol Explorer
            </h2>
            <p className="mt-1 text-[13px] text-[#f2ede6]/62">
              Inspect the v{N1_PROTOCOL_VERSION} receipt schema and validate JSON receipts using the live Web Crypto verification engine.
            </p>
          </div>
          {!activeDecision && (
            <button
              type="button"
              disabled={isRunning}
              onClick={() => runControlledFixtureAnalysis()}
              className="h-9 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-3.5 text-[12px] font-medium text-[#f2ede6] hover:bg-[#1f1d1a]"
            >
              {isRunning ? 'Loading…' : 'Load sample signed receipts'}
            </button>
          )}
        </div>

        {/* Live Validator */}
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="flex flex-col rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <h3 className="text-[15px] font-semibold text-[#f2ede6]">Live receipt validator</h3>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={!activeDecision}
                  onClick={handleLoadValid}
                  className="rounded border border-[#f2ede6]/16 bg-[#101010] px-2 py-1 text-[11px] font-medium text-[#f2ede6] hover:bg-[#1f1d1a] disabled:opacity-40"
                >
                  Load valid sample
                </button>
                <button
                  type="button"
                  disabled={!sampleInvalidReceipt}
                  onClick={handleLoadTampered}
                  className="rounded border border-[#f87171]/25 bg-[#f87171]/6 px-2 py-1 text-[11px] font-medium text-[#f87171] hover:bg-[#f87171]/12 disabled:opacity-40"
                >
                  Load tampered sample
                </button>
              </div>
            </div>

            <textarea
              aria-label="Evidence receipt JSON input"
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder='Paste an N−1 v1.0.0 evidence receipt JSON payload here, or load a signed sample above…'
              rows={16}
              className="w-full flex-1 rounded-md border border-[#f2ede6]/16 bg-[#101010] p-3 font-mono text-[11.5px] leading-relaxed text-[#f2ede6] focus:border-[#ff8a3d]"
            />

            {parseError && (
              <p className="mt-2 text-[12px] text-[#f87171]">{parseError}</p>
            )}

            <button
              type="button"
              disabled={!jsonInput.trim() || validating}
              onClick={handleValidate}
              className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-[#ff8a3d] px-4 text-[12.5px] font-medium text-[#101010] hover:bg-[#ff9f5e] disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {validating ? 'Verifying…' : 'Validate Evidence Receipt'}
            </button>
          </section>

          <section>
            {result ? (
              <ReceiptInspector result={result} />
            ) : (
              <div className="flex h-full min-h-[300px] items-center justify-center rounded-lg border border-dashed border-[#f2ede6]/16 bg-[#161514] p-6 text-center text-[13px] text-[#f2ede6]/62">
                Validation output will distinguish schema validity, signature validity, publisher identity, artifact integrity, expiry status, and provenance completeness — never a single misleading trust score.
              </div>
            )}
          </section>
        </div>

        {/* Schema reference */}
        <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
          <h3 className="text-[16px] font-semibold text-[#f2ede6]">
            JSON Schema fields (v{N1_PROTOCOL_VERSION})
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-[12px]">
              <thead className="border-b border-[#f2ede6]/16 bg-[#101010] text-[11px] font-medium text-[#f2ede6]/62">
                <tr>
                  <th className="px-3 py-2">Field</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Purpose</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2ede6]/12">
                {SCHEMA_SUMMARY.map(([field, type, desc]) => (
                  <tr key={field}>
                    <td className="px-3 py-2 font-mono text-[11.5px] font-medium text-[#f2ede6]">{field}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-[#ff8a3d]">{type}</td>
                    <td className="px-3 py-2 text-[#f2ede6]/80">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
