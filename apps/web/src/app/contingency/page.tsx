'use client';

import { useMemo, useState } from 'react';
import { simulateContingency, type FailureKind, type MinimalCutSet } from '@n1/sdk';
import { AppShell } from '@/components/AppShell';
import { EvidenceGraph } from '@/components/EvidenceGraph';
import { ContingencyControls } from '@/components/ContingencyControls';
import { ContingencyResults } from '@/components/ContingencyResults';
import { CutSetExplorer } from '@/components/CutSetExplorer';
import { useN1Store } from '@/lib/store';

export default function ContingencyLabPage() {
  const { activeDecision, runControlledFixtureAnalysis, isRunning } = useN1Store();
  const [selectedFailures, setSelectedFailures] = useState<string[]>([]);
  const [appliedFailures, setAppliedFailures] = useState<string[]>([]);
  const [failureKind, setFailureKind] = useState<FailureKind>('ROOT_REMOVAL');
  const [selectedCutSet, setSelectedCutSet] = useState<MinimalCutSet | null>(null);

  const roots = useMemo(
    () =>
      activeDecision
        ? [...new Set(activeDecision.receipts.flatMap((r) => r.evidenceRoots))]
        : [],
    [activeDecision],
  );
  const domains = useMemo(
    () =>
      activeDecision
        ? [...new Set(activeDecision.receipts.flatMap((r) => r.failureDomains))]
        : [],
    [activeDecision],
  );

  const simResult = useMemo(() => {
    if (!activeDecision) return null;
    return simulateContingency(activeDecision.policy, activeDecision.receipts, {
      explicitFailureIds: appliedFailures,
      explicitFailureKind: failureKind,
    });
  }, [activeDecision, appliedFailures, failureKind]);

  const toggleFailure = (id: string) => {
    setSelectedFailures((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleRunTest = () => {
    setSelectedCutSet(null);
    setAppliedFailures([...selectedFailures]);
  };

  const handleReset = () => {
    setSelectedFailures([]);
    setAppliedFailures([]);
    setSelectedCutSet(null);
  };

  const graphFailedIds = selectedCutSet ? selectedCutSet.members : appliedFailures;

  return (
    <AppShell
      title="Contingency Lab"
      subtitle="Non-mutating N−1 failure simulator and minimal cut-set explorer"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[26px] font-semibold tracking-tight text-[#f2ede6]">
              Contingency Lab
            </h2>
            <p className="mt-0.5 text-[13px] text-[#f2ede6]/62">
              Simulate root removals, common failure-domain outages, expirations, or withdrawals using the zero-LLM contingency engine.
            </p>
          </div>
          {!activeDecision && (
            <button
              type="button"
              disabled={isRunning}
              onClick={() => runControlledFixtureAnalysis()}
              className="h-9 rounded-md bg-[#ff8a3d] px-4 text-[12.5px] font-medium text-[#101010] hover:bg-[#ff9f5e] disabled:opacity-50"
            >
              {isRunning ? 'Loading…' : 'Load Release-Review Fixture'}
            </button>
          )}
        </div>

        {/* Metric bar above graph */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              label: 'Baseline support',
              value: simResult
                ? simResult.baselineSupported
                  ? 'Supported'
                  : 'Unsupported'
                : '—',
              tone: simResult
                ? simResult.baselineSupported
                  ? 'text-[#4ade80]'
                  : 'text-[#f87171]'
                : 'text-[#f2ede6]/62',
            },
            {
              label: 'Resilience margin',
              value: simResult
                ? simResult.resilienceMargin !== null
                  ? `R = ${simResult.resilienceMargin}`
                  : 'R = 0 / N/A'
                : '—',
              tone:
                simResult && (simResult.resilienceMargin ?? 0) >= 2
                  ? 'text-[#4ade80]'
                  : 'text-[#ff8a3d]',
            },
            {
              label: 'N−1 test outcome',
              value: simResult
                ? !simResult.baselineSupported
                  ? 'FAIL'
                  : (simResult.resilienceMargin ?? 0) >= 2
                    ? 'PASS'
                    : 'FRAGILE'
                : '—',
              tone:
                simResult && simResult.baselineSupported && (simResult.resilienceMargin ?? 0) >= 2
                  ? 'text-[#4ade80]'
                  : simResult && !simResult.baselineSupported
                    ? 'text-[#f87171]'
                    : 'text-[#ff8a3d]',
            },
            {
              label: 'Evaluated scenarios',
              value: simResult ? simResult.testedScenarios.length : '0',
              tone: 'text-[#f2ede6]',
            },
            {
              label: 'Analysis completeness',
              value: simResult ? simResult.analysisCompleteness : '—',
              tone: 'text-[#f2ede6]',
            },
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-3.5">
              <div className="text-[11px] font-medium text-[#f2ede6]/62">{stat.label}</div>
              <div className={`mt-1 font-mono text-[15px] font-semibold ${stat.tone}`}>
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        {/* Graph left + Controls right */}
        <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
          <div className="min-w-0">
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
              failedIds={graphFailedIds}
              highlightedIds={selectedCutSet?.members ?? []}
              heightClass="h-[460px]"
              showToolbar
              showLegend
              showInspector={false}
            />
          </div>

          <aside className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
            <h3 className="mb-3 border-b border-[#f2ede6]/16 pb-2 text-[14px] font-semibold text-[#f2ede6]">
              Failure controls
            </h3>
            {activeDecision ? (
              <ContingencyControls
                roots={roots}
                domains={domains}
                selectedFailures={selectedFailures}
                failureKind={failureKind}
                onToggleFailure={toggleFailure}
                onChangeKind={setFailureKind}
                onRunTest={handleRunTest}
                onReset={handleReset}
              />
            ) : (
              <p className="text-[12px] text-[#f2ede6]/62">
                Load a decision first to configure simulated failures.
              </p>
            )}
          </aside>
        </div>

        {/* Minimal cut sets */}
        {simResult && (
          <CutSetExplorer
            cutSets={simResult.minimalCutSets}
            selectedCutSetId={selectedCutSet?.id ?? null}
            onSelectCutSet={setSelectedCutSet}
            completeness={simResult.analysisCompleteness}
          />
        )}

        {/* Results table */}
        <div>
          <h3 className="mb-2.5 text-[16px] font-semibold text-[#f2ede6]">
            Evaluated contingency scenarios
          </h3>
          <ContingencyResults scenarios={simResult?.testedScenarios ?? []} />
        </div>
      </div>
    </AppShell>
  );
}
