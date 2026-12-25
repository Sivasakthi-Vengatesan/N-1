/**
 * Standalone @n1/sdk usage example — zero LLM calls, zero dashboard dependency.
 */
import {
  createEvidenceReceipt,
  evaluateDecision,
  generateSigningKeyPair,
  verifyEvidenceReceipt,
  type DecisionPolicy,
} from '../packages/sdk/src/index';

export async function runStandaloneSdkDemo() {
  const keys = await generateSigningKeyPair('standalone-key-1');
  const receipt = await createEvidenceReceipt({
    receiptId: 'sdk-rcpt-1',
    agentId: 'agent:standalone-verifier',
    publisherId: 'pub:example-lab',
    claimId: 'claim:release-ok',
    proposition: { statement: 'Regression suite passed', polarity: 'SUPPORTS' },
    claimScope: 'release-review',
    sourceLocator: 'https://example.org/ci/run-42',
    artifactId: 'artifact:ci-42',
    observationMethod: 'AUTOMATED_TEST',
    evidenceRoots: ['root:ci-run-42'],
    observedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 86400_000).toISOString(),
    publicKeyId: keys.publicKeyId,
    privateKey: keys.privateKey,
  });

  const verification = await verifyEvidenceReceipt(receipt, {
    trustedKeys: [{ publicKeyId: keys.publicKeyId, publisherId: 'pub:example-lab', jwk: keys.publicJwk }],
  });

  const policy: DecisionPolicy = {
    id: 'sdk-policy',
    title: 'Require R>=2',
    expression: { kind: 'LEAF', refType: 'ROOT', refId: 'root:ci-run-42' },
    requiredResilienceMargin: 2,
    allowUnknownProvenance: false,
    blockOnContradiction: true,
  };

  const decision = evaluateDecision(policy, [receipt]);
  return { verification, decision };
}
