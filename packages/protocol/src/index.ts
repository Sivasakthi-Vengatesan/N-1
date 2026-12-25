import {
  N1_MAX_ARRAY_ITEMS,
  N1_MAX_RECEIPT_BYTES,
  N1_MAX_STRING_LENGTH,
  N1_PROTOCOL_VERSION,
  canonicalJson,
  type EvidenceAncestryState,
  type EvidenceProposition,
  type EvidenceReceipt,
  type ObservationMethod,
  type TrustedIssuerKey,
} from '@n1/shared';
import {
  importPublicJwk,
  sha256Digest,
  signCanonicalPayload,
  verifyCanonicalSignature,
} from '@n1/cryptography';

export const ALLOWED_OBSERVATION_METHODS: readonly ObservationMethod[] = [
  'DIRECT_INSPECTION',
  'AUTOMATED_TEST',
  'CRYPTOGRAPHIC_ATTESTATION',
  'UPSTREAM_API_QUERY',
  'DOCUMENT_EXTRACTION',
  'SECONDARY_SUMMARY',
  'CONTROLLED_FIXTURE',
];

export interface CreateReceiptInput {
  receiptId: string; agentId: string; publisherId: string; claimId: string; proposition: EvidenceProposition;
  claimScope: string; sourceLocator: string; artifactId: string; observationMethod: ObservationMethod;
  evidenceRoots: string[]; parentReceiptIds?: string[]; observedAt: string; issuedAt?: string; expiresAt: string;
  failureDomains?: string[]; payload?: unknown; provenanceAncestry?: EvidenceAncestryState;
  publicKeyId: string; privateKey: CryptoKey;
}

function receiptSignableBody(receipt: Omit<EvidenceReceipt, 'signature'>): Record<string, unknown> {
  return {
    protocolVersion: receipt.protocolVersion, receiptId: receipt.receiptId, agentId: receipt.agentId,
    publisherId: receipt.publisherId, claimId: receipt.claimId, proposition: receipt.proposition,
    claimScope: receipt.claimScope, sourceLocator: receipt.sourceLocator, artifactId: receipt.artifactId,
    observationMethod: receipt.observationMethod, evidenceRoots: receipt.evidenceRoots,
    parentReceiptIds: receipt.parentReceiptIds, observedAt: receipt.observedAt, issuedAt: receipt.issuedAt,
    expiresAt: receipt.expiresAt, contentDigest: receipt.contentDigest, failureDomains: receipt.failureDomains,
    signingAlgorithm: receipt.signingAlgorithm, publicKeyId: receipt.publicKeyId,
  };
}

export async function createEvidenceReceipt(input: CreateReceiptInput): Promise<EvidenceReceipt> {
  const contentBasis = input.payload !== undefined ? input.payload : {
    claimId: input.claimId, proposition: input.proposition, artifactId: input.artifactId, sourceLocator: input.sourceLocator,
  };
  const contentDigest = await sha256Digest(contentBasis);
  const unsigned: Omit<EvidenceReceipt, 'signature'> = {
    protocolVersion: N1_PROTOCOL_VERSION,
    receiptId: input.receiptId,
    agentId: input.agentId,
    publisherId: input.publisherId,
    claimId: input.claimId,
    proposition: input.proposition,
    claimScope: input.claimScope,
    sourceLocator: input.sourceLocator,
    artifactId: input.artifactId,
    observationMethod: input.observationMethod,
    evidenceRoots: [...new Set(input.evidenceRoots)].sort(),
    parentReceiptIds: [...new Set(input.parentReceiptIds ?? [])].sort(),
    observedAt: input.observedAt,
    issuedAt: input.issuedAt ?? new Date().toISOString(),
    expiresAt: input.expiresAt,
    contentDigest,
    failureDomains: [...new Set(input.failureDomains ?? [])].sort(),
    signingAlgorithm: 'ECDSA_P256_SHA256',
    publicKeyId: input.publicKeyId,
    provenanceAncestry: input.provenanceAncestry ?? 'VERIFIED',
    ...(input.payload !== undefined ? { payload: input.payload } : {}),
  };
  const signature = await signCanonicalPayload(receiptSignableBody(unsigned), input.privateKey);
  return { ...unsigned, signature };
}

export interface ValidationCheckResult { status: 'PASS' | 'FAIL' | 'WARN' | 'UNKNOWN'; detail: string; }

export interface ReceiptVerificationResult {
  receiptId: string | null;
  admissible: boolean;
  ancestryState: EvidenceAncestryState;
  checks: {
    schema: ValidationCheckResult;
    protocolCompatibility: ValidationCheckResult;
    signature: ValidationCheckResult;
    publisherIdentity: ValidationCheckResult;
    artifactIntegrity: ValidationCheckResult;
    expiry: ValidationCheckResult;
    provenanceCompleteness: ValidationCheckResult;
    parentReferences: ValidationCheckResult;
    replay: ValidationCheckResult;
  };
  establishes: string[];
  unverified: string[];
  errors: string[];
}

export interface VerifyReceiptOptions {
  trustedKeys?: TrustedIssuerKey[];
  revokedKeyIds?: Set<string>;
  revokedReceiptIds?: Set<string>;
  seenReceiptIds?: Set<string>;
  seenReceiptDigests?: Map<string, string>;
  knownReceiptIds?: Set<string>;
  existingDigestsByClaim?: Map<string, { receiptId: string; digest: string; polarity: string }[]>;
  maxReceiptBytes?: number;
  now?: Date;
}

const REQUIRED_FIELDS = [
  'protocolVersion', 'receiptId', 'agentId', 'publisherId', 'claimId', 'proposition', 'claimScope',
  'sourceLocator', 'artifactId', 'observationMethod', 'evidenceRoots', 'parentReceiptIds', 'observedAt',
  'issuedAt', 'expiresAt', 'contentDigest', 'failureDomains', 'signingAlgorithm', 'publicKeyId', 'signature',
] as const;

export function validateReceiptSchema(raw: unknown, maxBytes: number = N1_MAX_RECEIPT_BYTES): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { valid: false, errors: ['Receipt must be a JSON object.'] };
  let serializedLength = 0;
  try { serializedLength = new TextEncoder().encode(canonicalJson(raw)).length; } catch {
    return { valid: false, errors: ['Receipt could not be serialized canonically.'] };
  }
  if (serializedLength > maxBytes) {
    return { valid: false, errors: [`Receipt exceeds maximum allowed size (${serializedLength} > ${maxBytes} bytes).`] };
  }
  const obj = raw as Record<string, unknown>;
  for (const field of REQUIRED_FIELDS) {
    if (!(field in obj) || obj[field] === undefined || obj[field] === null) errors.push(`Missing required field: ${field}`);
  }
  for (const sf of ['receiptId', 'agentId', 'publisherId', 'claimId', 'claimScope', 'sourceLocator', 'artifactId', 'publicKeyId', 'signature']) {
    if (typeof obj[sf] === 'string' && (obj[sf] as string).length > N1_MAX_STRING_LENGTH) {
      errors.push(`${sf} exceeds max string length (${N1_MAX_STRING_LENGTH}).`);
    }
  }
  if (typeof obj.contentDigest === 'string' && !/^sha256:[a-f0-9]{64}$/.test(obj.contentDigest)) errors.push('contentDigest must match ^sha256:[a-f0-9]{64}$');
  if (obj.observationMethod && !ALLOWED_OBSERVATION_METHODS.includes(obj.observationMethod as ObservationMethod)) errors.push(`Unsupported observationMethod: ${String(obj.observationMethod)}`);
  for (const af of ['evidenceRoots', 'parentReceiptIds', 'failureDomains']) {
    const val = obj[af];
    if (!Array.isArray(val) || val.some((x) => typeof x !== 'string')) errors.push(`${af} must be an array of strings.`);
    else if (val.length > N1_MAX_ARRAY_ITEMS) errors.push(`${af} exceeds max item limit (${N1_MAX_ARRAY_ITEMS}).`);
  }
  if (obj.proposition && typeof obj.proposition === 'object') {
    const prop = obj.proposition as Record<string, unknown>;
    if (typeof prop.statement !== 'string' || !prop.statement.trim()) errors.push('proposition.statement must be a non-empty string.');
    if (!['SUPPORTS', 'CONTRADICTS', 'NEUTRAL'].includes(String(prop.polarity))) errors.push('proposition.polarity must be SUPPORTS, CONTRADICTS, or NEUTRAL.');
  } else if ('proposition' in obj) errors.push('proposition must be an object.');
  for (const tsField of ['observedAt', 'issuedAt', 'expiresAt']) {
    if (typeof obj[tsField] === 'string' && Number.isNaN(Date.parse(obj[tsField] as string))) errors.push(`${tsField} must be a valid ISO-8601 date-time string.`);
  }
  return { valid: errors.length === 0, errors };
}

export async function verifyEvidenceReceipt(raw: unknown, options: VerifyReceiptOptions = {}): Promise<ReceiptVerificationResult> {
  const now = options.now ?? new Date();
  const schemaCheck = validateReceiptSchema(raw, options.maxReceiptBytes ?? N1_MAX_RECEIPT_BYTES);
  const receiptId = raw && typeof raw === 'object' && typeof (raw as Record<string, unknown>).receiptId === 'string' ? ((raw as Record<string, unknown>).receiptId as string) : null;

  if (!schemaCheck.valid) {
    return {
      receiptId, admissible: false, ancestryState: 'INVALID',
      checks: {
        schema: { status: 'FAIL', detail: schemaCheck.errors.join('; ') },
        protocolCompatibility: { status: 'UNKNOWN', detail: 'Skipped due to schema failure.' },
        signature: { status: 'UNKNOWN', detail: 'Skipped due to schema failure.' },
        publisherIdentity: { status: 'UNKNOWN', detail: 'Skipped due to schema failure.' },
        artifactIntegrity: { status: 'UNKNOWN', detail: 'Skipped due to schema failure.' },
        expiry: { status: 'UNKNOWN', detail: 'Skipped due to schema failure.' },
        provenanceCompleteness: { status: 'UNKNOWN', detail: 'Skipped due to schema failure.' },
        parentReferences: { status: 'UNKNOWN', detail: 'Skipped due to schema failure.' },
        replay: { status: 'UNKNOWN', detail: 'Skipped due to schema failure.' },
      },
      establishes: [], unverified: ['Everything — receipt failed schema or size validation.'], errors: schemaCheck.errors,
    };
  }

  const receipt = raw as EvidenceReceipt;
  const errors: string[] = [];
  const establishes: string[] = [];
  const unverified: string[] = [
    'Factual truth of the underlying claim (cryptographic signatures prove authorship and integrity, never ground truth).',
    'Unrecorded or proprietary upstream training-data dependencies.',
  ];

  const protoOk = receipt.protocolVersion === N1_PROTOCOL_VERSION && receipt.signingAlgorithm === 'ECDSA_P256_SHA256';
  const protocolCompatibility: ValidationCheckResult = protoOk
    ? { status: 'PASS', detail: `Compatible with protocol v${N1_PROTOCOL_VERSION} (${receipt.signingAlgorithm}).` }
    : { status: 'FAIL', detail: `Unsupported protocolVersion (${receipt.protocolVersion}) or algorithm (${receipt.signingAlgorithm}).` };
  if (!protoOk) errors.push(protocolCompatibility.detail);

  const matchedKey = options.trustedKeys?.find((k) => k.publicKeyId === receipt.publicKeyId);
  const keyRevoked = options.revokedKeyIds?.has(receipt.publicKeyId) || matchedKey?.revoked === true;
  const receiptRevoked = options.revokedReceiptIds?.has(receipt.receiptId) === true;

  let publisherIdentity: ValidationCheckResult;
  if (receiptRevoked) {
    publisherIdentity = { status: 'FAIL', detail: `Receipt ${receipt.receiptId} has been revoked.` };
    errors.push(publisherIdentity.detail);
  } else if (keyRevoked) {
    publisherIdentity = { status: 'FAIL', detail: `Signing key ${receipt.publicKeyId} has been revoked.` };
    errors.push(publisherIdentity.detail);
  } else if (!options.trustedKeys || options.trustedKeys.length === 0) {
    publisherIdentity = { status: 'UNKNOWN', detail: 'No trusted issuer keyring supplied; publisher identity cannot be verified.' };
  } else if (!matchedKey || matchedKey.active === false) {
    publisherIdentity = { status: 'FAIL', detail: `Unknown or inactive publicKeyId: ${receipt.publicKeyId}.` };
    errors.push(publisherIdentity.detail);
  } else if (matchedKey.publisherId !== receipt.publisherId) {
    publisherIdentity = { status: 'FAIL', detail: `Issuer mismatch: key ${receipt.publicKeyId} is bound to ${matchedKey.publisherId}, receipt claims ${receipt.publisherId}.` };
    errors.push(publisherIdentity.detail);
  } else if (
    (matchedKey.validFrom && Date.parse(receipt.issuedAt) < Date.parse(matchedKey.validFrom)) ||
    (matchedKey.validUntil && Date.parse(receipt.issuedAt) > Date.parse(matchedKey.validUntil))
  ) {
    publisherIdentity = { status: 'FAIL', detail: `Signing key ${receipt.publicKeyId} was not valid at issuedAt.` };
    errors.push(publisherIdentity.detail);
  } else {
    publisherIdentity = { status: 'PASS', detail: `Key ${receipt.publicKeyId} is bound to trusted publisher ${matchedKey.publisherId}.` };
    establishes.push(`Issuer-to-key binding matches ${matchedKey.publisherId}.`);
  }

  let signatureCheck: ValidationCheckResult;
  if (!matchedKey || keyRevoked || receiptRevoked) {
    signatureCheck = { status: keyRevoked || receiptRevoked ? 'FAIL' : 'UNKNOWN', detail: keyRevoked ? 'Signing key is revoked.' : receiptRevoked ? 'Receipt is revoked.' : 'Public key unavailable.' };
  } else {
    try {
      const cryptoKey = await importPublicJwk(matchedKey.jwk);
      const { signature, ...unsigned } = receipt;
      const validSig = await verifyCanonicalSignature(receiptSignableBody(unsigned), signature, cryptoKey);
      signatureCheck = validSig
        ? { status: 'PASS', detail: 'ECDSA P-256 SHA-256 signature matches canonical receipt payload.' }
        : { status: 'FAIL', detail: 'Digital signature verification failed.' };
      if (validSig) establishes.push('Receipt fields have not been tampered with since signing.');
      else errors.push(signatureCheck.detail);
    } catch (err) {
      signatureCheck = { status: 'FAIL', detail: `Signature error: ${err instanceof Error ? err.message : String(err)}` };
      errors.push(signatureCheck.detail);
    }
  }

  let artifactIntegrity: ValidationCheckResult;
  if (receipt.payload !== undefined) {
    const computed = await sha256Digest(receipt.payload);
    artifactIntegrity = computed === receipt.contentDigest
      ? { status: 'PASS', detail: `Payload SHA-256 matches ${receipt.contentDigest}.` }
      : { status: 'FAIL', detail: `Digest mismatch: computed ${computed}, receipt declares ${receipt.contentDigest}.` };
    if (artifactIntegrity.status === 'FAIL') errors.push(artifactIntegrity.detail);
    else establishes.push('Embedded payload matches signed SHA-256 content digest.');
  } else {
    const computedFallback = await sha256Digest({ claimId: receipt.claimId, proposition: receipt.proposition, artifactId: receipt.artifactId, sourceLocator: receipt.sourceLocator });
    artifactIntegrity = computedFallback === receipt.contentDigest
      ? { status: 'PASS', detail: 'Content digest matches canonical receipt descriptor.' }
      : { status: 'WARN', detail: 'External artifact payload not embedded.' };
  }

  const expiry: ValidationCheckResult = Date.parse(receipt.expiresAt) <= now.getTime()
    ? { status: 'FAIL', detail: `Receipt expired at ${receipt.expiresAt}.` }
    : { status: 'PASS', detail: `Receipt valid until ${receipt.expiresAt}.` };
  if (expiry.status === 'FAIL') errors.push(expiry.detail);

  const provenanceCompleteness: ValidationCheckResult = receipt.evidenceRoots.length === 0
    ? { status: 'WARN', detail: 'No evidenceRoots declared; ancestry is UNKNOWN.' }
    : receipt.observationMethod === 'SECONDARY_SUMMARY'
      ? { status: 'WARN', detail: `Secondary summary cites ${receipt.evidenceRoots.length} root(s).` }
      : { status: 'PASS', detail: `Declares ${receipt.evidenceRoots.length} evidence root(s).` };

  let parentReferences: ValidationCheckResult;
  if (receipt.parentReceiptIds.includes(receipt.receiptId)) {
    parentReferences = { status: 'FAIL', detail: `Self-referential parentReceiptId detected: ${receipt.receiptId}.` };
    errors.push(parentReferences.detail);
  } else if (receipt.parentReceiptIds.length === 0) {
    parentReferences = { status: 'PASS', detail: 'No parent receipt references required.' };
  } else if (options.knownReceiptIds) {
    const missing = receipt.parentReceiptIds.filter((pid) => !options.knownReceiptIds!.has(pid));
    parentReferences = missing.length > 0
      ? { status: 'FAIL', detail: `Missing parent receipt reference(s): ${missing.join(', ')}.` }
      : { status: 'PASS', detail: `All ${receipt.parentReceiptIds.length} parent reference(s) resolved.` };
    if (missing.length > 0) errors.push(parentReferences.detail);
  } else {
    parentReferences = { status: 'UNKNOWN', detail: `Declares ${receipt.parentReceiptIds.length} parent receipt(s); registry not supplied.` };
  }

  let replay: ValidationCheckResult = { status: 'PASS', detail: 'No duplicate or conflicting receiptId detected.' };
  const priorDigest = options.seenReceiptDigests?.get(receipt.receiptId);
  if (priorDigest && priorDigest !== receipt.contentDigest) {
    replay = { status: 'FAIL', detail: `Conflicting receiptId ${receipt.receiptId}: different contentDigest.` };
    errors.push(replay.detail);
  } else if (options.seenReceiptIds?.has(receipt.receiptId)) {
    replay = { status: 'FAIL', detail: `Duplicate/replayed receiptId: ${receipt.receiptId}.` };
    errors.push(replay.detail);
  }

  const hasHardFailure =
    !protoOk || publisherIdentity.status === 'FAIL' || signatureCheck.status === 'FAIL' ||
    artifactIntegrity.status === 'FAIL' || expiry.status === 'FAIL' || parentReferences.status === 'FAIL' || replay.status === 'FAIL';

  const ancestryState: EvidenceAncestryState = hasHardFailure
    ? 'INVALID'
    : receipt.evidenceRoots.length === 0
      ? 'UNKNOWN'
      : publisherIdentity.status === 'UNKNOWN' || signatureCheck.status === 'UNKNOWN'
        ? 'SELF_DECLARED'
        : artifactIntegrity.status === 'WARN' || receipt.observationMethod === 'SECONDARY_SUMMARY'
          ? 'PARTIALLY_VERIFIED'
          : 'VERIFIED';

  const admissible = !hasHardFailure && signatureCheck.status === 'PASS' && publisherIdentity.status === 'PASS' && receipt.evidenceRoots.length > 0;

  return {
    receiptId: receipt.receiptId, admissible, ancestryState,
    checks: {
      schema: { status: 'PASS', detail: `Valid N−1 Evidence Receipt v${N1_PROTOCOL_VERSION} schema.` },
      protocolCompatibility, signature: signatureCheck, publisherIdentity, artifactIntegrity,
      expiry, provenanceCompleteness, parentReferences, replay,
    },
    establishes, unverified, errors,
  };
}

export function detectConflictingReceipts(receipts: EvidenceReceipt[]) {
  const byClaim = new Map<string, EvidenceReceipt[]>();
  for (const r of receipts) { const l = byClaim.get(r.claimId) ?? []; l.push(r); byClaim.set(r.claimId, l); }
  const conflicts: Array<{ claimId: string; receiptIds: string[]; polarities: string[] }> = [];
  for (const [claimId, list] of byClaim.entries()) {
    const polarities = [...new Set(list.map((r) => r.proposition.polarity))];
    if (polarities.includes('SUPPORTS') && polarities.includes('CONTRADICTS')) {
      conflicts.push({ claimId, receiptIds: list.map((r) => r.receiptId), polarities });
    }
  }
  return conflicts;
}
