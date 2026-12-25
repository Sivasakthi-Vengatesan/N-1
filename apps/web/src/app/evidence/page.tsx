'use client';

import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { EvidenceGraph } from '@/components/EvidenceGraph';
import { useN1Store } from '@/lib/store';

export default function EvidenceGraphPage() {
  const { activeDecision, runControlledFixtureAnalysis, isRunning } = useN1Store();

  return (
    <AppShell
      title="Evidence Graph"
      subtitle="Interactive provenance DAG and node inspection"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[26px] font-semibold tracking-tight text-[#f2ede6]">Evidence Graph</h2>
            <p className="mt-0.5 text-[13px] text-[#f2ede6]/62">
              {activeDecision
                ? `${activeDecision.title} · ${activeDecision.graph.nodes.length} nodes · ${activeDecision.graph.edges.length} edges`
                : 'Inspect evidence roots, failure domains, observations, agents, claims, and decisions.'}
            </p>
          </div>
          {!activeDecision && (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isRunning}
                onClick={() => runControlledFixtureAnalysis()}
                className="h-9 rounded-md bg-[#ff8a3d] px-4 text-[12.5px] font-medium text-[#101010] hover:bg-[#ff9f5e] disabled:opacity-50"
              >
                {isRunning ? 'Loading…' : 'Load Release-Review Fixture'}
              </button>
              <Link
                href="/workspace"
                className="inline-flex h-9 items-center rounded-md border border-[#f2ede6]/16 bg-[#161514] px-4 text-[12.5px] font-medium text-[#f2ede6] hover:bg-[#1f1d1a]"
              >
                Go to Workspace
              </Link>
            </div>
          )}
        </div>

        <EvidenceGraph
          graph={
            activeDecision?.graph ?? {
              nodes: [],
              edges: [],
              cycles: [],
              sharedRoots: [],
              missingAncestryNodeIds: [],
              missingParentRefs: [],
              contradictions: [],
            }
          }
          heightClass="h-[580px]"
          showToolbar
          showLegend
          showInspector
        />
      </div>
    </AppShell>
  );
}
