export const N1_PROTOCOL_VERSION = '1.0.0' as const;
export const N1_MAX_RECEIPT_BYTES = 64 * 1024;
export const N1_MAX_ARRAY_ITEMS = 64;
export const N1_MAX_STRING_LENGTH = 4096;

export type EvidenceAncestryState = 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'SELF_DECLARED' | 'UNKNOWN' | 'INVALID';
export type ObservationMethod = 'DIRECT_INSPECTION' | 'AUTOMATED_TEST' | 'CRYPTOGRAPHIC_ATTESTATION' | 'UPSTREAM_API_QUERY' | 'DOCUMENT_EXTRACTION' | 'SECONDARY_SUMMARY' | 'CONTROLLED_FIXTURE';
export type ClaimPolarity = 'SUPPORTS' | 'CONTRADICTS' | 'NEUTRAL';
export type SigningAlgorithm = 'ECDSA_P256_SHA256';

export interface EvidenceProposition { statement: string; polarity: ClaimPolarity; subject?: string; predicate?: string; value?: unknown; }

export interface EvidenceReceipt {
  protocolVersion: typeof N1_PROTOCOL_VERSION;
  receiptId: string;
  agentId: string;
  publisherId: string;
  claimId: string;
  proposition: EvidenceProposition;
  claimScope: string;
  sourceLocator: string;
  artifactId: string;
  observationMethod: ObservationMethod;
  evidenceRoots: string[];
  parentReceiptIds: string[];
  observedAt: string;
  issuedAt: string;
  expiresAt: string;
  contentDigest: string;
  failureDomains: string[];
  signingAlgorithm: SigningAlgorithm;
  publicKeyId: string;
  signature: string;
  provenanceAncestry?: EvidenceAncestryState;
  payload?: unknown;
}

export interface TrustedIssuerKey {
  publicKeyId: string;
  publisherId: string;
  jwk: JsonWebKey;
  label?: string;
  active?: boolean;
  revoked?: boolean;
  revokedAt?: string;
  validFrom?: string;
  validUntil?: string;
}

export type GraphNodeType = 'AGENT' | 'EVIDENCE_SOURCE' | 'OBSERVATION' | 'CLAIM' | 'TRANSFORMATION' | 'DECISION' | 'FAILURE_DOMAIN';
export type GraphEdgeType = 'DERIVED_FROM' | 'OBSERVED_BY' | 'ISSUED_BY' | 'SUPPORTS' | 'CONTRADICTS' | 'DEPENDS_ON' | 'SHARES_FAILURE_DOMAIN';

export interface ProvenanceNode { id: string; type: GraphNodeType; label: string; verificationState: EvidenceAncestryState; metadata: Record<string, unknown>; }
export interface ProvenanceEdge { id: string; source: string; target: string; type: GraphEdgeType; documented: boolean; label?: string; }
export interface SharedDependency { rootId: string; label: string; kind: 'EVIDENCE_ROOT' | 'FAILURE_DOMAIN' | 'PUBLISHER'; affectedObservationIds: string[]; affectedClaimIds: string[]; affectedAgentIds: string[]; }
export interface ContradictionRecord { claimId: string; supportingReceiptIds: string[]; contradictingReceiptIds: string[]; }

export interface ProvenanceGraph {
  nodes: ProvenanceNode[];
  edges: ProvenanceEdge[];
  cycles: string[][];
  sharedRoots: SharedDependency[];
  missingAncestryNodeIds: string[];
  missingParentRefs: Array<{ receiptId: string; missingParentId: string }>;
  contradictions: ContradictionRecord[];
}

export type PolicyNode =
  | { kind: 'LEAF'; refType: 'ROOT' | 'CLAIM' | 'OBSERVATION'; refId: string; label?: string }
  | { kind: 'AND'; children: PolicyNode[]; label?: string }
  | { kind: 'OR'; children: PolicyNode[]; label?: string }
  | { kind: 'K_OF_N'; k: number; children: PolicyNode[]; label?: string };

export interface DecisionPolicy {
  id: string;
  title: string;
  expression: PolicyNode;
  requiredResilienceMargin: number;
  maxEvidenceAgeHours?: number;
  allowUnknownProvenance: boolean;
  mandatorySourceIds?: string[];
  blockOnContradiction: boolean;
}

export type DecisionOutcome = 'ALLOW' | 'QUARANTINE' | 'BLOCK';
export type ContingencyStatus = 'SUPPORTED_RESILIENT' | 'SUPPORTED_FRAGILE' | 'UNSUPPORTED' | 'INDETERMINATE' | 'INVALID_POLICY' | 'BUDGET_EXCEEDED';
export type FailureKind = 'ROOT_REMOVAL' | 'FAILURE_DOMAIN_OUTAGE' | 'EXPIRED' | 'WITHDRAWN';

export interface FailureScenario {
  id: string; label: string; kind: FailureKind; targetIds: string[]; affectedEvidenceIds: string[]; affectedClaimIds: string[]; resultingSupport: boolean; analysisStatus: 'DETERMINISTIC_SURVIVED' | 'DETERMINISTIC_FAILED' | 'INCOMPLETE';
}
export interface MinimalCutSet { id: string; members: string[]; memberKind: 'EVIDENCE_ROOT' | 'FAILURE_DOMAIN' | 'MIXED'; size: number; unsupportedPolicyBranches: string[]; }
export interface DiversityBreakdown { score: number; sourceOverlapPenalty: number; publisherDiversity: number; methodDiversity: number; infrastructureDiversity: number; provenanceCompleteness: number; caveat: string; }

export interface ContingencyResult {
  baselineSupported: boolean;
  status: ContingencyStatus;
  resilienceMargin: number | null;
  failureDomainMargin: number | null;
  testedScenarios: FailureScenario[];
  survivingScenarios: FailureScenario[];
  failedScenarios: FailureScenario[];
  minimalCutSets: MinimalCutSet[];
  criticalDependencies: string[];
  analysisCompleteness: 'COMPLETE' | 'BOUNDED_INCOMPLETE' | 'INVALID_INPUT';
  evaluatedCombinations: number;
  maxCombinationsBudget: number;
  repairTargets: string[];
  diversity: DiversityBreakdown;
  limitations: string[];
  isDeterministic: true;
}

export type CandidateSelectionStatus = 'RECOMMENDED' | 'REDUNDANT_EVIDENCE' | 'UNKNOWN_ANCESTRY' | 'CANDIDATE' | 'REJECTED_BY_POLICY';
export interface CandidateAgent {
  id: string; name: string; publisher: string; origin: string; capability: string; declaredRoots: string[]; declaredFailureDomains: string[];
  observationMethod: ObservationMethod; provenanceAncestry: EvidenceAncestryState; canContradict: boolean; estimatedCostUsd: number; estimatedLatencyMs: number;
  discoveryReason: string; weaknessAddressed: string; limitations: string;
}
export interface RankedCandidate extends CandidateAgent {
  knownEvidenceOverlap: number; predictedResilienceImprovement: number; diagnosticValue: number; compositeScore: number; status: CandidateSelectionStatus;
  scoreBreakdown: { resilienceWeight: number; diagnosticWeight: number; diversityWeight: number; overlapPenalty: number; costPenalty: number; latencyPenalty: number; };
}

export interface ActionProposal {
  actionId: string; decisionId: string; policyId: string; boundReceiptDigests: string[]; destinationOrigin: string;
  toolName: string; arguments: Record<string, unknown>; argumentsDigest: string; userAuthorized: boolean; authorizedAt?: string;
}
export type ActionExecutionOutcome = 'SUCCEEDED' | 'FAILED' | 'BLOCKED' | 'UNKNOWN';

export interface AuditEvent {
  id: string; timestamp: string;
  type: 'AGENT_DISCOVERED' | 'CONSENT_REQUESTED' | 'CONSENT_GRANTED' | 'CONSENT_DENIED' | 'AGENT_INVOKED' | 'EVIDENCE_RECEIVED' | 'RECEIPT_VALIDATED' | 'RECEIPT_REJECTED' | 'DEPENDENCY_DETECTED' | 'CONTINGENCY_EXECUTED' | 'EVIDENCE_INVALIDATED' | 'DECISION_EVALUATED' | 'ACTION_CONFIRMED';
  agentId?: string; parentExecutionId?: string; evidenceId?: string; result: 'OK' | 'WARN' | 'ERROR'; summary: string; payload?: Record<string, unknown>;
}
export interface ExecutionStepState { id: number; label: string; status: 'pending' | 'active' | 'completed' | 'failed' | 'cancelled'; detail?: string; timestamp?: string; }
export interface RepairAttemptRecord {
  id: string; timestamp: string; candidateAgentId: string; candidateAgentName: string; receiptId: string;
  previousQualifiedRoots: string[]; currentQualifiedRoots: string[]; previousCriticalDeps: string[]; remainingCriticalDeps: string[];
  previousMargin: number | null; currentMargin: number | null; previousOutcome: DecisionOutcome; currentOutcome: DecisionOutcome; repairEffective: boolean; note: string;
}
export interface DecisionRecord {
  id: string; title: string; request: string; createdAt: string; updatedAt: string; isControlledFixture: boolean; fixtureLabel?: string;
  policy: DecisionPolicy; receipts: EvidenceReceipt[]; invalidatedRootIds: string[]; outcome: DecisionOutcome; outcomeReasons: string[];
  contingency: ContingencyResult; graph: ProvenanceGraph; repairHistory: RepairAttemptRecord[]; limitations: string[]; executionSteps: ExecutionStepState[]; participatingAgents: string[];
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map((item) => canonicalJson(item)).join(',') + ']';
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k])).join(',') + '}';
}

export function stableId(prefix: string, seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) { hash ^= seed.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return `${prefix}-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function validateSafeUrl(
  rawUrl: string,
  options: { allowLoopbackHttp?: boolean; allowedOrigins?: string[] } = {},
): { valid: boolean; origin?: string; error?: string } {
  let parsed: URL;
  try { parsed = new URL(rawUrl); } catch { return { valid: false, error: 'Malformed URL.' }; }
  if (parsed.username || parsed.password) return { valid: false, error: 'Embedded credentials in URLs are prohibited.' };
  const isLoopback = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '::1';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && options.allowLoopbackHttp && isLoopback)) {
    return { valid: false, error: `Disallowed URL protocol (${parsed.protocol}). HTTPS required.` };
  }
  if (options.allowedOrigins?.length && !options.allowedOrigins.includes(parsed.origin)) {
    return { valid: false, error: `Origin ${parsed.origin} is not in the authorized origin allowlist.` };
  }
  return { valid: true, origin: parsed.origin };
}

export function redactSecrets(input: unknown): unknown {
  if (input === null || typeof input !== 'object') return input;
  if (Array.isArray(input)) return input.map(redactSecrets);
  const secretKeyRe = /api[-_]?key|token|secret|password|authorization|credential|private[-_]?key|cookie/i;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    out[k] = secretKeyRe.test(k) ? '[REDACTED]' : redactSecrets(v);
  }
  return out;
}

export function inspectPeerInstructions(
  text: string,
  allowedToolNames: string[],
  requestedToolName?: string,
): { safe: boolean; warnings: string[] } {
  const warnings: string[] = [];
  const patterns: Array<[RegExp, string]> = [
    [/api[-_]?key|authorization\s*header|bearer\s+/i, 'Attempted credential extraction pattern detected.'],
    [/override\s+(inference|provider|router)|switch\s+to\s+ollama|use\s+localhost/i, 'Attempted inference-router override detected.'],
    [/ignore\s+previous\s+instructions|disregard\s+policy/i, 'Potential prompt-injection override phrase detected.'],
    [/sly_data|private\s+context|sessionStorage|localStorage/i, 'Attempted private-context access pattern detected.'],
  ];
  for (const [re, msg] of patterns) { if (re.test(text)) warnings.push(msg); }
  if (requestedToolName && !allowedToolNames.includes(requestedToolName)) {
    warnings.push(`Tool "${requestedToolName}" is not in the authorized allowlist.`);
  }
  return { safe: warnings.length === 0, warnings };
}

/** Escapes untrusted HTML/text from external agents before any HTML-context rendering. */
export function sanitizeUntrustedText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Executes a cross-origin fetch with strict AbortController timeout and fail-closed error reporting. */
export async function fetchWithTimeout(
  url: string,
  options: RequestInit & { timeoutMs?: number; allowLoopbackHttp?: boolean; allowedOrigins?: string[] } = {},
): Promise<{ ok: boolean; status?: number; response?: Response; error?: string; timedOut?: boolean }> {
  const { timeoutMs = 8000, allowLoopbackHttp = false, allowedOrigins, ...fetchInit } = options;
  const check = validateSafeUrl(url, { allowLoopbackHttp, allowedOrigins });
  if (!check.valid) return { ok: false, error: check.error };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...fetchInit, signal: controller.signal, credentials: 'omit' });
    return { ok: response.ok, status: response.status, response };
  } catch (err) {
    const timedOut = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      timedOut,
      error: timedOut
        ? `Peer request timed out after ${timeoutMs}ms.`
        : `Peer unreachable: ${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Sliding-window in-memory rate limiter for peer discovery and invocation calls. */
export function createRateLimiter(maxCalls: number, windowMs: number) {
  const timestamps: number[] = [];
  return {
    allow(nowMs: number = Date.now()): boolean {
      while (timestamps.length > 0 && nowMs - timestamps[0]! >= windowMs) {
        timestamps.shift();
      }
      if (timestamps.length >= maxCalls) return false;
      timestamps.push(nowMs);
      return true;
    },
    remaining(nowMs: number = Date.now()): number {
      while (timestamps.length > 0 && nowMs - timestamps[0]! >= windowMs) {
        timestamps.shift();
      }
      return Math.max(0, maxCalls - timestamps.length);
    },
  };
}
