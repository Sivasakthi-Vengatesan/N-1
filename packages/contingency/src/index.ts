import type {
  ContingencyResult,
  DecisionPolicy,
  DiversityBreakdown,
  EvidenceReceipt,
  FailureKind,
  FailureScenario,
  MinimalCutSet,
  PolicyNode,
} from '@n1/shared';
import { canonicalizeSourceId } from '@n1/provenance';

export interface PolicyEvaluationContext {
  receipts: EvidenceReceipt[];
  failedIds: Set<string>;
  allowUnknownProvenance?: boolean;
  now?: Date;
}

export interface PolicyEvaluationResult {
  supported: boolean;
  activeReceipts: EvidenceReceipt[];
  failedReceipts: EvidenceReceipt[];
  unsupportedBranches: string[];
}

export function getQualifiedActiveReceipts(
  receipts: EvidenceReceipt[],
  failedIds: Set<string>,
  options: { allowUnknownProvenance?: boolean; now?: Date; maxEvidenceAgeHours?: number } = {},
): { active: EvidenceReceipt[]; inactive: EvidenceReceipt[] } {
  const nowMs = (options.now ?? new Date()).getTime();
  const maxAgeMs = options.maxEvidenceAgeHours ? options.maxEvidenceAgeHours * 3600_000 : null;
  const allowUnknown = options.allowUnknownProvenance ?? false;

  const normalizedFailed = new Set<string>();
  for (const id of failedIds) {
    normalizedFailed.add(id);
    normalizedFailed.add(canonicalizeSourceId(id));
  }

  const byId = new Map<string, EvidenceReceipt>();
  for (const r of receipts) byId.set(r.receiptId, r);

  const memo = new Map<string, boolean>();
  const visiting = new Set<string>();

  const isActive = (r: EvidenceReceipt): boolean => {
    if (memo.has(r.receiptId)) return memo.get(r.receiptId)!;
    if (visiting.has(r.receiptId)) return false; // cycle guard
    visiting.add(r.receiptId);

    const expired = Date.parse(r.expiresAt) <= nowMs;
    const tooOld = maxAgeMs !== null && nowMs - Date.parse(r.observedAt) > maxAgeMs;
    const invalidState = r.provenanceAncestry === 'INVALID';
    const unknownBlocked =
      !allowUnknown && (r.provenanceAncestry === 'UNKNOWN' || r.evidenceRoots.length === 0);
    const selfFailed =
      normalizedFailed.has(r.receiptId) ||
      normalizedFailed.has(canonicalizeSourceId(r.receiptId)) ||
      normalizedFailed.has(r.artifactId) ||
      normalizedFailed.has(canonicalizeSourceId(r.artifactId));
    const rootFailed = r.evidenceRoots.some(
      (root) => normalizedFailed.has(root) || normalizedFailed.has(canonicalizeSourceId(root)),
    );
    const domainFailed = r.failureDomains.some(
      (fd) => normalizedFailed.has(fd) || normalizedFailed.has(canonicalizeSourceId(fd)),
    );

    let parentFailed = false;
    for (const parentId of r.parentReceiptIds) {
      const parent = byId.get(parentId);
      if (parent && !isActive(parent)) {
        parentFailed = true;
        break;
      }
      if (!parent && normalizedFailed.has(parentId)) {
        parentFailed = true;
        break;
      }
    }

    const ok =
      !expired &&
      !tooOld &&
      !invalidState &&
      !unknownBlocked &&
      !selfFailed &&
      !rootFailed &&
      !domainFailed &&
      !parentFailed;

    visiting.delete(r.receiptId);
    memo.set(r.receiptId, ok);
    return ok;
  };

  const active: EvidenceReceipt[] = [];
  const inactive: EvidenceReceipt[] = [];
  for (const r of receipts) {
    if (isActive(r)) active.push(r);
    else inactive.push(r);
  }
  return { active, inactive };
}

function evaluateNode(
  node: PolicyNode,
  activeSupporting: EvidenceReceipt[],
  failedSet: Set<string>,
  unsupportedBranches: string[],
): boolean {
  switch (node.kind) {
    case 'LEAF': {
      const normRef = canonicalizeSourceId(node.refId);
      if (node.refType === 'ROOT') {
        const hit =
          !failedSet.has(node.refId) &&
          !failedSet.has(normRef) &&
          activeSupporting.some((r) =>
            r.evidenceRoots.some((root) => canonicalizeSourceId(root) === normRef),
          );
        if (!hit) unsupportedBranches.push(node.label ?? `root:${node.refId}`);
        return hit;
      }
      if (node.refType === 'CLAIM') {
        const hit = activeSupporting.some((r) => r.claimId === node.refId);
        if (!hit) unsupportedBranches.push(node.label ?? `claim:${node.refId}`);
        return hit;
      }
      const hit = activeSupporting.some((r) => r.receiptId === node.refId);
      if (!hit) unsupportedBranches.push(node.label ?? `obs:${node.refId}`);
      return hit;
    }
    case 'AND': {
      if (node.children.length === 0) return false;
      let allTrue = true;
      for (const child of node.children) {
        if (!evaluateNode(child, activeSupporting, failedSet, unsupportedBranches)) {
          allTrue = false;
        }
      }
      if (!allTrue && node.label) unsupportedBranches.push(node.label);
      return allTrue;
    }
    case 'OR': {
      if (node.children.length === 0) return false;
      const localUnsup: string[] = [];
      let anyTrue = false;
      for (const child of node.children) {
        if (evaluateNode(child, activeSupporting, failedSet, localUnsup)) {
          anyTrue = true;
        }
      }
      if (!anyTrue) {
        unsupportedBranches.push(node.label ?? localUnsup.join(' OR '));
      }
      return anyTrue;
    }
    case 'K_OF_N': {
      if (node.children.length === 0 || node.k <= 0) return false;
      let count = 0;
      const localUnsup: string[] = [];
      for (const child of node.children) {
        if (evaluateNode(child, activeSupporting, failedSet, localUnsup)) {
          count++;
        }
      }
      const ok = count >= node.k;
      if (!ok) {
        unsupportedBranches.push(
          node.label ?? `${count}/${node.children.length} satisfied (requires ${node.k})`,
        );
      }
      return ok;
    }
  }
}

export function evaluateDecisionPolicy(
  policy: DecisionPolicy,
  receipts: EvidenceReceipt[],
  failedIds: Set<string> = new Set(),
  now: Date = new Date(),
): PolicyEvaluationResult {
  const { active, inactive } = getQualifiedActiveReceipts(receipts, failedIds, {
    allowUnknownProvenance: policy.allowUnknownProvenance,
    maxEvidenceAgeHours: policy.maxEvidenceAgeHours,
    now,
  });

  const activeSupporting = active.filter((r) => r.proposition.polarity === 'SUPPORTS');
  const normFailed = new Set<string>();
  for (const id of failedIds) {
    normFailed.add(id);
    normFailed.add(canonicalizeSourceId(id));
  }

  const unsupportedBranches: string[] = [];
  let supported = evaluateNode(policy.expression, activeSupporting, normFailed, unsupportedBranches);

  if (policy.mandatorySourceIds && policy.mandatorySourceIds.length > 0) {
    for (const src of policy.mandatorySourceIds) {
      const norm = canonicalizeSourceId(src);
      const ok =
        !normFailed.has(norm) &&
        activeSupporting.some((r) => r.evidenceRoots.some((rt) => canonicalizeSourceId(rt) === norm));
      if (!ok) {
        supported = false;
        unsupportedBranches.push(`mandatory:${src}`);
      }
    }
  }

  return {
    supported,
    activeReceipts: active,
    failedReceipts: inactive,
    unsupportedBranches: [...new Set(unsupportedBranches)],
  };
}

export function calculateEvidenceDiversity(receipts: EvidenceReceipt[]): DiversityBreakdown {
  const supporting = receipts.filter((r) => r.proposition.polarity === 'SUPPORTS');
  const n = supporting.length;
  if (n === 0) {
    return {
      score: 0,
      sourceOverlapPenalty: 1,
      publisherDiversity: 0,
      methodDiversity: 0,
      infrastructureDiversity: 0,
      provenanceCompleteness: 0,
      caveat:
        'Heuristic indicator only. Does NOT represent statistical independence or probability of factual correctness.',
    };
  }

  const uniqueRoots = new Set(supporting.flatMap((r) => r.evidenceRoots.map(canonicalizeSourceId)));
  const totalRootRefs = supporting.reduce((acc, r) => acc + Math.max(1, r.evidenceRoots.length), 0);
  const rootRatio = Math.min(1, uniqueRoots.size / Math.max(1, totalRootRefs));
  const sourceOverlapPenalty = Math.max(0, 1 - rootRatio);

  const uniquePublishers = new Set(supporting.map((r) => r.publisherId));
  const publisherDiversity = Math.min(1, uniquePublishers.size / n);

  const uniqueMethods = new Set(supporting.map((r) => r.observationMethod));
  const methodDiversity = Math.min(1, uniqueMethods.size / Math.min(n, 4));

  const uniqueFds = new Set(supporting.flatMap((r) => r.failureDomains));
  const totalFdRefs = supporting.reduce((acc, r) => acc + r.failureDomains.length, 0);
  const infrastructureDiversity =
    totalFdRefs === 0 ? 0.5 : Math.min(1, uniqueFds.size / totalFdRefs);

  const withRoots = supporting.filter((r) => r.evidenceRoots.length > 0).length;
  const provenanceCompleteness = withRoots / n;

  const score = Math.max(
    0,
    Math.min(
      1,
      0.3 * rootRatio +
      0.2 * publisherDiversity +
      0.2 * methodDiversity +
      0.15 * infrastructureDiversity +
      0.15 * provenanceCompleteness,
    ),
  );

  return {
    score: Number(score.toFixed(3)),
    sourceOverlapPenalty: Number(sourceOverlapPenalty.toFixed(3)),
    publisherDiversity: Number(publisherDiversity.toFixed(3)),
    methodDiversity: Number(methodDiversity.toFixed(3)),
    infrastructureDiversity: Number(infrastructureDiversity.toFixed(3)),
    provenanceCompleteness: Number(provenanceCompleteness.toFixed(3)),
    caveat:
      'Heuristic diversity indicator only. Never treated as statistical independence, factual probability, or a substitute for deterministic contingency margin.',
  };
}

export interface AnalyzeCutSetsOptions {
  maxCutSize?: number;
  maxCombinations?: number;
  includeFailureDomains?: boolean;
  now?: Date;
}

function isSuperset(candidate: string[], cut: string[]): boolean {
  if (candidate.length < cut.length) return false;
  const set = new Set(candidate);
  return cut.every((item) => set.has(item));
}

export function analyzeMinimalCutSets(
  policy: DecisionPolicy,
  receipts: EvidenceReceipt[],
  options: AnalyzeCutSetsOptions = {},
): {
  minimalCutSets: MinimalCutSet[];
  evaluatedCombinations: number;
  complete: boolean;
} {
  const maxCutSize = options.maxCutSize ?? 4;
  const maxCombinations = options.maxCombinations ?? 2048;
  const now = options.now ?? new Date();

  const rootIds = [...new Set(receipts.flatMap((r) => r.evidenceRoots))];
  const domainIds = options.includeFailureDomains
    ? [...new Set(receipts.flatMap((r) => r.failureDomains))]
    : [];

  const universe: Array<{ id: string; kind: 'EVIDENCE_ROOT' | 'FAILURE_DOMAIN' }> = [
    ...rootIds.map((id) => ({ id, kind: 'EVIDENCE_ROOT' as const })),
    ...domainIds.map((id) => ({ id, kind: 'FAILURE_DOMAIN' as const })),
  ];

  const foundCutSets: MinimalCutSet[] = [];
  const rawCutIds: string[][] = [];
  let evaluated = 0;
  let complete = true;

  const searchCombinations = (targetSize: number, startIdx: number, current: typeof universe) => {
    if (!complete) return;
    if (current.length === targetSize) {
      const ids = current.map((c) => c.id);
      if (rawCutIds.some((cut) => isSuperset(ids, cut))) {
        return;
      }
      evaluated++;
      if (evaluated > maxCombinations) {
        complete = false;
        return;
      }
      const res = evaluateDecisionPolicy(policy, receipts, new Set(ids), now);
      if (!res.supported) {
        rawCutIds.push(ids);
        const kinds = new Set(current.map((c) => c.kind));
        const memberKind =
          kinds.size > 1 ? 'MIXED' : current[0]?.kind ?? 'EVIDENCE_ROOT';
        foundCutSets.push({
          id: `mcs-${foundCutSets.length + 1}`,
          members: ids,
          memberKind,
          size: ids.length,
          unsupportedPolicyBranches: res.unsupportedBranches,
        });
      }
      return;
    }

    for (let i = startIdx; i < universe.length; i++) {
      if (universe.length - i < targetSize - current.length) break;
      current.push(universe[i]!);
      searchCombinations(targetSize, i + 1, current);
      current.pop();
      if (!complete) return;
    }
  };

  const upperBound = Math.min(maxCutSize, universe.length);
  for (let size = 1; size <= upperBound; size++) {
    searchCombinations(size, 0, []);
    if (!complete) break;
  }

  return {
    minimalCutSets: foundCutSets,
    evaluatedCombinations: evaluated,
    complete,
  };
}

export function calculateResilienceMargin(
  baselineSupported: boolean,
  minimalCutSets: MinimalCutSet[],
  complete: boolean,
): number | null {
  if (!baselineSupported) return null;
  if (minimalCutSets.length === 0) {
    return complete ? null : null;
  }
  return Math.min(...minimalCutSets.map((c) => c.size));
}

export interface SimulateContingencyOptions {
  explicitFailureIds?: string[];
  explicitFailureKind?: FailureKind;
  maxCutSize?: number;
  maxCombinations?: number;
  now?: Date;
}

export function simulateContingency(
  policy: DecisionPolicy,
  receipts: EvidenceReceipt[],
  options: SimulateContingencyOptions = {},
): ContingencyResult {
  const now = options.now ?? new Date();
  const maxCutSize = options.maxCutSize ?? 4;
  const maxCombinations = options.maxCombinations ?? 2048;
  const diversity = calculateEvidenceDiversity(receipts);

  const baselineFailedIds = new Set(options.explicitFailureIds ?? []);
  const baseline = evaluateDecisionPolicy(policy, receipts, baselineFailedIds, now);

  const limitations: string[] = [
    'Contingency analysis covers only declared evidence roots and documented failure domains.',
    'Unrecorded upstream APIs, hidden corporate ownership, or proprietary model training data overlap are outside the modeled fault set.',
  ];

  if (receipts.some((r) => r.evidenceRoots.length === 0)) {
    limitations.push('One or more receipts lack declared evidenceRoots; unknown ancestry may mask shared dependencies.');
  }

  if (!policy || !policy.expression) {
    return {
      baselineSupported: false,
      status: 'INVALID_POLICY',
      resilienceMargin: null,
      failureDomainMargin: null,
      testedScenarios: [],
      survivingScenarios: [],
      failedScenarios: [],
      minimalCutSets: [],
      criticalDependencies: [],
      analysisCompleteness: 'INVALID_INPUT',
      evaluatedCombinations: 0,
      maxCombinationsBudget: maxCombinations,
      repairTargets: [],
      diversity,
      limitations: [...limitations, 'Invalid decision policy input.'],
      isDeterministic: true,
    };
  }

  const allRoots = [...new Set(receipts.flatMap((r) => r.evidenceRoots))];
  const allDomains = [...new Set(receipts.flatMap((r) => r.failureDomains))];
  const testedScenarios: FailureScenario[] = [];

  // Test each single evidence root removal
  for (const root of allRoots) {
    const failedSet = new Set([...baselineFailedIds, root]);
    const evalRes = evaluateDecisionPolicy(policy, receipts, failedSet, now);
    const affectedObs = receipts.filter((r) =>
      r.evidenceRoots.some((rt) => canonicalizeSourceId(rt) === canonicalizeSourceId(root)),
    );
    testedScenarios.push({
      id: `scn-root-${canonicalizeSourceId(root)}`,
      label: `Remove root: ${root}`,
      kind: options.explicitFailureKind ?? 'ROOT_REMOVAL',
      targetIds: [root],
      affectedEvidenceIds: affectedObs.map((r) => r.receiptId),
      affectedClaimIds: [...new Set(affectedObs.map((r) => r.claimId))],
      resultingSupport: evalRes.supported,
      analysisStatus: evalRes.supported ? 'DETERMINISTIC_SURVIVED' : 'DETERMINISTIC_FAILED',
    });
  }

  // Test each single common failure domain outage
  for (const fd of allDomains) {
    const failedSet = new Set([...baselineFailedIds, fd]);
    const evalRes = evaluateDecisionPolicy(policy, receipts, failedSet, now);
    const affectedObs = receipts.filter((r) => r.failureDomains.includes(fd));
    testedScenarios.push({
      id: `scn-fd-${fd}`,
      label: `Failure domain outage: ${fd}`,
      kind: 'FAILURE_DOMAIN_OUTAGE',
      targetIds: [fd],
      affectedEvidenceIds: affectedObs.map((r) => r.receiptId),
      affectedClaimIds: [...new Set(affectedObs.map((r) => r.claimId))],
      resultingSupport: evalRes.supported,
      analysisStatus: evalRes.supported ? 'DETERMINISTIC_SURVIVED' : 'DETERMINISTIC_FAILED',
    });
  }

  // Test explicit multi-failure scenario if requested
  if (options.explicitFailureIds && options.explicitFailureIds.length > 0) {
    const affectedObs = receipts.filter(
      (r) =>
        r.evidenceRoots.some((rt) => options.explicitFailureIds!.includes(rt)) ||
        r.failureDomains.some((fd) => options.explicitFailureIds!.includes(fd)) ||
        options.explicitFailureIds!.includes(r.receiptId),
    );
    testedScenarios.unshift({
      id: `scn-sim-custom`,
      label: `Simulated failure set: {${options.explicitFailureIds.join(', ')}}`,
      kind: options.explicitFailureKind ?? 'ROOT_REMOVAL',
      targetIds: [...options.explicitFailureIds],
      affectedEvidenceIds: affectedObs.map((r) => r.receiptId),
      affectedClaimIds: [...new Set(affectedObs.map((r) => r.claimId))],
      resultingSupport: baseline.supported,
      analysisStatus: baseline.supported ? 'DETERMINISTIC_SURVIVED' : 'DETERMINISTIC_FAILED',
    });
  }

  const rootCutAnalysis = baseline.supported
    ? analyzeMinimalCutSets(policy, baseline.activeReceipts, {
      maxCutSize,
      maxCombinations,
      includeFailureDomains: false,
      now,
    })
    : { minimalCutSets: [], evaluatedCombinations: 0, complete: true };

  const domainCutAnalysis = baseline.supported && allDomains.length > 0
    ? analyzeMinimalCutSets(policy, baseline.activeReceipts, {
      maxCutSize: 2,
      maxCombinations: Math.floor(maxCombinations / 2),
      includeFailureDomains: true,
      now,
    })
    : { minimalCutSets: [], evaluatedCombinations: 0, complete: true };

  const survivingScenarios = testedScenarios.filter((s) => s.resultingSupport);
  const failedScenarios = testedScenarios.filter((s) => !s.resultingSupport);

  const singleFailureCutSets = rootCutAnalysis.minimalCutSets.filter((c) => c.size === 1);
  const criticalDependencies = [
    ...new Set([
      ...singleFailureCutSets.flatMap((c) => c.members),
      ...failedScenarios.filter((s) => s.targetIds.length === 1).flatMap((s) => s.targetIds),
    ]),
  ];

  const resilienceMargin = calculateResilienceMargin(
    baseline.supported,
    rootCutAnalysis.minimalCutSets,
    rootCutAnalysis.complete,
  );

  const failureDomainMargin =
    baseline.supported && domainCutAnalysis.minimalCutSets.length > 0
      ? Math.min(...domainCutAnalysis.minimalCutSets.map((c) => c.size))
      : null;

  const repairTargets =
    criticalDependencies.length > 0
      ? criticalDependencies
      : baseline.unsupportedBranches.length > 0
        ? baseline.unsupportedBranches
        : rootCutAnalysis.minimalCutSets[0]?.members ?? [];

  const completeness = rootCutAnalysis.complete ? 'COMPLETE' : 'BOUNDED_INCOMPLETE';
  if (!rootCutAnalysis.complete) {
    limitations.push(
      `Cut-set search reached the computational budget (${maxCombinations} combinations). Result is BOUNDED_INCOMPLETE.`,
    );
  }

  // Merge unique domain cut sets into minimalCutSets if they differ
  const mergedCuts = [...rootCutAnalysis.minimalCutSets];
  for (const dCut of domainCutAnalysis.minimalCutSets) {
    if (dCut.memberKind !== 'EVIDENCE_ROOT') {
      const key = [...dCut.members].sort().join('|');
      if (!mergedCuts.some((m) => [...m.members].sort().join('|') === key)) {
        mergedCuts.push({ ...dCut, id: `mcs-${mergedCuts.length + 1}` });
      }
    }
  }

  const status = !baseline.supported
    ? 'UNSUPPORTED'
    : !rootCutAnalysis.complete
      ? 'BUDGET_EXCEEDED'
      : resilienceMargin === null
        ? 'INDETERMINATE'
        : resilienceMargin >= policy.requiredResilienceMargin
          ? 'SUPPORTED_RESILIENT'
          : 'SUPPORTED_FRAGILE';

  return {
    baselineSupported: baseline.supported,
    status,
    resilienceMargin,
    failureDomainMargin,
    testedScenarios,
    survivingScenarios,
    failedScenarios,
    minimalCutSets: mergedCuts,
    criticalDependencies,
    analysisCompleteness: completeness,
    evaluatedCombinations: rootCutAnalysis.evaluatedCombinations,
    maxCombinationsBudget: maxCombinations,
    repairTargets,
    diversity,
    limitations,
    isDeterministic: true,
  };
}
