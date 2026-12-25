import { describe, expect, it } from 'vitest';
import {
  analyzeMinimalCutSets,
  createEvidenceReceipt,
  evaluateDecision,
  evaluateDecisionPolicy,
  generateSigningKeyPair,
  simulateContingency,
  type DecisionPolicy,
  type EvidenceReceipt,
} from '@n1/sdk';

function bruteForceMinimalCutSets(policy: DecisionPolicy, receipts: EvidenceReceipt[], rootIds: string[]): string[][] {
  const failingSubsets: string[][] = [];
  const total = 1 << rootIds.length;
  for (let mask = 1; mask < total; mask++) {
    const subset: string[] = [];
    for (let i = 0; i < rootIds.length; i++) {
      if ((mask & (1 << i)) !== 0) subset.push(rootIds[i]!);
    }
    const res = evaluateDecisionPolicy(policy, receipts, new Set(subset));
    if (!res.supported) failingSubsets.push(subset.sort());
  }
  return failingSubsets
    .filter((cand) =>
      !failingSubsets.some(
        (other) => other.length < cand.length && other.every((item) => cand.includes(item)),
      ),
    )
    .sort((a, b) => a.length - b.length || a.join(',').localeCompare(b.join(',')));
}

async function rcpt(
  kp: Awaited<ReturnType<typeof generateSigningKeyPair>>,
  id: string,
  roots: string[],
  fds: string[] = [],
  claimId = 'c1',
) {
  return createEvidenceReceipt({
    receiptId: id,
    agentId: `agent:${id}`,
    publisherId: `pub:${id}`,
    claimId,
    proposition: { statement: `Supports ${claimId}`, polarity: 'SUPPORTS' },
    claimScope: 'math-test',
    sourceLocator: `https://example.org/${id}`,
    artifactId: `art:${id}`,
    observationMethod: 'DIRECT_INSPECTION',
    evidenceRoots: roots,
    failureDomains: fds,
    observedAt: new Date(Date.now() - 1000).toISOString(),
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    publicKeyId: kp.publicKeyId,
    privateKey: kp.privateKey,
  });
}

describe('Contingency Mathematical Correctness vs Brute-Force Reference', () => {
  it('AND-only policy: every single root is a size-1 cut set', async () => {
    const kp = await generateSigningKeyPair('k-and');
    const receipts = await Promise.all([rcpt(kp, 'r1', ['A']), rcpt(kp, 'r2', ['B']), rcpt(kp, 'r3', ['C'])]);
    const policy: DecisionPolicy = {
      id: 'p-and',
      title: 'AND only',
      expression: { kind: 'AND', children: ['A', 'B', 'C'].map((r) => ({ kind: 'LEAF', refType: 'ROOT', refId: r })) },
      requiredResilienceMargin: 2,
      allowUnknownProvenance: false,
      blockOnContradiction: true,
    };
    const expected = bruteForceMinimalCutSets(policy, receipts, ['A', 'B', 'C']);
    const actual = analyzeMinimalCutSets(policy, receipts).minimalCutSets.map((c) => [...c.members].sort()).sort();
    expect(actual).toEqual(expected);
  });

  it('OR-only policy: single cut set containing all roots (R = N)', async () => {
    const kp = await generateSigningKeyPair('k-or');
    const receipts = await Promise.all([rcpt(kp, 'r1', ['A']), rcpt(kp, 'r2', ['B']), rcpt(kp, 'r3', ['C'])]);
    const policy: DecisionPolicy = {
      id: 'p-or',
      title: 'OR only',
      expression: { kind: 'OR', children: ['A', 'B', 'C'].map((r) => ({ kind: 'LEAF', refType: 'ROOT', refId: r })) },
      requiredResilienceMargin: 3,
      allowUnknownProvenance: false,
      blockOnContradiction: true,
    };
    const expected = bruteForceMinimalCutSets(policy, receipts, ['A', 'B', 'C']);
    const res = simulateContingency(policy, receipts);
    expect(res.minimalCutSets.map((c) => [...c.members].sort())).toEqual(expected);
    expect(res.resilienceMargin).toBe(3);
    expect(res.status).toBe('SUPPORTED_RESILIENT');
  });

  it('Nested (A OR B) AND ((C AND D) OR E) matches brute-force exactly', async () => {
    const kp = await generateSigningKeyPair('k-nest');
    const roots = ['A', 'B', 'C', 'D', 'E'];
    const receipts = await Promise.all(roots.map((r) => rcpt(kp, `r-${r}`, [r])));
    const policy: DecisionPolicy = {
      id: 'p-nest',
      title: 'Nested policy',
      expression: {
        kind: 'AND',
        children: [
          { kind: 'OR', children: [{ kind: 'LEAF', refType: 'ROOT', refId: 'A' }, { kind: 'LEAF', refType: 'ROOT', refId: 'B' }] },
          {
            kind: 'OR',
            children: [
              { kind: 'AND', children: [{ kind: 'LEAF', refType: 'ROOT', refId: 'C' }, { kind: 'LEAF', refType: 'ROOT', refId: 'D' }] },
              { kind: 'LEAF', refType: 'ROOT', refId: 'E' },
            ],
          },
        ],
      },
      requiredResilienceMargin: 2,
      allowUnknownProvenance: false,
      blockOnContradiction: true,
    };
    const expected = bruteForceMinimalCutSets(policy, receipts, roots);
    const actual = analyzeMinimalCutSets(policy, receipts, { maxCutSize: 5 })
      .minimalCutSets.map((c) => [...c.members].sort())
      .sort((a, b) => a.length - b.length || a.join(',').localeCompare(b.join(',')));
    expect(actual).toEqual(expected);
  });

  it('K-of-N policy (2-of-4) matches brute-force exactly (4 cut sets of size 3)', async () => {
    const kp = await generateSigningKeyPair('k-kofn');
    const roots = ['A', 'B', 'C', 'D'];
    const receipts = await Promise.all(roots.map((r) => rcpt(kp, `r-${r}`, [r])));
    const policy: DecisionPolicy = {
      id: 'p-kofn',
      title: '2 of 4',
      expression: { kind: 'K_OF_N', k: 2, children: roots.map((r) => ({ kind: 'LEAF', refType: 'ROOT', refId: r })) },
      requiredResilienceMargin: 2,
      allowUnknownProvenance: false,
      blockOnContradiction: true,
    };
    const expected = bruteForceMinimalCutSets(policy, receipts, roots);
    const actual = analyzeMinimalCutSets(policy, receipts, { maxCutSize: 4 })
      .minimalCutSets.map((c) => [...c.members].sort())
      .sort((a, b) => a.length - b.length || a.join(',').localeCompare(b.join(',')));
    expect(actual).toEqual(expected);
    expect(actual).toHaveLength(4);
  });

  it('Duplicate roots with different URLs collapse under canonicalization', async () => {
    const kp = await generateSigningKeyPair('k-dup');
    const r1 = await rcpt(kp, 'r1', ['https://Docs.Example.org/spec/']);
    const r2 = await rcpt(kp, 'r2', ['https://docs.example.org/spec']);
    const policy: DecisionPolicy = {
      id: 'p-dup',
      title: 'Duplicate root canonicalization',
      expression: { kind: 'LEAF', refType: 'ROOT', refId: 'https://docs.example.org/spec' },
      requiredResilienceMargin: 2,
      allowUnknownProvenance: false,
      blockOnContradiction: true,
    };
    const res = simulateContingency(policy, [r1, r2]);
    expect(res.resilienceMargin).toBe(1);
    expect(res.status).toBe('SUPPORTED_FRAGILE');
  });

  it('Mandatory authoritative source failure blocks even if alternatives exist', async () => {
    const kp = await generateSigningKeyPair('k-mand');
    const rAlt = await rcpt(kp, 'rAlt', ['ALT']);
    const policy: DecisionPolicy = {
      id: 'p-mand',
      title: 'Mandatory authority',
      expression: { kind: 'LEAF', refType: 'ROOT', refId: 'ALT' },
      mandatorySourceIds: ['AUTH_ROOT'],
      requiredResilienceMargin: 1,
      allowUnknownProvenance: false,
      blockOnContradiction: true,
    };
    const ev = evaluateDecision(policy, [rAlt]);
    expect(ev.outcome).toBe('BLOCK');
    expect(ev.contingency.status).toBe('UNSUPPORTED');
  });

  it('Reports BUDGET_EXCEEDED honestly when combination budget is exhausted', async () => {
    const kp = await generateSigningKeyPair('k-bud');
    const roots = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'];
    const receipts = await Promise.all(roots.map((r) => rcpt(kp, `r-${r}`, [r])));
    const policy: DecisionPolicy = {
      id: 'p-bud',
      title: 'Budget cap test',
      expression: { kind: 'OR', children: roots.map((r) => ({ kind: 'LEAF', refType: 'ROOT', refId: r })) },
      requiredResilienceMargin: 2,
      allowUnknownProvenance: false,
      blockOnContradiction: true,
    };
    const res = simulateContingency(policy, receipts, { maxCutSize: 6, maxCombinations: 5 });
    expect(res.analysisCompleteness).toBe('BOUNDED_INCOMPLETE');
    expect(res.status).toBe('BUDGET_EXCEEDED');
  });

  it('Common failure domain drops multiple distinct roots simultaneously', async () => {
    const kp = await generateSigningKeyPair('k-fd');
    const r1 = await rcpt(kp, 'r1', ['ROOT_1'], ['fd:shared-cloud']);
    const r2 = await rcpt(kp, 'r2', ['ROOT_2'], ['fd:shared-cloud']);
    const policy: DecisionPolicy = {
      id: 'p-fd',
      title: 'Common-cause domain',
      expression: {
        kind: 'OR',
        children: [{ kind: 'LEAF', refType: 'ROOT', refId: 'ROOT_1' }, { kind: 'LEAF', refType: 'ROOT', refId: 'ROOT_2' }],
      },
      requiredResilienceMargin: 2,
      allowUnknownProvenance: false,
      blockOnContradiction: true,
    };
    const res = simulateContingency(policy, [r1, r2]);
    expect(res.resilienceMargin).toBe(2);
    expect(res.failureDomainMargin).toBe(1);
    expect(evaluateDecision(policy, [r1, r2]).outcome).toBe('QUARANTINE');
  });
});
