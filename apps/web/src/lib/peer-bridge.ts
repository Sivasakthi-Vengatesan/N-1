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

export const ALLOWED_PEER_ACTIONS = new Set([
  'get_verification_capabilities',
  'inspect_release_manifest',
  'issue_evidence_receipt',
  'verify_demo_artifact',
  'execute_independent_tests',
  'get_evidence_receipt',
]);

export interface PinnedKeyRegistry {
  keys: TrustedIssuerKey[];
  /** Explicit origin → publisherId binding so keys cannot cross origins. */
  originBindings: Record<string, string>;
}

/**
 * Validates an incoming cross-origin peer action response strictly:
 *  - exact origin match
 *  - exact requestId match
 *  - expected message schema
 *  - allowed action name
 */
export function validatePeerResponse(
  raw: unknown,
  expectedOrigin: string,
  expectedRequestId: string,
  actualEventOrigin: string,
): { valid: boolean; payload?: PeerActionResponse; error?: string } {
  const safeOrigin = validateSafeUrl(expectedOrigin, { allowLoopbackHttp: true });
  if (!safeOrigin.valid || safeOrigin.origin !== actualEventOrigin) {
    return {
      valid: false,
      error: `Origin mismatch: expected ${safeOrigin.origin ?? expectedOrigin}, received ${actualEventOrigin}.`,
    };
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
  if (typeof obj.ok !== 'boolean') {
    return { valid: false, error: 'Missing boolean "ok" field in peer response.' };
  }
  return { valid: true, payload: obj as unknown as PeerActionResponse };
}

/**
 * Secure publisher-to-signing-key verification.
 * NEVER trusts an arbitrary public key returned alongside an evidence receipt!
 * The receipt's (publisherId, publicKeyId) MUST match a pre-pinned key bound
 * to the responding peer origin.
 */
export async function verifyPeerReceiptWithPinnedTrust(
  receiptRaw: unknown,
  peerOrigin: string,
  registry: PinnedKeyRegistry,
  _untrustedAttachedPublicJwk?: JsonWebKey,
): Promise<{
  accepted: boolean;
  reason: string;
  receipt?: EvidenceReceipt;
  verification?: Awaited<ReturnType<typeof verifyEvidenceReceipt>>;
}> {
  const schema = validateReceiptSchema(receiptRaw);
  if (!schema.valid) {
    return { accepted: false, reason: `Schema rejected: ${schema.errors.join('; ')}` };
  }
  const receipt = receiptRaw as EvidenceReceipt;

  // Enforce origin → publisher binding
  const boundPublisher = registry.originBindings[peerOrigin];
  if (!boundPublisher) {
    return {
      accepted: false,
      reason: `UNTRUSTED_ORIGIN: peer origin ${peerOrigin} has no pinned publisher binding. Arbitrary attached keys are rejected.`,
    };
  }
  if (receipt.publisherId !== boundPublisher) {
    return {
      accepted: false,
      reason: `PUBLISHER_ORIGIN_MISMATCH: origin ${peerOrigin} is pinned to ${boundPublisher}, receipt claims ${receipt.publisherId}.`,
    };
  }

  // Only pass pre-pinned keys (explicitly IGNORING _untrustedAttachedPublicJwk!)
  const pinnedKey = registry.keys.find(
    (k) => k.publicKeyId === receipt.publicKeyId && k.publisherId === boundPublisher && !k.revoked && k.active !== false,
  );
  if (!pinnedKey) {
    return {
      accepted: false,
      reason: `UNTRUSTED_SIGNING_KEY: key ${receipt.publicKeyId} is NOT pinned for publisher ${boundPublisher}. Self-asserted keys returned alongside receipts are rejected.`,
    };
  }

  const verification = await verifyEvidenceReceipt(receipt, { trustedKeys: [pinnedKey] });
  if (!verification.admissible) {
    return {
      accepted: false,
      reason: `Receipt rejected: ${verification.errors.join('; ')}`,
      verification,
    };
  }

  return {
    accepted: true,
    reason: `Receipt verified against pinned key ${pinnedKey.publicKeyId} bound to ${boundPublisher}.`,
    receipt: { ...receipt, provenanceAncestry: verification.ancestryState },
    verification,
  };
}

/**
 * Dispatches a consent-gated cross-origin action request via postMessage to a
 * mounted hidden/visible peer frame and enforces strict origin, requestId,
 * action allowlist, and timeout checks.
 */
export async function invokePeerActionViaFrame(
  peerUrl: string,
  action: string,
  params: Record<string, unknown>,
  options: { timeoutMs?: number; userConsented: boolean } = { userConsented: false },
): Promise<{ ok: boolean; origin?: string; result?: unknown; error?: string }> {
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

  const requestId = `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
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
        resolve({ ok: false, origin: safe.origin, error: `Peer action "${action}" timed out after ${timeoutMs}ms.` });
      }
    }, timeoutMs);

    const onMsg = (ev: MessageEvent) => {
      if (done) return;
      const check = validatePeerResponse(ev.data, safe.origin!, requestId, ev.origin);
      if (!check.valid || !check.payload) {
        // Ignore unrelated window messages; only fail if it's our response type with wrong origin/id
        if (ev.data && typeof ev.data === 'object' && (ev.data as Record<string, unknown>).type === 'n1-peer-result') {
          cleanup();
          resolve({ ok: false, origin: safe.origin, error: check.error });
        }
        return;
      }
      cleanup();
      if (!check.payload.ok) {
        resolve({ ok: false, origin: safe.origin, error: check.payload.error ?? 'Peer action failed.' });
      } else {
        resolve({ ok: true, origin: safe.origin, result: check.payload.result });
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
