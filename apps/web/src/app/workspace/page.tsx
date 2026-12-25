'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileCheck2,
  GitBranch,
  Play,
  Plus,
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
import { simulateRecovery } from '@/lib/recovery';
import { ReviewPanel } from '@/components/ReviewPanel';
import { reviewRelease, type ReviewMode } from '@/lib/review';
import { AppShell } from '@/components/AppShell';
import { ExecutionTimeline } from '@/components/ExecutionTimeline';
import { EvidenceGraph } from '@/components/EvidenceGraph';
import { ContingencyControls } from '@/components/ContingencyControls';
import { ContingencyResults } from '@/components/ContingencyResults';
import { CutSetExplorer } from '@/components/CutSetExplorer';
import { AgentCandidateTable } from '@/components/AgentCandidateTable';
import { ConsentDialog } from '@/components/ConsentDialog';
import { EvidenceRepairComparison } from '@/components/EvidenceRepairComparison';
import { DecisionReport, derivePolicyReportStatus } from '@/components/DecisionReport';
import { OutcomeBadge } from '@/components/StatusBadge';
import { ResilienceIndicator } from '@/components/ResilienceIndicator';
import { EvidenceDiversityIndicator } from '@/components/EvidenceDiversityIndicator';
import { useN1Store } from '@/lib/store';
import { createInitialExecutionSteps } from '@/lib/format';

type StageId = 'request' | 'execute' | 'evidence' | 'stress' | 'repair' | 'report';
type StepStatus = 'idle' | 'active' | 'completed' | 'warning' | 'stale' | 'failed';

const STAGES: Array<{ id: StageId; num: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'request', num: '1', label: 'Request', icon: Sliders },
  { id: 'execute', num: '2', label: 'Execute', icon: Activity },
  { id: 'evidence', num: '3', label: 'Evidence', icon: GitBranch },
  { id: 'stress', num: '4', label: 'Stress Test', icon: ShieldAlert },
  { id: 'repair', num: '5', label: 'Repair', icon: Radar },
  { id: 'report', num: '6', label: 'Report', icon: FileCheck2 },
];

export default function DecisionWorkspacePage() {
  const {
    activeDecision,
    rankedCandidates,
    isRunning: collecting, providerConfig,
    runControlledFixtureAnalysis,
    runLiveGitHubAnalysis,
    liveGitHubMetrics,
    cancelActiveRun,
    acquireCandidateEvidence,
    logAuditEvent,
  } = useN1Store();

  const [recovery,setRecovery]=useState<Awaited<ReturnType<typeof simulateRecovery>>>([]);
  const [onDevice,setOnDevice]=useState(false);
  useEffect(()=>setOnDevice(['localhost','127.0.0.1'].includes(location.hostname)),[]);
  const [progress,setProgress]=useState('');
  const [reviewing,setReviewing]=useState(false);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const isRunning=collecting||reviewing;
  const [stage, setStage] = useState<StageId>('request');
  const [version, setVersion] = useState(1);
  const [downstreamStale, setDownstreamStale] = useState(false);

  // Mode toggle: DEMO vs LIVE GITHUB
  const [mode, setMode] = useState<'demo' | 'live'>('live');
  const [repoUrl, setRepoUrl] = useState('https://github.com/Sivasakthi-Vengatesan/N-1');
  const [gitRef, setGitRef] = useState('');

  // Request state (persists across stage navigation)
  const [title, setTitle] = useState('Release Review: @n1-demo/core v1.4.2');
  const [question, setQuestion] = useState(
    'Is this commit ready for release based on its CI results and independent evidence?',
  );
  const [domain, setDomain] = useState('software-release-review');
  const [requiredClaims, setRequiredClaims] = useState('release-integrity AND security-clearance');
  const [requiredMargin, setRequiredMargin] = useState(2);
  const [execMode, setExecMode] = useState<'deterministic-fixture' | ReviewMode>('browser');
  const [requestError, setRequestError] = useState<string | null>(null);

  // Stress Test / Repair state
  const [selectedFailures, setSelectedFailures] = useState<string[]>([]);
  const [appliedFailures, setAppliedFailures] = useState<string[]>([]);
  const [failureKind, setFailureKind] = useState<FailureKind>('ROOT_REMOVAL');
  const [selectedCutSet, setSelectedCutSet] = useState<MinimalCutSet | null>(null);
  const [selectedCand, setSelectedCand] = useState<RankedCandidate | null>(null);
  const [consentTarget, setConsentTarget] = useState<RankedCandidate | null>(null);
  const [acquiring, setAcquiring] = useState(false);
  const [lastExecMs, setLastExecMs] = useState<number | null>(null);
  const autoDemoStartedRef = useRef(false);

  const handleRunGuidedDemo = async () => {
    setRequestError(null);
    setDownstreamStale(false);
    setSelectedFailures([]);
    setAppliedFailures([]);
    setSelectedCutSet(null);
    setStage('execute');
    const t0 = performance.now();
    await runControlledFixtureAnalysis({ title, request: question, requiredMargin });
    setLastExecMs(Math.round(performance.now() - t0));
    setStage('evidence');
  };

  // Honor ?demo=1 direct entry from landing page without API keys
  useEffect(() => {
    if (autoDemoStartedRef.current) return;
    const sp = new URLSearchParams(window.location.search);
    if(sp.get('live')==='1') setMode('live');
    if (sp.get('demo') === '1' && !activeDecision && !isRunning) {
      setMode('demo');
      setExecMode('deterministic-fixture');
      autoDemoStartedRef.current = true;
      void handleRunGuidedDemo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const markInputChanged = () => {
    if (activeDecision && !downstreamStale) {
      setDownstreamStale(true);
      setVersion((v) => v + 1);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if(isRunning)return;
    if (mode === 'live') {
      setRequestError(null);
      setDownstreamStale(false);
      setSelectedFailures([]);
      setAppliedFailures([]);
      setSelectedCutSet(null);
      setStage('execute');
      const res = await runLiveGitHubAnalysis({
        repoUrl,
        ref: gitRef.trim() || undefined,
        question,
        requiredMargin,
      });
      if (!res.ok) {
        setRequestError(res.error);
        setStage('request');
        return;
      }
      setLastExecMs(res.metrics.retrievalLatencyMs);
      if(execMode!=='deterministic-fixture'){
        setProgress('');
        setReviewing(true);
        const abort=new AbortController();
        controller.current=abort;
        try {
          await reviewRelease(res.record,res.metrics,execMode,providerConfig,note=>{
            logAuditEvent({type:'AGENT_INVOKED',result:'OK',parentExecutionId:res.record.id,
              agentId:'review/'+note.role,summary:note.text,payload:{sources:note.sources,model:note.model,evidence:note.evidence}});
          },abort.signal,setProgress);
        } catch(error) {
          logAuditEvent({type:'AGENT_INVOKED',result:'ERROR',parentExecutionId:res.record.id,
            agentId:'review/Review interrupted',summary:abort.signal.aborted?'Stopped':String(error)});
        } finally { setReviewing(false); }
      }
      setStage('evidence');
      return;
    }
    if (title.trim().length < 3 || question.trim().length < 8) {
      setRequestError('Provide a descriptive decision title and question (at least 8 characters).');
      return;
    }
    void handleRunGuidedDemo();
  };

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

  // Apparent agreement vs verified evidence independence
  const supportingAgentsCount = activeDecision
    ? new Set(activeDecision.receipts.filter((r) => r.proposition.polarity === 'SUPPORTS').map((r) => r.agentId)).size
    : 0;
  const totalAgentsCount = activeDecision?.participatingAgents.length ?? 0;
  const verifiedUniqueRootsCount = activeDecision
    ? new Set(
        activeDecision.receipts
          .filter((r) => (r.provenanceAncestry === 'VERIFIED' || r.provenanceAncestry === 'PARTIALLY_VERIFIED') && r.evidenceRoots.length > 0)
          .flatMap((r) => r.evidenceRoots.map((rt) => rt.trim().toLowerCase().replace(/\/+$/, ''))),
      ).size
    : 0;
  const survivedPct = simResult && simResult.testedScenarios.length > 0
    ? Math.round((simResult.survivingScenarios.length / simResult.testedScenarios.length) * 100)
    : 0;

  const getStageStatus = (id: StageId): StepStatus => {
    if (stage === id && isRunning && id === 'execute') return 'active';
    if (downstreamStale && id !== 'request') return 'stale';
    if (!activeDecision) return id === 'request' ? 'active' : 'idle';
    switch (id) {
      case 'request':
        return 'completed';
      case 'execute':
        return isRunning ? 'active' : 'completed';
      case 'evidence':
        return activeDecision.graph.sharedRoots.length > 0 ? 'warning' : 'completed';
      case 'stress':
        return activeDecision.contingency.baselineSupported && (activeDecision.contingency.resilienceMargin ?? 0) >= activeDecision.policy.requiredResilienceMargin
          ? 'completed'
          : 'warning';
      case 'repair':
        return activeDecision.outcome === 'ALLOW'
          ? 'completed'
          : activeDecision.repairHistory.length > 0
            ? 'warning'
            : 'idle';
      case 'report':
        return activeDecision.outcome === 'BLOCK' ? 'failed' : activeDecision.outcome === 'ALLOW' ? 'completed' : 'warning';
    }
  };

  const dotColor = (st: StepStatus) =>
    st === 'completed'
      ? 'bg-[#4ade80]'
      : st === 'warning' || st === 'stale'
        ? 'bg-[#ff8a3d]'
        : st === 'failed'
          ? 'bg-[#f87171]'
          : st === 'active'
            ? 'bg-[#60a5fa]'
            : 'bg-[#78716c]';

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

  const reportStatus = activeDecision ? derivePolicyReportStatus(activeDecision) : null;

  return (
    <AppShell
      title="Decision Workspace"
      subtitle={activeDecision ? `${activeDecision.id} · v${version}${downstreamStale ? ' (inputs changed — re-run)' : ''}` : 'Stateful 6-stage decision investigation flow'}
      rightSlot={
        <button
          type="button"
          disabled={isRunning}
          onClick={() => void handleRunGuidedDemo()}
          className="type-button inline-flex h-8 items-center gap-1.5 rounded-md bg-[#ff8a3d] px-3 text-[#101010] hover:bg-[#ff9f5e] disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          Run Guided Demo
        </button>
      }
    >
      <div className="space-y-4">
        {/* Entry point banner when no decision exists */}
        {!activeDecision && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#ff8a3d]/35 bg-[#161514] p-4">
            <div>
              <div className="font-mono text-[10.5px] font-semibold tracking-wider text-[#ff8a3d] uppercase">
                Zero-key decision investigation
              </div>
              <p className="mt-1 text-[13px] text-[#f2ede6]/80">
                Enter a public GitHub repository and click Execute Decision Flow. Five AI agents review the evidence in your browser for free.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setStage('request')}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#f2ede6]/16 bg-[#1f1d1a] px-3.5 text-[12px] font-medium text-[#f2ede6] hover:bg-[#262320]"
              >
                <Plus className="h-3.5 w-3.5" /> Create New Decision
              </button>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => void handleRunGuidedDemo()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#ff8a3d] px-4 text-[12px] font-semibold text-[#101010] hover:bg-[#ff9f5e] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" /> Run Guided Demonstration
              </button>
            </div>
          </div>
        )}

        {/* Persistent stale-state banner if earlier input was modified */}
        {downstreamStale && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#ff8a3d]/40 bg-[#ff8a3d]/10 px-4 py-2.5 text-[12px] text-[#ff8a3d]">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Inputs changed (v{version}). Downstream evidence, contingency, and report outputs are marked stale until re-executed.
            </span>
            <button
              type="button"
              onClick={() => setStage('request')}
              className="rounded border border-[#ff8a3d]/60 bg-[#ff8a3d] px-2.5 py-1 text-[11px] font-semibold text-[#101010]"
            >
              Re-run Analysis
            </button>
          </div>
        )}

        {/* Persistent 6-Stage Stepper */}
        <nav aria-label="Decision investigation stages" className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-1.5 sm:grid-cols-3 lg:grid-cols-6">
          {STAGES.map((s) => {
            const Icon = s.icon;
            const active = stage === s.id;
            const st = getStageStatus(s.id);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStage(s.id)}
                className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-[12px] font-medium transition-colors ${
                  active ? 'bg-[#ff8a3d] text-[#101010] font-semibold' : 'text-[#f2ede6]/75 hover:bg-[#1f1d1a] hover:text-[#f2ede6]'
                }`}
              >
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <span className="font-mono text-[10px] opacity-75">{s.num}.</span>
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{s.label}</span>
                </span>
                <span className={`h-2 w-2 shrink-0 rounded-full ${active ? 'bg-[#101010]' : dotColor(st)}`} title={`State: ${st}`} aria-label={st} />
              </button>
            );
          })}
        </nav>

        {stage!=='request'&&!collecting&&<ReviewPanel key={activeDecision?.id} busy={reviewing} progress={progress} stop={()=>controller.current?.abort()}/>}
        {stage==='request'&&<details className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4 text-[12.5px] text-[#f2ede6]">
          <summary className="cursor-pointer text-[#ff8a3d]">Try a failure and recovery · controlled example</summary>
          <p className="my-3">This separate exercise uses signed test data. Remove an isolated regression suite, then add an independent static audit. Your repository decision stays unchanged.</p>
          <button className="rounded border border-white/20 px-3 py-2" onClick={async()=>{
            try { setRecovery(await simulateRecovery()); }
            catch(e){setRequestError(String(e));}
          }}>Run recovery test</button>
          <div role="status" className="mt-3 grid gap-3 sm:grid-cols-3">
            {recovery.map((step,i)=><div key={i} className="rounded border border-white/10 p-3">
              {['Baseline','Regression suite offline','Separate audit added'][i]}
              <div className="mt-2"><OutcomeBadge outcome={step.outcome}/> · R = {step.margin} · {step.count} receipts</div>
            </div>)}
          </div>
        </details>}
        {/* Stage 1: Request */}
        {stage === 'request' && (
          <div className="grid gap-4 lg:grid-cols-[420px_1fr]">
            <form onSubmit={handleSubmitRequest} className="space-y-3.5 rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
              <div className="flex items-center justify-between border-b border-[#f2ede6]/12 pb-2">
                <h2 className="type-card-heading text-[#f2ede6]">1. Decision Request</h2>
                <div className="inline-flex rounded border border-[#f2ede6]/16 bg-[#101010] p-0.5 text-[10.5px] font-mono">
                  <button
                    type="button"
                    onClick={() => { setMode('demo'); setExecMode('deterministic-fixture'); setRequestError(null); }}
                    className={`rounded px-2 py-0.5 ${mode === 'demo' ? 'bg-[#ff8a3d] text-[#101010] font-semibold' : 'text-[#f2ede6]/65'}`}
                  >
                    DEMO
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMode('live'); if(mode!=='live')setExecMode('browser'); setRequestError(null); }}
                    className={`rounded px-2 py-0.5 ${mode === 'live' ? 'bg-[#4ade80] text-[#101010] font-semibold' : 'text-[#f2ede6]/65'}`}
                  >
                    LIVE GITHUB
                  </button>
                </div>
              </div>

              {mode === 'live' ? (
                <>
                  <div>
                    <label htmlFor="ws-repo" className="block text-[11.5px] font-medium text-[#f2ede6]/80">Public GitHub repository URL</label>
                    <input id="ws-repo" type="url" value={repoUrl} onChange={(e) => { setRepoUrl(e.target.value); markInputChanged(); }} placeholder="https://github.com/owner/repo" className="mt-1 h-9 w-full rounded border border-[#f2ede6]/16 bg-[#101010] px-3 font-mono text-[11.5px] text-[#f2ede6]" />
                  </div>
                  <div>
                    <label htmlFor="ws-ref" className="block text-[11.5px] font-medium text-[#f2ede6]/80">Branch, tag, or commit SHA <span className="text-[#f2ede6]/45">(blank = default branch)</span></label>
                    <input id="ws-ref" value={gitRef} onChange={(e) => { setGitRef(e.target.value); markInputChanged(); }} placeholder="main or exact commit SHA" className="mt-1 h-9 w-full rounded border border-[#f2ede6]/16 bg-[#101010] px-3 font-mono text-[11.5px] text-[#f2ede6]" />
                  </div>
                  <p className="rounded border border-[#4ade80]/25 bg-[#4ade80]/8 px-2.5 py-2 text-[11px] leading-relaxed text-[#f2ede6]/80">
                    Read-only public <code className="font-mono">api.github.com</code> analysis — zero GitHub token or LLM key required. Collecting-agent signatures are NOT issued by GitHub.
                  </p>
                </>
              ) : (
                <div>
                  <label htmlFor="ws-title" className="block text-[11.5px] font-medium text-[#f2ede6]/80">Decision title</label>
                  <input id="ws-title" value={title} onChange={(e) => { setTitle(e.target.value); markInputChanged(); }} className="mt-1 h-9 w-full rounded border border-[#f2ede6]/16 bg-[#101010] px-3 text-[12.5px] text-[#f2ede6]" />
                </div>
              )}

              <div>
                <label htmlFor="ws-q" className="block text-[11.5px] font-medium text-[#f2ede6]/80">Decision question</label>
                <textarea id="ws-q" rows={3} value={question} onChange={(e) => { setQuestion(e.target.value); markInputChanged(); }} className="mt-1 w-full rounded border border-[#f2ede6]/16 bg-[#101010] px-3 py-2 text-[12.5px] text-[#f2ede6]" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ws-dom" className="block text-[11.5px] font-medium text-[#f2ede6]/80">Domain</label>
                  <input id="ws-dom" disabled={mode==="live"} value={domain} onChange={(e) => { setDomain(e.target.value); markInputChanged(); }} className="mt-1 h-9 w-full rounded border border-[#f2ede6]/16 bg-[#101010] px-2.5 font-mono text-[11.5px] text-[#f2ede6]" />
                </div>
                <div>
                  <label htmlFor="ws-margin" className="block text-[11.5px] font-medium text-[#f2ede6]/80">Min independent roots</label>
                  <select id="ws-margin" value={requiredMargin} onChange={(e) => { setRequiredMargin(Number(e.target.value)); markInputChanged(); }} className="mt-1 h-9 w-full rounded border border-[#f2ede6]/16 bg-[#101010] px-2 text-[12px] text-[#f2ede6]">
                    <option value={1}>R ≥ 1 (Baseline)</option>
                    <option value={2}>R ≥ 2 (Survives N−1)</option>
                    <option value={3}>R ≥ 3 (Survives N−2)</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="ws-claims" className="block text-[11.5px] font-medium text-[#f2ede6]/80">Required claims policy</label>
                <input id="ws-claims" disabled={mode==="live"} value={mode==="live"?"CI evidence for this commit":requiredClaims} onChange={(e) => { setRequiredClaims(e.target.value); markInputChanged(); }} className="mt-1 h-9 w-full rounded border border-[#f2ede6]/16 bg-[#101010] px-3 font-mono text-[11.5px] text-[#f2ede6]" />
              </div>

              <div>
                <label htmlFor="ws-mode" className="block text-[11.5px] font-medium text-[#f2ede6]/80">Execution mode</label>
                <select id="ws-mode" disabled={mode==="demo"} value={execMode} onChange={(e) => { setExecMode(e.target.value as 'deterministic-fixture' | ReviewMode); markInputChanged(); }} className="mt-1 h-9 w-full rounded border border-[#f2ede6]/16 bg-[#101010] px-2 text-[12px] text-[#f2ede6]">
                  {mode==="live"&&<option value="browser">Five AI agents · Free in browser (no key)</option>}
                  <option value="deterministic-fixture">{mode==='live'?'GitHub evidence only (no AI)':'Controlled scenario (no AI)'}</option>
                  {mode==='live' && <>
                    {onDevice && <option value="local">Five AI agents · local Qwen 3.5 (Ollama)</option>}
                    <option value="byok-hosted">Five AI agents · hosted (Settings key)</option>
                  </>}
                </select>
                {mode==="live"&&execMode==="browser"&&<p className="mt-2 text-xs text-white/65">MiniLM runs on your device and ranks follow-up checks for all five roles. First use downloads about 35 MB. No account or key needed.</p>}
                {mode==="live"&&execMode==="byok-hosted"&&<p className="mt-2 text-xs text-white/65">Five calls share your question, public repository metadata and previous replies with the configured provider. Usage charges may apply.</p>}
              </div>

              {requestError && <p className="text-[12px] text-[#f87171]">{requestError}</p>}

              <div className="flex gap-2 pt-1">
                <button type="submit" disabled={isRunning} className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-md bg-[#ff8a3d] px-4 text-[12.5px] font-semibold text-[#101010] hover:bg-[#ff9f5e] disabled:opacity-50">
                  <Play className="h-3.5 w-3.5" /> {isRunning ? 'Executing…' : 'Execute Decision Flow'}
                </button>
                {isRunning && (
                  <button type="button" onClick={cancelActiveRun} className="h-9 rounded-md border border-[#f87171]/40 px-3 text-[12px] text-[#f87171]">Stop</button>
                )}
              </div>
            </form>

            <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4 space-y-4">
              <h3 className="type-card-heading text-[#f2ede6]">Investigation State</h3>
              {activeDecision ? (
                <>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded border border-[#f2ede6]/16 bg-[#101010] px-2 py-0.5 font-mono text-[11px] text-[#f2ede6]/80">
                      ID: {activeDecision.id}
                    </span>
                    {reportStatus && (
                      <span className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${reportStatus.cls}`}>
                        {reportStatus.label}
                      </span>
                    )}
                    <OutcomeBadge outcome={activeDecision.outcome} />
                  </div>
                  <p className="text-[12.5px] leading-relaxed text-[#f2ede6]/75">
                    {activeDecision.outcomeReasons.join(' ')}
                  </p>
                  <EvidenceDiversityIndicator diversity={activeDecision.contingency.diversity} />
                  {liveGitHubMetrics && !activeDecision.isControlledFixture && (
                    <div className="rounded-lg border border-[#4ade80]/30 bg-[#101010] p-3 text-[11.5px]">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[#4ade80]">
                        <span>LIVE GITHUB · {liveGitHubMetrics.repoFullName}</span>
                        <a href={liveGitHubMetrics.commitUrl} target="_blank" rel="noopener noreferrer" className="underline">
                          {liveGitHubMetrics.resolvedCommitSha.slice(0, 10)} ↗
                        </a>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px] text-[#f2ede6]/75 sm:grid-cols-3">
                        <div>Runs: {liveGitHubMetrics.workflowRunsAnalysed}</div>
                        <div>Jobs: {liveGitHubMetrics.jobsInspected}</div>
                        <div>Checks: {liveGitHubMetrics.checkRunsInspected}</div>
                        <div>Pass/Fail/Pend: {liveGitHubMetrics.successfulChecks}/{liveGitHubMetrics.failedChecks}/{liveGitHubMetrics.pendingChecks}</div>
                        <div>Latency: {liveGitHubMetrics.retrievalLatencyMs} ms</div>
                        <div>API Quota: {liveGitHubMetrics.rateLimit.remaining ?? '—'}/{liveGitHubMetrics.rateLimit.limit ?? '—'}</div>
                      </div>
                    </div>
                  )}
                  <p className="rounded border border-[#f2ede6]/12 bg-[#101010] px-3 py-2 text-[11px] text-[#f2ede6]/60">
                    {activeDecision.isControlledFixture
                      ? 'Controlled Scenario Notice: Uses real Web Crypto ECDSA P-256 receipt signing and zero-LLM deterministic graph/contingency engines — never represented as live internet traffic.'
                      : 'Live GitHub Notice: Receipts are signed by the collecting N−1 browser agent for local integrity — NOT issued by GitHub. Passing CI does not guarantee zero vulnerabilities.'}
                  </p>
                </>
              ) : (
                <p className="text-[13px] text-[#f2ede6]/62">
                  Submit the form to create a persistent decision ID and step through discovery, verification, contingency analysis, repair, and reporting.
                </p>
              )}
            </section>
          </div>
        )}

        {/* Stage 2: Execute */}
        {stage === 'execute' && (
          <div className="space-y-4">
            <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="type-section-heading text-[#f2ede6]">2. Agent Discovery &amp; Execution Trace</h2>
                <div className="flex items-center gap-3 text-[11.5px] font-mono text-[#f2ede6]/65">
                  {lastExecMs !== null && (
                    <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {lastExecMs} ms</span>
                  )}
                  {activeDecision && <OutcomeBadge outcome={activeDecision.outcome} />}
                </div>
              </div>
              <ExecutionTimeline steps={steps} />
            </section>

            {activeDecision && (
              <section className="overflow-x-auto rounded-lg border border-[#f2ede6]/16 bg-[#161514]">
                <table className="w-full min-w-[680px] text-left text-[12px]">
                  <thead className="border-b border-[#f2ede6]/16 bg-[#101010] text-[11px] font-medium text-[#f2ede6]/62">
                    <tr>
                      <th className="px-3.5 py-2.5">Agent</th>
                      <th className="px-3.5 py-2.5">Publisher</th>
                      <th className="px-3.5 py-2.5">Observation method</th>
                      <th className="px-3.5 py-2.5">Provenance state</th>
                      <th className="px-3.5 py-2.5">Evidence roots</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f2ede6]/12">
                    {activeDecision.receipts.map((r) => (
                      <tr key={r.receiptId} className="hover:bg-[#1b1917]">
                        <td className="px-3.5 py-2 font-mono text-[11.5px] text-[#f2ede6]">{r.agentId}</td>
                        <td className="px-3.5 py-2 font-mono text-[11px] text-[#f2ede6]/70">{r.publisherId}</td>
                        <td className="px-3.5 py-2 font-mono text-[11px] text-[#f2ede6]/70">{r.observationMethod}</td>
                        <td className="px-3.5 py-2 font-mono text-[11px] text-[#ff8a3d]">{r.provenanceAncestry}</td>
                        <td className="px-3.5 py-2 font-mono text-[11px] text-[#f2ede6]/70">{r.evidenceRoots.join(', ') || 'UNKNOWN'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
            <div className="flex justify-between">
              <button type="button" onClick={() => setStage('request')} className="inline-flex h-9 items-center gap-1.5 rounded border border-[#f2ede6]/16 px-3 text-[12px] text-[#f2ede6]"><ArrowLeft className="h-3.5 w-3.5" /> Request</button>
              <button type="button" onClick={() => setStage('evidence')} className="inline-flex h-9 items-center gap-1.5 rounded bg-[#ff8a3d] px-3.5 text-[12px] font-semibold text-[#101010]">Evidence Graph <ArrowRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        )}

        {/* Stage 3: Evidence */}
        {stage === 'evidence' && (
          <div className="space-y-4">
            {activeDecision && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-3.5">
                  <div className="text-[12px] text-[#f2ede6]/62">Apparent agent agreement</div>
                  <div className="type-resilience mt-1 text-[#f2ede6]">
                    {supportingAgentsCount} / {totalAgentsCount} ({totalAgentsCount > 0 ? Math.round((supportingAgentsCount / totalAgentsCount) * 100) : 0}%)
                  </div>
                </div>
                <div className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-3.5">
                  <div className="text-[12px] text-[#f2ede6]/62">Distinct evidence roots</div>
                  <div className={`type-resilience mt-1 ${verifiedUniqueRootsCount < requiredMargin ? 'text-[#ff8a3d]' : 'text-[#4ade80]'}`}>
                    {verifiedUniqueRootsCount}
                  </div>
                </div>
                <div className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-3.5">
                  <div className="text-[12px] text-[#f2ede6]/62">Shared dependencies detected</div>
                  <div className={`type-resilience mt-1 ${activeDecision.graph.sharedRoots.length > 0 ? 'text-[#ff8a3d]' : 'text-[#4ade80]'}`}>
                    {activeDecision.graph.sharedRoots.length}
                  </div>
                </div>
              </div>
            )}

            <EvidenceGraph graph={activeDecision?.graph ?? emptyGraph} heightClass="h-[520px]" showToolbar showLegend showInspector />

            <div className="flex justify-between">
              <button type="button" onClick={() => setStage('execute')} className="inline-flex h-9 items-center gap-1.5 rounded border border-[#f2ede6]/16 px-3 text-[12px] text-[#f2ede6]"><ArrowLeft className="h-3.5 w-3.5" /> Execute</button>
              <button type="button" onClick={() => setStage('stress')} className="inline-flex h-9 items-center gap-1.5 rounded bg-[#ff8a3d] px-3.5 text-[12px] font-semibold text-[#101010]">Stress Test <ArrowRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        )}

        {/* Stage 4: Stress Test */}
        {stage === 'stress' && (
          <div className="space-y-4">
            {simResult && (
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-3.5">
                  <div className="text-[11px] text-[#f2ede6]/62">Policy status</div>
                  <div className="mt-1 font-mono text-[14px] font-semibold text-[#ff8a3d]">{simResult.status}</div>
                </div>
                <div className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-3.5">
                  <div className="text-[12px] text-[#f2ede6]/62">Min cut-set size / R</div>
                  <div className="type-resilience mt-1 text-[#f2ede6]">R = {simResult.resilienceMargin ?? '0 / N/A'}</div>
                </div>
                <div className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-3.5">
                  <div className="text-[12px] text-[#f2ede6]/62">Contingencies survived</div>
                  <div className="type-resilience mt-1 text-[#f2ede6]">{survivedPct}% ({simResult.survivingScenarios.length}/{simResult.testedScenarios.length})</div>
                </div>
                <div className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-3.5">
                  <div className="text-[12px] text-[#f2ede6]/62">Critical dependencies</div>
                  <div className="type-resilience mt-1 text-[#f87171]">{simResult.criticalDependencies.length}</div>
                </div>
              </div>
            )}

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
                <h3 className="mb-3 border-b border-[#f2ede6]/12 pb-2 text-[14px] font-semibold text-[#f2ede6]">Failure toggles</h3>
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
                  <p className="text-[12px] text-[#f2ede6]/62">Run Stage 1 first.</p>
                )}
              </aside>
            </div>
            {simResult && (
              <CutSetExplorer cutSets={simResult.minimalCutSets} selectedCutSetId={selectedCutSet?.id ?? null} onSelectCutSet={setSelectedCutSet} completeness={simResult.analysisCompleteness} />
            )}
            <ContingencyResults scenarios={simResult?.testedScenarios ?? []} />
            <div className="flex justify-between">
              <button type="button" onClick={() => setStage('evidence')} className="inline-flex h-9 items-center gap-1.5 rounded border border-[#f2ede6]/16 px-3 text-[12px] text-[#f2ede6]"><ArrowLeft className="h-3.5 w-3.5" /> Evidence</button>
              <button type="button" onClick={() => setStage('repair')} className="inline-flex h-9 items-center gap-1.5 rounded bg-[#ff8a3d] px-3.5 text-[12px] font-semibold text-[#101010]">Repair <ArrowRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        )}

        {/* Stage 5: Repair */}
        {stage === 'repair' && (
          <div className="space-y-4">
            {activeDecision?.outcome === 'ALLOW' && (
              <div className="flex items-center gap-2 rounded-lg border border-[#4ade80]/30 bg-[#4ade80]/10 px-4 py-3 text-[12.5px] text-[#4ade80]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Decision satisfies the configured resilience policy (R={activeDecision.contingency.resilienceMargin}). Repair is optional.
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
                      {acquiring ? 'Acquiring & verifying…' : 'Acquire Evidence'}
                    </button>
                    <p className="text-[10.5px] text-[#f2ede6]/55">
                      Redundant or unknown-ancestry receipts will NOT artificially resolve fragility.
                    </p>
                  </aside>
                )}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-[#f2ede6]/16 bg-[#161514] p-8 text-center text-[13px] text-[#f2ede6]/62">{activeDecision && !activeDecision.isControlledFixture ? 'Both peer checks use GitHub. To resolve a shared dependency, obtain a separately signed build or test result outside GitHub. The live flow cannot admit that evidence automatically.' : 'Run Stage 1 first to discover alternative verifier candidates.'}</p>
            )}
            <div className="flex justify-between">
              <button type="button" onClick={() => setStage('stress')} className="inline-flex h-9 items-center gap-1.5 rounded border border-[#f2ede6]/16 px-3 text-[12px] text-[#f2ede6]"><ArrowLeft className="h-3.5 w-3.5" /> Stress Test</button>
              <button type="button" onClick={() => setStage('report')} className="inline-flex h-9 items-center gap-1.5 rounded bg-[#ff8a3d] px-3.5 text-[12px] font-semibold text-[#101010]">Final Report <ArrowRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        )}

        {/* Stage 6: Report */}
        {stage === 'report' && (
          <div className="space-y-4">
            {activeDecision ? (
              <DecisionReport decision={activeDecision} />
            ) : (
              <p className="rounded-lg border border-dashed border-[#f2ede6]/16 bg-[#161514] p-8 text-center text-[13px] text-[#f2ede6]/62">No evaluated decision report yet. Run Stage 1 first.</p>
            )}
            <div className="flex justify-start">
              <button type="button" onClick={() => setStage('repair')} className="inline-flex h-9 items-center gap-1.5 rounded border border-[#f2ede6]/16 px-3 text-[12px] text-[#f2ede6]"><ArrowLeft className="h-3.5 w-3.5" /> Repair</button>
            </div>
          </div>
        )}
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
