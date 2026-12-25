import { describe, expect, it } from 'vitest';
import {
  analyzeMinimalCutSets,
  buildProvenanceGraph,
  calculateEvidenceDiversity,
  createEvidenceReceipt,
  detectSharedDependencies,
  evaluateDecision,
  evaluateDecisionPolicy,
  generateSigningKeyPair,
  invalidateEvidence,
  rankEvidenceCandidates,
  simulateContingency,
  verifyEvidenceReceipt,
  type CandidateAgent,
  type DecisionPolicy,
  type DecisionRecord,
  type EvidenceReceipt,
  type TrustedIssuerKey,
} from '@n1/sdk';

async function makeSignedReceipt(
  overrides: {
    receiptId: string;
    agentId: string;
    publisherId?: string;
    claimId: string;
    roots: string[];
    failureDomains?: string[];
    polarity?: 'SUPPORTS' | 'CONTRADICTS';
    expiresAt?: string;
    method?: EvidenceReceipt['observationMethod'];
  },
  keyPair: Awaited<ReturnType<typeof generateSigningKeyPair>>,
) {
  return createEvidenceReceipt({
    receiptId: overrides.receiptId,
    agentId: overrides.agentId,
    publisherId: overrides.publisherId ?? 'pub:test',
    claimId: overrides.claimId,
    proposition: {
      statement: `Test statement for ${overrides.receiptId}`,
      polarity: overrides.polarity ?? 'SUPPORTS',
    },
    claimScope: 'unit-test',
    sourceLocator: `https://example.org/${overrides.receiptId}`,
    artifactId: `artifact:${overrides.receiptId}`,
    observationMethod: overrides.method ?? 'DIRECT_INSPECTION',
    evidenceRoots: overrides.roots,
    observedAt: new Date(Date.now() - 1000).toISOString(),
    expiresAt: overrides.expiresAt ?? new Date(Date.now() + 3600_000).toISOString(),
    failureDomains: overrides.failureDomains ?? [],
    publicKeyId: keyPair.publicKeyId,
    privateKey: keyPair.privateKey,
    payload: { id: overrides.receiptId, roots: overrides.roots },
  });
}

describe('N−1 Evidence Protocol & Cryptography', () => {
  it('verifies a validly signed receipt with trusted issuer binding', async () => {
    const kp = await generateSigningKeyPair('key-1');
    const trusted: TrustedIssuerKey[] = [
      { publicKeyId: 'key-1', publisherId: 'pub:test', jwk: kp.publicJwk },
    ];
    const rcpt = await makeSignedReceipt(
      { receiptId: 'r1', agentId: 'a1', claimId: 'c1', roots: ['root:A'] },
      kp,
    );
    const res = await verifyEvidenceReceipt(rcpt, { trustedKeys: trusted });
    expect(res.admissible).toBe(true);
    expect(res.ancestryState).toBe('VERIFIED');
    expect(res.checks.signature.status).toBe('PASS');
    expect(res.checks.publisherIdentity.status).toBe('PASS');
    expect(res.checks.artifactIntegrity.status).toBe('PASS');
  });

  it('rejects a tampered receipt', async () => {
    const kp = await generateSigningKeyPair('key-2');
    const trusted: TrustedIssuerKey[] = [
      { publicKeyId: 'key-2', publisherId: 'pub:test', jwk: kp.publicJwk },
    ];
    const rcpt = await makeSignedReceipt(
      { receiptId: 'r2', agentId: 'a1', claimId: 'c1', roots: ['root:A'] },
      kp,
    );
    const tampered = { ...rcpt, proposition: { ...rcpt.proposition, statement: 'TAMPERED' } };
    const res = await verifyEvidenceReceipt(tampered, { trustedKeys: trusted });
    expect(res.admissible).toBe(false);
    expect(res.ancestryState).toBe('INVALID');
    expect(res.checks.signature.status).toBe('FAIL');
  });

  it('rejects issuer-to-key mismatch, expired receipts, and replays', async () => {
    const kp = await generateSigningKeyPair('key-3');
    const trusted: TrustedIssuerKey[] = [
      { publicKeyId: 'key-3', publisherId: 'pub:legit', jwk: kp.publicJwk },
    ];
    const rcpt = await makeSignedReceipt(
      {
        receiptId: 'r3',
        agentId: 'a1',
        publisherId: 'pub:impostor',
        claimId: 'c1',
        roots: ['root:A'],
        expiresAt: new Date(Date.now() - 5000).toISOString(),
      },
      kp,
    );
    const res = await verifyEvidenceReceipt(rcpt, {
      trustedKeys: trusted,
      seenReceiptIds: new Set(['r3']),
    });
    expect(res.admissible).toBe(false);
    expect(res.checks.publisherIdentity.status).toBe('FAIL');
    expect(res.checks.expiry.status).toBe('FAIL');
    expect(res.checks.replay.status).toBe('FAIL');
  });

  it('marks receipts with empty evidenceRoots as UNKNOWN and inadmissible', async () => {
    const kp = await generateSigningKeyPair('key-4');
    const trusted: TrustedIssuerKey[] = [
      { publicKeyId: 'key-4', publisherId: 'pub:test', jwk: kp.publicJwk },
    ];
    const rcpt = await makeSignedReceipt(
      { receiptId: 'r4', agentId: 'a1', claimId: 'c1', roots: [] },
      kp,
    );
    const res = await verifyEvidenceReceipt(rcpt, { trustedKeys: trusted });
    expect(res.admissible).toBe(false);
    expect(res.ancestryState).toBe('UNKNOWN');
  });
});

describe('Provenance DAG & Shared Dependencies', () => {
  it('detects shared roots across distinct agents and contradictions', async () => {
    const kp = await generateSigningKeyPair('key-p');
    const r1 = await makeSignedReceipt(
      { receiptId: 'r1', agentId: 'agent-1', claimId: 'c1', roots: ['root:shared'] },
      kp,
    );
    const r2 = await makeSignedReceipt(
      { receiptId: 'r2', agentId: 'agent-2', claimId: 'c1', roots: ['root:shared'], polarity: 'CONTRADICTS' },
      kp,
    );
    const shared = detectSharedDependencies([r1, r2]);
    expect(shared.length).toBeGreaterThan(0);
    expect(shared[0]?.affectedAgentIds).toHaveLength(2);

    const graph = buildProvenanceGraph([r1, r2]);
    expect(graph.contradictions).toHaveLength(1);
    expect(graph.contradictions[0]?.claimId).toBe('c1');
  });
});

describe('Contingency Analysis & Minimal Cut Sets', () => {
  it('computes exact minimal cut sets {A, B} and {C, D} for P = (A OR B) AND (C OR D)', async () => {
    const kp = await generateSigningKeyPair('key-c');
    const rA = await makeSignedReceipt({ receiptId: 'rA', agentId: 'a1', claimId: 'c1', roots: ['A'] }, kp);
    const rB = await makeSignedReceipt({ receiptId: 'rB', agentId: 'a2', claimId: 'c1', roots: ['B'] }, kp);
    const rC = await makeSignedReceipt({ receiptId: 'rC', agentId: 'a3', claimId: 'c2', roots: ['C'] }, kp);
    const rD = await makeSignedReceipt({ receiptId: 'rD', agentId: 'a4', claimId: 'c2', roots: ['D'] }, kp);

    const policy: DecisionPolicy = {
      id: 'p-test',
      title: 'Two-branch redundant policy',
      expression: {
        kind: 'AND',
        children: [
          {
            kind: 'OR',
            children: [
              { kind: 'LEAF', refType: 'ROOT', refId: 'A' },
              { kind: 'LEAF', refType: 'ROOT', refId: 'B' },
            ],
          },
          {
            kind: 'OR',
            children: [
              { kind: 'LEAF', refType: 'ROOT', refId: 'C' },
              { kind: 'LEAF', refType: 'ROOT', refId: 'D' },
            ],
          },
        ],
      },
      requiredResilienceMargin: 2,
      allowUnknownProvenance: false,
      blockOnContradiction: true,
    };

    const { minimalCutSets, complete } = analyzeMinimalCutSets(policy, [rA, rB, rC, rD]);
    expect(complete).toBe(true);
    const sortedCuts = minimalCutSets.map((c) => [...c.members].sort().join(',')).sort();
    expect(sortedCuts).toEqual(['A,B', 'C,D']);

    const cont = simulateContingency(policy, [rA, rB, rC, rD]);
    expect(cont.baselineSupported).toBe(true);
    expect(cont.resilienceMargin).toBe(2);
    expect(cont.criticalDependencies).toHaveLength(0);
  });

  it('reports R=1 and QUARANTINE when multiple agents share one root', async () => {
    const kp = await generateSigningKeyPair('key-s');
    const r1 = await makeSignedReceipt({ receiptId: 'r1', agentId: 'a1', claimId: 'c1', roots: ['SHARED'] }, kp);
    const r2 = await makeSignedReceipt({ receiptId: 'r2', agentId: 'a2', claimId: 'c1', roots: ['SHARED'] }, kp);
    const r3 = await makeSignedReceipt({ receiptId: 'r3', agentId: 'a3', claimId: 'c1', roots: ['SHARED'] }, kp);

    const policy: DecisionPolicy = {
      id: 'p-fragile',
      title: 'Fragile consensus',
      expression: {
        kind: 'OR',
        children: [
          { kind: 'LEAF', refType: 'ROOT', refId: 'SHARED' },
          { kind: 'LEAF', refType: 'ROOT', refId: 'ALT' },
        ],
      },
      requiredResilienceMargin: 2,
      allowUnknownProvenance: false,
      blockOnContradiction: true,
    };

    const ev = evaluateDecision(policy, [r1, r2, r3]);
    expect(ev.outcome).toBe('QUARANTINE');
    expect(ev.contingency.resilienceMargin).toBe(1);
    expect(ev.contingency.criticalDependencies).toContain('SHARED');

    // Diversity score must stay separate and never override failed margin
    const div = calculateEvidenceDiversity([r1, r2, r3]);
    expect(div.caveat).toContain('Heuristic');

    // Simulating failure of SHARED makes policy unsupported -> BLOCK
    const afterFail = evaluateDecisionPolicy(policy, [r1, r2, r3], new Set(['SHARED']));
    expect(afterFail.supported).toBe(false);
  });

  it('ranks disjoint candidates ahead of redundant and unknown-ancestry candidates', async () => {
    const kp = await generateSigningKeyPair('key-d');
    const r1 = await makeSignedReceipt(
      { receiptId: 'r1', agentId: 'a1', claimId: 'c1', roots: ['SHARED'], failureDomains: ['fd:1'] },
      kp,
    );
    const policy: DecisionPolicy = {
      id: 'p-rank',
      title: 'Rank test',
      expression: {
        kind: 'OR',
        children: [
          { kind: 'LEAF', refType: 'ROOT', refId: 'SHARED' },
          { kind: 'LEAF', refType: 'ROOT', refId: 'INDEP' },
        ],
      },
      requiredResilienceMargin: 2,
      allowUnknownProvenance: false,
      blockOnContradiction: true,
    };
    const cont = simulateContingency(policy, [r1]);
    const candidates: CandidateAgent[] = [
      {
        id: 'redundant',
        name: 'Redundant',
        publisher: 'p1',
        origin: 'https://r.example',
        capability: 'cap',
        declaredRoots: ['SHARED'],
        declaredFailureDomains: ['fd:1'],
        observationMethod: 'SECONDARY_SUMMARY',
        provenanceAncestry: 'VERIFIED',
        canContradict: false,
        estimatedCostUsd: 0.01,
        estimatedLatencyMs: 500,
        discoveryReason: '',
        weaknessAddressed: '',
        limitations: '',
      },
      {
        id: 'disjoint',
        name: 'Disjoint',
        publisher: 'p2',
        origin: 'https://d.example',
        capability: 'cap',
        declaredRoots: ['INDEP'],
        declaredFailureDomains: ['fd:2'],
        observationMethod: 'AUTOMATED_TEST',
        provenanceAncestry: 'VERIFIED',
        canContradict: true,
        estimatedCostUsd: 0.05,
        estimatedLatencyMs: 2000,
        discoveryReason: '',
        weaknessAddressed: '',
        limitations: '',
      },
      {
        id: 'unknown',
        name: 'Unknown',
        publisher: 'p3',
        origin: 'https://u.example',
        capability: 'cap',
        declaredRoots: [],
        declaredFailureDomains: [],
        observationMethod: 'SECONDARY_SUMMARY',
        provenanceAncestry: 'UNKNOWN',
        canContradict: false,
        estimatedCostUsd: 0.01,
        estimatedLatencyMs: 500,
        discoveryReason: '',
        weaknessAddressed: '',
        limitations: '',
      },
    ];

    const ranked = rankEvidenceCandidates(candidates, [r1], cont);
    expect(ranked[0]?.id).toBe('disjoint');
    expect(ranked[0]?.status).toBe('RECOMMENDED');
    expect(ranked.find((c) => c.id === 'redundant')?.status).toBe('REDUNDANT_EVIDENCE');
    expect(ranked.find((c) => c.id === 'unknown')?.status).toBe('UNKNOWN_ANCESTRY');
  });

  it('propagates evidence recall downstream to invalidate decisions', async () => {
    const kp = await generateSigningKeyPair('key-rec');
    const r1 = await makeSignedReceipt({ receiptId: 'r1', agentId: 'a1', claimId: 'c1', roots: ['ROOT_X'] }, kp);
    const policy: DecisionPolicy = {
      id: 'p-rec',
      title: 'Recall test',
      expression: { kind: 'LEAF', refType: 'ROOT', refId: 'ROOT_X' },
      requiredResilienceMargin: 1,
      allowUnknownProvenance: false,
      blockOnContradiction: true,
    };
    const ev = evaluateDecision(policy, [r1]);
    const rec: DecisionRecord = {
      id: 'dec-1',
      title: 'Recall test',
      request: 'test',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isControlledFixture: true,
      policy,
      receipts: [r1],
      invalidatedRootIds: [],
      outcome: ev.outcome,
      outcomeReasons: ev.reasons,
      contingency: ev.contingency,
      graph: ev.graph,
      repairHistory: [],
      limitations: [],
      executionSteps: [],
      participatingAgents: ['a1'],
    };

    const { updatedDecisions, impacts } = invalidateEvidence('ROOT_X', [rec]);
    expect(impacts).toHaveLength(1);
    expect(impacts[0]?.newOutcome).toBe('BLOCK');
    expect(updatedDecisions[0]?.outcome).toBe('BLOCK');
  });
});
