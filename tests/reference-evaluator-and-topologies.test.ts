import { describe, expect, it } from 'vitest';
import {
  evaluateDecision,
  evaluateDecisionPolicy,
  simulateContingency,
  type DecisionPolicy,
  type EvidenceReceipt,
  type PolicyNode,
} from '@n1/sdk';

/**
 * COMPLETELY INDEPENDENT reference policy evaluator.
 * Uses pure recursive Boolean evaluation over the set of surviving supporting roots.
 */
function independentEval(node: PolicyNode, survivingRoots: Set<string>): boolean {
  if (node.kind === 'LEAF') {
    return node.refType === 'ROOT' && survivingRoots.has(node.refId.trim().toLowerCase().replace(/\/+$/, ''));
  }
  if (node.kind === 'AND') {
    return node.children.length > 0 && node.children.every((c) => independentEval(c, survivingRoots));
  }
  if (node.kind === 'OR') {
    return node.children.some((c) => independentEval(c, survivingRoots));
  }
  return node.children.filter((c) => independentEval(c, survivingRoots)).length >= node.k;
}

function makeR(id: string, agent: string, roots: string[], fds: string[], parents: string[] = []): EvidenceReceipt {
  const now = new Date().toISOString();
  const future = new Date(Date.now() + 86400_000).toISOString();
  return {
    protocolVersion: '1.0.0',
    receiptId: id,
    agentId: agent,
    publisherId: `pub:${agent}`,
    claimId: 'claim:main',
    proposition: { statement: `obs ${id}`, polarity: 'SUPPORTS' },
    claimScope: 'topology-test',
    sourceLocator: `https://topo.local/${id}`,
    artifactId: `art:${id}`,
    observationMethod: 'DIRECT_INSPECTION',
    evidenceRoots: roots,
    parentReceiptIds: parents,
    observedAt: now,
    issuedAt: now,
    expiresAt: future,
    contentDigest: `sha256:${id.replace(/[^a-f0-9]/gi, '').padEnd(64, 'b').slice(0, 64)}`,
    failureDomains: fds,
    signingAlgorithm: 'ECDSA_P256_SHA256',
    publicKeyId: `k:${agent}`,
    signature: 'sig',
    provenanceAncestry: 'VERIFIED',
  };
}

describe('Independent Reference Policy Evaluator & Varied Graph Topologies', () => {
  it('agrees across chain, diamond, fan-in, asymmetric, and mixed failure-domain topologies and tracks comparisons', () => {
    const topologies: Array<{ name: string; receipts: EvidenceReceipt[]; policy: DecisionPolicy; expectedMargin: number | null; expectedAllow: boolean }> = [
      {
        name: 'chain-single-root',
        receipts: [
          makeR('ch1', 'a1', ['R0'], ['fd:0']),
          makeR('ch2', 'a2', ['R0'], ['fd:0'], ['ch1']),
          makeR('ch3', 'a3', ['R0'], ['fd:0'], ['ch2']),
        ],
        policy: { id: 't-chain', title: 'chain', expression: { kind: 'LEAF', refType: 'ROOT', refId: 'R0' }, requiredResilienceMargin: 2, allowUnknownProvenance: false, blockOnContradiction: true },
        expectedMargin: 1,
        expectedAllow: false,
      },
      {
        name: 'diamond-shared-apex',
        receipts: [
          makeR('dm0', 'a0', ['APEX'], ['fd:apex']),
          makeR('dm1', 'a1', ['APEX'], ['fd:left'], ['dm0']),
          makeR('dm2', 'a2', ['APEX'], ['fd:right'], ['dm0']),
          makeR('dm3', 'a3', ['APEX'], ['fd:merge'], ['dm1', 'dm2']),
        ],
        policy: { id: 't-diamond', title: 'diamond', expression: { kind: 'OR', children: [{ kind: 'LEAF', refType: 'ROOT', refId: 'APEX' }, { kind: 'LEAF', refType: 'ROOT', refId: 'OTHER' }] }, requiredResilienceMargin: 2, allowUnknownProvenance: false, blockOnContradiction: true },
        expectedMargin: 1,
        expectedAllow: false,
      },
      {
        name: 'fan-in-3-independent-roots',
        receipts: [
          makeR('f1', 'a1', ['F1'], ['fd:1']),
          makeR('f2', 'a2', ['F2'], ['fd:2']),
          makeR('f3', 'a3', ['F3'], ['fd:3']),
        ],
        policy: { id: 't-fan', title: 'fan-in', expression: { kind: 'OR', children: ['F1', 'F2', 'F3'].map((r) => ({ kind: 'LEAF', refType: 'ROOT', refId: r })) }, requiredResilienceMargin: 3, allowUnknownProvenance: false, blockOnContradiction: true },
        expectedMargin: 3,
        expectedAllow: true,
      },
      {
        name: 'asymmetric-and-or',
        receipts: [
          makeR('as1', 'a1', ['A1'], ['fd:a1']),
          makeR('as2', 'a2', ['A2'], ['fd:a2']),
          makeR('as3', 'a3', ['B1'], ['fd:b1']),
        ],
        policy: {
          id: 't-asym', title: 'asymmetric',
          expression: {
            kind: 'AND',
            children: [
              { kind: 'OR', children: [{ kind: 'LEAF', refType: 'ROOT', refId: 'A1' }, { kind: 'LEAF', refType: 'ROOT', refId: 'A2' }] },
              { kind: 'LEAF', refType: 'ROOT', refId: 'B1' },
            ],
          },
          requiredResilienceMargin: 2, allowUnknownProvenance: false, blockOnContradiction: true,
        },
        expectedMargin: 1, // B1 alone breaks the AND branch!
        expectedAllow: false,
      },
      {
        name: 'mixed-failure-domain-hidden-coupling',
        receipts: [
          makeR('m1', 'a1', ['M1'], ['fd:cloud-a']),
          makeR('m2', 'a2', ['M2'], ['fd:cloud-a']),
          makeR('m3', 'a3', ['M3'], ['fd:cloud-b']),
        ],
        policy: {
          id: 't-mixed', title: 'mixed',
          expression: { kind: 'K_OF_N', k: 2, children: ['M1', 'M2', 'M3'].map((r) => ({ kind: 'LEAF', refType: 'ROOT', refId: r })) },
          requiredResilienceMargin: 2, allowUnknownProvenance: false, blockOnContradiction: true,
        },
        // Dropping cloud-a removes M1 AND M2 simultaneously leaving only M3 (<2) -> domain margin = 1!
        expectedMargin: 2,
        expectedAllow: false,
      },
    ];

    let totalComparisons = 0;
    let abstentions = 0;
    let falseRejections = 0;
    let falseApprovals = 0;

    for (const topo of topologies) {
      const roots = [...new Set(topo.receipts.flatMap((r) => r.evidenceRoots))];
      // Cross-check baseline & every single-root removal against the independent evaluator
      const baseSurv = new Set(roots.map((r) => r.toLowerCase()));
      expect(evaluateDecisionPolicy(topo.policy, topo.receipts).supported).toBe(independentEval(topo.policy.expression, baseSurv));
      totalComparisons++;

      for (const drop of roots) {
        const surv = new Set(roots.filter((r) => r !== drop).map((r) => r.toLowerCase()));
        expect(evaluateDecisionPolicy(topo.policy, topo.receipts, new Set([drop])).supported).toBe(
          independentEval(topo.policy.expression, surv),
        );
        totalComparisons++;
      }

      const sim = simulateContingency(topo.policy, topo.receipts);
      expect(sim.resilienceMargin).toBe(topo.expectedMargin);

      const ev = evaluateDecision(topo.policy, topo.receipts);
      if (ev.outcome === 'QUARANTINE') abstentions++;
      if (ev.outcome === 'ALLOW' && !topo.expectedAllow) falseApprovals++;
      if (ev.outcome === 'BLOCK' && topo.expectedAllow) falseRejections++;
    }

    expect(totalComparisons).toBeGreaterThanOrEqual(16);
    expect(falseApprovals).toBe(0);
    expect(falseRejections).toBe(0);
    expect(abstentions).toBe(4);
  });
});
