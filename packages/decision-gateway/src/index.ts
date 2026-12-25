import type {
  ActionExecutionOutcome,
  ActionProposal,
  ContingencyResult,
  DecisionOutcome,
  DecisionPolicy,
  EvidenceReceipt,
  ProvenanceGraph,
} from '@n1/shared';
import { sha256Digest } from '@n1/cryptography';
import { simulateContingency } from '@n1/contingency';
import { buildProvenanceGraph } from '@n1/provenance';

export interface DecisionEvaluation {
  outcome: DecisionOutcome;
  reasons: string[];
  contingency: ContingencyResult;
  graph: ProvenanceGraph;
  boundReceiptDigests: string[];
  requiresHumanConfirmation: boolean;
  caveat: string;
}

export function evaluateDecision(
  policy: DecisionPolicy,
  receipts: EvidenceReceipt[],
  options: { decisionId?: string; decisionTitle?: string; invalidatedIds?: Set<string>; now?: Date } = {},
): DecisionEvaluation {
  const now = options.now ?? new Date();
  const contingency = simulateContingency(policy, receipts, {
    explicitFailureIds: options.invalidatedIds ? [...options.invalidatedIds] : [],
    now,
  });
  const graph = buildProvenanceGraph(receipts, {
    decisionId: options.decisionId,
    decisionTitle: options.decisionTitle,
    invalidatedIds: options.invalidatedIds,
    now,
  });

  const reasons: string[] = [];
  let outcome: DecisionOutcome = 'ALLOW';

  const hasInvalidReceipts = receipts.some((r) => r.provenanceAncestry === 'INVALID');
  const hasContradictions = graph.contradictions.length > 0;
  const hasCycles = graph.cycles.length > 0;
  const hasMissingParents = graph.missingParentRefs.length > 0;
  const hasUnknownProvenance = receipts.some(
    (r) => r.evidenceRoots.length === 0 || r.provenanceAncestry === 'UNKNOWN',
  );

  if (contingency.status === 'INVALID_POLICY') {
    outcome = 'BLOCK';
    reasons.push('Configured decision policy is invalid.');
  }
  if (!contingency.baselineSupported) {
    outcome = 'BLOCK';
    reasons.push('Baseline decision policy is unsupported by currently qualified evidence.');
  }
  if (hasContradictions && policy.blockOnContradiction) {
    outcome = 'BLOCK';
    reasons.push(`Contradictory evidence detected for claim(s): ${graph.contradictions.map((c) => c.claimId).join(', ')}.`);
  }
  if (hasCycles) {
    outcome = 'BLOCK';
    reasons.push('Circular derivation cycle detected in provenance DAG (fail-closed).');
  }
  if (hasInvalidReceipts && !contingency.baselineSupported) {
    reasons.push('One or more submitted receipts failed verification or were invalidated.');
  }

  if (outcome !== 'BLOCK') {
    if (contingency.analysisCompleteness !== 'COMPLETE') {
      outcome = 'QUARANTINE';
      reasons.push(`Contingency analysis completeness is ${contingency.analysisCompleteness}; policy cannot be certified.`);
    }
    if (hasMissingParents) {
      outcome = 'QUARANTINE';
      reasons.push(`Missing parent receipt reference(s): ${graph.missingParentRefs.map((m) => m.missingParentId).join(', ')}.`);
    }
    if (hasUnknownProvenance && !policy.allowUnknownProvenance) {
      outcome = 'QUARANTINE';
      reasons.push('Evidence with UNKNOWN ancestry is present and disallowed for autonomous ALLOW.');
    }
    if (contingency.resilienceMargin !== null && contingency.resilienceMargin < policy.requiredResilienceMargin) {
      outcome = 'QUARANTINE';
      reasons.push(`Resilience margin R=${contingency.resilienceMargin} is below required threshold R≥${policy.requiredResilienceMargin}.`);
    }
    if (contingency.failureDomainMargin !== null && contingency.failureDomainMargin < policy.requiredResilienceMargin) {
      outcome = 'QUARANTINE';
      reasons.push(`Common failure-domain margin (${contingency.failureDomainMargin}) is below required threshold R≥${policy.requiredResilienceMargin}.`);
    }
    if (hasContradictions && !policy.blockOnContradiction) {
      outcome = 'QUARANTINE';
      reasons.push(`Unresolved contradiction on claim(s): ${graph.contradictions.map((c) => c.claimId).join(', ')}.`);
    }
    if (hasInvalidReceipts) {
      outcome = 'QUARANTINE';
      reasons.push('Invalid receipt(s) detected alongside supporting evidence; human review required.');
    }
  }

  if (outcome === 'ALLOW') {
    reasons.push(`Configured Boolean policy is satisfied with resilience margin R=${contingency.resilienceMargin ?? 'N/A'} (threshold R≥${policy.requiredResilienceMargin}).`);
  }

  const decNode = graph.nodes.find((n) => n.type === 'DECISION');
  if (decNode) {
    decNode.verificationState = outcome === 'ALLOW' ? 'VERIFIED' : outcome === 'BLOCK' ? 'INVALID' : 'PARTIALLY_VERIFIED';
    decNode.metadata.outcome = outcome;
    decNode.metadata.resilienceMargin = contingency.resilienceMargin;
  }

  return {
    outcome,
    reasons,
    contingency,
    graph,
    boundReceiptDigests: receipts.map((r) => r.contentDigest).sort(),
    requiresHumanConfirmation: true,
    caveat:
      outcome === 'ALLOW'
        ? 'An ALLOW result means the configured evidence policy is satisfied under the modeled fault set. It does not independently authorise an external action or prove absolute factual truth.'
        : outcome === 'QUARANTINE'
          ? 'QUARANTINE indicates incomplete, fragile, or uncertain evidence requiring repair or human review.'
          : 'BLOCK indicates the decision violates mandatory policy conditions, lacks baseline support, or contains policy-blocking contradictions.',
  };
}

export async function revalidateActionBeforeExecution(
  proposal: ActionProposal,
  policy: DecisionPolicy,
  currentReceipts: EvidenceReceipt[],
  options: { now?: Date; invalidatedIds?: Set<string> } = {},
): Promise<{ allowed: boolean; executionStatus: ActionExecutionOutcome; reasons: string[] }> {
  const reasons: string[] = [];
  if (!proposal.userAuthorized) {
    return { allowed: false, executionStatus: 'BLOCKED', reasons: ['Missing explicit user authorization for consequential action.'] };
  }
  const actualArgsDigest = await sha256Digest(proposal.arguments);
  if (actualArgsDigest !== proposal.argumentsDigest) {
    return { allowed: false, executionStatus: 'BLOCKED', reasons: ['Action arguments differ from the reviewed argumentsDigest.'] };
  }
  if (proposal.policyId !== policy.id) {
    return { allowed: false, executionStatus: 'BLOCKED', reasons: [`Policy mismatch: proposal bound to ${proposal.policyId}, current policy is ${policy.id}.`] };
  }
  const currentDigests = [...currentReceipts.map((r) => r.contentDigest)].sort();
  const boundDigests = [...proposal.boundReceiptDigests].sort();
  if (currentDigests.length !== boundDigests.length || currentDigests.some((d, i) => d !== boundDigests[i])) {
    return { allowed: false, executionStatus: 'BLOCKED', reasons: ['Evidence revision changed after approval (TOCTOU guard triggered). Re-evaluation required.'] };
  }
  const reEval = evaluateDecision(policy, currentReceipts, {
    decisionId: proposal.decisionId,
    invalidatedIds: options.invalidatedIds,
    now: options.now,
  });
  if (reEval.outcome !== 'ALLOW') {
    reasons.push(`Re-evaluation returned ${reEval.outcome}: ${reEval.reasons.join(' ')}`);
    return { allowed: false, executionStatus: 'BLOCKED', reasons };
  }
  return {
    allowed: true,
    executionStatus: 'SUCCEEDED',
    reasons: ['Evidence binding, arguments digest, policy ID, and contingency checks re-verified.'],
  };
}
