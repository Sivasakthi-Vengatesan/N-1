import type { DecisionRecord } from '@n1/shared';
import { canonicalizeSourceId } from '@n1/provenance';
import { evaluateDecision } from '@n1/decision-gateway';

export interface RecallImpactRecord {
  decisionId: string;
  decisionTitle: string;
  affectedReceiptIds: string[];
  affectedClaimIds: string[];
  previousOutcome: DecisionRecord['outcome'];
  newOutcome: DecisionRecord['outcome'];
  previousMargin: number | null;
  newMargin: number | null;
  pendingActionSuspended: boolean;
  requiresHumanReview: boolean;
}

export function invalidateEvidence(
  targetId: string,
  decisions: DecisionRecord[],
  now: Date = new Date(),
): { updatedDecisions: DecisionRecord[]; impacts: RecallImpactRecord[] } {
  const normTarget = canonicalizeSourceId(targetId);
  const impacts: RecallImpactRecord[] = [];

  const updatedDecisions = decisions.map((decision) => {
    const affectedReceipts = decision.receipts.filter(
      (r) =>
        r.receiptId === targetId ||
        r.artifactId === targetId ||
        r.evidenceRoots.some((rt) => canonicalizeSourceId(rt) === normTarget || rt === targetId) ||
        r.failureDomains.includes(targetId),
    );
    if (affectedReceipts.length === 0) return decision;

    const invalidatedRootIds = [...new Set([...decision.invalidatedRootIds, targetId])];
    const reEval = evaluateDecision(decision.policy, decision.receipts, {
      decisionId: decision.id,
      decisionTitle: decision.title,
      invalidatedIds: new Set(invalidatedRootIds),
      now,
    });

    impacts.push({
      decisionId: decision.id,
      decisionTitle: decision.title,
      affectedReceiptIds: affectedReceipts.map((r) => r.receiptId),
      affectedClaimIds: [...new Set(affectedReceipts.map((r) => r.claimId))],
      previousOutcome: decision.outcome,
      newOutcome: reEval.outcome,
      previousMargin: decision.contingency.resilienceMargin,
      newMargin: reEval.contingency.resilienceMargin,
      pendingActionSuspended: reEval.outcome !== 'ALLOW',
      requiresHumanReview: true,
    });

    return {
      ...decision,
      updatedAt: now.toISOString(),
      invalidatedRootIds,
      outcome: reEval.outcome,
      outcomeReasons: reEval.reasons,
      contingency: reEval.contingency,
      graph: reEval.graph,
    };
  });

  return { updatedDecisions, impacts };
}
