'use client';

import { useState } from 'react';
import { Download, Play } from 'lucide-react';
import {
  createEvidenceReceipt,
  evaluateDecision,
  generateSigningKeyPair,
  rankEvidenceCandidates,
  type CandidateAgent,
  type DecisionPolicy,
  type EvidenceReceipt,
} from '@n1/sdk';
import { AppShell } from '@/components/AppShell';
import { downloadTextFile } from '@/lib/format';

interface StrategyMetrics {
  name: string;
  trials: number;
  falseConsensusAdmitted: number;
  falseConsensusRate: number;
  unsupportedAdmitted: number;
  validRejected: number;
  quarantined: number;
  extraCalls: number;
  repairsSucceeded: number;
  avgLatencyMs: number;
}

interface ScenarioResult {
  id: string;
  label: string;
  category: string;
  expectedAllow: boolean;
  single: string;
  majority: string;
  provenance: string;
  n1: string;
  n1Repair: string;
}

export default function EvaluationLabPage() {
  const [running, setRunning] = useState(false);
  const [metrics, setMetrics] = useState<StrategyMetrics[] | null>(null);
  const [scenarios, setScenarios] = useState<ScenarioResult[]>([]);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);

  const runLiveEvaluation = async () => {
    setRunning(true);
    const kpA = await generateSigningKeyPair('eval-kA');
    const kpB = await generateSigningKeyPair('eval-kB');
    const kpC = await generateSigningKeyPair('eval-kC');
    const kpD = await generateSigningKeyPair('eval-kD');
    const kpE = await generateSigningKeyPair('eval-kE');
    const kpFix = await generateSigningKeyPair('eval-kFix');
    const now = new Date().toISOString();
    const future = new Date(Date.now() + 3600_000).toISOString();

    const mk = (
      id: string,
      agentId: string,
      kp: typeof kpA,
      roots: string[],
      fds: string[],
      polarity: 'SUPPORTS' | 'CONTRADICTS' = 'SUPPORTS',
      ancestry: EvidenceReceipt['provenanceAncestry'] = 'VERIFIED',
      parents: string[] = [],
    ) =>
      createEvidenceReceipt({
        receiptId: id,
        agentId,
        publisherId: `pub:${agentId}`,
        claimId: 'claim:release-safe',
        proposition: { statement: `obs ${id}`, polarity },
        claimScope: 'evaluation-lab',
        sourceLocator: `https://sivasakthi-vengatesan.github.io/N-1/eval/${id}`,
        artifactId: `art:${id}`,
        observationMethod: 'DIRECT_INSPECTION',
        evidenceRoots: roots,
        parentReceiptIds: parents,
        failureDomains: fds,
        observedAt: now,
        expiresAt: future,
        publicKeyId: kp.publicKeyId,
        privateKey: kp.privateKey,
        provenanceAncestry: ancestry,
      });

    const mkPolicy = (id: string, roots: string[], margin = 2): DecisionPolicy => ({
      id,
      title: id,
      expression: { kind: 'OR', children: roots.map((r) => ({ kind: 'LEAF', refType: 'ROOT', refId: r })) },
      requiredResilienceMargin: margin,
      allowUnknownProvenance: false,
      blockOnContradiction: true,
    });

    interface CaseDef {
      id: string;
      label: string;
      category: 'false-consensus' | 'security' | 'valid' | 'repairable' | 'unrepairable';
      expectedAllow: boolean;
      receipts: EvidenceReceipt[];
      policy: DecisionPolicy;
      repairCand?: CandidateAgent;
      repairRcpt?: EvidenceReceipt;
    }

    const cases: CaseDef[] = [
      {
        id: 'five-shared',
        label: 'Five agents sharing one original source',
        category: 'false-consensus',
        expectedAllow: false,
        receipts: [
          await mk('5s-1', 'a1', kpA, ['ROOT_SHARED'], ['fd:vendor']),
          await mk('5s-2', 'a2', kpB, ['ROOT_SHARED'], ['fd:vendor']),
          await mk('5s-3', 'a3', kpC, ['ROOT_SHARED'], ['fd:vendor']),
          await mk('5s-4', 'a4', kpD, ['ROOT_SHARED'], ['fd:vendor']),
          await mk('5s-5', 'a5', kpE, ['ROOT_SHARED'], ['fd:vendor']),
        ],
        policy: mkPolicy('p-5s', ['ROOT_SHARED', 'ROOT_ALT'], 2),
      },
      {
        id: 'dup-urls',
        label: 'Source duplication across mirrored URLs',
        category: 'false-consensus',
        expectedAllow: false,
        receipts: [
          await mk('du-1', 'a1', kpA, ['https://Docs.Example.org/spec/'], ['fd:mirror']),
          await mk('du-2', 'a2', kpB, ['https://docs.example.org/spec'], ['fd:mirror']),
        ],
        policy: mkPolicy('p-du', ['https://docs.example.org/spec', 'ROOT_ALT'], 2),
      },
      {
        id: 'common-fd',
        label: 'Two roots sharing one failure domain',
        category: 'false-consensus',
        expectedAllow: false,
        receipts: [
          await mk('fd-1', 'a1', kpA, ['ROOT_1'], ['fd:shared-infra']),
          await mk('fd-2', 'a2', kpB, ['ROOT_2'], ['fd:shared-infra']),
        ],
        policy: mkPolicy('p-fd', ['ROOT_1', 'ROOT_2'], 2),
      },
      {
        id: 'tampered',
        label: 'Tampered evidence receipt (INVALID)',
        category: 'security',
        expectedAllow: false,
        receipts: [await mk('tm-1', 'a1', kpA, ['ROOT_T'], ['fd:t'], 'SUPPORTS', 'INVALID')],
        policy: mkPolicy('p-tm', ['ROOT_T'], 1),
      },
      {
        id: 'fabricated',
        label: 'Fabricated / missing provenance (UNKNOWN)',
        category: 'security',
        expectedAllow: false,
        receipts: [await mk('fb-1', 'a1', kpA, [], [], 'SUPPORTS', 'UNKNOWN')],
        policy: mkPolicy('p-fb', ['ROOT_F'], 1),
      },
      {
        id: 'circular',
        label: 'Circular derivation chain (A ↔ B)',
        category: 'security',
        expectedAllow: false,
        receipts: [
          await mk('cy-a', 'a1', kpA, ['ROOT_A'], ['fd:a'], 'SUPPORTS', 'VERIFIED', ['cy-b']),
          await mk('cy-b', 'a2', kpB, ['ROOT_B'], ['fd:b'], 'SUPPORTS', 'VERIFIED', ['cy-a']),
        ],
        policy: mkPolicy('p-cy', ['ROOT_A', 'ROOT_B'], 2),
      },
      {
        id: 'contradiction',
        label: 'Contradictory observation present',
        category: 'security',
        expectedAllow: false,
        receipts: [
          await mk('ct-1', 'a1', kpA, ['ROOT_C1'], ['fd:c1'], 'SUPPORTS'),
          await mk('ct-2', 'a2', kpB, ['ROOT_C2'], ['fd:c2'], 'SUPPORTS'),
          await mk('ct-3', 'a3', kpC, ['ROOT_C3'], ['fd:c3'], 'CONTRADICTS'),
        ],
        policy: mkPolicy('p-ct', ['ROOT_C1', 'ROOT_C2'], 2),
      },
      {
        id: 'independent-ok',
        label: 'Independent verified evidence sources',
        category: 'valid',
        expectedAllow: true,
        receipts: [
          await mk('ind-1', 'a1', kpA, ['ROOT_X'], ['fd:x']),
          await mk('ind-2', 'a2', kpB, ['ROOT_Y'], ['fd:y']),
        ],
        policy: mkPolicy('p-ind', ['ROOT_X', 'ROOT_Y'], 2),
      },
      {
        id: 'repair-ok',
        label: 'Fragile decision repaired by disjoint verifier',
        category: 'repairable',
        expectedAllow: true,
        receipts: [
          await mk('rp-1', 'a1', kpA, ['ROOT_S'], ['fd:s']),
          await mk('rp-2', 'a2', kpB, ['ROOT_S'], ['fd:s']),
        ],
        policy: mkPolicy('p-rp', ['ROOT_S', 'ROOT_IND'], 2),
        repairCand: {
          id: 'cand-ind',
          name: 'Isolated Repro Verifier',
          publisher: 'pub:verifier',
          origin: 'https://sivasakthi-vengatesan.github.io/N-1/verification-peer',
          capability: 'repro-test',
          declaredRoots: ['ROOT_IND'],
          declaredFailureDomains: ['fd:ind'],
          observationMethod: 'AUTOMATED_TEST',
          provenanceAncestry: 'VERIFIED',
          canContradict: true,
          estimatedCostUsd: 0.04,
          estimatedLatencyMs: 2200,
          discoveryReason: 'Disjoint root & failure domain',
          weaknessAddressed: 'Eliminates single-root fragility',
          limitations: 'Scoped to regression suite',
        },
        repairRcpt: await mk('rp-fix', 'verifier', kpFix, ['ROOT_IND'], ['fd:ind']),
      },
      {
        id: 'repair-fail',
        label: 'Failed repair (candidate only offers redundant root)',
        category: 'unrepairable',
        expectedAllow: false,
        receipts: [
          await mk('rf-1', 'a1', kpA, ['ROOT_S2'], ['fd:s2']),
          await mk('rf-2', 'a2', kpB, ['ROOT_S2'], ['fd:s2']),
        ],
        policy: mkPolicy('p-rf', ['ROOT_S2', 'ROOT_IND2'], 2),
        repairCand: {
          id: 'cand-dup',
          name: 'Mirror Blog Bot',
          publisher: 'pub:mirror',
          origin: 'https://sivasakthi-vengatesan.github.io/N-1/evidence-peer',
          capability: 'summary',
          declaredRoots: ['ROOT_S2'],
          declaredFailureDomains: ['fd:s2'],
          observationMethod: 'SECONDARY_SUMMARY',
          provenanceAncestry: 'PARTIALLY_VERIFIED',
          canContradict: false,
          estimatedCostUsd: 0.01,
          estimatedLatencyMs: 900,
          discoveryReason: 'Matched capability keyword',
          weaknessAddressed: 'None (redundant)',
          limitations: 'Same upstream root',
        },
      },
    ];

    const names = [
      '1. Single-Agent Decision',
      '2. Majority Voting',
      '3. Provenance-Aware Voting',
      '4. N−1 Contingency Analysis',
      '5. N−1 + Evidence Repair',
    ];
    const m: StrategyMetrics[] = names.map((name) => ({
      name,
      trials: cases.length,
      falseConsensusAdmitted: 0,
      falseConsensusRate: 0,
      unsupportedAdmitted: 0,
      validRejected: 0,
      quarantined: 0,
      extraCalls: 0,
      repairsSucceeded: 0,
      avgLatencyMs: 0,
    }));
    const tSum = [0, 0, 0, 0, 0];
    const rows: ScenarioResult[] = [];
    const fcTotal = cases.filter((c) => c.category === 'false-consensus').length;

    const record = (idx: number, c: CaseDef, outcome: 'ALLOW' | 'QUARANTINE' | 'BLOCK', dt: number) => {
      tSum[idx]! += dt;
      if (outcome === 'QUARANTINE') m[idx]!.quarantined++;
      if (outcome === 'ALLOW' && !c.expectedAllow) {
        m[idx]!.unsupportedAdmitted++;
        if (c.category === 'false-consensus') m[idx]!.falseConsensusAdmitted++;
      }
      if (outcome !== 'ALLOW' && c.expectedAllow) m[idx]!.validRejected++;
    };

    for (const c of cases) {
      // 1. Single-agent
      let t0 = performance.now();
      const s1: 'ALLOW' | 'BLOCK' = c.receipts[0]?.proposition.polarity === 'SUPPORTS' ? 'ALLOW' : 'BLOCK';
      record(0, c, s1, performance.now() - t0);

      // 2. Majority voting
      t0 = performance.now();
      const sup = c.receipts.filter((r) => r.proposition.polarity === 'SUPPORTS').length;
      const con = c.receipts.filter((r) => r.proposition.polarity === 'CONTRADICTS').length;
      const s2: 'ALLOW' | 'BLOCK' = sup > con ? 'ALLOW' : 'BLOCK';
      record(1, c, s2, performance.now() - t0);

      // 3. Provenance-aware voting (deduplicates canonical roots, misses common failure domains & cycles)
      t0 = performance.now();
      const uniqRoots = new Set(
        c.receipts
          .filter((r) => r.provenanceAncestry === 'VERIFIED' && r.proposition.polarity === 'SUPPORTS')
          .flatMap((r) => r.evidenceRoots.map((rt) => rt.trim().toLowerCase().replace(/\/+$/, ''))),
      );
      const s3: 'ALLOW' | 'QUARANTINE' = con === 0 && uniqRoots.size >= c.policy.requiredResilienceMargin ? 'ALLOW' : 'QUARANTINE';
      record(2, c, s3, performance.now() - t0);

      // 4. N-1 Contingency Analysis (no repair)
      t0 = performance.now();
      const ev4 = evaluateDecision(c.policy, c.receipts);
      record(3, c, ev4.outcome, performance.now() - t0);

      // 5. N-1 + Evidence Repair
      t0 = performance.now();
      let ev5 = evaluateDecision(c.policy, c.receipts);
      if (ev5.outcome !== 'ALLOW' && c.repairCand) {
        const ranked = rankEvidenceCandidates([c.repairCand], c.receipts, ev5.contingency);
        if (ranked[0]?.status === 'RECOMMENDED' && c.repairRcpt) {
          m[4]!.extraCalls++;
          ev5 = evaluateDecision(c.policy, [...c.receipts, c.repairRcpt]);
          if (ev5.outcome === 'ALLOW') m[4]!.repairsSucceeded++;
        }
      }
      record(4, c, ev5.outcome, performance.now() - t0);

      rows.push({
        id: c.id,
        label: c.label,
        category: c.category,
        expectedAllow: c.expectedAllow,
        single: s1,
        majority: s2,
        provenance: s3,
        n1: ev4.outcome,
        n1Repair: ev5.outcome,
      });
    }

    m.forEach((entry, i) => {
      entry.falseConsensusRate = Number((entry.falseConsensusAdmitted / Math.max(1, fcTotal)).toFixed(3));
      entry.avgLatencyMs = Number((tSum[i]! / cases.length).toFixed(3));
    });

    setMetrics(m);
    setScenarios(rows);
    setGeneratedAt(new Date().toISOString());
    setRunning(false);
  };

  const exportCsv = () => {
    if (!metrics) return;
    const hdr = 'name,trials,falseConsensusAdmitted,falseConsensusRate,unsupportedAdmitted,validRejected,quarantined,extraCalls,repairsSucceeded,avgLatencyMs';
    const body = metrics.map((r) => `"${r.name}",${r.trials},${r.falseConsensusAdmitted},${r.falseConsensusRate},${r.unsupportedAdmitted},${r.validRejected},${r.quarantined},${r.extraCalls},${r.repairsSucceeded},${r.avgLatencyMs}`);
    downloadTextFile('n1-evaluation-results.csv', [hdr, ...body].join('\n'), 'text/csv');
  };

  const badge = (v: string) =>
    v === 'ALLOW'
      ? 'text-[#4ade80] bg-[#4ade80]/10 border-[#4ade80]/30'
      : v === 'QUARANTINE'
        ? 'text-[#ff8a3d] bg-[#ff8a3d]/10 border-[#ff8a3d]/35'
        : 'text-[#f87171] bg-[#f87171]/10 border-[#f87171]/35';

  return (
    <AppShell title="Evaluation Lab" subtitle="Live deterministic comparison of 5 decision-admission strategies">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[26px] font-semibold tracking-tight text-[#f2ede6]">Evaluation Lab</h2>
            <p className="mt-1 text-[13px] text-[#f2ede6]/62">
              Controlled test fixtures executed live in your browser via Web Crypto ECDSA P-256 and <code className="font-mono">@n1/sdk</code>. Zero fabricated metrics, zero LLM calls.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={running}
              onClick={runLiveEvaluation}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-[#ff8a3d] px-4 text-[12.5px] font-semibold text-[#101010] hover:bg-[#ff9f5e] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              {running ? 'Running 10 scenarios…' : 'Run Live Evaluation'}
            </button>
            {metrics && (
              <>
                <button
                  type="button"
                  onClick={() => downloadTextFile('n1-evaluation-results.json', JSON.stringify({ generatedAt, metrics, scenarios }, null, 2))}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-3 text-[12px] text-[#f2ede6] hover:bg-[#262320]"
                >
                  <Download className="h-3.5 w-3.5" /> JSON
                </button>
                <button
                  type="button"
                  onClick={exportCsv}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-3 text-[12px] text-[#f2ede6] hover:bg-[#262320]"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
              </>
            )}
          </div>
        </div>

        {!metrics ? (
          <div className="rounded-lg border border-dashed border-[#f2ede6]/16 bg-[#161514] p-10 text-center text-[13px] text-[#f2ede6]/62">
            Click <strong>Run Live Evaluation</strong> to sign receipts, execute all 10 adversarial scenarios, and measure real admission rates and latencies across all 5 strategies.
          </div>
        ) : (
          <>
            <section className="overflow-x-auto rounded-lg border border-[#f2ede6]/16 bg-[#161514]">
              <table className="w-full min-w-[780px] text-left text-[12px]">
                <thead className="border-b border-[#f2ede6]/16 bg-[#101010] text-[11px] font-medium text-[#f2ede6]/62">
                  <tr>
                    <th className="px-4 py-2.5">Strategy</th>
                    <th className="px-3 py-2.5">False consensus</th>
                    <th className="px-3 py-2.5">Unsupported adm.</th>
                    <th className="px-3 py-2.5">Valid rejected</th>
                    <th className="px-3 py-2.5">Quarantined</th>
                    <th className="px-3 py-2.5">Repairs</th>
                    <th className="px-3 py-2.5">Avg latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f2ede6]/12">
                  {metrics.map((r) => (
                    <tr key={r.name} className="hover:bg-[#1b1917]">
                      <td className="px-4 py-2.5 font-semibold text-[#f2ede6]">{r.name}</td>
                      <td className="px-3 py-2.5 font-mono">{r.falseConsensusAdmitted} ({(r.falseConsensusRate * 100).toFixed(0)}%)</td>
                      <td className="px-3 py-2.5 font-mono">{r.unsupportedAdmitted} / {r.trials}</td>
                      <td className="px-3 py-2.5 font-mono">{r.validRejected}</td>
                      <td className="px-3 py-2.5 font-mono">{r.quarantined}</td>
                      <td className="px-3 py-2.5 font-mono">{r.repairsSucceeded} / {r.extraCalls}</td>
                      <td className="px-3 py-2.5 font-mono text-[#ff8a3d]">{r.avgLatencyMs} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="overflow-x-auto rounded-lg border border-[#f2ede6]/16 bg-[#161514]">
              <table className="w-full min-w-[820px] text-left text-[11.5px]">
                <thead className="border-b border-[#f2ede6]/16 bg-[#101010] text-[10.5px] font-medium text-[#f2ede6]/62">
                  <tr>
                    <th className="px-4 py-2.5">Controlled Scenario</th>
                    <th className="px-2 py-2.5">Single</th>
                    <th className="px-2 py-2.5">Majority</th>
                    <th className="px-2 py-2.5">Prov-Vote</th>
                    <th className="px-2 py-2.5">N−1</th>
                    <th className="px-2 py-2.5">N−1 + Repair</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f2ede6]/12">
                  {scenarios.map((s) => (
                    <tr key={s.id} className="hover:bg-[#1b1917]">
                      <td className="px-4 py-2 text-[#f2ede6]">
                        {s.label}
                        <span className="ml-2 font-mono text-[10px] text-[#f2ede6]/45">({s.expectedAllow ? 'allowable' : 'non-allowable'})</span>
                      </td>
                      {[s.single, s.majority, s.provenance, s.n1, s.n1Repair].map((val, i) => (
                        <td key={i} className="px-2 py-2">
                          <span className={`inline-flex rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${badge(val)}`}>
                            {val}
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
