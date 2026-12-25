import type {
  CandidateAgent,
  CandidateSelectionStatus,
  ContingencyResult,
  EvidenceReceipt,
  RankedCandidate,
} from '@n1/shared';
import { canonicalizeSourceId } from '@n1/provenance';

export interface RankingWeights {
  resilience: number;
  diagnostic: number;
  diversity: number;
  overlapPenalty: number;
  costPenalty: number;
  latencyPenalty: number;
}

export const DEFAULT_RANKING_WEIGHTS: RankingWeights = {
  resilience: 0.4,
  diagnostic: 0.25,
  diversity: 0.15,
  overlapPenalty: 0.2,
  costPenalty: 0.08,
  latencyPenalty: 0.05,
};

export function rankEvidenceCandidates(
  candidates: CandidateAgent[],
  existingReceipts: EvidenceReceipt[],
  contingency: ContingencyResult,
  weights: RankingWeights = DEFAULT_RANKING_WEIGHTS,
): RankedCandidate[] {
  const existingRoots = new Set(
    existingReceipts.flatMap((r) => r.evidenceRoots.map(canonicalizeSourceId)),
  );
  const existingDomains = new Set(existingReceipts.flatMap((r) => r.failureDomains));
  const existingMethods = new Set(existingReceipts.map((r) => r.observationMethod));
  const criticalSet = new Set(contingency.criticalDependencies.map(canonicalizeSourceId));

  return candidates
    .map((candidate) => {
      const candRoots = candidate.declaredRoots.map(canonicalizeSourceId);
      const rootOverlaps = candRoots.filter((r) => existingRoots.has(r)).length;
      const fdOverlaps = candidate.declaredFailureDomains.filter((d) =>
        existingDomains.has(d),
      ).length;

      const rootOverlapRatio =
        candRoots.length === 0 ? 0.5 : rootOverlaps / candRoots.length;
      const fdOverlapRatio =
        candidate.declaredFailureDomains.length === 0
          ? 0.25
          : fdOverlaps / candidate.declaredFailureDomains.length;
      const knownEvidenceOverlap = Number(
        Math.min(1, 0.7 * rootOverlapRatio + 0.3 * fdOverlapRatio).toFixed(2),
      );

      const hasNewRoot = candRoots.some((r) => !existingRoots.has(r));
      const avoidsCritical =
        candidate.declaredRoots.length > 0 &&
        !candRoots.some((r) => criticalSet.has(r)) &&
        !candidate.declaredFailureDomains.some((d) =>
          criticalSet.has(canonicalizeSourceId(d)),
        );

      const predictedResilienceImprovement =
        candidate.provenanceAncestry === 'INVALID' || candidate.provenanceAncestry === 'UNKNOWN'
          ? 0
          : hasNewRoot && avoidsCritical && knownEvidenceOverlap < 0.5
            ? 1
            : 0;

      const methodNovelty = existingMethods.has(candidate.observationMethod) ? 0.2 : 1;
      const diagnosticValue = Number(
        Math.min(
          1,
          (candidate.canContradict ? 0.55 : 0.2) +
            0.3 * methodNovelty +
            (hasNewRoot ? 0.15 : 0),
        ).toFixed(2),
      );

      const normCost = Math.min(1, candidate.estimatedCostUsd / 0.25);
      const normLatency = Math.min(1, candidate.estimatedLatencyMs / 10000);

      const rawScore =
        weights.resilience * predictedResilienceImprovement +
        weights.diagnostic * diagnosticValue +
        weights.diversity * (1 - knownEvidenceOverlap) -
        weights.overlapPenalty * knownEvidenceOverlap -
        weights.costPenalty * normCost -
        weights.latencyPenalty * normLatency;

      const compositeScore = Number(Math.max(0, Math.min(1, rawScore)).toFixed(3));

      let status: CandidateSelectionStatus;
      if (candidate.provenanceAncestry === 'INVALID') {
        status = 'REJECTED_BY_POLICY';
      } else if (
        candidate.provenanceAncestry === 'UNKNOWN' ||
        candidate.declaredRoots.length === 0
      ) {
        status = 'UNKNOWN_ANCESTRY';
      } else if (knownEvidenceOverlap >= 0.7) {
        status = 'REDUNDANT_EVIDENCE';
      } else if (predictedResilienceImprovement >= 1) {
        status = 'RECOMMENDED';
      } else {
        status = 'CANDIDATE';
      }

      return {
        ...candidate,
        knownEvidenceOverlap,
        predictedResilienceImprovement,
        diagnosticValue,
        compositeScore,
        status,
        scoreBreakdown: {
          resilienceWeight: Number((weights.resilience * predictedResilienceImprovement).toFixed(3)),
          diagnosticWeight: Number((weights.diagnostic * diagnosticValue).toFixed(3)),
          diversityWeight: Number((weights.diversity * (1 - knownEvidenceOverlap)).toFixed(3)),
          overlapPenalty: Number((weights.overlapPenalty * knownEvidenceOverlap).toFixed(3)),
          costPenalty: Number((weights.costPenalty * normCost).toFixed(3)),
          latencyPenalty: Number((weights.latencyPenalty * normLatency).toFixed(3)),
        },
      };
    })
    .sort((a, b) => b.compositeScore - a.compositeScore);
}
