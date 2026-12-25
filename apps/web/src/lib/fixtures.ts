import {
  createEvidenceReceipt,
  generateSigningKeyPair,
  type CandidateAgent,
  type DecisionPolicy,
  type EvidenceReceipt,
  type TrustedIssuerKey,
} from '@n1/sdk';

/**
 * Generates real Web Crypto ECDSA P-256 signed evidence receipts for the
 * controlled software-release-review scenario. Always labeled explicitly as
 * a Controlled Test Fixture in the UI — never represented as live traffic.
 */
export interface ReleaseReviewFixtureBundle {
  title: string;
  request: string;
  policy: DecisionPolicy;
  initialReceipts: EvidenceReceipt[];
  trustedKeys: TrustedIssuerKey[];
  candidateAgents: CandidateAgent[];
  issueRepairReceipt: (candidateId: string) => Promise<EvidenceReceipt>;
  sampleInvalidReceipt: EvidenceReceipt;
}

const DEFAULT_FIXTURE_TITLE = 'Release Review: @n1-demo/core v1.4.2';
const DEFAULT_FIXTURE_REQUEST =
  'Verify whether the selected software package release is sufficiently supported for review.';

export async function createReleaseReviewFixtureBundle(
  customTitle?: string,
  customRequest?: string,
  requiredMargin = 2,
): Promise<ReleaseReviewFixtureBundle> {
  const now = Date.now();
  const observedIso = new Date(now - 12 * 60_000).toISOString();
  const issuedIso = new Date(now - 10 * 60_000).toISOString();
  const expiresIso = new Date(now + 48 * 3600_000).toISOString();

  // Real browser/Node Web Crypto ECDSA P-256 keys (ephemeral session keys)
  const keyMirror = await generateSigningKeyPair('key-pkg-mirror-2026');
  const keyMetaPeer = await generateSigningKeyPair('key-evidence-peer-2026');
  const keyAdvisory = await generateSigningKeyPair('key-advisory-sync-2026');
  const keyReproPeer = await generateSigningKeyPair('key-repro-verifier-2026');
  const keySlsa = await generateSigningKeyPair('key-slsa-provenance-2026');
  const keyAuditPeer = await generateSigningKeyPair('key-static-audit-2026');

  const trustedKeys: TrustedIssuerKey[] = [
    {
      publicKeyId: keyMirror.publicKeyId,
      publisherId: 'pub:release-mirror-alpha',
      jwk: keyMirror.publicJwk,
      label: 'Release Mirror Alpha (Fixture Issuer)',
      active: true,
    },
    {
      publicKeyId: keyMetaPeer.publicKeyId,
      publisherId: 'pub:evidence-acquisition-peer',
      jwk: keyMetaPeer.publicJwk,
      label: 'Evidence Acquisition Peer (Fixture Issuer)',
      active: true,
    },
    {
      publicKeyId: keyAdvisory.publicKeyId,
      publisherId: 'pub:advisory-relay-bot',
      jwk: keyAdvisory.publicJwk,
      label: 'Advisory Relay Bot (Fixture Issuer)',
      active: true,
    },
    {
      publicKeyId: keyReproPeer.publicKeyId,
      publisherId: 'pub:independent-verification-peer',
      jwk: keyReproPeer.publicJwk,
      label: 'Independent Verification Peer (Fixture Issuer)',
      active: true,
    },
    {
      publicKeyId: keySlsa.publicKeyId,
      publisherId: 'pub:rekor-attestation-mirror',
      jwk: keySlsa.publicJwk,
      label: 'Build Attestation Mirror (Fixture Issuer)',
      active: true,
    },
    {
      publicKeyId: keyAuditPeer.publicKeyId,
      publisherId: 'pub:static-audit-peer',
      jwk: keyAuditPeer.publicJwk,
      label: 'Static Audit Peer (Fixture Issuer)',
      active: true,
    },
  ];

  // Three different agents that ALL silently depend on the same upstream release-notes.json root
  const r1 = await createEvidenceReceipt({
    receiptId: 'rcpt-001-release-summary',
    agentId: 'agent:release-notes-reader',
    publisherId: 'pub:release-mirror-alpha',
    claimId: 'claim:release-integrity',
    proposition: {
      statement: 'Package @n1-demo/core v1.4.2 reports passing CI checks and clean changelog.',
      polarity: 'SUPPORTS',
      subject: '@n1-demo/core@1.4.2',
      predicate: 'releaseIntegrity',
      value: 'reported-pass',
    },
    claimScope: 'package-release-review',
    sourceLocator: 'https://sivasakthi-vengatesan.github.io/N-1/evidence-peer/artifacts/release-notes-v1.4.2.json',
    artifactId: 'artifact:release-notes-v1.4.2',
    observationMethod: 'DOCUMENT_EXTRACTION',
    evidenceRoots: ['root:vendor-release-notes-v1.4.2'],
    observedAt: observedIso,
    issuedAt: issuedIso,
    expiresAt: expiresIso,
    failureDomains: ['fd:vendor-release-portal'],
    publicKeyId: keyMirror.publicKeyId,
    privateKey: keyMirror.privateKey,
    payload: {
      package: '@n1-demo/core',
      version: '1.4.2',
      source: 'vendor-release-notes-v1.4.2.json',
      reportedCiStatus: 'pass',
      note: 'Controlled test fixture observation',
    },
  });

  const r2 = await createEvidenceReceipt({
    receiptId: 'rcpt-002-registry-mirror',
    agentId: 'agent:registry-metadata-peer',
    publisherId: 'pub:evidence-acquisition-peer',
    claimId: 'claim:release-integrity',
    proposition: {
      statement: 'Registry metadata mirrors green build status from release notes manifest.',
      polarity: 'SUPPORTS',
      subject: '@n1-demo/core@1.4.2',
      predicate: 'releaseIntegrity',
      value: 'mirrored-pass',
    },
    claimScope: 'package-release-review',
    sourceLocator: 'https://sivasakthi-vengatesan.github.io/N-1/evidence-peer/registry/core/1.4.2',
    artifactId: 'artifact:registry-meta-v1.4.2',
    observationMethod: 'SECONDARY_SUMMARY',
    evidenceRoots: ['root:vendor-release-notes-v1.4.2'],
    parentReceiptIds: ['rcpt-001-release-summary'],
    observedAt: observedIso,
    issuedAt: issuedIso,
    expiresAt: expiresIso,
    failureDomains: ['fd:vendor-release-portal'],
    publicKeyId: keyMetaPeer.publicKeyId,
    privateKey: keyMetaPeer.privateKey,
    provenanceAncestry: 'PARTIALLY_VERIFIED',
    payload: {
      package: '@n1-demo/core',
      version: '1.4.2',
      upstreamRef: 'vendor-release-notes-v1.4.2.json',
      note: 'Controlled test fixture secondary summary',
    },
  });

  const r3 = await createEvidenceReceipt({
    receiptId: 'rcpt-003-advisory-digest',
    agentId: 'agent:advisory-relay',
    publisherId: 'pub:advisory-relay-bot',
    claimId: 'claim:security-clearance',
    proposition: {
      statement: 'No known breaking advisories listed in vendor release feed for v1.4.2.',
      polarity: 'SUPPORTS',
      subject: '@n1-demo/core@1.4.2',
      predicate: 'securityClearance',
      value: 'no-listed-advisory',
    },
    claimScope: 'package-release-review',
    sourceLocator: 'https://sivasakthi-vengatesan.github.io/N-1/evidence-peer/advisories/core-1.4.2',
    artifactId: 'artifact:advisory-feed-v1.4.2',
    observationMethod: 'UPSTREAM_API_QUERY',
    evidenceRoots: ['root:vendor-release-notes-v1.4.2'],
    observedAt: observedIso,
    issuedAt: issuedIso,
    expiresAt: expiresIso,
    failureDomains: ['fd:vendor-release-portal'],
    publicKeyId: keyAdvisory.publicKeyId,
    privateKey: keyAdvisory.privateKey,
    payload: {
      package: '@n1-demo/core',
      version: '1.4.2',
      advisoriesFound: 0,
      feedOrigin: 'vendor-release-portal',
    },
  });

  // Tampered receipt example for Protocol Explorer testing
  const sampleInvalidReceipt: EvidenceReceipt = {
    ...r1,
    receiptId: 'rcpt-tampered-example',
    proposition: {
      ...r1.proposition,
      statement: 'TAMPERED: Unconditionally approved for production deployment.',
    },
  };

  const policy: DecisionPolicy = {
    id: 'policy:release-review-n1',
    title: 'Software Release Review Policy (N−1)',
    expression: {
      kind: 'AND',
      label: 'Release support requirements',
      children: [
        {
          kind: 'OR',
          label: 'Release integrity evidence (≥1 root)',
          children: [
            { kind: 'LEAF', refType: 'ROOT', refId: 'root:vendor-release-notes-v1.4.2', label: 'Vendor release notes' },
            { kind: 'LEAF', refType: 'ROOT', refId: 'root:isolated-repro-ci-run-884', label: 'Isolated reproducible CI run' },
            { kind: 'LEAF', refType: 'ROOT', refId: 'root:slsa-build-attestation-441', label: 'SLSA build provenance attestation' },
          ],
        },
        {
          kind: 'OR',
          label: 'Security & regression evidence (≥1 root)',
          children: [
            { kind: 'LEAF', refType: 'ROOT', refId: 'root:vendor-release-notes-v1.4.2', label: 'Vendor advisory feed' },
            { kind: 'LEAF', refType: 'ROOT', refId: 'root:isolated-repro-ci-run-884', label: 'Independent regression suite' },
            { kind: 'LEAF', refType: 'ROOT', refId: 'root:static-ast-audit-209', label: 'Independent static AST audit' },
          ],
        },
      ],
    },
    requiredResilienceMargin: requiredMargin,
    allowUnknownProvenance: false,
    blockOnContradiction: true,
    maxEvidenceAgeHours: 72,
  };

  const candidateAgents: CandidateAgent[] = [
    {
      id: 'agent:independent-repro-verifier',
      name: 'Isolated Repro Test Verifier',
      publisher: 'pub:independent-verification-peer',
      origin: 'https://sivasakthi-vengatesan.github.io/N-1/verification-peer',
      capability: 'reproducible-regression-testing',
      declaredRoots: ['root:isolated-repro-ci-run-884'],
      declaredFailureDomains: ['fd:independent-sandbox-ci'],
      observationMethod: 'AUTOMATED_TEST',
      provenanceAncestry: 'VERIFIED',
      canContradict: true,
      estimatedCostUsd: 0.04,
      estimatedLatencyMs: 2800,
      discoveryReason: 'Eliminates single-root reliance on root:vendor-release-notes-v1.4.2 by executing the test suite directly in a separate CI domain.',
      weaknessAddressed: 'Single-point failure in fd:vendor-release-portal affecting both release integrity and security clearance claims.',
      limitations: 'Limited regression suite does not prove absence of all software defects or unmodeled supply-chain compromises.',
    },
    {
      id: 'agent:slsa-attestation-checker',
      name: 'SLSA Build Attestation Checker',
      publisher: 'pub:rekor-attestation-mirror',
      origin: 'https://sivasakthi-vengatesan.github.io/N-1/verification-peer/attestation',
      capability: 'cryptographic-build-provenance',
      declaredRoots: ['root:slsa-build-attestation-441'],
      declaredFailureDomains: ['fd:transparency-log-mirror'],
      observationMethod: 'CRYPTOGRAPHIC_ATTESTATION',
      provenanceAncestry: 'VERIFIED',
      canContradict: true,
      estimatedCostUsd: 0.02,
      estimatedLatencyMs: 1400,
      discoveryReason: 'Provides signed build provenance from a separate transparency log mirror.',
      weaknessAddressed: 'Reduces exposure to tampered release notes for claim:release-integrity.',
      limitations: 'Proves build artifact correspondence, not runtime behavioral correctness.',
    },
    {
      id: 'agent:release-blog-summarizer',
      name: 'Release Blog Summarizer',
      publisher: 'pub:release-mirror-alpha',
      origin: 'https://sivasakthi-vengatesan.github.io/N-1/evidence-peer/blog',
      capability: 'release-notes-summarization',
      declaredRoots: ['root:vendor-release-notes-v1.4.2'],
      declaredFailureDomains: ['fd:vendor-release-portal'],
      observationMethod: 'SECONDARY_SUMMARY',
      provenanceAncestry: 'PARTIALLY_VERIFIED',
      canContradict: false,
      estimatedCostUsd: 0.01,
      estimatedLatencyMs: 900,
      discoveryReason: 'Published matching package release-review capability keyword.',
      weaknessAddressed: 'None — shares the exact same upstream root and failure domain as existing agents.',
      limitations: 'Redundant observation; adds agent count without increasing contingency margin.',
    },
    {
      id: 'agent:opaque-scoring-bot',
      name: 'Opaque Package Score Agent',
      publisher: 'pub:unknown-aggregator',
      origin: 'https://external-aggregator.example',
      capability: 'aggregate-package-trust-score',
      declaredRoots: [],
      declaredFailureDomains: [],
      observationMethod: 'SECONDARY_SUMMARY',
      provenanceAncestry: 'UNKNOWN',
      canContradict: false,
      estimatedCostUsd: 0.03,
      estimatedLatencyMs: 1800,
      discoveryReason: 'Advertises package review scoring via public manifest.',
      weaknessAddressed: 'Unverified — declares zero upstream evidence roots.',
      limitations: 'Cannot be admitted as qualified evidence under strict provenance policy.',
    },
    {
      id: 'agent:static-ast-auditor',
      name: 'Static AST Dependency Auditor',
      publisher: 'pub:static-audit-peer',
      origin: 'https://sivasakthi-vengatesan.github.io/N-1/verification-peer/audit',
      capability: 'static-source-security-analysis',
      declaredRoots: ['root:static-ast-audit-209'],
      declaredFailureDomains: ['fd:independent-audit-runner'],
      observationMethod: 'DIRECT_INSPECTION',
      provenanceAncestry: 'VERIFIED',
      canContradict: true,
      estimatedCostUsd: 0.06,
      estimatedLatencyMs: 4200,
      discoveryReason: 'Directly inspects source tarball AST and lockfile graph outside the vendor portal domain.',
      weaknessAddressed: 'Diversifies security clearance claim against single-feed omission.',
      limitations: 'Static analysis has false-negative bounds on dynamic runtime behavior.',
    },
  ];

  const issueRepairReceipt = async (candidateId: string): Promise<EvidenceReceipt> => {
    const tNow = new Date().toISOString();
    const exp = new Date(Date.now() + 48 * 3600_000).toISOString();
    if (candidateId === 'agent:independent-repro-verifier') {
      return createEvidenceReceipt({
        receiptId: `rcpt-repair-repro-${Math.floor(Math.random() * 900 + 100)}`,
        agentId: 'agent:independent-repro-verifier',
        publisherId: 'pub:independent-verification-peer',
        claimId: 'claim:release-integrity',
        proposition: {
          statement: 'Isolated CI suite executed 48/48 reproducible regression checks with zero failures (controlled test fixture).',
          polarity: 'SUPPORTS',
          subject: '@n1-demo/core@1.4.2',
          predicate: 'regressionTestsPassed',
          value: '48/48',
        },
        claimScope: 'package-release-review',
        sourceLocator: 'https://sivasakthi-vengatesan.github.io/N-1/verification-peer/runs/884',
        artifactId: 'artifact:repro-ci-log-884',
        observationMethod: 'AUTOMATED_TEST',
        evidenceRoots: ['root:isolated-repro-ci-run-884'],
        observedAt: tNow,
        issuedAt: tNow,
        expiresAt: exp,
        failureDomains: ['fd:independent-sandbox-ci'],
        publicKeyId: keyReproPeer.publicKeyId,
        privateKey: keyReproPeer.privateKey,
        payload: {
          runId: 'ci-884',
          suite: 'n1-demo-core-regression',
          passed: 48,
          failed: 0,
          sandbox: 'isolated-runner',
        },
      });
    }
    if (candidateId === 'agent:slsa-attestation-checker') {
      return createEvidenceReceipt({
        receiptId: `rcpt-repair-slsa-${Math.floor(Math.random() * 900 + 100)}`,
        agentId: 'agent:slsa-attestation-checker',
        publisherId: 'pub:rekor-attestation-mirror',
        claimId: 'claim:release-integrity',
        proposition: {
          statement: 'Signed SLSA build provenance matches source commit digest (controlled test fixture).',
          polarity: 'SUPPORTS',
          subject: '@n1-demo/core@1.4.2',
          predicate: 'slsaAttestation',
          value: 'matched',
        },
        claimScope: 'package-release-review',
        sourceLocator: 'https://sivasakthi-vengatesan.github.io/N-1/verification-peer/attestations/441',
        artifactId: 'artifact:slsa-bundle-441',
        observationMethod: 'CRYPTOGRAPHIC_ATTESTATION',
        evidenceRoots: ['root:slsa-build-attestation-441'],
        observedAt: tNow,
        issuedAt: tNow,
        expiresAt: exp,
        failureDomains: ['fd:transparency-log-mirror'],
        publicKeyId: keySlsa.publicKeyId,
        privateKey: keySlsa.privateKey,
        payload: {
          attestationId: 'slsa-441',
          builder: 'reproducible-build-v2',
          digestMatch: true,
        },
      });
    }
    if (candidateId === 'agent:static-ast-auditor') {
      return createEvidenceReceipt({
        receiptId: `rcpt-repair-ast-${Math.floor(Math.random() * 900 + 100)}`,
        agentId: 'agent:static-ast-auditor',
        publisherId: 'pub:static-audit-peer',
        claimId: 'claim:security-clearance',
        proposition: {
          statement: 'Direct AST scan of unpacked tarball detected zero unsafe eval/exec patterns (controlled test fixture).',
          polarity: 'SUPPORTS',
          subject: '@n1-demo/core@1.4.2',
          predicate: 'staticAstAudit',
          value: 'clean',
        },
        claimScope: 'package-release-review',
        sourceLocator: 'https://sivasakthi-vengatesan.github.io/N-1/verification-peer/audits/209',
        artifactId: 'artifact:ast-audit-209',
        observationMethod: 'DIRECT_INSPECTION',
        evidenceRoots: ['root:static-ast-audit-209'],
        observedAt: tNow,
        issuedAt: tNow,
        expiresAt: exp,
        failureDomains: ['fd:independent-audit-runner'],
        publicKeyId: keyAuditPeer.publicKeyId,
        privateKey: keyAuditPeer.privateKey,
        payload: {
          auditId: 'ast-209',
          filesScanned: 31,
          unsafePatterns: 0,
        },
      });
    }
    if (candidateId === 'agent:release-blog-summarizer') {
      return createEvidenceReceipt({
        receiptId: `rcpt-repair-blog-${Math.floor(Math.random() * 900 + 100)}`,
        agentId: 'agent:release-blog-summarizer',
        publisherId: 'pub:release-mirror-alpha',
        claimId: 'claim:release-integrity',
        proposition: {
          statement: 'Summary blog repeats vendor release notes claiming CI passed.',
          polarity: 'SUPPORTS',
        },
        claimScope: 'package-release-review',
        sourceLocator: 'https://sivasakthi-vengatesan.github.io/N-1/evidence-peer/blog/v1.4.2',
        artifactId: 'artifact:blog-v1.4.2',
        observationMethod: 'SECONDARY_SUMMARY',
        evidenceRoots: ['root:vendor-release-notes-v1.4.2'],
        observedAt: tNow,
        issuedAt: tNow,
        expiresAt: exp,
        failureDomains: ['fd:vendor-release-portal'],
        publicKeyId: keyMirror.publicKeyId,
        privateKey: keyMirror.privateKey,
        provenanceAncestry: 'PARTIALLY_VERIFIED',
      });
    }
    return createEvidenceReceipt({
      receiptId: `rcpt-repair-opaque-${Math.floor(Math.random() * 900 + 100)}`,
      agentId: 'agent:opaque-scoring-bot',
      publisherId: 'pub:unknown-aggregator',
      claimId: 'claim:release-integrity',
      proposition: {
        statement: 'Aggregate score reports package as 8.9/10 without citing upstream roots.',
        polarity: 'SUPPORTS',
      },
      claimScope: 'package-release-review',
      sourceLocator: 'https://external-aggregator.example/score',
      artifactId: 'artifact:opaque-score-1',
      observationMethod: 'SECONDARY_SUMMARY',
      evidenceRoots: [],
      observedAt: tNow,
      issuedAt: tNow,
      expiresAt: exp,
      failureDomains: [],
      publicKeyId: keyAdvisory.publicKeyId,
      privateKey: keyAdvisory.privateKey,
      provenanceAncestry: 'UNKNOWN',
    });
  };

  return {
    title: customTitle?.trim() || DEFAULT_FIXTURE_TITLE,
    request: customRequest?.trim() || DEFAULT_FIXTURE_REQUEST,
    policy,
    initialReceipts: [r1, r2, r3],
    trustedKeys,
    candidateAgents,
    issueRepairReceipt,
    sampleInvalidReceipt,
  };
}
