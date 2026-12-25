import {
  validateReceiptSchema,
  validateSafeUrl,
  verifyEvidenceReceipt,
  type EvidenceReceipt,
  type TrustedIssuerKey,
} from '@n1/sdk';

export interface PeerActionRequest {
  type: 'n1-peer-action';
  requestId: string;
  targetOrigin: string;
  action: string;
  params: Record<string, unknown>;
}

export interface PeerActionResponse {
  type: 'n1-peer-result';
  requestId: string;
  ok: boolean;
  result?: unknown;
  error?: string;
}

export type KeyTrustTier = 'PINNED_PUBLISHER' | 'EPHEMERAL_SESSION_KEY' | 'UNTRUSTED';

export const ALLOWED_PEER_ACTIONS = new Set([
  'get_verification_capabilities',
  'inspect_public_commit', 'inspect_release_manifest',
  'issue_evidence_receipt',
  'verify_demo_artifact',
  'execute_independent_tests',
  'get_evidence_receipt',
]);

export interface PinnedKeyRegistry {
  keys: TrustedIssuerKey[];
  originBindings: Record<string, string>;
}

const seenResponseRequestIds = new Set<string>();

/** Generates a cryptographically secure request correlation ID using Web Crypto. */
export function generateSecureRequestId(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return 'req-' + Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Validates an external peer's MVP Profile 0.3 agent-manifest.json before contact. */
export function validatePeerManifest(raw: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['Manifest must be a JSON object.'] };
  }
  const m = raw as Record<string, unknown>;
  if (typeof m.brand !== 'string' || !m.brand.trim()) errors.push('Missing string field: brand');
  if (!Array.isArray(m.networks) || m.networks.length === 0) {
    errors.push('Missing non-empty array: networks');
  } else {
    for (const net of m.networks) {
      if (!net || typeof net !== 'object') {
        errors.push('Network entry must be an object.');
        continue;
      }
      const n = net as Record<string, unknown>;
      if (typeof n.name !== 'string' || !n.name.trim()) errors.push('Network missing name.');
      if (typeof n.front_man !== 'string' || !n.front_man.trim()) errors.push('Network missing front_man.');
      if (typeof n.hocon !== 'string' || !n.hocon.trim()) errors.push('Network missing hocon path.');
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Validates an incoming cross-origin peer action response strictly:
 *  - exact origin match
 *  - exact event.source match (when expectedSource supplied)
 *  - exact requestId match + replay guard
 *  - strict message schema
 */
export function validatePeerResponse(
  raw: unknown,
  expectedOrigin: string,
  expectedRequestId: string,
  actualEventOrigin: string,
  options: {
    expectedSource?: MessageEventSource | null;
    actualSource?: MessageEventSource | null;
    replaySet?: Set<string>;
  } = {},
): { valid: boolean; payload?: PeerActionResponse; error?: string } {
  const safeOrigin = validateSafeUrl(expectedOrigin, { allowLoopbackHttp: true });
  if (!safeOrigin.valid || safeOrigin.origin !== actualEventOrigin) {
    return {
      valid: false,
      error: `Origin mismatch: expected ${safeOrigin.origin ?? expectedOrigin}, received ${actualEventOrigin}.`,
    };
  }
  if (options.expectedSource !== undefined && options.actualSource !== options.expectedSource) {
    return { valid: false, error: 'Spoofed event.source rejected: response did not originate from target peer frame.' };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Malformed peer response (expected JSON object).' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.type !== 'n1-peer-result') {
    return { valid: false, error: `Unexpected message type: ${String(obj.type)}.` };
  }
  if (obj.requestId !== expectedRequestId) {
    return { valid: false, error: `Request ID mismatch: expected ${expectedRequestId}, got ${String(obj.requestId)}.` };
  }
  const replay = options.replaySet ?? seenResponseRequestIds;
  if (replay.has(expectedRequestId)) {
    return { valid: false, error: `Replayed response rejected for requestId ${expectedRequestId}.` };
  }
  if (typeof obj.ok !== 'boolean') {
    return { valid: false, error: 'Missing boolean "ok" field in peer response.' };
  }
  return { valid: true, payload: obj as unknown as PeerActionResponse };
}

/**
 * Secure publisher-to-signing-key verification.
 * NEVER trusts arbitrary public keys returned alongside receipts as verified publisher identity.
 * Explicitly distinguishes:
 *  - PINNED_PUBLISHER (matches pre-pinned key bound to peerOrigin)
 *  - EPHEMERAL_SESSION_KEY (ONLY when caller explicitly enables ephemeralSessionMode; never claimed as verified publisher identity)
 *  - UNTRUSTED (rejected)
 */
export async function verifyPeerReceiptWithPinnedTrust(
  receiptRaw: unknown,
  peerOrigin: string,
  registry: PinnedKeyRegistry,
  untrustedAttachedPublicJwk?: JsonWebKey,
  options: { allowEphemeralSessionKey?: boolean; expectedClaimScope?: string; now?: Date } = {},
): Promise<{
  accepted: boolean;
  trustTier: KeyTrustTier;
  reason: string;
  receipt?: EvidenceReceipt;
  verification?: Awaited<ReturnType<typeof verifyEvidenceReceipt>>;
}> {
  const schema = validateReceiptSchema(receiptRaw);
  if (!schema.valid) {
    return { accepted: false, trustTier: 'UNTRUSTED', reason: `Schema rejected: ${schema.errors.join('; ')}` };
  }
  const receipt = receiptRaw as EvidenceReceipt;

  if (options.expectedClaimScope && receipt.claimScope !== options.expectedClaimScope) {
    return {
      accepted: false,
      trustTier: 'UNTRUSTED',
      reason: `Claim scope mismatch: expected ${options.expectedClaimScope}, receipt declares ${receipt.claimScope}.`,
    };
  }

  const boundPublisher = registry.originBindings[peerOrigin];
  if (!boundPublisher) {
    return {
      accepted: false,
      trustTier: 'UNTRUSTED',
      reason: `UNTRUSTED_ORIGIN: peer origin ${peerOrigin} has no pinned publisher binding.`,
    };
  }
  if (receipt.publisherId !== boundPublisher) {
    return {
      accepted: false,
      trustTier: 'UNTRUSTED',
      reason: `PUBLISHER_ORIGIN_MISMATCH: origin ${peerOrigin} is pinned to ${boundPublisher}, receipt claims ${receipt.publisherId}.`,
    };
  }

  const pinnedKey = registry.keys.find(
    (k) => k.publicKeyId === receipt.publicKeyId && k.publisherId === boundPublisher && !k.revoked && k.active !== false,
  );
  if (!pinnedKey) {
    if (options.allowEphemeralSessionKey && untrustedAttachedPublicJwk) {
      const ephVer = await verifyEvidenceReceipt(receipt, {
        now: options.now,
        trustedKeys: [{ publicKeyId: receipt.publicKeyId, publisherId: receipt.publisherId, jwk: untrustedAttachedPublicJwk }],
      });
      if (!ephVer.admissible) {
        return { accepted: false, trustTier: 'UNTRUSTED', reason: `Ephemeral receipt failed verification: ${ephVer.errors.join('; ')}`, verification: ephVer };
      }
      return {
        accepted: true,
        trustTier: 'EPHEMERAL_SESSION_KEY',
        reason: `Signature matches EPHEMERAL session key ${receipt.publicKeyId}. Publisher identity is NOT independently verified (no pre-pinned key).`,
        receipt: { ...receipt, provenanceAncestry: 'SELF_DECLARED' },
        verification: ephVer,
      };
    }
    return {
      accepted: false,
      trustTier: 'UNTRUSTED',
      reason: `UNTRUSTED_SIGNING_KEY: key ${receipt.publicKeyId} is NOT pinned for publisher ${boundPublisher}. Self-asserted keys returned alongside receipts are rejected.`,
    };
  }

  const verification = await verifyEvidenceReceipt(receipt, { trustedKeys: [pinnedKey], now: options.now });
  if (!verification.admissible) {
    return {
      accepted: false,
      trustTier: 'UNTRUSTED',
      reason: `Receipt rejected: ${verification.errors.join('; ')}`,
      verification,
    };
  }

  return {
    accepted: true,
    trustTier: 'PINNED_PUBLISHER',
    reason: `Receipt verified against pinned key ${pinnedKey.publicKeyId} bound to ${boundPublisher}.`,
    receipt: { ...receipt, provenanceAncestry: verification.ancestryState },
    verification,
  };
}

/**
 * Dispatches a consent-gated cross-origin action request via postMessage to a
 * mounted sandboxed peer iframe, enforcing exact origin, event.source,
 * cryptographically random requestId, replay protection, allowlist, and timeout cleanup.
 */
export async function invokePeerActionViaFrame(
  peerUrl: string,
  action: string,
  params: Record<string, unknown>,
  options: { timeoutMs?: number; userConsented: boolean } = { userConsented: false },
): Promise<{ ok: boolean; origin?: string; requestId?: string; result?: unknown; error?: string }> {
  if (!options.userConsented) {
    return { ok: false, error: 'Consent denied: external peer contact requires explicit visitor approval.' };
  }
  if (!ALLOWED_PEER_ACTIONS.has(action)) {
    return { ok: false, error: `Action "${action}" is not in the authorized peer action allowlist.` };
  }
  const safe = validateSafeUrl(peerUrl, { allowLoopbackHttp: true });
  if (!safe.valid || !safe.origin) {
    return { ok: false, error: safe.error ?? 'Invalid peer URL.' };
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { ok: false, error: 'Browser frame bridge requires a browser environment.' };
  }

  const requestId = generateSecureRequestId();
  const timeoutMs = options.timeoutMs ?? 8000;

  return new Promise((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.sandbox.add('allow-scripts', 'allow-same-origin');
    iframe.src = peerUrl;

    let done = false;
    const cleanup = () => {
      done = true;
      window.removeEventListener('message', onMsg);
      clearTimeout(timer);
      iframe.remove();
    };

    const timer = setTimeout(() => {
      if (!done) {
        cleanup();
        resolve({ ok: false, origin: safe.origin, requestId, error: `Peer action "${action}" timed out after ${timeoutMs}ms.` });
      }
    }, timeoutMs);

    const onMsg = (ev: MessageEvent) => {
      if (done) return;
      if (ev.source !== iframe.contentWindow || ev.origin !== safe.origin) return;
      const check = validatePeerResponse(ev.data, safe.origin!, requestId, ev.origin, {
        expectedSource: iframe.contentWindow,
        actualSource: ev.source,
      });
      if (!check.valid || !check.payload) {
        if (ev.data && typeof ev.data === 'object' && (ev.data as Record<string, unknown>).type === 'n1-peer-result') {
          cleanup();
          resolve({ ok: false, origin: safe.origin, requestId, error: check.error });
        }
        return;
      }
      seenResponseRequestIds.add(requestId);
      cleanup();
      if (!check.payload.ok) {
        resolve({ ok: false, origin: safe.origin, requestId, error: check.payload.error ?? 'Peer action failed.' });
      } else {
        resolve({ ok: true, origin: safe.origin, requestId, result: check.payload.result });
      }
    };

    window.addEventListener('message', onMsg);
    iframe.onload = () => {
      const msg: PeerActionRequest = {
        type: 'n1-peer-action',
        requestId,
        targetOrigin: safe.origin!,
        action,
        params,
      };
      iframe.contentWindow?.postMessage(msg, safe.origin!);
    };
    document.body.appendChild(iframe);
  });
}
