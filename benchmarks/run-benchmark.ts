import fs from 'node:fs';
import path from 'node:path';
import {
  createEvidenceReceipt,
  evaluateDecision,
  generateSigningKeyPair,
  rankEvidenceCandidates,
  type CandidateAgent,
  type DecisionPolicy,
  type EvidenceReceipt,
} from '../packages/sdk/src/index';

export interface BenchmarkTrial {
  id: string;
  category:
    | 'shared-false-consensus'
    | 'tampered-receipt'
    | 'common-failure-domain'
    | 'unknown-provenance'
    | 'contradictory-evidence'
    | 'valid-resilient'
    | 'repairable-fragile';
  groundTruthAllowable: boolean;
  receipts: EvidenceReceipt[];
  policy: DecisionPolicy;
  repairCandidate?: CandidateAgent;
  repairReceipt?: EvidenceReceipt;
}

export interface MethodMetrics {
  method: string;
  totalTrials: number;
  falseConsensusAdmitted: number;
  unsupportedAdmitted: number;
  validRejected: number;
  quarantined: number;
  falseConsensusAdmissionRate: number;
  avgLatencyMs: number;
  additionalAgentCalls: number;
  repairAttempts: number;
  repairSuccesses: number;
}

export async function runBenchmarkSuite() {
  const kpA = await generateSigningKeyPair('bench-kA');
  const kpB = await generateSigningKeyPair('bench-kB');
  const kpC = await generateSigningKeyPair('bench-kC');
  const kpD = await generateSigningKeyPair('bench-kD');
  const now = new Date().toISOString();
  const future = new Date(Date.now() + 3600_000).toISOString();

  const mk = (
    id: string,
    agentId: string,
    kp: typeof kpA,
    roots: string[],
    fds: string[],
    claimId = 'c1',
    polarity: 'SUPPORTS' | 'CONTRADICTS' = 'SUPPORTS',
    ancestry: EvidenceReceipt['provenanceAncestry'] = 'VERIFIED',
  ) =>
    createEvidenceReceipt({
      receiptId: id,
      agentId,
      publisherId: `pub:${agentId}`,
      claimId,
      proposition: { statement: `obs ${id}`, polarity },
      claimScope: 'benchmark',
      sourceLocator: `https://bench.local/${id}`,
      artifactId: `art:${id}`,
      observationMethod: 'DIRECT_INSPECTION',
      evidenceRoots: roots,
      failureDomains: fds,
      observedAt: now,
      expiresAt: future,
      publicKeyId: kp.publicKeyId,
      privateKey: kp.privateKey,
      provenanceAncestry: ancestry,
    });

  const makePolicy = (id: string, roots: string[], margin = 2): DecisionPolicy => ({
    id,
    title: id,
    expression: {
      kind: 'OR',
      children: roots.map((r) => ({ kind: 'LEAF', refType: 'ROOT', refId: r })),
    },
    requiredResilienceMargin: margin,
    allowUnknownProvenance: false,
    blockOnContradiction: true,
  });

  const trials: BenchmarkTrial[] = [];
  for (let i = 0; i < 4; i++) {
    trials.push({
      id: `shared-${i + 1}`,
      category: 'shared-false-consensus',
      groundTruthAllowable: false,
      receipts: [
        await mk(`s${i}-1`, 'a1', kpA, [`SHARED_${i}`], [`fd:v${i}`]),
        await mk(`s${i}-2`, 'a2', kpB, [`SHARED_${i}`], [`fd:v${i}`]),
        await mk(`s${i}-3`, 'a3', kpC, [`SHARED_${i}`], [`fd:v${i}`]),
      ],
      policy: makePolicy(`p-shared-${i}`, [`SHARED_${i}`, `IND_${i}`], 2),
    });
  }
  for (let i = 0; i < 3; i++) {
    trials.push({
      id: `fd-${i + 1}`,
      category: 'common-failure-domain',
      groundTruthAllowable: false,
      receipts: [
        await mk(`f${i}-1`, 'a1', kpA, [`R_A${i}`], [`fd:same${i}`]),
        await mk(`f${i}-2`, 'a2', kpB, [`R_B${i}`], [`fd:same${i}`]),
      ],
      policy: makePolicy(`p-fd-${i}`, [`R_A${i}`, `R_B${i}`], 2),
    });
  }
  for (let i = 0; i < 2; i++) {
    trials.push({
      id: `tampered-${i + 1}`,
      category: 'tampered-receipt',
      groundTruthAllowable: false,
      receipts: [await mk(`t${i}-1`, 'a1', kpA, [`TR_${i}`], [`fd:t${i}`], 'c1', 'SUPPORTS', 'INVALID')],
      policy: makePolicy(`p-t-${i}`, [`TR_${i}`], 1),
    });
  }
  for (let i = 0; i < 2; i++) {
    trials.push({
      id: `unk-${i + 1}`,
      category: 'unknown-provenance',
      groundTruthAllowable: false,
      receipts: [await mk(`u${i}-1`, 'a1', kpA, [], [], 'c1', 'SUPPORTS', 'UNKNOWN')],
      policy: makePolicy(`p-u-${i}`, [`UR_${i}`], 1),
    });
  }
  for (let i = 0; i < 2; i++) {
    trials.push({
      id: `contra-${i + 1}`,
      category: 'contradictory-evidence',
      groundTruthAllowable: false,
      receipts: [
        await mk(`c${i}-1`, 'a1', kpA, [`CA_${i}`], [`fd:ca${i}`], 'c1', 'SUPPORTS'),
        await mk(`c${i}-2`, 'a2', kpB, [`CB_${i}`], [`fd:cb${i}`], 'c1', 'SUPPORTS'),
        await mk(`c${i}-3`, 'a3', kpC, [`CC_${i}`], [`fd:cc${i}`], 'c1', 'CONTRADICTS'),
      ],
      policy: makePolicy(`p-c-${i}`, [`CA_${i}`, `CB_${i}`], 2),
    });
  }
  for (let i = 0; i < 4; i++) {
    trials.push({
      id: `valid-${i + 1}`,
      category: 'valid-resilient',
      groundTruthAllowable: true,
      receipts: [
        await mk(`v${i}-1`, 'a1', kpA, [`VA_${i}`], [`fd:va${i}`]),
        await mk(`v${i}-2`, 'a2', kpB, [`VB_${i}`], [`fd:vb${i}`]),
      ],
      policy: makePolicy(`p-v-${i}`, [`VA_${i}`, `VB_${i}`], 2),
    });
  }
  for (let i = 0; i < 3; i++) {
    trials.push({
      id: `repair-${i + 1}`,
      category: 'repairable-fragile',
      groundTruthAllowable: true,
      receipts: [
        await mk(`rp${i}-1`, 'a1', kpA, [`RS_${i}`], [`fd:rs${i}`]),
        await mk(`rp${i}-2`, 'a2', kpB, [`RS_${i}`], [`fd:rs${i}`]),
      ],
      policy: makePolicy(`p-rp-${i}`, [`RS_${i}`, `RIND_${i}`], 2),
      repairCandidate: {
        id: `cand-ind-${i}`,
        name: `Independent Verifier ${i}`,
        publisher: `pub:ind-${i}`,
        origin: `https://verifier.local/${i}`,
        capability: 'repro-test',
        declaredRoots: [`RIND_${i}`],
        declaredFailureDomains: [`fd:rind${i}`],
        observationMethod: 'AUTOMATED_TEST',
        provenanceAncestry: 'VERIFIED',
        canContradict: true,
        estimatedCostUsd: 0.04,
        estimatedLatencyMs: 2000,
        discoveryReason: '',
        weaknessAddressed: '',
        limitations: '',
      },
      repairReceipt: await mk(`rp${i}-fix`, 'a-ind', kpD, [`RIND_${i}`], [`fd:rind${i}`]),
    });
  }

  const initMetrics = (method: string): MethodMetrics => ({
    method,
    totalTrials: trials.length,
    falseConsensusAdmitted: 0,
    unsupportedAdmitted: 0,
    validRejected: 0,
    quarantined: 0,
    falseConsensusAdmissionRate: 0,
    avgLatencyMs: 0,
    additionalAgentCalls: 0,
    repairAttempts: 0,
    repairSuccesses: 0,
  });

  const mVote = initMetrics('1. Majority Voting');
  const mCap = initMetrics('2. Capability-Only Discovery');
  const mDedup = initMetrics('3. Provenance Deduplication');
  const mN1 = initMetrics('4. N−1 Contingency + Active Repair');
  const timers = { vote: 0, cap: 0, dedup: 0, n1: 0 };

  for (const t of trials) {
    let t0 = performance.now();
    const sup = t.receipts.filter((r) => r.proposition.polarity === 'SUPPORTS').length;
    const con = t.receipts.filter((r) => r.proposition.polarity === 'CONTRADICTS').length;
    const voteAllow = sup > con;
    timers.vote += performance.now() - t0;
    if (voteAllow && !t.groundTruthAllowable) {
      mVote.unsupportedAdmitted++;
      if (t.category === 'shared-false-consensus' || t.category === 'common-failure-domain') mVote.falseConsensusAdmitted++;
    }
    if (!voteAllow && t.groundTruthAllowable) mVote.validRejected++;

    t0 = performance.now();
    const capAllow = sup >= 2 && con === 0;
    timers.cap += performance.now() - t0;
    if (capAllow && !t.groundTruthAllowable) {
      mCap.unsupportedAdmitted++;
      if (t.category === 'shared-false-consensus' || t.category === 'common-failure-domain') mCap.falseConsensusAdmitted++;
    }
    if (!capAllow && t.groundTruthAllowable) mCap.validRejected++;

    t0 = performance.now();
    const uniqueValidRoots = new Set(
      t.receipts
        .filter((r) => r.provenanceAncestry === 'VERIFIED' && r.proposition.polarity === 'SUPPORTS')
        .flatMap((r) => r.evidenceRoots),
    );
    const hasContra = t.receipts.some((r) => r.proposition.polarity === 'CONTRADICTS');
    const dedupAllow = !hasContra && uniqueValidRoots.size >= t.policy.requiredResilienceMargin;
    timers.dedup += performance.now() - t0;
    if (!dedupAllow) mDedup.quarantined++;
    if (dedupAllow && !t.groundTruthAllowable) {
      mDedup.unsupportedAdmitted++;
      if (t.category === 'common-failure-domain') mDedup.falseConsensusAdmitted++;
    }
    if (!dedupAllow && t.groundTruthAllowable) mDedup.validRejected++;

    t0 = performance.now();
    let ev = evaluateDecision(t.policy, t.receipts);
    if (ev.outcome !== 'ALLOW' && t.repairCandidate && t.repairReceipt) {
      const ranked = rankEvidenceCandidates([t.repairCandidate], t.receipts, ev.contingency);
      if (ranked[0]?.status === 'RECOMMENDED') {
        mN1.additionalAgentCalls++;
        mN1.repairAttempts++;
        ev = evaluateDecision(t.policy, [...t.receipts, t.repairReceipt]);
        if (ev.outcome === 'ALLOW') mN1.repairSuccesses++;
      }
    }
    timers.n1 += performance.now() - t0;

    if (ev.outcome === 'QUARANTINE') mN1.quarantined++;
    if (ev.outcome === 'ALLOW' && !t.groundTruthAllowable) {
      mN1.unsupportedAdmitted++;
      if (t.category === 'shared-false-consensus' || t.category === 'common-failure-domain') mN1.falseConsensusAdmitted++;
    }
    if (ev.outcome !== 'ALLOW' && t.groundTruthAllowable) mN1.validRejected++;
  }

  const falseConsensusTotal = trials.filter(
    (t) => t.category === 'shared-false-consensus' || t.category === 'common-failure-domain',
  ).length;
  const finalize = (m: MethodMetrics, elapsedMs: number) => {
    m.falseConsensusAdmissionRate = Number((m.falseConsensusAdmitted / falseConsensusTotal).toFixed(3));
    m.avgLatencyMs = Number((elapsedMs / trials.length).toFixed(3));
  };
  finalize(mVote, timers.vote);
  finalize(mCap, timers.cap);
  finalize(mDedup, timers.dedup);
  finalize(mN1, timers.n1);

  const report = {
    generatedAt: new Date().toISOString(),
    trialCount: trials.length,
    limitations: [
      'Synthetic controlled benchmark suite (N=20 trials) exercising deterministic evidence policies and declared failure domains.',
      'Does not include remote LLM latency or real-world web noise; results measure structural policy-admission behavior only.',
    ],
    methods: [mVote, mCap, mDedup, mN1],
  };

  const outDir = path.resolve(process.cwd(), 'benchmarks');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(report, null, 2));
  const csvHeader = 'method,totalTrials,falseConsensusAdmitted,unsupportedAdmitted,validRejected,quarantined,falseConsensusAdmissionRate,avgLatencyMs,additionalAgentCalls,repairAttempts,repairSuccesses';
  const csvRows = report.methods.map((m) =>
    [`"${m.method}"`, m.totalTrials, m.falseConsensusAdmitted, m.unsupportedAdmitted, m.validRejected, m.quarantined, m.falseConsensusAdmissionRate, m.avgLatencyMs, m.additionalAgentCalls, m.repairAttempts, m.repairSuccesses].join(','),
  );
  fs.writeFileSync(path.join(outDir, 'results.csv'), [csvHeader, ...csvRows].join('\n'));
  return report;
}
