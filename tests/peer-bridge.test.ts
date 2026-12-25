import { describe, expect, it } from 'vitest';
import { createEvidenceReceipt, generateSigningKeyPair } from '@n1/sdk';
import {
  validatePeerResponse,
  verifyPeerReceiptWithPinnedTrust,
  type PinnedKeyRegistry,
} from '../apps/web/src/lib/peer-bridge';

describe('Cross-Origin Peer Bridge & Pinned Signing-Key Trust', () => {
  it('validates response origin, requestId, and message schema strictly', () => {
    const ok = validatePeerResponse(
      { type: 'n1-peer-result', requestId: 'req-1', ok: true, result: { passed: false } },
      'https://sivasakthi-vengatesan.github.io/N-1/verification-peer/',
      'req-1',
      'https://sivasakthi-vengatesan.github.io',
    );
    expect(ok.valid).toBe(true);

    const wrongOrigin = validatePeerResponse(
      { type: 'n1-peer-result', requestId: 'req-1', ok: true },
      'https://sivasakthi-vengatesan.github.io',
      'req-1',
      'https://evil.example.org',
    );
    expect(wrongOrigin.valid).toBe(false);
    expect(wrongOrigin.error).toContain('Origin mismatch');

    const wrongId = validatePeerResponse(
      { type: 'n1-peer-result', requestId: 'req-SPOOF', ok: true },
      'https://sivasakthi-vengatesan.github.io',
      'req-1',
      'https://sivasakthi-vengatesan.github.io',
    );
    expect(wrongId.valid).toBe(false);
    expect(wrongId.error).toContain('Request ID mismatch');
  });

  it('rejects arbitrary self-asserted public keys returned alongside receipts and accepts pinned keys', async () => {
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

    // Attacker attaches their own publicJwk alongside a validly signed receipt!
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

    const rej = await verifyPeerReceiptWithPinnedTrust(forgedReceipt, origin, registry, kpAttacker.publicJwk);
    expect(rej.accepted).toBe(false);
    expect(rej.reason).toContain('UNTRUSTED_SIGNING_KEY');

    // Genuine receipt signed with pinned key is accepted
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

    const acc = await verifyPeerReceiptWithPinnedTrust(goodReceipt, origin, registry);
    expect(acc.accepted).toBe(true);
    expect(acc.receipt?.proposition.polarity).toBe('CONTRADICTS');
  });
});
