'use client';

import { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  FileCheck2,
  GitBranch,
  Radar,
  ShieldAlert,
  Sliders,
} from 'lucide-react';
import {
  simulateContingency,
  type FailureKind,
  type MinimalCutSet,
  type RankedCandidate,
} from '@n1/sdk';
import { AppShell } from '@/components/AppShell';
import { DecisionForm } from '@/components/DecisionForm';
import { ExecutionTimeline } from '@/components/ExecutionTimeline';
import { EvidenceGraph } from '@/components/EvidenceGraph';
import { ContingencyControls } from '@/components/ContingencyControls';
import { ContingencyResults } from '@/components/ContingencyResults';
import { CutSetExplorer } from '@/components/CutSetExplorer';
import { AgentCandidateTable } from '@/components/AgentCandidateTable';
import { ConsentDialog } from '@/components/ConsentDialog';
import { EvidenceRepairComparison } from '@/components/EvidenceRepairComparison';
import { DecisionReport } from '@/components/DecisionReport';
import { OutcomeBadge } from '@/components/StatusBadge';
import { ResilienceIndicator } from '@/components/ResilienceIndicator';
import { EvidenceDiversityIndicator } from '@/components/EvidenceDiversityIndicator';
import { useN1Store } from '@/lib/store';
import { createInitialExecutionSteps } from '@/lib/format';

type StageId = 'request' | 'execution' | 'graph' | 'contingency' | 'repair' | 'report';

const STAGES: Array<{ id: StageId; num: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'request', num: '01', label: 'Request & Policy', icon: Sliders },
  { id: 'execution', num: '02', label: 'Agent Execution', icon: Activity },
  { id: 'graph', num: '03', label: 'Evidence Graph', icon: GitBranch },
  { id: 'contingency', num: '04', label: 'Contingency Analysis', icon: ShieldAlert },
  { id: 'repair', num: '05', label: 'Evidence Repair', icon: Radar },
  { id: 'report', num: '06', label: 'Final Report', icon: FileCheck2 },
];

export default function DecisionWorkspacePage() {
  const {
    activeDecision,
    rankedCandidates,
    isRunning,
    runControlledFixtureAnalysis,
    cancelActiveRun,
    acquireCandidateEvidence,
    logAuditEvent,
  } = useN1Store();

  const [stage, setStage] = useState<StageId>('request');
  const [selectedFailures, setSelectedFailures] = useState<string[]>([]);
  const [appliedFailures, setAppliedFailures] = useState<string[]>([]);
  const [failureKind, setFailureKind] = useState<FailureKind>('ROOT_REMOVAL');
  const [selectedCutSet, setSelectedCutSet] = useState<MinimalCutSet | null>(null);
  const [selectedCand, setSelectedCand] = useState<RankedCandidate | null>(null);
  const [consentTarget, setConsentTarget] = useState<RankedCandidate | null>(null);
  const [acquiring, setAcquiring] = useState(false);

  const steps = activeDecision?.executionSteps ?? createInitialExecutionSteps();
  const roots = useMemo(
    () => (activeDecision ? [...new Set(activeDecision.receipts.flatMap((r) => r.evidenceRoots))] : []),
    [activeDecision],
  );
  const domains = useMemo(
    () => (activeDecision ? [...new Set(activeDecision.receipts.flatMap((r) => r.failureDomains))] : []),
    [activeDecision],
  );
  const simResult = useMemo(() => {
    if (!activeDecision) return null;
    return simulateContingency(activeDecision.policy, activeDecision.receipts, {
      explicitFailureIds: appliedFailures,
      explicitFailureKind: failureKind,
    });
  }, [activeDecision, appliedFailures, failureKind]);

  const currentCand = selectedCand
    ? rankedCandidates.find((c) => c.id === selectedCand.id) ?? rankedCandidates[0] ?? null
    : rankedCandidates[0] ?? null;

  const emptyGraph = {
    nodes: [],
    edges: [],
    cycles: [],
    sharedRoots: [],
    missingAncestryNodeIds: [],
    missingParentRefs: [],
    contradictions: [],
  };

  return (
    <AppShell title="Decision Workspace" subtitle="Single decision-verification lifecycle sharing one persistent state">
      <div className="space-y-4">
        <nav aria-label="Decision verification stages" className="flex flex-wrap gap-1.5 rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-1.5">
          {STAGES.map((s) => {
            const Icon = s.icon;
            const active = stage === s.id;
            const repairNotNeeded = s.id === 'repair' && activeDecision?.outcome === 'ALLOW';
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStage(s.id)}
                className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors ${
                  active ? 'bg-[#ff8a3d] text-[#101010] font-semibold' : 'text-[#f2ede6]/75 hover:bg-[#1f1d1a] hover:text-[#f2ede6]'
                }`}
              >
                <span className="font-mono text-[10px] opacity-75">{s.num}</span>
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{s.label}</span>
                {repairNotNeeded && <CheckCircle2 className="h-3 w-3 text-[#4ade80]" aria-label="Optional — policy satisfied" />}
              </button>
            );
          })}
        </nav>

        {stage === 'request' && (
          <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
            <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
              <h2 className="mb-3 border-b border-[#f2ede6]/12 pb-2 text-[15px] font-semibold text-[#f2ede6]">01. Request &amp; policy</h2>
              <DecisionForm
                isRunning={isRunning}
                onRun={(params) => {
                  setStage('execution');
                  void runControlledFixtureAnalysis(params).then(() => setStage('graph'));
                }}
                onCancel={cancelActiveRun}
              />
            </section>
            <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
              <h3 className="mb-3 text-[15px] font-semibold text-[#f2ede6]">Current decision snapshot</h3>
              {activeDecision ? (
                <div className="space-y-3 text-[12.5px]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <OutcomeBadge outcome={activeDecision.outcome} />
                    <ResilienceIndicator margin={activeDecision.contingency.resilienceMargin} threshold={activeDecision.policy.requiredResilienceMargin} />
                  </div>
                  <p className="text-[#f2ede6]/80">{activeDecision.outcomeReasons.join(' ')}</p>
                  <EvidenceDiversityIndicator diversity={activeDecision.contingency.diversity} />
                </div>
              ) : (
                <p className="text-[13px] text-[#f2ede6]/62">Configure your decision request and resilience threshold on the left, then click Run Analysis.</p>
              )}
            </section>
          </div>
        )}

        {stage === 'execution' && (
          <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-[#f2ede6]">02. Agent Execution Sequence</h2>
              {activeDecision && <OutcomeBadge outcome={activeDecision.outcome} />}
            </div>
            <ExecutionTimeline steps={steps} />
          </section>
        )}

        {stage === 'graph' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-[#f2ede6]">03. Provenance &amp; Evidence Graph</h2>
              {activeDecision && (
                <button type="button" onClick={() => setStage('contingency')} className="rounded-md bg-[#ff8a3d] px-3 py-1.5 text-[12px] font-semibold text-[#101010] hover:bg-[#ff9f5e]">
                  Next: Contingency Analysis →
                </button>
              )}
            </div>
            <EvidenceGraph graph={activeDecision?.graph ?? emptyGraph} heightClass="h-[540px]" showToolbar showLegend showInspector />
          </div>
        )}

        {stage === 'contingency' && (
          <div className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
              <EvidenceGraph
                graph={activeDecision?.graph ?? emptyGraph}
                failedIds={selectedCutSet ? selectedCutSet.members : appliedFailures}
                highlightedIds={selectedCutSet?.members ?? []}
                heightClass="h-[460px]"
                showToolbar
                showLegend
                showInspector={false}
              />
              <aside className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
                <h3 className="mb-3 border-b border-[#f2ede6]/12 pb-2 text-[14px] font-semibold text-[#f2ede6]">Failure controls</h3>
                {activeDecision ? (
                  <ContingencyControls
                    roots={roots}
                    domains={domains}
                    selectedFailures={selectedFailures}
                    failureKind={failureKind}
                    onToggleFailure={(id) => setSelectedFailures((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))}
                    onChangeKind={setFailureKind}
                    onRunTest={() => { setSelectedCutSet(null); setAppliedFailures([...selectedFailures]); }}
                    onReset={() => { setSelectedFailures([]); setAppliedFailures([]); setSelectedCutSet(null); }}
                  />
                ) : (
                  <p className="text-[12px] text-[#f2ede6]/62">Run an analysis first.</p>
                )}
              </aside>
            </div>
            {simResult && (
              <CutSetExplorer cutSets={simResult.minimalCutSets} selectedCutSetId={selectedCutSet?.id ?? null} onSelectCutSet={setSelectedCutSet} completeness={simResult.analysisCompleteness} />
            )}
            <ContingencyResults scenarios={simResult?.testedScenarios ?? []} />
          </div>
        )}

        {stage === 'repair' && (
          <div className="space-y-4">
            {activeDecision?.outcome === 'ALLOW' && (
              <div className="rounded-lg border border-[#4ade80]/30 bg-[#4ade80]/10 px-4 py-3 text-[12.5px] text-[#4ade80]">
                Decision already satisfies the configured resilience policy (R={activeDecision.contingency.resilienceMargin}). Evidence repair is optional.
              </div>
            )}
            {activeDecision && rankedCandidates.length > 0 ? (
              <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
                <div className="space-y-4 min-w-0">
                  <AgentCandidateTable candidates={rankedCandidates} selectedId={currentCand?.id ?? null} onSelect={(c) => setSelectedCand(c)} />
                  {activeDecision.repairHistory.map((rep) => (
                    <EvidenceRepairComparison key={rep.id} record={rep} />
                  ))}
                </div>
                {currentCand && (
                  <aside className="h-fit rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4 space-y-3 text-[12px]">
                    <h3 className="text-[15px] font-semibold text-[#f2ede6]">{currentCand.name}</h3>
                    <p className="text-[#f2ede6]/75">{currentCand.discoveryReason}</p>
                    <p className="text-[#f2ede6]/60">{currentCand.limitations}</p>
                    <button
                      type="button"
                      disabled={acquiring}
                      onClick={() => {
                        logAuditEvent({ type: 'CONSENT_REQUESTED', agentId: currentCand.id, parentExecutionId: activeDecision.id, result: 'OK', summary: `Requested consent before contacting ${currentCand.origin}.` });
                        setConsentTarget(currentCand);
                      }}
                      className="h-9 w-full rounded-md bg-[#ff8a3d] px-4 text-[12.5px] font-semibold text-[#101010] hover:bg-[#ff9f5e] disabled:opacity-50"
                    >
                      {acquiring ? 'Acquiring & validating…' : 'Acquire Evidence'}
                    </button>
                  </aside>
                )}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-[#f2ede6]/16 bg-[#161514] p-8 text-center text-[13px] text-[#f2ede6]/62">Run a decision analysis in stage 01 to discover candidate repair agents.</p>
            )}
          </div>
        )}

        {stage === 'report' &&
          (activeDecision ? (
            <DecisionReport decision={activeDecision} />
          ) : (
            <p className="rounded-lg border border-dashed border-[#f2ede6]/16 bg-[#161514] p-8 text-center text-[13px] text-[#f2ede6]/62">No evaluated decision report yet. Run stage 01 first.</p>
          ))}
      </div>

      {consentTarget && activeDecision && (
        <ConsentDialog
          candidate={consentTarget}
          onApprove={async () => {
            const t = consentTarget;
            setConsentTarget(null);
            setAcquiring(true);
            await acquireCandidateEvidence(activeDecision.id, t.id);
            setAcquiring(false);
          }}
          onDeny={() => {
            logAuditEvent({ type: 'CONSENT_DENIED', agentId: consentTarget.id, parentExecutionId: activeDecision.id, result: 'WARN', summary: `User denied external invocation to ${consentTarget.origin}.` });
            setConsentTarget(null);
          }}
        />
      )}
    </AppShell>
  );
}
