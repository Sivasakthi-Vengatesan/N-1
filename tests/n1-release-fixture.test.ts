import { describe, expect, it } from 'vitest';
import {
  createEvidenceReceipt,
  evaluateDecision,
  generateSigningKeyPair,
  verifyEvidenceReceipt,
  type DecisionPolicy,
  type TrustedIssuerKey,
} from '@n1/sdk';
import {
  runIndependentPeerTests,
  runPrimaryCiTests,
  type FixtureVersion,
} from '../n1-release-fixture/src/index';

async function buildFiveAgentPrimaryReceipts(
  version: FixtureVersion,
  sharedRoot: string,
  kp: Awaited<ReturnType<typeof generateSigningKeyPair>>,
) {
  const ci = runPrimaryCiTests(version);
  const now = new Date().toISOString();
  const future = new Date(Date.now() + 3600_000).toISOString();
  const polarity = ci.passed ? ('SUPPORTS' as const) : ('CONTRADICTS' as const);
  const agents = ['agent-ci-1', 'agent-ci-2', 'agent-ci-3', 'agent-ci-4', 'agent-ci-5'];

  return Promise.all(
    agents.map((agentId, i) =>
      createEvidenceReceipt({
        receiptId: `rcpt-${version}-${i + 1}`,
        agentId,
        publisherId: `pub:${agentId}`,
        claimId: 'claim:release-correctness',
        proposition: {
          statement: `Primary CI for ${version} reported ${ci.passed ? 'PASS' : 'FAIL'} (${ci.total - ci.failed}/${ci.total}).`,
          polarity,
        },
        claimScope: `n1-release-fixture:${version}`,
        sourceLocator: `https://github.com/Sivasakthi-Vengatesan/N-1/fixture/${version}/ci`,
        artifactId: sharedRoot,
        observationMethod: 'SECONDARY_SUMMARY',
        evidenceRoots: [sharedRoot],
        failureDomains: ['fd:primary-ci'],
        observedAt: now,
        expiresAt: future,
        publicKeyId: kp.publicKeyId,
        privateKey: kp.privateKey,
        payload: { version, suite: 'primary-ci', ...ci },
      }),
    ),
  );
}

describe('Phase 1 & 2: n1-release-fixture & 5-Agent False Consensus', () => {
  const makePolicy = (primaryRoot: string, peerRoot: string): DecisionPolicy => ({
    id: 'policy:n1-fixture-release',
    title: 'Release requires N−1 independent verification (R≥2)',
    expression: {
      kind: 'OR',
      label: 'Release correctness evidence',
      children: [
        { kind: 'LEAF', refType: 'ROOT', refId: primaryRoot, label: 'Primary CI' },
        { kind: 'LEAF', refType: 'ROOT', refId: peerRoot, label: 'Independent Peer Suite' },
      ],
    },
    requiredResilienceMargin: 2,
    allowUnknownProvenance: false,
    blockOnContradiction: true,
  });

  it('Version A (HEALTHY): both primary and independent suites pass -> ALLOW (R=2)', async () => {
    const kpPrimary = await generateSigningKeyPair('k-prim-a');
    const kpPeer = await generateSigningKeyPair('k-peer-a');
    const pRoot = 'root:fixture-a-primary-ci';
    const iRoot = 'root:fixture-a-independent-peer';

    const five = await buildFiveAgentPrimaryReceipts('version-a', pRoot, kpPrimary);
    const peerRes = runIndependentPeerTests('version-a');
    expect(peerRes.passed).toBe(true);

    const peerReceipt = await createEvidenceReceipt({
      receiptId: 'rcpt-a-peer',
      agentId: 'agent:independent-peer',
      publisherId: 'pub:independent-peer',
      claimId: 'claim:release-correctness',
      proposition: { statement: 'Independent peer suite passed 4/4.', polarity: 'SUPPORTS' },
      claimScope: 'n1-release-fixture:version-a',
      sourceLocator: 'https://verification-peer.nminus1.local/fixture/version-a',
      artifactId: iRoot,
      observationMethod: 'AUTOMATED_TEST',
      evidenceRoots: [iRoot],
      failureDomains: ['fd:independent-peer'],
      observedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      publicKeyId: kpPeer.publicKeyId,
      privateKey: kpPeer.privateKey,
      payload: peerRes,
    });

    const ev = evaluateDecision(makePolicy(pRoot, iRoot), [...five, peerReceipt]);
    expect(ev.contingency.resilienceMargin).toBe(2);
    expect(ev.outcome).toBe('ALLOW');
  });

  it('Version B (HIDDEN_BUG): 5 agents agree on passing CI, N−1 flags R=1 QUARANTINE, contradictory peer forces BLOCK', async () => {
    const kpPrimary = await generateSigningKeyPair('k-prim-b');
    const kpPeer = await generateSigningKeyPair('k-peer-b');
    const pRoot = 'root:fixture-b-primary-ci';
    const iRoot = 'root:fixture-b-independent-peer';

    // Primary CI passes (misses discountPercent === 100 defect)
    expect(runPrimaryCiTests('version-b').passed).toBe(true);
    const five = await buildFiveAgentPrimaryReceipts('version-b', pRoot, kpPrimary);

    // Majority voting would blindly approve 5/5!
    const supports = five.filter((r) => r.proposition.polarity === 'SUPPORTS').length;
    expect(supports).toBe(5);

    // N-1 catches single shared root -> R=1, QUARANTINE
    const beforePeer = evaluateDecision(makePolicy(pRoot, iRoot), five);
    expect(beforePeer.graph.sharedRoots.length).toBeGreaterThan(0);
    expect(beforePeer.contingency.resilienceMargin).toBe(1);
    expect(beforePeer.outcome).toBe('QUARANTINE');

    // Independent peer executes boundary suite -> EXPOSES THE DEFECT!
    const peerRes = runIndependentPeerTests('version-b');
    expect(peerRes.passed).toBe(false);
    expect(peerRes.failureDetail).toContain('100%');

    const contraReceipt = await createEvidenceReceipt({
      receiptId: 'rcpt-b-peer-contra',
      agentId: 'agent:independent-peer',
      publisherId: 'pub:independent-peer',
      claimId: 'claim:release-correctness',
      proposition: {
        statement: `Independent peer FAILED: ${peerRes.failureDetail}`,
        polarity: 'CONTRADICTS',
      },
      claimScope: 'n1-release-fixture:version-b',
      sourceLocator: 'https://verification-peer.nminus1.local/fixture/version-b',
      artifactId: iRoot,
      observationMethod: 'AUTOMATED_TEST',
      evidenceRoots: [iRoot],
      failureDomains: ['fd:independent-peer'],
      observedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      publicKeyId: kpPeer.publicKeyId,
      privateKey: kpPeer.privateKey,
      payload: peerRes,
    });

    const trusted: TrustedIssuerKey[] = [
      { publicKeyId: kpPeer.publicKeyId, publisherId: 'pub:independent-peer', jwk: kpPeer.publicJwk },
    ];
    const ver = await verifyEvidenceReceipt(contraReceipt, { trustedKeys: trusted });
    expect(ver.admissible).toBe(true);

    // Reassess with contradictory peer receipt -> BLOCK (never discarded!)
    const afterPeer = evaluateDecision(makePolicy(pRoot, iRoot), [...five, contraReceipt]);
    expect(afterPeer.graph.contradictions).toHaveLength(1);
    expect(afterPeer.outcome).toBe('BLOCK');
  });

  it('Version C (REPAIRED): fix restores independent pass -> R=2 ALLOW', async () => {
    const kpPrimary = await generateSigningKeyPair('k-prim-c');
    const kpPeer = await generateSigningKeyPair('k-peer-c');
    const pRoot = 'root:fixture-c-primary-ci';
    const iRoot = 'root:fixture-c-independent-peer';

    const five = await buildFiveAgentPrimaryReceipts('version-c', pRoot, kpPrimary);
    const peerRes = runIndependentPeerTests('version-c');
    expect(peerRes.passed).toBe(true);

    const peerReceipt = await createEvidenceReceipt({
      receiptId: 'rcpt-c-peer',
      agentId: 'agent:independent-peer',
      publisherId: 'pub:independent-peer',
      claimId: 'claim:release-correctness',
      proposition: { statement: 'Independent peer suite passed 4/4 on repaired version-c.', polarity: 'SUPPORTS' },
      claimScope: 'n1-release-fixture:version-c',
      sourceLocator: 'https://verification-peer.nminus1.local/fixture/version-c',
      artifactId: iRoot,
      observationMethod: 'AUTOMATED_TEST',
      evidenceRoots: [iRoot],
      failureDomains: ['fd:independent-peer'],
      observedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      publicKeyId: kpPeer.publicKeyId,
      privateKey: kpPeer.privateKey,
      payload: peerRes,
    });

    const ev = evaluateDecision(makePolicy(pRoot, iRoot), [...five, peerReceipt]);
    expect(ev.contingency.resilienceMargin).toBe(2);
    expect(ev.outcome).toBe('ALLOW');
  });
});
