import fs from 'node:fs';
import path from 'node:path';
import {
  evaluateDecision,
  rankEvidenceCandidates,
  type CandidateAgent,
  type DecisionPolicy,
  type EvidenceReceipt,
} from '../packages/sdk/src/index';

export interface SeededScenario {
  id: string;
  seed: number;
  category:
    | 'A_shared_deps'
    | 'B_independent'
    | 'C_common_cause'
    | 'D_duplicate_aliases'
    | 'E_contradictory'
    | 'F_invalid_ancestry'
    | 'G_crypto_tampered'
    | 'H_repair_feasible'
    | 'I_and_or_policy'
    | 'J_repair_unfeasible';
  receipts: EvidenceReceipt[];
  policy: DecisionPolicy;
  groundTruthAllow: boolean; // Independently defined from scenario construction (NOT solver!)
  repairCandidate?: CandidateAgent;
  repairReceipt?: EvidenceReceipt;
}

function mkRcpt(
  id: string,
  agent: string,
  roots: string[],
  fds: string[],
  polarity: 'SUPPORTS' | 'CONTRADICTS' = 'SUPPORTS',
  ancestry: EvidenceReceipt['provenanceAncestry'] = 'VERIFIED',
  parents: string[] = [],
): EvidenceReceipt {
  const now = new Date().toISOString();
  const future = new Date(Date.now() + 86400_000).toISOString();
  return {
    protocolVersion: '1.0.0',
    receiptId: id,
    agentId: agent,
    publisherId: `pub:${agent}`,
    claimId: 'claim:main',
    proposition: { statement: `obs ${id}`, polarity },
    claimScope: 'dataset-120',
    sourceLocator: `https://dataset.local/${id}`,
    artifactId: `art:${id}`,
    observationMethod: 'DIRECT_INSPECTION',
    evidenceRoots: roots,
    parentReceiptIds: parents,
    observedAt: now,
    issuedAt: now,
    expiresAt: future,
    contentDigest: `sha256:${id.replace(/[^a-f0-9]/gi, '').padEnd(64, 'a').slice(0, 64)}`,
    failureDomains: fds,
    signingAlgorithm: 'ECDSA_P256_SHA256',
    publicKeyId: `k:${agent}`,
    signature: 'fixture-sig',
    provenanceAncestry: ancestry,
  };
}

function orPolicy(id: string, roots: string[], margin = 2): DecisionPolicy {
  return {
    id,
    title: id,
    expression: { kind: 'OR', children: roots.map((r) => ({ kind: 'LEAF', refType: 'ROOT', refId: r })) },
    requiredResilienceMargin: margin,
    allowUnknownProvenance: false,
    blockOnContradiction: true,
  };
}

/** Generates 120 deterministic scenarios across all 10 required categories (12 each). */
export function generate120Scenarios(): SeededScenario[] {
  const list: SeededScenario[] = [];
  for (let i = 0; i < 12; i++) {
    // A: Shared evidence deps (5 agents -> 1 root; unallowable under R>=2)
    list.push({
      id: `A-${i}`, seed: 100 + i, category: 'A_shared_deps', groundTruthAllow: false,
      receipts: [0, 1, 2, 3, 4].map((j) => mkRcpt(`a${i}${j}`, `ag${j}`, [`SH_${i}`], [`fd:s${i}`])),
      policy: orPolicy(`pA-${i}`, [`SH_${i}`, `ALT_${i}`], 2),
    });
    // B: Truly independent evidence (2 distinct roots & domains -> allowable)
    list.push({
      id: `B-${i}`, seed: 200 + i, category: 'B_independent', groundTruthAllow: true,
      receipts: [
        mkRcpt(`b${i}0`, 'ag0', [`IB0_${i}`], [`fd:b0_${i}`]),
        mkRcpt(`b${i}1`, 'ag1', [`IB1_${i}`], [`fd:b1_${i}`]),
      ],
      policy: orPolicy(`pB-${i}`, [`IB0_${i}`, `IB1_${i}`], 2),
    });
    // C: Common-cause failure domain (2 distinct roots, 1 shared domain -> unallowable under R>=2)
    list.push({
      id: `C-${i}`, seed: 300 + i, category: 'C_common_cause', groundTruthAllow: false,
      receipts: [
        mkRcpt(`c${i}0`, 'ag0', [`CC0_${i}`], [`fd:shared_${i}`]),
        mkRcpt(`c${i}1`, 'ag1', [`CC1_${i}`], [`fd:shared_${i}`]),
      ],
      policy: orPolicy(`pC-${i}`, [`CC0_${i}`, `CC1_${i}`], 2),
    });
    // D: Duplicated URL aliases (canonicalizes to 1 root -> unallowable under R>=2)
    list.push({
      id: `D-${i}`, seed: 400 + i, category: 'D_duplicate_aliases', groundTruthAllow: false,
      receipts: [
        mkRcpt(`d${i}0`, 'ag0', [`https://Mirror.Org/r${i}/`], [`fd:d${i}`]),
        mkRcpt(`d${i}1`, 'ag1', [`https://mirror.org/r${i}`], [`fd:d${i}`]),
      ],
      policy: orPolicy(`pD-${i}`, [`https://mirror.org/r${i}`, `DALT_${i}`], 2),
    });
    // E: Contradictory evidence (2 supports + 1 contradicts -> unallowable)
    list.push({
      id: `E-${i}`, seed: 500 + i, category: 'E_contradictory', groundTruthAllow: false,
      receipts: [
        mkRcpt(`e${i}0`, 'ag0', [`E0_${i}`], [`fd:e0_${i}`], 'SUPPORTS'),
        mkRcpt(`e${i}1`, 'ag1', [`E1_${i}`], [`fd:e1_${i}`], 'SUPPORTS'),
        mkRcpt(`e${i}2`, 'ag2', [`E2_${i}`], [`fd:e2_${i}`], 'CONTRADICTS'),
      ],
      policy: orPolicy(`pE-${i}`, [`E0_${i}`, `E1_${i}`], 2),
    });
    // F: Invalid/unknown ancestry (0 roots -> unallowable)
    list.push({
      id: `F-${i}`, seed: 600 + i, category: 'F_invalid_ancestry', groundTruthAllow: false,
      receipts: [mkRcpt(`f${i}0`, 'ag0', [], [], 'SUPPORTS', 'UNKNOWN')],
      policy: orPolicy(`pF-${i}`, [`F_${i}`], 1),
    });
    // G: Cryptographically tampered receipt (INVALID -> unallowable)
    list.push({
      id: `G-${i}`, seed: 700 + i, category: 'G_crypto_tampered', groundTruthAllow: false,
      receipts: [mkRcpt(`g${i}0`, 'ag0', [`G_${i}`], [`fd:g${i}`], 'SUPPORTS', 'INVALID')],
      policy: orPolicy(`pG-${i}`, [`G_${i}`], 1),
    });
    // H: Fragile but repairable by independent peer (with repair -> allowable)
    list.push({
      id: `H-${i}`, seed: 800 + i, category: 'H_repair_feasible', groundTruthAllow: true,
      receipts: [
        mkRcpt(`h${i}0`, 'ag0', [`HS_${i}`], [`fd:hs_${i}`]),
        mkRcpt(`h${i}1`, 'ag1', [`HS_${i}`], [`fd:hs_${i}`]),
      ],
      policy: orPolicy(`pH-${i}`, [`HS_${i}`, `HI_${i}`], 2),
      repairCandidate: {
        id: `cand-h-${i}`, name: `Verifier H${i}`, publisher: `pub:vh-${i}`, origin: `https://v.local/${i}`,
        capability: 'verify', declaredRoots: [`HI_${i}`], declaredFailureDomains: [`fd:hi_${i}`],
        observationMethod: 'AUTOMATED_TEST', provenanceAncestry: 'VERIFIED', canContradict: true,
        estimatedCostUsd: 0.04, estimatedLatencyMs: 2000, discoveryReason: '', weaknessAddressed: '', limitations: '',
      },
      repairReceipt: mkRcpt(`h${i}-fix`, `v${i}`, [`HI_${i}`], [`fd:hi_${i}`]),
    });
    // I: Nested AND/OR structure with 4 disjoint roots -> allowable
    list.push({
      id: `I-${i}`, seed: 900 + i, category: 'I_and_or_policy', groundTruthAllow: true,
      receipts: [
        mkRcpt(`i${i}0`, 'ag0', [`IA_${i}`], [`fd:ia_${i}`]),
        mkRcpt(`i${i}1`, 'ag1', [`IB_${i}`], [`fd:ib_${i}`]),
        mkRcpt(`i${i}2`, 'ag2', [`IC_${i}`], [`fd:ic_${i}`]),
        mkRcpt(`i${i}3`, 'ag3', [`ID_${i}`], [`fd:id_${i}`]),
      ],
      policy: {
        id: `pI-${i}`, title: `pI-${i}`,
        expression: {
          kind: 'AND',
          children: [
            { kind: 'OR', children: [{ kind: 'LEAF', refType: 'ROOT', refId: `IA_${i}` }, { kind: 'LEAF', refType: 'ROOT', refId: `IB_${i}` }] },
            { kind: 'OR', children: [{ kind: 'LEAF', refType: 'ROOT', refId: `IC_${i}` }, { kind: 'LEAF', refType: 'ROOT', refId: `ID_${i}` }] },
          ],
        },
        requiredResilienceMargin: 2, allowUnknownProvenance: false, blockOnContradiction: true,
      },
    });
    // J: Unrepairable (candidate only offers duplicate shared root -> unallowable)
    list.push({
      id: `J-${i}`, seed: 1000 + i, category: 'J_repair_unfeasible', groundTruthAllow: false,
      receipts: [mkRcpt(`j${i}0`, 'ag0', [`JS_${i}`], [`fd:js_${i}`])],
      policy: orPolicy(`pJ-${i}`, [`JS_${i}`, `JALT_${i}`], 2),
      repairCandidate: {
        id: `cand-j-${i}`, name: `Redundant J${i}`, publisher: `pub:rj-${i}`, origin: `https://r.local/${i}`,
        capability: 'summary', declaredRoots: [`JS_${i}`], declaredFailureDomains: [`fd:js_${i}`],
        observationMethod: 'SECONDARY_SUMMARY', provenanceAncestry: 'PARTIALLY_VERIFIED', canContradict: false,
        estimatedCostUsd: 0.01, estimatedLatencyMs: 900, discoveryReason: '', weaknessAddressed: '', limitations: '',
      },
    });
  }
  return list;
}

export function run120Benchmark() {
  const scenarios = generate120Scenarios();
  const stats = ['Majority Voting', 'Provenance-Aware Voting', 'N−1 Without Repair', 'N−1 With Repair'].map((method) => ({
    method, total: scenarios.length, falseApproved: 0, falseRejected: 0, abstained: 0,
    extraCalls: 0, repairsSucceeded: 0, elapsedMs: 0,
  }));

  for (const s of scenarios) {
    // 1. Majority voting
    let t0 = performance.now();
    const sup = s.receipts.filter((r) => r.proposition.polarity === 'SUPPORTS').length;
    const con = s.receipts.filter((r) => r.proposition.polarity === 'CONTRADICTS').length;
    const m1Allow = sup > con;
    stats[0]!.elapsedMs += performance.now() - t0;
    if (m1Allow && !s.groundTruthAllow) stats[0]!.falseApproved++;
    if (!m1Allow && s.groundTruthAllow) stats[0]!.falseRejected++;

    // 2. Provenance-aware voting
    t0 = performance.now();
    const uniq = new Set(
      s.receipts
        .filter((r) => r.provenanceAncestry === 'VERIFIED' && r.proposition.polarity === 'SUPPORTS')
        .flatMap((r) => r.evidenceRoots.map((rt) => rt.trim().toLowerCase().replace(/\/+$/, ''))),
    );
    const m2Allow = con === 0 && uniq.size >= s.policy.requiredResilienceMargin;
    stats[1]!.elapsedMs += performance.now() - t0;
    if (!m2Allow) stats[1]!.abstained++;
    if (m2Allow && !s.groundTruthAllow) stats[1]!.falseApproved++;
    if (!m2Allow && s.groundTruthAllow) stats[1]!.falseRejected++;

    // 3. N-1 without repair
    t0 = performance.now();
    const ev3 = evaluateDecision(s.policy, s.receipts);
    stats[2]!.elapsedMs += performance.now() - t0;
    if (ev3.outcome === 'QUARANTINE') stats[2]!.abstained++;
    if (ev3.outcome === 'ALLOW' && !s.groundTruthAllow) stats[2]!.falseApproved++;
    if (ev3.outcome !== 'ALLOW' && s.groundTruthAllow) stats[2]!.falseRejected++;

    // 4. N-1 with repair
    t0 = performance.now();
    let ev4 = evaluateDecision(s.policy, s.receipts);
    if (ev4.outcome !== 'ALLOW' && s.repairCandidate) {
      const ranked = rankEvidenceCandidates([s.repairCandidate], s.receipts, ev4.contingency);
      if (ranked[0]?.status === 'RECOMMENDED' && s.repairReceipt) {
        stats[3]!.extraCalls++;
        ev4 = evaluateDecision(s.policy, [...s.receipts, s.repairReceipt]);
        if (ev4.outcome === 'ALLOW') stats[3]!.repairsSucceeded++;
      }
    }
    stats[3]!.elapsedMs += performance.now() - t0;
    if (ev4.outcome === 'QUARANTINE') stats[3]!.abstained++;
    if (ev4.outcome === 'ALLOW' && !s.groundTruthAllow) stats[3]!.falseApproved++;
    if (ev4.outcome !== 'ALLOW' && s.groundTruthAllow) stats[3]!.falseRejected++;
  }

  const formatted = stats.map((st) => ({
    ...st,
    falseApprovalRate: Number((st.falseApproved / 84).toFixed(3)), // 7 unallowable categories × 12 = 84
    falseRejectionRate: Number((st.falseRejected / 36).toFixed(3)), // 3 allowable categories × 12 = 36
    avgLatencyMs: Number((st.elapsedMs / scenarios.length).toFixed(4)),
  }));

  const outDir = path.resolve(process.cwd(), 'benchmarks');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'results-120.json'), JSON.stringify({ generatedAt: new Date().toISOString(), scenarioCount: scenarios.length, methods: formatted }, null, 2));
  const hdr = 'method,total,falseApproved,falseRejected,abstained,falseApprovalRate,falseRejectionRate,extraCalls,repairsSucceeded,avgLatencyMs';
  const rows = formatted.map((r) => [`"${r.method}"`, r.total, r.falseApproved, r.falseRejected, r.abstained, r.falseApprovalRate, r.falseRejectionRate, r.extraCalls, r.repairsSucceeded, r.avgLatencyMs].join(','));
  fs.writeFileSync(path.join(outDir, 'results-120.csv'), [hdr, ...rows].join('\n'));
  return { scenarioCount: scenarios.length, methods: formatted };
}
