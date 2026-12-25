import { describe, expect, it } from 'vitest';
import { createEvidenceReceipt, generateSigningKeyPair } from '@n1/sdk';
import {
  generateSecureRequestId,
  validatePeerManifest,
  validatePeerResponse,
  verifyPeerReceiptWithPinnedTrust,
  type PinnedKeyRegistry,
} from '../apps/web/src/lib/peer-bridge';

describe('Cross-Origin Peer Bridge & Pinned Signing-Key Trust', () => {
  it('generates unique cryptographically random request IDs', () => {
    const ids = new Set(Array.from({ length: 50 }, () => generateSecureRequestId()));
    expect(ids.size).toBe(50);
    for (const id of ids) {
      expect(id).toMatch(/^req-[0-9a-f]{32}$/);
    }
  });

  it('validates MVP Profile 0.3 peer manifests and rejects malformed/malicious ones', () => {
    const valid = validatePeerManifest({
      brand: 'N−1 Independent Verification Peer',
      networks: [{ name: 'independent_verification_peer', front_man: 'repro_test_agent', hocon: './agent-network.json' }],
    });
    expect(valid.valid).toBe(true);

    expect(validatePeerManifest(null).valid).toBe(false);
    expect(validatePeerManifest({ brand: '', networks: [] }).valid).toBe(false);
    expect(
      validatePeerManifest({ brand: 'Evil', networks: [{ name: 'x', hocon: './bad.json' }] }).errors.join(' '),
    ).toContain('front_man');
  });

  it('validates response origin, event.source, requestId, replay protection, and message schema strictly', () => {
    const fakeWin = {} as MessageEventSource;
    const otherWin = {} as MessageEventSource;
    const replaySet = new Set<string>();

    const ok = validatePeerResponse(
      { type: 'n1-peer-result', requestId: 'req-1', ok: true, result: { passed: false } },
      'https://sivasakthi-vengatesan.github.io/N-1/verification-peer/',
      'req-1',
      'https://sivasakthi-vengatesan.github.io',
      { expectedSource: fakeWin, actualSource: fakeWin, replaySet },
    );
    expect(ok.valid).toBe(true);

    // Simulate replay of same requestId
    replaySet.add('req-1');
    const replayed = validatePeerResponse(
      { type: 'n1-peer-result', requestId: 'req-1', ok: true },
      'https://sivasakthi-vengatesan.github.io',
      'req-1',
      'https://sivasakthi-vengatesan.github.io',
      { expectedSource: fakeWin, actualSource: fakeWin, replaySet },
    );
    expect(replayed.valid).toBe(false);
    expect(replayed.error).toContain('Replayed response');

    const spoofedSource = validatePeerResponse(
      { type: 'n1-peer-result', requestId: 'req-2', ok: true },
      'https://sivasakthi-vengatesan.github.io',
      'req-2',
      'https://sivasakthi-vengatesan.github.io',
      { expectedSource: fakeWin, actualSource: otherWin, replaySet },
    );
    expect(spoofedSource.valid).toBe(false);
    expect(spoofedSource.error).toContain('Spoofed event.source');

    const wrongOrigin = validatePeerResponse(
      { type: 'n1-peer-result', requestId: 'req-2', ok: true },
      'https://sivasakthi-vengatesan.github.io',
      'req-2',
      'https://evil.example.org',
      { replaySet },
    );
    expect(wrongOrigin.valid).toBe(false);
    expect(wrongOrigin.error).toContain('Origin mismatch');

    const wrongId = validatePeerResponse(
      { type: 'n1-peer-result', requestId: 'req-SPOOF', ok: true },
      'https://sivasakthi-vengatesan.github.io',
      'req-2',
      'https://sivasakthi-vengatesan.github.io',
      { replaySet },
    );
    expect(wrongId.valid).toBe(false);
    expect(wrongId.error).toContain('Request ID mismatch');
  });

  it('rejects arbitrary self-asserted public keys, spoofed publisherId, scope mismatch, and expired receipts; tags ephemeral keys honestly', async () => {
    const kpPinned = await generateSigningKeyPair('pinned-key-1');
    const kpAttacker = await generateSigningKeyPair('attacker-unpinned-key');

    const origin = 'https://sivasakthi-vengatesan.github.io';
    const registry: PinnedKeyRegistry = {
      originBindings: { [origin]: 'pub:independent-verification-peer' },
      keys: [
        {
          publicKeyId: kpPinned.publicKeyId,
          publisherId: 'pub:independent-verification-peer',
          jwk: kpPinned.publicJwk,
        },
      ],
    };

    const forgedReceipt = await createEvidenceReceipt({
      receiptId: 'rcpt-evil',
      agentId: 'agent:independent-verification-peer',
      publisherId: 'pub:independent-verification-peer',
      claimId: 'claim:release-correctness',
      proposition: { statement: 'PASS (forged)', polarity: 'SUPPORTS' },
      claimScope: 'n1-release-fixture:version-b',
      sourceLocator: `${origin}/N-1/verification-peer/`,
      artifactId: 'art:evil',
      observationMethod: 'AUTOMATED_TEST',
      evidenceRoots: ['root:evil'],
      observedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      publicKeyId: kpAttacker.publicKeyId,
      privateKey: kpAttacker.privateKey,
    });

    // Strict pinned mode rejects unpinned attached key
    const rej = await verifyPeerReceiptWithPinnedTrust(forgedReceipt, origin, registry, kpAttacker.publicJwk);
    expect(rej.accepted).toBe(false);
    expect(rej.trustTier).toBe('UNTRUSTED');
    expect(rej.reason).toContain('UNTRUSTED_SIGNING_KEY');

    // Explicit ephemeral mode accepts integrity check but downgrades to EPHEMERAL_SESSION_KEY / SELF_DECLARED
    const eph = await verifyPeerReceiptWithPinnedTrust(forgedReceipt, origin, registry, kpAttacker.publicJwk, {
      allowEphemeralSessionKey: true,
      expectedClaimScope: 'n1-release-fixture:version-b',
    });
    expect(eph.accepted).toBe(true);
    expect(eph.trustTier).toBe('EPHEMERAL_SESSION_KEY');
    expect(eph.receipt?.provenanceAncestry).toBe('SELF_DECLARED');

    // Claim scope mismatch rejected
    const wrongScope = await verifyPeerReceiptWithPinnedTrust(forgedReceipt, origin, registry, kpAttacker.publicJwk, {
      allowEphemeralSessionKey: true,
      expectedClaimScope: 'n1-release-fixture:version-a',
    });
    expect(wrongScope.accepted).toBe(false);
    expect(wrongScope.reason).toContain('Claim scope mismatch');

    // Fake publisher identity rejected even with valid signature
    const fakePub = await createEvidenceReceipt({
      ...forgedReceipt,
      receiptId: 'rcpt-fake-pub',
      publisherId: 'pub:impostor',
      privateKey: kpAttacker.privateKey,
      publicKeyId: kpAttacker.publicKeyId,
      observedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    const fakePubRes = await verifyPeerReceiptWithPinnedTrust(fakePub, origin, registry, kpAttacker.publicJwk, {
      allowEphemeralSessionKey: true,
    });
    expect(fakePubRes.accepted).toBe(false);
    expect(fakePubRes.reason).toContain('PUBLISHER_ORIGIN_MISMATCH');

    // Expired receipt rejected even when signed with pinned key
    const expiredReceipt = await createEvidenceReceipt({
      receiptId: 'rcpt-expired',
      agentId: 'agent:independent-verification-peer',
      publisherId: 'pub:independent-verification-peer',
      claimId: 'claim:release-correctness',
      proposition: { statement: 'OLD result', polarity: 'SUPPORTS' },
      claimScope: 'n1-release-fixture:version-b',
      sourceLocator: `${origin}/N-1/verification-peer/`,
      artifactId: 'root:fixture-version-b-independent-peer',
      observationMethod: 'AUTOMATED_TEST',
      evidenceRoots: ['root:fixture-version-b-independent-peer'],
      observedAt: '2020-01-01T00:00:00.000Z',
      issuedAt: '2020-01-01T00:00:00.000Z',
      expiresAt: '2020-01-02T00:00:00.000Z',
      publicKeyId: kpPinned.publicKeyId,
      privateKey: kpPinned.privateKey,
    });
    const expRes = await verifyPeerReceiptWithPinnedTrust(expiredReceipt, origin, registry);
    expect(expRes.accepted).toBe(false);
    expect(expRes.trustTier).toBe('UNTRUSTED');

    // Genuine receipt signed with pinned key is accepted as PINNED_PUBLISHER
    const goodReceipt = await createEvidenceReceipt({
      receiptId: 'rcpt-good',
      agentId: 'agent:independent-verification-peer',
      publisherId: 'pub:independent-verification-peer',
      claimId: 'claim:release-correctness',
      proposition: { statement: 'FAILED boundary test', polarity: 'CONTRADICTS' },
      claimScope: 'n1-release-fixture:version-b',
      sourceLocator: `${origin}/N-1/verification-peer/`,
      artifactId: 'root:fixture-version-b-independent-peer',
      observationMethod: 'AUTOMATED_TEST',
      evidenceRoots: ['root:fixture-version-b-independent-peer'],
      observedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      publicKeyId: kpPinned.publicKeyId,
      privateKey: kpPinned.privateKey,
    });

    const acc = await verifyPeerReceiptWithPinnedTrust(goodReceipt, origin, registry, undefined, {
      expectedClaimScope: 'n1-release-fixture:version-b',
    });
    expect(acc.accepted).toBe(true);
    expect(acc.trustTier).toBe('PINNED_PUBLISHER');
    expect(acc.receipt?.proposition.polarity).toBe('CONTRADICTS');
  });
});
