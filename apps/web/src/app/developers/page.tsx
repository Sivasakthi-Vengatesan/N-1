import { AppShell } from '@/components/AppShell';

const SDK_METHODS = [
  ['createEvidenceReceipt(input)', 'Signs a canonical v1.0.0 receipt using Web Crypto ECDSA P-256 and SHA-256.'],
  ['verifyEvidenceReceipt(raw, options)', 'Checks schema, protocol, signature, issuer key binding, artifact integrity, expiry, provenance, and replay.'],
  ['buildProvenanceGraph(receipts, options)', 'Constructs a typed DAG with cycles, shared roots, missing ancestry, and contradiction records.'],
  ['detectSharedDependencies(receipts)', 'Groups observations, claims, and agents sharing evidence roots or failure domains.'],
  ['evaluateDecisionPolicy(policy, receipts, failedIds)', 'Pure Boolean policy evaluator over qualified active evidence.'],
  ['simulateContingency(policy, receipts, options)', 'Runs N−1 root and failure-domain contingencies and returns cut sets, margin, and diversity.'],
  ['analyzeMinimalCutSets(policy, receipts, options)', 'Bounded combination enumeration returning inclusion-minimal failing sets.'],
  ['calculateResilienceMargin(supported, cuts, complete)', 'Computes integer resilience margin R = min |S| subject to P(E \\ S) = false.'],
  ['rankEvidenceCandidates(candidates, receipts, contingency)', 'Explains candidate ranking across resilience, diagnostic value, overlap, cost, and latency.'],
  ['invalidateEvidence(targetId, decisions)', 'Propagates downstream recall across dependent claims and decisions.'],
  ['evaluateDecision(policy, receipts, options)', 'Deterministic ALLOW / QUARANTINE / BLOCK decision gateway.'],
];

export default function DevelopersPage() {
  return (
    <AppShell title="SDK & API Docs" subtitle="@n1/sdk TypeScript reference and Open Agentic Web manifests">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h2 className="type-page-title text-[#f2ede6]">
            SDK &amp; API Documentation
          </h2>
          <p className="type-body mt-1 text-[#f2ede6]/62">
            The deterministic <code className="type-code">@n1/sdk</code> package requires zero LLM inference calls and runs natively in browsers and Node.js 22+.
          </p>
        </div>

        <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-5">
          <h3 className="type-section-heading text-[#f2ede6]">Quickstart</h3>
          <pre className="type-code mt-3 overflow-x-auto rounded-md border border-[#f2ede6]/16 bg-[#101010] p-4 text-[#f2ede6]">
{`import {
  generateSigningKeyPair,
  createEvidenceReceipt,
  verifyEvidenceReceipt,
  buildProvenanceGraph,
  simulateContingency,
  evaluateDecision,
} from '@n1/sdk';

const keys = await generateSigningKeyPair('key-demo-1');
const receipt = await createEvidenceReceipt({
  receiptId: 'rcpt-1',
  agentId: 'agent:verifier',
  publisherId: 'pub:demo',
  claimId: 'claim:release-integrity',
  proposition: { statement: 'Regression checks passed', polarity: 'SUPPORTS' },
  claimScope: 'release-review',
  sourceLocator: 'https://example.org/ci/run-1',
  artifactId: 'artifact:ci-1',
  observationMethod: 'AUTOMATED_TEST',
  evidenceRoots: ['root:ci-run-1'],
  observedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 86400_000).toISOString(),
  publicKeyId: keys.publicKeyId,
  privateKey: keys.privateKey,
});

const check = await verifyEvidenceReceipt(receipt, {
  trustedKeys: [{ publicKeyId: keys.publicKeyId, publisherId: 'pub:demo', jwk: keys.publicJwk }],
});`}
          </pre>
        </section>

        <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-5">
          <h3 className="type-section-heading text-[#f2ede6]">Exported functions</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="type-table w-full min-w-[600px] text-left">
              <thead className="border-b border-[#f2ede6]/16 bg-[#101010] text-[12px] font-medium text-[#f2ede6]/62">
                <tr>
                  <th className="px-3 py-2">Function</th>
                  <th className="px-3 py-2">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2ede6]/12">
                {SDK_METHODS.map(([fn, desc]) => (
                  <tr key={fn}>
                    <td className="px-3 py-2 font-mono text-[11.5px] font-medium text-[#ff8a3d] whitespace-nowrap">
                      {fn}
                    </td>
                    <td className="px-3 py-2 text-[#f2ede6]/80">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-5">
          <h3 className="type-section-heading text-[#f2ede6]">
            Open Agentic Web public manifests
          </h3>
          <p className="type-body mt-1 text-[#f2ede6]/62">
            Standard MVP 0.3 discovery documents published directly by this site.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <a
              href={(process.env.NEXT_PUBLIC_PAGES_BASE || "") + "/agent-manifest.json"}
              className="rounded-md border border-[#f2ede6]/16 bg-[#101010] px-3 py-2 font-mono text-[12px] text-[#f2ede6] hover:border-[#ff8a3d]/50"
            >
              /agent-manifest.json
            </a>
            <a
              href={(process.env.NEXT_PUBLIC_PAGES_BASE || "") + "/agent-network.json"}
              className="rounded-md border border-[#f2ede6]/16 bg-[#101010] px-3 py-2 font-mono text-[12px] text-[#f2ede6] hover:border-[#ff8a3d]/50"
            >
              /agent-network.json
            </a>
            <a
              href={(process.env.NEXT_PUBLIC_PAGES_BASE || "") + "/links.json"}
              className="rounded-md border border-[#f2ede6]/16 bg-[#101010] px-3 py-2 font-mono text-[12px] text-[#f2ede6] hover:border-[#ff8a3d]/50"
            >
              /links.json
            </a>
            <a
              href={(process.env.NEXT_PUBLIC_PAGES_BASE || "") + "/actions.json"}
              className="rounded-md border border-[#f2ede6]/16 bg-[#101010] px-3 py-2 font-mono text-[12px] text-[#f2ede6] hover:border-[#ff8a3d]/50"
            >
              /actions.json
            </a>
            <a
              href={(process.env.NEXT_PUBLIC_PAGES_BASE || "") + "/schemas/evidence-receipt.schema.json"}
              className="rounded-md border border-[#f2ede6]/16 bg-[#101010] px-3 py-2 font-mono text-[12px] text-[#f2ede6] hover:border-[#ff8a3d]/50"
            >
              /schemas/evidence-receipt.schema.json
            </a>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
