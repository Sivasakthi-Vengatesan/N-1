'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import {
  Download,
  Maximize2,
  Minimize2,
  Search,
  Table2,
  GitBranch,
  RotateCcw,
} from 'lucide-react';
import {
  getAncestors,
  getDescendants,
  type EvidenceAncestryState,
  type GraphNodeType,
  type ProvenanceGraph,
  type ProvenanceNode,
} from '@n1/sdk';
import { n1NodeTypes, type N1NodeData } from './GraphNodes';
import { GraphLegend } from './GraphLegend';
import { NodeInspector } from './NodeInspector';
import { downloadTextFile } from '@/lib/format';
import { VerificationBadge } from './StatusBadge';

const LAYER_ORDER: Record<GraphNodeType, number> = {
  EVIDENCE_SOURCE: 0,
  FAILURE_DOMAIN: 0,
  TRANSFORMATION: 1,
  OBSERVATION: 1,
  AGENT: 2,
  CLAIM: 2,
  DECISION: 3,
};

function computeLayeredLayout(nodes: ProvenanceNode[]): Map<string, { x: number; y: number }> {
  const columns = new Map<number, ProvenanceNode[]>();
  for (const n of nodes) {
    const col = LAYER_ORDER[n.type] ?? 1;
    const list = columns.get(col) ?? [];
    list.push(n);
    columns.set(col, list);
  }
  const positions = new Map<string, { x: number; y: number }>();
  const colGap = 285;
  const rowGap = 112;

  for (const [colIdx, list] of columns.entries()) {
    // Keep sources above failure domains inside column 0
    list.sort((a, b) => a.type.localeCompare(b.type) || a.label.localeCompare(b.label));
    const totalH = (list.length - 1) * rowGap;
    list.forEach((n, i) => {
      positions.set(n.id, {
        x: colIdx * colGap + 30,
        y: i * rowGap - totalH / 2 + 220,
      });
    });
  }
  return positions;
}

export function EvidenceGraph({
  graph,
  failedIds = [],
  highlightedIds = [],
  heightClass = 'h-[480px]',
  showToolbar = true,
  showLegend = true,
  showInspector = true,
}: {
  graph: ProvenanceGraph;
  failedIds?: string[];
  highlightedIds?: string[];
  heightClass?: string;
  showToolbar?: boolean;
  showLegend?: boolean;
  showInspector?: boolean;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [stateFilter, setStateFilter] = useState<'ALL' | EvidenceAncestryState>('ALL');
  const [traversalIds, setTraversalIds] = useState<Set<string> | null>(null);
  const [fullScreen, setFullScreen] = useState(false);
  const [viewMode, setViewMode] = useState<'graph' | 'table'>('graph');
  const [layoutTick, setLayoutTick] = useState(0);

  const failedSet = useMemo(() => new Set(failedIds), [failedIds]);
  const highlightSet = useMemo(() => new Set(highlightedIds), [highlightedIds]);

  const affectedByFailure = useMemo(() => {
    if (failedSet.size === 0) return new Set<string>();
    const out = new Set<string>();
    for (const n of graph.nodes) {
      const rootId = typeof n.metadata.rootId === 'string' ? n.metadata.rootId : '';
      const fdId = typeof n.metadata.failureDomainId === 'string' ? n.metadata.failureDomainId : '';
      if (
        failedSet.has(n.id) ||
        failedSet.has(n.label) ||
        (rootId && failedSet.has(rootId)) ||
        (fdId && failedSet.has(fdId))
      ) {
        out.add(n.id);
        // Traverse incoming edges (observations/claims/decisions that depend on this failed root)
        for (const d of getDescendants(graph, n.id)) out.add(d);
      }
    }
    return out;
  }, [failedSet, graph]);

  const filteredNodeIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return new Set(
      graph.nodes
        .filter((n) => {
          if (stateFilter !== 'ALL' && n.verificationState !== stateFilter) return false;
          if (q && !n.label.toLowerCase().includes(q) && !n.id.toLowerCase().includes(q)) {
            return false;
          }
          return true;
        })
        .map((n) => n.id),
    );
  }, [graph.nodes, searchQuery, stateFilter]);

  const positions = useMemo(() => computeLayeredLayout(graph.nodes), [graph.nodes, layoutTick]);

  const rfNodes: Node<N1NodeData>[] = useMemo(() => {
    return graph.nodes.map((n) => {
      const pos = positions.get(n.id) ?? { x: 0, y: 0 };
      const isFailed = affectedByFailure.has(n.id) && (failedSet.has(n.label) || failedSet.has(n.id) || n.type === 'EVIDENCE_SOURCE' || n.type === 'FAILURE_DOMAIN');
      const isDownstreamAffected = affectedByFailure.has(n.id) && !isFailed;
      const inSearch = filteredNodeIds.has(n.id);
      const inTraversal = traversalIds ? traversalIds.has(n.id) : true;
      const isHighlighted = highlightSet.has(n.id) || highlightSet.has(n.label) || (typeof n.metadata.rootId === 'string' && highlightSet.has(n.metadata.rootId));

      return {
        id: n.id,
        type: n.type,
        position: pos,
        data: {
          label: n.label,
          nodeType: n.type,
          verificationState: isDownstreamAffected ? 'INVALID' : n.verificationState,
          meta: n.metadata,
          isFailed: isFailed || (isDownstreamAffected && n.type === 'CLAIM'),
          isHighlighted,
          isSelected: selectedId === n.id,
          isDimmed: !inSearch || !inTraversal || (isDownstreamAffected && n.type === 'OBSERVATION'),
        },
      };
    });
  }, [graph.nodes, positions, affectedByFailure, failedSet, filteredNodeIds, traversalIds, highlightSet, selectedId]);

  const rfEdges: Edge[] = useMemo(() => {
    return graph.edges.map((e) => {
      // Orient visually left-to-right: source/fd -> observation -> agent/claim -> decision
      const sourceNode = graph.nodes.find((n) => n.id === e.source);
      const targetNode = graph.nodes.find((n) => n.id === e.target);
      const sCol = sourceNode ? LAYER_ORDER[sourceNode.type] : 1;
      const tCol = targetNode ? LAYER_ORDER[targetNode.type] : 1;
      const flip = sCol > tCol;
      const from = flip ? e.target : e.source;
      const to = flip ? e.source : e.target;

      const isContra = e.type === 'CONTRADICTS';
      const isFd = e.type === 'SHARES_FAILURE_DOMAIN';
      const isFailedPath = affectedByFailure.has(e.source) && affectedByFailure.has(e.target);
      const isHighlightedEdge = highlightSet.size > 0 && (highlightSet.has(e.source) || highlightSet.has(e.target));

      const stroke = isContra || isFailedPath
        ? '#f87171'
        : isFd
          ? '#ff8a3d'
          : isHighlightedEdge
            ? '#ff8a3d'
            : e.documented
              ? '#ff8a3d'
              : '#9a938b';

      return {
        id: e.id,
        source: from,
        target: to,
        type: 'smoothstep',
        animated: isFailedPath,
        style: {
          stroke,
          strokeWidth: isFailedPath || isContra || isHighlightedEdge ? 2.2 : 1.3,
          strokeDasharray: !e.documented || isFd ? '5 4' : undefined,
          opacity: traversalIds && (!traversalIds.has(e.source) || !traversalIds.has(e.target)) ? 0.18 : 0.9,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
          width: 14,
          height: 14,
        },
      };
    });
  }, [graph.edges, graph.nodes, affectedByFailure, highlightSet, traversalIds]);

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedId) ?? null,
    [graph.nodes, selectedId],
  );

  const handleHighlightAncestors = useCallback(
    (nodeId: string) => {
      const set = getAncestors(graph, nodeId);
      set.add(nodeId);
      setTraversalIds(set);
    },
    [graph],
  );

  const handleHighlightDescendants = useCallback(
    (nodeId: string) => {
      const set = getDescendants(graph, nodeId);
      set.add(nodeId);
      setTraversalIds(set);
    },
    [graph],
  );

  const handleExport = useCallback(() => {
    downloadTextFile('n1-provenance-graph.json', JSON.stringify(graph, null, 2));
  }, [graph]);

  const containerCls = fullScreen
    ? 'fixed inset-0 z-50 flex flex-col bg-[#101010] p-4'
    : 'flex flex-col gap-2.5';

  return (
    <div className={containerCls}>
      {showToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#f2ede6]/42" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search nodes…"
                aria-label="Search evidence graph nodes"
                className="h-8 w-44 rounded-md border border-[#f2ede6]/16 bg-[#161514] pr-2.5 pl-8 text-[12px] text-[#f2ede6] placeholder:text-[#f2ede6]/42 focus:border-[#ff8a3d]"
              />
            </div>
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value as 'ALL' | EvidenceAncestryState)}
              aria-label="Filter by verification state"
              className="h-8 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2 text-[12px] text-[#f2ede6]"
            >
              <option value="ALL">All states</option>
              <option value="VERIFIED">Verified</option>
              <option value="PARTIALLY_VERIFIED">Partially verified</option>
              <option value="SELF_DECLARED">Self-declared</option>
              <option value="UNKNOWN">Unknown</option>
              <option value="INVALID">Invalid</option>
            </select>
            {traversalIds && (
              <button
                type="button"
                onClick={() => setTraversalIds(null)}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#ff8a3d]/40 bg-[#ff8a3d]/12 px-2.5 text-[11px] font-medium text-[#ff8a3d]"
              >
                <RotateCcw className="h-3 w-3" />
                Clear traversal
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode((v) => (v === 'graph' ? 'table' : 'graph'))}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2.5 text-[12px] text-[#f2ede6] hover:bg-[#1f1d1a]"
            >
              {viewMode === 'graph' ? <Table2 className="h-3.5 w-3.5" /> : <GitBranch className="h-3.5 w-3.5" />}
              {viewMode === 'graph' ? 'Table view' : 'Graph view'}
            </button>
            <button
              type="button"
              onClick={() => setLayoutTick((t) => t + 1)}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2.5 text-[12px] text-[#f2ede6] hover:bg-[#1f1d1a]"
            >
              Auto-layout
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2.5 text-[12px] text-[#f2ede6] hover:bg-[#1f1d1a]"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>
            <button
              type="button"
              onClick={() => setFullScreen((v) => !v)}
              aria-label={fullScreen ? 'Exit full screen' : 'Full screen'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#f2ede6]/16 bg-[#161514] text-[#f2ede6] hover:bg-[#1f1d1a]"
            >
              {fullScreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      )}

      {showLegend && <GraphLegend />}

      <div className={`grid gap-3 ${showInspector && selectedNode ? 'lg:grid-cols-[1fr_300px]' : 'grid-cols-1'} ${fullScreen ? 'min-h-0 flex-1' : ''}`}>
        {viewMode === 'table' ? (
          <div className={`overflow-auto rounded-lg border border-[#f2ede6]/16 bg-[#161514] ${fullScreen ? 'h-full' : heightClass}`}>
            <table className="w-full text-left text-[12px]">
              <thead className="sticky top-0 border-b border-[#f2ede6]/16 bg-[#101010] text-[11px] font-medium text-[#f2ede6]/62">
                <tr>
                  <th className="px-3 py-2">Node</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">State</th>
                  <th className="px-3 py-2">Edges</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2ede6]/12">
                {graph.nodes
                  .filter((n) => filteredNodeIds.has(n.id))
                  .map((n) => {
                    const relCount = graph.edges.filter((e) => e.source === n.id || e.target === n.id).length;
                    return (
                      <tr
                        key={n.id}
                        onClick={() => setSelectedId(n.id)}
                        className="cursor-pointer hover:bg-[#101010]"
                      >
                        <td className="px-3 py-2 font-mono text-[11.5px] font-medium text-[#f2ede6]">{n.label}</td>
                        <td className="px-3 py-2 font-mono text-[11px] text-[#f2ede6]/62">{n.type}</td>
                        <td className="px-3 py-2">
                          <VerificationBadge state={n.verificationState} />
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-[#f2ede6]/62">{relCount}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        ) : (
          <div
            className={`overflow-hidden rounded-lg border border-[#f2ede6]/16 bg-[#161514] ${
              fullScreen ? 'h-full' : heightClass
            }`}
          >
            {graph.nodes.length === 0 ? (
              <div className="flex h-full items-center justify-center p-6 text-center text-[13px] text-[#f2ede6]/62">
                No evidence nodes yet. Run a decision analysis to construct the provenance DAG.
              </div>
            ) : (
              <ReactFlow
                key={layoutTick}
                nodes={rfNodes}
                edges={rfEdges}
                nodeTypes={n1NodeTypes}
                fitView
                fitViewOptions={{ padding: 0.2 }}
                minZoom={0.3}
                maxZoom={1.8}
                onNodeClick={(_, node) => setSelectedId(node.id)}
                onPaneClick={() => setSelectedId(null)}
              >
                <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="#2e2a26" />
                <Controls showInteractive={false} />
                <MiniMap
                  pannable
                  zoomable
                  nodeColor={(n) => {
                    const d = n.data as N1NodeData;
                    if (d?.isFailed) return '#f87171';
                    if (d?.nodeType === 'FAILURE_DOMAIN') return '#ff8a3d';
                    if (d?.nodeType === 'DECISION') return '#ff8a3d';
                    return '#9a938b';
                  }}
                />
              </ReactFlow>
            )}
          </div>
        )}

        {showInspector && selectedNode && (
          <div className={fullScreen ? 'h-full overflow-hidden' : heightClass}>
            <NodeInspector
              node={selectedNode}
              graph={graph}
              onClose={() => setSelectedId(null)}
              onHighlightAncestors={handleHighlightAncestors}
              onHighlightDescendants={handleHighlightDescendants}
            />
          </div>
        )}
      </div>
    </div>
  );
}
