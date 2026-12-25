import type {
  ContradictionRecord,
  DecisionOutcome,
  EvidenceAncestryState,
  EvidenceReceipt,
  ProvenanceEdge,
  ProvenanceGraph,
  ProvenanceNode,
  SharedDependency,
} from '@n1/shared';

export function canonicalizeSourceId(raw: string): string {
  return raw.trim().toLowerCase().replace(/\/+$/, '');
}

export interface BuildGraphOptions {
  decisionId?: string;
  decisionTitle?: string;
  decisionOutcome?: DecisionOutcome;
  resilienceMargin?: number | null;
  invalidatedIds?: Set<string>;
  now?: Date;
}

export function buildProvenanceGraph(
  receipts: EvidenceReceipt[],
  options: BuildGraphOptions = {},
): ProvenanceGraph {
  const nodesMap = new Map<string, ProvenanceNode>();
  const edgesMap = new Map<string, ProvenanceEdge>();
  const invalidated = options.invalidatedIds ?? new Set<string>();
  const nowMs = (options.now ?? new Date()).getTime();

  const addNode = (node: ProvenanceNode) => {
    const existing = nodesMap.get(node.id);
    if (!existing) {
      nodesMap.set(node.id, node);
    } else if (existing.verificationState === 'VERIFIED' && node.verificationState !== 'VERIFIED') {
      nodesMap.set(node.id, { ...existing, verificationState: node.verificationState });
    }
  };

  const addEdge = (edge: ProvenanceEdge) => {
    if (!edgesMap.has(edge.id)) {
      edgesMap.set(edge.id, edge);
    }
  };

  const claimSupport = new Map<string, string[]>();
  const claimContra = new Map<string, string[]>();
  const missingAncestryNodeIds: string[] = [];

  for (const r of receipts) {
    const isExpired = Date.parse(r.expiresAt) <= nowMs;
    const receiptInvalid =
      invalidated.has(r.receiptId) ||
      invalidated.has(r.artifactId) ||
      r.evidenceRoots.some((root) => invalidated.has(canonicalizeSourceId(root)) || invalidated.has(root)) ||
      r.failureDomains.some((fd) => invalidated.has(fd)) ||
      isExpired ||
      r.provenanceAncestry === 'INVALID';

    const state: EvidenceAncestryState = receiptInvalid
      ? 'INVALID'
      : r.provenanceAncestry ?? (r.evidenceRoots.length === 0 ? 'UNKNOWN' : 'VERIFIED');

    const agentNodeId = `agent:${r.agentId}`;
    addNode({
      id: agentNodeId,
      type: 'AGENT',
      label: r.agentId,
      verificationState: state === 'INVALID' ? 'INVALID' : 'VERIFIED',
      metadata: {
        publisherId: r.publisherId,
        invocationStatus: isExpired ? 'EXPIRED' : 'COMPLETED',
        observationMethod: r.observationMethod,
      },
    });

    const obsNodeId = `obs:${r.receiptId}`;
    addNode({
      id: obsNodeId,
      type: 'OBSERVATION',
      label: `${r.receiptId}`,
      verificationState: state,
      metadata: {
        receiptId: r.receiptId,
        agentId: r.agentId,
        publisherId: r.publisherId,
        sourceLocator: r.sourceLocator,
        artifactId: r.artifactId,
        observationMethod: r.observationMethod,
        observedAt: r.observedAt,
        issuedAt: r.issuedAt,
        expiresAt: r.expiresAt,
        contentDigest: r.contentDigest,
        publicKeyId: r.publicKeyId,
        signingAlgorithm: r.signingAlgorithm,
        isExpired,
        statement: r.proposition.statement,
        polarity: r.proposition.polarity,
        evidenceRoots: r.evidenceRoots,
        failureDomains: r.failureDomains,
      },
    });

    addEdge({
      id: `e:${obsNodeId}->${agentNodeId}:observed`,
      source: obsNodeId,
      target: agentNodeId,
      type: 'OBSERVED_BY',
      documented: state !== 'SELF_DECLARED' && state !== 'UNKNOWN',
    });

    const claimNodeId = `claim:${r.claimId}`;
    addNode({
      id: claimNodeId,
      type: 'CLAIM',
      label: r.claimId,
      verificationState: state,
      metadata: {
        claimId: r.claimId,
        statement: r.proposition.statement,
        claimScope: r.claimScope,
        polarity: r.proposition.polarity,
      },
    });

    const supports = r.proposition.polarity !== 'CONTRADICTS';
    if (supports) {
      const list = claimSupport.get(r.claimId) ?? [];
      list.push(r.receiptId);
      claimSupport.set(r.claimId, list);
    } else {
      const list = claimContra.get(r.claimId) ?? [];
      list.push(r.receiptId);
      claimContra.set(r.claimId, list);
    }

    addEdge({
      id: `e:${obsNodeId}->${claimNodeId}:${supports ? 'sup' : 'con'}`,
      source: obsNodeId,
      target: claimNodeId,
      type: supports ? 'SUPPORTS' : 'CONTRADICTS',
      documented: state === 'VERIFIED' || state === 'PARTIALLY_VERIFIED',
    });

    if (r.evidenceRoots.length === 0) {
      missingAncestryNodeIds.push(obsNodeId);
    }

    for (const root of r.evidenceRoots) {
      const canon = canonicalizeSourceId(root);
      const srcNodeId = `source:${canon}`;
      const srcInvalid = invalidated.has(canon) || invalidated.has(root);
      addNode({
        id: srcNodeId,
        type: 'EVIDENCE_SOURCE',
        label: root,
        verificationState: srcInvalid ? 'INVALID' : state === 'UNKNOWN' ? 'UNKNOWN' : 'VERIFIED',
        metadata: {
          rootId: root,
          canonicalId: canon,
          sourceLocator: r.sourceLocator,
          publisherId: r.publisherId,
          artifactId: r.artifactId,
        },
      });
      addEdge({
        id: `e:${obsNodeId}->${srcNodeId}:derived`,
        source: obsNodeId,
        target: srcNodeId,
        type: 'DERIVED_FROM',
        documented: state === 'VERIFIED' || state === 'PARTIALLY_VERIFIED',
      });
    }

    for (const parentId of r.parentReceiptIds) {
      const parentObsId = `obs:${parentId}`;
      addEdge({
        id: `e:${obsNodeId}->${parentObsId}:dep`,
        source: obsNodeId,
        target: parentObsId,
        type: 'DEPENDS_ON',
        documented: true,
      });
    }

    for (const fd of r.failureDomains) {
      const fdNodeId = `fd:${fd}`;
      const fdInvalid = invalidated.has(fd);
      addNode({
        id: fdNodeId,
        type: 'FAILURE_DOMAIN',
        label: fd,
        verificationState: fdInvalid ? 'INVALID' : 'PARTIALLY_VERIFIED',
        metadata: { failureDomainId: fd },
      });
      addEdge({
        id: `e:${obsNodeId}->${fdNodeId}:fd`,
        source: obsNodeId,
        target: fdNodeId,
        type: 'SHARES_FAILURE_DOMAIN',
        documented: true,
      });
    }

    if (options.decisionId) {
      const decNodeId = `decision:${options.decisionId}`;
      addNode({
        id: decNodeId,
        type: 'DECISION',
        label: options.decisionTitle ?? options.decisionId,
        verificationState:
          options.decisionOutcome === 'ALLOW'
            ? 'VERIFIED'
            : options.decisionOutcome === 'BLOCK'
              ? 'INVALID'
              : 'PARTIALLY_VERIFIED',
        metadata: {
          decisionId: options.decisionId,
          outcome: options.decisionOutcome ?? 'QUARANTINE',
          resilienceMargin: options.resilienceMargin ?? null,
        },
      });
      addEdge({
        id: `e:${claimNodeId}->${decNodeId}:dep`,
        source: claimNodeId,
        target: decNodeId,
        type: 'DEPENDS_ON',
        documented: true,
      });
    }
  }

  const nodes = Array.from(nodesMap.values());
  const edges = Array.from(edgesMap.values());
  const derivationEdges = edges.filter((e) => e.type === 'DERIVED_FROM' || e.type === 'DEPENDS_ON');
  const cycles = detectCycles(nodes, derivationEdges);

  const knownIds = new Set(receipts.map((r) => r.receiptId));
  const missingParentRefs: Array<{ receiptId: string; missingParentId: string }> = [];
  for (const r of receipts) {
    for (const pid of r.parentReceiptIds) {
      if (!knownIds.has(pid)) {
        missingParentRefs.push({ receiptId: r.receiptId, missingParentId: pid });
      }
    }
  }

  const sharedRoots = detectSharedDependencies(receipts);
  const contradictions: ContradictionRecord[] = [];
  for (const [claimId, sup] of claimSupport.entries()) {
    const con = claimContra.get(claimId);
    if (con && con.length > 0) {
      contradictions.push({
        claimId,
        supportingReceiptIds: sup,
        contradictingReceiptIds: con,
      });
    }
  }

  return {
    nodes,
    edges,
    cycles,
    sharedRoots,
    missingAncestryNodeIds,
    missingParentRefs,
    contradictions,
  };
}

export function detectSharedDependencies(receipts: EvidenceReceipt[]): SharedDependency[] {
  const rootMap = new Map<string, { label: string; obs: Set<string>; claims: Set<string>; agents: Set<string> }>();
  const fdMap = new Map<string, { label: string; obs: Set<string>; claims: Set<string>; agents: Set<string> }>();

  const record = (
    map: Map<string, { label: string; obs: Set<string>; claims: Set<string>; agents: Set<string> }>,
    key: string,
    label: string,
    r: EvidenceReceipt,
  ) => {
    let entry = map.get(key);
    if (!entry) {
      entry = { label, obs: new Set(), claims: new Set(), agents: new Set() };
      map.set(key, entry);
    }
    entry.obs.add(r.receiptId);
    entry.claims.add(r.claimId);
    entry.agents.add(r.agentId);
  };

  for (const r of receipts) {
    for (const root of r.evidenceRoots) {
      record(rootMap, canonicalizeSourceId(root), root, r);
    }
    for (const fd of r.failureDomains) {
      record(fdMap, fd, fd, r);
    }
  }

  const out: SharedDependency[] = [];
  for (const [rootId, entry] of rootMap.entries()) {
    if (entry.agents.size >= 2 || entry.obs.size >= 2) {
      out.push({
        rootId,
        label: entry.label,
        kind: 'EVIDENCE_ROOT',
        affectedObservationIds: [...entry.obs],
        affectedClaimIds: [...entry.claims],
        affectedAgentIds: [...entry.agents],
      });
    }
  }
  for (const [fdId, entry] of fdMap.entries()) {
    if (entry.agents.size >= 2 || entry.obs.size >= 2) {
      out.push({
        rootId: fdId,
        label: entry.label,
        kind: 'FAILURE_DOMAIN',
        affectedObservationIds: [...entry.obs],
        affectedClaimIds: [...entry.claims],
        affectedAgentIds: [...entry.agents],
      });
    }
  }

  return out.sort((a, b) => b.affectedAgentIds.length - a.affectedAgentIds.length || b.affectedObservationIds.length - a.affectedObservationIds.length);
}

export function detectCycles(nodes: ProvenanceNode[], edges: ProvenanceEdge[]): string[][] {
  const adj = new Map<string, string[]>();
  for (const n of nodes) adj.set(n.id, []);
  for (const e of edges) {
    const list = adj.get(e.source) ?? [];
    list.push(e.target);
    adj.set(e.source, list);
  }
  const visited = new Set<string>();
  const stack = new Set<string>();
  const path: string[] = [];
  const cycles: string[][] = [];

  const dfs = (id: string) => {
    visited.add(id);
    stack.add(id);
    path.push(id);
    for (const next of adj.get(id) ?? []) {
      if (!visited.has(next)) {
        dfs(next);
      } else if (stack.has(next)) {
        const idx = path.indexOf(next);
        if (idx >= 0) cycles.push(path.slice(idx));
      }
    }
    path.pop();
    stack.delete(id);
  };

  for (const n of nodes) {
    if (!visited.has(n.id)) dfs(n.id);
  }
  return cycles;
}

export function getAncestors(graph: ProvenanceGraph, nodeId: string): Set<string> {
  const outgoing = new Map<string, string[]>();
  for (const e of graph.edges) {
    const list = outgoing.get(e.source) ?? [];
    list.push(e.target);
    outgoing.set(e.source, list);
  }
  const visited = new Set<string>();
  const queue = [nodeId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const next of outgoing.get(cur) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return visited;
}

export function getDescendants(graph: ProvenanceGraph, nodeId: string): Set<string> {
  const incoming = new Map<string, string[]>();
  for (const e of graph.edges) {
    const list = incoming.get(e.target) ?? [];
    list.push(e.source);
    incoming.set(e.target, list);
  }
  const visited = new Set<string>();
  const queue = [nodeId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const prev of incoming.get(cur) ?? []) {
      if (!visited.has(prev)) {
        visited.add(prev);
        queue.push(prev);
      }
    }
  }
  return visited;
}
