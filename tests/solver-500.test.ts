import { describe, expect, it } from 'vitest';
import {
  analyzeMinimalCutSets,
  evaluateDecisionPolicy,
  simulateContingency,
  type DecisionPolicy,
  type EvidenceReceipt,
  type PolicyNode,
} from '@n1/sdk';

/** Deterministic seeded PRNG (Mulberry32) */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeReceipts(roots: string[]): EvidenceReceipt[] {
  const now = new Date().toISOString();
  const future = new Date(Date.now() + 86400_000).toISOString();
  return roots.map((root, i) => ({
    protocolVersion: '1.0.0',
    receiptId: `r-${i}-${root}`,
    agentId: `agent-${i}`,
    publisherId: `pub-${i}`,
    claimId: `claim-${i}`,
    proposition: { statement: `Supports ${root}`, polarity: 'SUPPORTS' },
    claimScope: 'solver-500',
    sourceLocator: `https://example.org/${root}`,
    artifactId: `art-${root}`,
    observationMethod: 'DIRECT_INSPECTION',
    evidenceRoots: [root],
    parentReceiptIds: [],
    observedAt: now,
    issuedAt: now,
    expiresAt: future,
    contentDigest: `sha256:${String(i).padStart(64, '0')}`,
    failureDomains: [`fd-${i}`],
    signingAlgorithm: 'ECDSA_P256_SHA256',
    publicKeyId: `k-${i}`,
    signature: 'sig',
    provenanceAncestry: 'VERIFIED',
  }));
}

function randomPolicyExpr(roots: string[], rng: () => number, depth = 0): PolicyNode {
  if (depth >= 2 || roots.length === 1 || rng() < 0.25) {
    const r = roots[Math.floor(rng() * roots.length)]!;
    return { kind: 'LEAF', refType: 'ROOT', refId: r };
  }
  const pick = rng();
  const k = Math.max(2, Math.min(roots.length, 2 + Math.floor(rng() * Math.max(1, roots.length - 1))));
  const shuffled = [...roots].sort(() => rng() - 0.5).slice(0, k);
  if (pick < 0.4) {
    return { kind: 'AND', children: shuffled.map((r) => randomPolicyExpr([r], rng, depth + 1)) };
  }
  if (pick < 0.8) {
    return { kind: 'OR', children: shuffled.map((r) => randomPolicyExpr([r], rng, depth + 1)) };
  }
  const threshold = 1 + Math.floor(rng() * shuffled.length);
  return { kind: 'K_OF_N', k: threshold, children: shuffled.map((r) => ({ kind: 'LEAF', refType: 'ROOT', refId: r })) };
}

/** Completely independent brute-force reference solver. */
function bruteForceCutSets(policy: DecisionPolicy, receipts: EvidenceReceipt[], roots: string[]): string[][] {
  const failing: string[][] = [];
  const total = 1 << roots.length;
  for (let mask = 1; mask < total; mask++) {
    const subset: string[] = [];
    for (let i = 0; i < roots.length; i++) {
      if ((mask & (1 << i)) !== 0) subset.push(roots[i]!);
    }
    if (!evaluateDecisionPolicy(policy, receipts, new Set(subset)).supported) {
      failing.push(subset.sort());
    }
  }
  return failing
    .filter((cand) => !failing.some((other) => other.length < cand.length && other.every((x) => cand.includes(x))))
    .sort((a, b) => a.length - b.length || a.join(',').localeCompare(b.join(',')));
}

describe('Phase 8: 500-Case Mathematical Reference Solver Validation', () => {
  it('matches independent brute-force solver on all 500 seeded random AND/OR/K_OF_N graphs (0 mismatches)', () => {
    const rng = mulberry32(20261225);
    let mismatches = 0;
    let supportedCases = 0;

    for (let trial = 0; trial < 500; trial++) {
      const nRoots = 2 + Math.floor(rng() * 4); // 2..5 roots
      const roots = Array.from({ length: nRoots }, (_, i) => `R${i}`);
      const receipts = makeReceipts(roots);
      const expr = randomPolicyExpr(roots, rng, 0);
      const policy: DecisionPolicy = {
        id: `p-${trial}`,
        title: `Trial ${trial}`,
        expression: expr,
        requiredResilienceMargin: 2,
        allowUnknownProvenance: false,
        blockOnContradiction: true,
      };

      const baseline = evaluateDecisionPolicy(policy, receipts);
      if (!baseline.supported) continue;
      supportedCases++;

      const expected = bruteForceCutSets(policy, receipts, roots);
      const actualRaw = analyzeMinimalCutSets(policy, receipts, { maxCutSize: nRoots, maxCombinations: 512 });
      expect(actualRaw.complete).toBe(true);
      const actual = actualRaw.minimalCutSets
        .map((c) => [...c.members].sort())
        .sort((a, b) => a.length - b.length || a.join(',').localeCompare(b.join(',')));

      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        mismatches++;
      }
      const sim = simulateContingency(policy, receipts, { maxCutSize: nRoots, maxCombinations: 512 });
      const minExpected = expected.length > 0 ? Math.min(...expected.map((c) => c.length)) : null;
      if (sim.resilienceMargin !== minExpected) {
        mismatches++;
      }
    }

    expect(supportedCases).toBeGreaterThan(400);
    expect(mismatches).toBe(0);
  });

  it('satisfies core property-based invariants (duplicate invariance, monotonicity, isolation)', () => {
    const roots = ['A', 'B'];
    const baseReceipts = makeReceipts(roots);
    const policy: DecisionPolicy = {
      id: 'inv-1',
      title: 'Invariant test',
      expression: {
        kind: 'OR',
        children: [
          { kind: 'LEAF', refType: 'ROOT', refId: 'A' },
          { kind: 'LEAF', refType: 'ROOT', refId: 'B' },
        ],
      },
      requiredResilienceMargin: 2,
      allowUnknownProvenance: false,
      blockOnContradiction: true,
    };

    const baseSim = simulateContingency(policy, baseReceipts);
    // 1. Adding duplicate evidence citing root A never increases R
    const dupReceipt: EvidenceReceipt = { ...baseReceipts[0]!, receiptId: 'dup-a', agentId: 'agent-dup' };
    const dupSim = simulateContingency(policy, [...baseReceipts, dupReceipt]);
    expect(dupSim.resilienceMargin).toBe(baseSim.resilienceMargin);

    // 2. Removing supporting evidence never improves monotonic support-only policy
    const reducedSim = simulateContingency(policy, [baseReceipts[0]!]);
    expect((reducedSim.resilienceMargin ?? 0)).toBeLessThanOrEqual(baseSim.resilienceMargin ?? 0);

    // 3. Disconnected unrelated evidence does not alter cut sets or R
    const unrelated: EvidenceReceipt = {
      ...baseReceipts[0]!,
      receiptId: 'unrel-z',
      agentId: 'agent-z',
      claimId: 'unrelated-claim',
      evidenceRoots: ['UNRELATED_Z'],
      failureDomains: ['fd-z'],
    };
    const isoSim = simulateContingency(policy, [...baseReceipts, unrelated]);
    expect(isoSim.resilienceMargin).toBe(baseSim.resilienceMargin);
    expect(isoSim.minimalCutSets.map((c) => c.members.sort())).toEqual(
      baseSim.minimalCutSets.map((c) => c.members.sort()),
    );

    // 4. Unknown ancestry is treated conservatively
    const unknownOnly: EvidenceReceipt = { ...baseReceipts[0]!, evidenceRoots: [], provenanceAncestry: 'UNKNOWN' };
    expect(evaluateDecisionPolicy(policy, [unknownOnly]).supported).toBe(false);
  });
});
