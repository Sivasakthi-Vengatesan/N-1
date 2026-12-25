'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  evaluateDecision,
  invalidateEvidence,
  rankEvidenceCandidates,
  verifyEvidenceReceipt,
  type AuditEvent,
  type CandidateAgent,
  type DecisionRecord,
  type EvidenceReceipt,
  type ExecutionStepState,
  type RankedCandidate,
  type TrustedIssuerKey,
} from '@n1/sdk';
import {
  createReleaseReviewFixtureBundle,
  type ReleaseReviewFixtureBundle,
} from './fixtures';
import {
  analyzeLiveGitHubRepository,
  type LiveGitHubMetrics,
} from './github-evidence';
import {
  invokePeerActionViaFrame,
  validatePeerManifest,
  verifyPeerReceiptWithPinnedTrust,
  type KeyTrustTier,
} from './peer-bridge';
import { createInitialExecutionSteps } from './format';

export type InferenceProviderId = 'mozilla-otari' | 'openrouter' | 'custom-https' | 'none';

export interface ProviderConfig {
  provider: InferenceProviderId;
  model: string;
  endpointUrl: string;
  apiKeyInMemory: string; // NEVER persisted to localStorage
  status: 'not-configured' | 'testing' | 'connected' | 'error';
  lastCheckedAt: string | null;
  lastError: string | null;
}

export interface VerificationSettings {
  defaultResilienceMargin: number;
  maxEvidenceAgeHours: number;
  allowUnknownProvenance: boolean;
  blockOnContradiction: boolean;
  maxAgentInvocations: number;
  maxDiscoveryDepth: number;
  maxRepairAttempts: number;
  maxContingencyCombinations: number;
  timeoutSeconds: number;
}

interface N1StoreValue {
  decisions: DecisionRecord[];
  activeDecisionId: string | null;
  activeDecision: DecisionRecord | null;
  auditEvents: AuditEvent[];
  trustedKeys: TrustedIssuerKey[];
  candidateAgents: CandidateAgent[];
  rankedCandidates: RankedCandidate[];
  sampleInvalidReceipt: EvidenceReceipt | null;
  isRunning: boolean;
  providerConfig: ProviderConfig;
  settings: VerificationSettings;
  setActiveDecisionId: (id: string | null) => void;
  runControlledFixtureAnalysis: (params?: {
    title?: string;
    request?: string;
    requiredMargin?: number;
  }) => Promise<DecisionRecord>;
  runLiveGitHubAnalysis: (params: {
    repoUrl: string;
    ref?: string;
    question?: string;
    requiredMargin?: number;
  }) => Promise<{ ok: true; record: DecisionRecord; metrics: LiveGitHubMetrics } | { ok: false; error: string }>;
  liveGitHubMetrics: LiveGitHubMetrics | null;
  cancelActiveRun: () => void;
  acquireCandidateEvidence: (decisionId: string, candidateId: string) => Promise<{
    receipt: EvidenceReceipt;
    repairEffective: boolean;
    note: string;
  } | null>;
  acquireLivePeerEvidence: (
    decisionId: string,
    options: { peerUrl: string; artifactVersion: 'version-a' | 'version-b' | 'version-c'; userConsented: boolean },
  ) => Promise<
    | { ok: true; receipt: EvidenceReceipt; trustTier: KeyTrustTier; requestId?: string; note: string }
    | { ok: false; error: string }
  >;
  recallEvidence: (targetId: string) => void;
  updateProviderConfig: (patch: Partial<ProviderConfig>) => void;
  testProviderConnection: () => Promise<void>;
  updateSettings: (patch: Partial<VerificationSettings>) => void;
  logAuditEvent: (event: Omit<AuditEvent, 'id' | 'timestamp'>) => void;
  restoreSnapshot: (data: { decisions: DecisionRecord[]; auditEvents: AuditEvent[]; settings: VerificationSettings }) => void;
  clearSessionData: () => void;
  exportAllSessionData: () => string;
}

const STORAGE_KEY_DECISIONS = 'n1_session_decisions_v1';
const STORAGE_KEY_AUDIT = 'n1_session_audit_v1';
const STORAGE_KEY_SETTINGS = 'n1_session_settings_v1';

const DEFAULT_SETTINGS: VerificationSettings = {
  defaultResilienceMargin: 2,
  maxEvidenceAgeHours: 72,
  allowUnknownProvenance: false,
  blockOnContradiction: true,
  maxAgentInvocations: 12,
  maxDiscoveryDepth: 3,
  maxRepairAttempts: 4,
  maxContingencyCombinations: 2048,
  timeoutSeconds: 30,
};

const DEFAULT_PROVIDER: ProviderConfig = {
  provider: 'none',
  model: '',
  endpointUrl: '',
  apiKeyInMemory: '',
  status: 'not-configured',
  lastCheckedAt: null,
  lastError: null,
};

const N1StoreContext = createContext<N1StoreValue | null>(null);

function makeAuditId() {
  return `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function N1StoreProvider({ children }: { children: React.ReactNode }) {
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [activeDecisionId, setActiveDecisionId] = useState<string | null>(null);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [trustedKeys, setTrustedKeys] = useState<TrustedIssuerKey[]>([]);
  const [candidateAgents, setCandidateAgents] = useState<CandidateAgent[]>([]);
  const [sampleInvalidReceipt, setSampleInvalidReceipt] = useState<EvidenceReceipt | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [liveGitHubMetrics, setLiveGitHubMetrics] = useState<LiveGitHubMetrics | null>(null);
  const [providerConfig, setProviderConfig] = useState<ProviderConfig>(DEFAULT_PROVIDER);
  const [settings, setSettings] = useState<VerificationSettings>(DEFAULT_SETTINGS);
  const fixtureBundleRef = useRef<ReleaseReviewFixtureBundle | null>(null);
  const cancelledRef = useRef(false);

  const [hydrated, setHydrated] = useState(false);

  // Restore non-sensitive session state (never credentials)
  useEffect(() => {
    try {
      const savedDecisions = sessionStorage.getItem(STORAGE_KEY_DECISIONS);
      if (savedDecisions) {
        const parsed = JSON.parse(savedDecisions) as DecisionRecord[];
        setDecisions(parsed);
        if (parsed[0]) setActiveDecisionId(parsed[0].id);
      }
      const savedAudit = sessionStorage.getItem(STORAGE_KEY_AUDIT);
      if (savedAudit) setAuditEvents(JSON.parse(savedAudit) as AuditEvent[]);
      const savedSettings = sessionStorage.getItem(STORAGE_KEY_SETTINGS);
      if (savedSettings) setSettings({ ...DEFAULT_SETTINGS, ...(JSON.parse(savedSettings) as Partial<VerificationSettings>) });
    } catch {
      // ignore corrupted storage
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      sessionStorage.setItem(STORAGE_KEY_DECISIONS, JSON.stringify(decisions));
    } catch {
      // ignore quota errors
    }
  }, [decisions, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      sessionStorage.setItem(STORAGE_KEY_AUDIT, JSON.stringify(auditEvents));
    } catch {
      // ignore
    }
  }, [auditEvents, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      sessionStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings, hydrated]);

  const logAuditEvent = useCallback((event: Omit<AuditEvent, 'id' | 'timestamp'>) => {
    const full: AuditEvent = {
      id: makeAuditId(),
      timestamp: new Date().toISOString(),
      ...event,
    };
    setAuditEvents((prev) => [full, ...prev].slice(0, 500));
  }, []);

  const runLiveGitHubAnalysis = useCallback(
    async (params: { repoUrl: string; ref?: string; question?: string; requiredMargin?: number }) => {
      setIsRunning(true);
      setLiveGitHubMetrics(null);
      const res = await analyzeLiveGitHubRepository({
        repoUrl: params.repoUrl,
        ref: params.ref,
        question: params.question,
        requiredResilienceMargin: params.requiredMargin ?? settings.defaultResilienceMargin,
      });
      setIsRunning(false);
      if (!res.ok) {
        logAuditEvent({
          type: 'RECEIPT_REJECTED',
          result: 'ERROR',
          summary: `Live GitHub analysis failed: ${res.error}`,
          payload: { repoUrl: params.repoUrl, ref: params.ref },
        });
        return { ok: false as const, error: res.error };
      }
      const { decision, metrics, trustedKeys: liveKeys } = res.result;
      setLiveGitHubMetrics(metrics);
      setTrustedKeys((prev) => [...liveKeys, ...prev]);
      setCandidateAgents([]);
      setDecisions((prev) => [decision, ...prev]);
      setActiveDecisionId(decision.id);
      logAuditEvent({
        type: 'EVIDENCE_RECEIVED',
        parentExecutionId: decision.id,
        result: 'OK',
        summary: `Retrieved live GitHub evidence for ${metrics.repoFullName}@${metrics.resolvedCommitSha.slice(0, 10)} (${metrics.workflowRunsAnalysed} runs, ${metrics.jobsInspected} jobs, ${metrics.retrievalLatencyMs} ms).`,
        payload: { repo: metrics.repoFullName, commitSha: metrics.resolvedCommitSha, rateRemaining: metrics.rateLimit.remaining },
      });
      logAuditEvent({
        type: 'DECISION_EVALUATED',
        parentExecutionId: decision.id,
        result: decision.outcome === 'ALLOW' ? 'OK' : decision.outcome === 'QUARANTINE' ? 'WARN' : 'ERROR',
        summary: `Live GitHub decision: ${decision.outcome} (R=${decision.contingency.resilienceMargin ?? 'N/A'}).`,
      });
      return { ok: true as const, record: decision, metrics };
    },
    [logAuditEvent, settings.defaultResilienceMargin],
  );

  const cancelActiveRun = useCallback(() => {
    cancelledRef.current = true;
    setIsRunning(false);
  }, []);

  const runControlledFixtureAnalysis = useCallback(
    async (params?: { title?: string; request?: string; requiredMargin?: number }): Promise<DecisionRecord> => {
      cancelledRef.current = false;
      setIsRunning(true);
      const decisionId = `dec-${Date.now().toString(36).slice(-6)}`;
      const steps: ExecutionStepState[] = createInitialExecutionSteps();
      const createdAt = new Date().toISOString();

      const updateStep = (idx: number, status: ExecutionStepState['status'], detail?: string) => {
        steps[idx] = {
          ...steps[idx]!,
          status,
          detail,
          timestamp: new Date().toISOString(),
        };
      };

      const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

      const bundle = await createReleaseReviewFixtureBundle(
        params?.title,
        params?.request,
        params?.requiredMargin ?? settings.defaultResilienceMargin,
      );
      fixtureBundleRef.current = bundle;
      setTrustedKeys(bundle.trustedKeys);
      setCandidateAgents(bundle.candidateAgents);
      setSampleInvalidReceipt(bundle.sampleInvalidReceipt);

      const provisional: DecisionRecord = {
        id: decisionId,
        title: bundle.title,
        request: bundle.request,
        createdAt,
        updatedAt: createdAt,
        isControlledFixture: true,
        fixtureLabel: 'Controlled Test Fixture — Release Review Replay (Real Web Crypto + Deterministic Engines)',
        policy: bundle.policy,
        receipts: [],
        invalidatedRootIds: [],
        outcome: 'QUARANTINE',
        outcomeReasons: ['Analysis running…'],
        contingency: evaluateDecision(bundle.policy, []).contingency,
        graph: evaluateDecision(bundle.policy, []).graph,
        repairHistory: [],
        limitations: [
          'Controlled test fixture using ephemeral browser Web Crypto ECDSA P-256 keys.',
          'No remote LLM inference was invoked for this deterministic run.',
        ],
        executionSteps: [...steps],
        participatingAgents: [],
      };

      setDecisions((prev) => [provisional, ...prev]);
      setActiveDecisionId(decisionId);

      const commitProgress = (patch: Partial<DecisionRecord> = {}) => {
        setDecisions((prev) =>
          prev.map((d) =>
            d.id === decisionId
              ? { ...d, ...patch, executionSteps: [...steps], updatedAt: new Date().toISOString() }
              : d,
          ),
        );
      };

      // Step 1: Request interpreted
      updateStep(0, 'active');
      commitProgress();
      await sleep(90);
      if (cancelledRef.current) return provisional;
      updateStep(0, 'completed', 'Parsed release-review decision request');
      commitProgress();

      // Step 2: Claims identified
      updateStep(1, 'active');
      commitProgress();
      await sleep(90);
      updateStep(1, 'completed', '2 claims required: release-integrity, security-clearance');
      commitProgress();

      // Step 3: Agents discovered
      updateStep(2, 'active');
      commitProgress();
      await sleep(90);
      logAuditEvent({
        type: 'AGENT_DISCOVERED',
        parentExecutionId: decisionId,
        result: 'OK',
        summary: `Discovered ${bundle.candidateAgents.length} candidate agents from peer manifests.`,
        payload: { candidates: bundle.candidateAgents.map((c) => c.id) },
      });
      updateStep(2, 'completed', `3 initial agents, ${bundle.candidateAgents.length} repair candidates`);
      commitProgress();

      // Step 4: Evidence acquired
      updateStep(3, 'active');
      commitProgress();
      await sleep(110);
      for (const r of bundle.initialReceipts) {
        logAuditEvent({
          type: 'EVIDENCE_RECEIVED',
          agentId: r.agentId,
          parentExecutionId: decisionId,
          evidenceId: r.receiptId,
          result: 'OK',
          summary: `Received signed receipt ${r.receiptId} citing ${r.evidenceRoots.join(', ')}.`,
          payload: { receiptId: r.receiptId, artifactId: r.artifactId, roots: r.evidenceRoots },
        });
      }
      updateStep(3, 'completed', `${bundle.initialReceipts.length} signed evidence receipts collected`);
      commitProgress({
        receipts: bundle.initialReceipts,
        participatingAgents: [...new Set(bundle.initialReceipts.map((r) => r.agentId))],
      });

      // Step 5: Receipts validated
      updateStep(4, 'active');
      commitProgress();
      const validatedReceipts: EvidenceReceipt[] = [];
      for (const r of bundle.initialReceipts) {
        const ver = await verifyEvidenceReceipt(r, { trustedKeys: bundle.trustedKeys });
        validatedReceipts.push({ ...r, provenanceAncestry: ver.ancestryState });
        logAuditEvent({
          type: ver.admissible ? 'RECEIPT_VALIDATED' : 'RECEIPT_REJECTED',
          agentId: r.agentId,
          parentExecutionId: decisionId,
          evidenceId: r.receiptId,
          result: ver.admissible ? 'OK' : 'WARN',
          summary: `${r.receiptId}: sig=${ver.checks.signature.status}, issuer=${ver.checks.publisherIdentity.status}, state=${ver.ancestryState}`,
          payload: { receiptId: r.receiptId, ancestryState: ver.ancestryState, admissible: ver.admissible },
        });
      }
      updateStep(4, 'completed', `${validatedReceipts.length}/${bundle.initialReceipts.length} signatures verified`);
      commitProgress({ receipts: validatedReceipts });

      // Step 6: Dependencies constructed
      updateStep(5, 'active');
      commitProgress();
      await sleep(80);
      const interimEval = evaluateDecision(bundle.policy, validatedReceipts, {
        decisionId,
        decisionTitle: bundle.title,
      });
      if (interimEval.graph.sharedRoots.length > 0) {
        logAuditEvent({
          type: 'DEPENDENCY_DETECTED',
          parentExecutionId: decisionId,
          result: 'WARN',
          summary: `Shared root detected: ${interimEval.graph.sharedRoots[0]!.label} (${interimEval.graph.sharedRoots[0]!.affectedAgentIds.length} agents).`,
          payload: {
            sharedRoots: interimEval.graph.sharedRoots.map((s) => ({
              rootId: s.rootId,
              kind: s.kind,
              agents: s.affectedAgentIds,
            })),
          },
        });
      }
      updateStep(5, 'completed', `${interimEval.graph.sharedRoots.length} shared dependencies detected`);
      commitProgress({ graph: interimEval.graph });

      // Step 7: Contingency analysis performed
      updateStep(6, 'active');
      commitProgress();
      await sleep(90);
      logAuditEvent({
        type: 'CONTINGENCY_EXECUTED',
        parentExecutionId: decisionId,
        result: interimEval.contingency.resilienceMargin !== null && interimEval.contingency.resilienceMargin < bundle.policy.requiredResilienceMargin ? 'WARN' : 'OK',
        summary: `N−1 margin R=${interimEval.contingency.resilienceMargin ?? 'none'}, ${interimEval.contingency.minimalCutSets.length} minimal cut set(s).`,
        payload: {
          baselineSupported: interimEval.contingency.baselineSupported,
          resilienceMargin: interimEval.contingency.resilienceMargin,
          cutSets: interimEval.contingency.minimalCutSets.map((c) => c.members),
        },
      });
      updateStep(
        6,
        'completed',
        `R=${interimEval.contingency.resilienceMargin ?? 'N/A'}, ${interimEval.contingency.minimalCutSets.length} minimal cut set(s)`,
      );
      commitProgress({ contingency: interimEval.contingency });

      // Step 8: Repair pending (user-triggered in Agent Discovery with consent)
      updateStep(
        7,
        interimEval.outcome === 'ALLOW' ? 'completed' : 'pending',
        interimEval.outcome === 'ALLOW'
          ? 'No repair needed'
          : 'Awaiting user consent in Agent Discovery',
      );
      commitProgress();

      // Step 9: Decision evaluated
      updateStep(8, 'active');
      commitProgress();
      await sleep(60);
      logAuditEvent({
        type: 'DECISION_EVALUATED',
        parentExecutionId: decisionId,
        result: interimEval.outcome === 'ALLOW' ? 'OK' : interimEval.outcome === 'QUARANTINE' ? 'WARN' : 'ERROR',
        summary: `Decision evaluated: ${interimEval.outcome}. ${interimEval.reasons[0] ?? ''}`,
        payload: {
          outcome: interimEval.outcome,
          reasons: interimEval.reasons,
          requiredMargin: bundle.policy.requiredResilienceMargin,
        },
      });
      updateStep(8, 'completed', `Outcome: ${interimEval.outcome}`);

      const finalRecord: DecisionRecord = {
        ...provisional,
        updatedAt: new Date().toISOString(),
        receipts: validatedReceipts,
        participatingAgents: [...new Set(validatedReceipts.map((r) => r.agentId))],
        outcome: interimEval.outcome,
        outcomeReasons: interimEval.reasons,
        contingency: interimEval.contingency,
        graph: interimEval.graph,
        executionSteps: [...steps],
      };

      setDecisions((prev) => prev.map((d) => (d.id === decisionId ? finalRecord : d)));
      setIsRunning(false);
      return finalRecord;
    },
    [logAuditEvent, settings.defaultResilienceMargin],
  );

  const acquireCandidateEvidence = useCallback(
    async (decisionId: string, candidateId: string) => {
      const target = decisions.find((d) => d.id === decisionId);
      if (!target) return null;

      let bundle = fixtureBundleRef.current;
      if (!bundle) {
        bundle = await createReleaseReviewFixtureBundle(
          target.title,
          target.request,
          target.policy.requiredResilienceMargin,
        );
        fixtureBundleRef.current = bundle;
        setTrustedKeys(bundle.trustedKeys);
        setCandidateAgents(bundle.candidateAgents);
      }

      const candidate = bundle.candidateAgents.find((c) => c.id === candidateId);
      if (!candidate) return null;

      logAuditEvent({
        type: 'CONSENT_GRANTED',
        agentId: candidate.id,
        parentExecutionId: decisionId,
        result: 'OK',
        summary: `User consented to contact ${candidate.origin} for evidence acquisition.`,
        payload: { origin: candidate.origin, purpose: candidate.capability },
      });
      logAuditEvent({
        type: 'AGENT_INVOKED',
        agentId: candidate.id,
        parentExecutionId: decisionId,
        result: 'OK',
        summary: `[Controlled Demo Fixture] Invoked ${candidate.name} (${candidate.capability}).`,
      });

      // Strictly for Controlled Demo Mode — live peer repair uses acquireLivePeerEvidence().
      const receipt = await bundle.issueRepairReceipt(candidateId);
      const verification = await verifyEvidenceReceipt(receipt, {
        trustedKeys: bundle.trustedKeys,
      });
      const verifiedReceipt: EvidenceReceipt = {
        ...receipt,
        provenanceAncestry: verification.ancestryState,
      };

      logAuditEvent({
        type: verification.admissible ? 'RECEIPT_VALIDATED' : 'RECEIPT_REJECTED',
        agentId: candidate.id,
        parentExecutionId: decisionId,
        evidenceId: receipt.receiptId,
        result: verification.admissible ? 'OK' : 'WARN',
        summary: `${receipt.receiptId}: ${verification.admissible ? 'admitted' : 'not admitted as qualified'} (${verification.ancestryState}).`,
        payload: {
          receiptId: receipt.receiptId,
          ancestryState: verification.ancestryState,
          roots: receipt.evidenceRoots,
        },
      });

      const prevRoots = [...new Set(target.receipts.flatMap((r) => r.evidenceRoots))];
      const prevCritical = [...target.contingency.criticalDependencies];
      const prevMargin = target.contingency.resilienceMargin;
      const prevOutcome = target.outcome;

      const updatedReceipts = [...target.receipts, verifiedReceipt];
      const reEval = evaluateDecision(target.policy, updatedReceipts, {
        decisionId: target.id,
        decisionTitle: target.title,
        invalidatedIds: new Set(target.invalidatedRootIds),
      });

      const currRoots = [...new Set(updatedReceipts.filter((r) => r.evidenceRoots.length > 0).flatMap((r) => r.evidenceRoots))];
      const currCritical = [...reEval.contingency.criticalDependencies];
      const repairEffective =
        verification.admissible &&
        ((reEval.contingency.resilienceMargin ?? 0) > (prevMargin ?? 0) ||
          currCritical.length < prevCritical.length);

      const note = !verification.admissible
        ? `Receipt returned but NOT admitted (${verification.ancestryState}); contingency margin unchanged.`
        : repairEffective
          ? `Validated receipt reduced critical dependencies (${prevCritical.length} → ${currCritical.length}) and updated margin R=${prevMargin ?? 'N/A'} → R=${reEval.contingency.resilienceMargin ?? 'N/A'}.`
          : `Validated receipt admitted, but overlapping or partial coverage did not increase integer resilience margin.`;

      const repairRecord = {
        id: `rep-${Date.now().toString(36).slice(-5)}`,
        timestamp: new Date().toISOString(),
        candidateAgentId: candidate.id,
        candidateAgentName: candidate.name,
        receiptId: receipt.receiptId,
        previousQualifiedRoots: prevRoots,
        currentQualifiedRoots: currRoots,
        previousCriticalDeps: prevCritical,
        remainingCriticalDeps: currCritical,
        previousMargin: prevMargin,
        currentMargin: reEval.contingency.resilienceMargin,
        previousOutcome: prevOutcome,
        currentOutcome: reEval.outcome,
        repairEffective,
        note,
      };

      const updatedSteps = target.executionSteps.map((s) =>
        s.id === 8
          ? {
            ...s,
            status: repairEffective ? ('completed' as const) : ('active' as const),
            detail: repairEffective ? `Repaired via ${candidate.name}` : note,
            timestamp: new Date().toISOString(),
          }
          : s.id === 9
            ? {
              ...s,
              status: 'completed' as const,
              detail: `Re-evaluated: ${reEval.outcome}`,
              timestamp: new Date().toISOString(),
            }
            : s,
      );

      setDecisions((prev) =>
        prev.map((d) =>
          d.id === decisionId
            ? {
              ...d,
              updatedAt: new Date().toISOString(),
              receipts: updatedReceipts,
              participatingAgents: [...new Set(updatedReceipts.map((r) => r.agentId))],
              outcome: reEval.outcome,
              outcomeReasons: reEval.reasons,
              contingency: reEval.contingency,
              graph: reEval.graph,
              repairHistory: [repairRecord, ...d.repairHistory],
              executionSteps: updatedSteps,
            }
            : d,
        ),
      );

      logAuditEvent({
        type: 'CONTINGENCY_EXECUTED',
        parentExecutionId: decisionId,
        result: repairEffective ? 'OK' : 'WARN',
        summary: `Post-repair contingency: R=${reEval.contingency.resilienceMargin ?? 'N/A'}, outcome=${reEval.outcome}.`,
      });

      return { receipt: verifiedReceipt, repairEffective, note };
    },
    [decisions, logAuditEvent],
  );

  /**
   * Live cross-origin peer evidence acquisition via the deployed iframe postMessage bridge.
   * NEVER silently falls back to fixture-generated receipts on failure.
   * Ephemeral session keys returned by static peers are tagged EPHEMERAL_SESSION_KEY / SELF_DECLARED
   * and are never misrepresented as verified pinned publisher identities.
   */
  const acquireLivePeerEvidence = useCallback(
    async (
      decisionId: string,
      options: { peerUrl: string; artifactVersion: 'version-a' | 'version-b' | 'version-c'; userConsented: boolean },
    ) => {
      const target = decisions.find((d) => d.id === decisionId);
      if (!target) return { ok: false as const, error: `Decision ${decisionId} not found.` };
      if (!options.userConsented) {
        logAuditEvent({
          type: 'CONSENT_DENIED',
          parentExecutionId: decisionId,
          result: 'WARN',
          summary: `Consent denied for live peer invocation to ${options.peerUrl}.`,
        });
        return { ok: false as const, error: 'Explicit visitor consent is required before invoking an external peer.' };
      }

      const normalizedUrl = options.peerUrl.endsWith('/') ? options.peerUrl : `${options.peerUrl}/`;
      let peerOrigin: string;
      try {
        peerOrigin = new URL(normalizedUrl).origin;
      } catch {
        return { ok: false as const, error: `Invalid peer URL: ${options.peerUrl}` };
      }

      // 1. Fetch & validate remote peer manifest before opening the iframe bridge
      try {
        const manifestRes = await fetch(`${normalizedUrl}agent-manifest.json`, { method: 'GET' });
        if (!manifestRes.ok) {
          throw new Error(`Manifest fetch returned HTTP ${manifestRes.status}`);
        }
        const manifestJson = await manifestRes.json();
        const manifestCheck = validatePeerManifest(manifestJson);
        if (!manifestCheck.valid) {
          const msg = `Peer manifest rejected: ${manifestCheck.errors.join('; ')}`;
          logAuditEvent({ type: 'RECEIPT_REJECTED', parentExecutionId: decisionId, result: 'ERROR', summary: msg });
          return { ok: false as const, error: msg };
        }
      } catch (err) {
        const msg = `Live peer discovery failed for ${normalizedUrl}: ${err instanceof Error ? err.message : 'network error'}. No fixture fallback used.`;
        logAuditEvent({ type: 'RECEIPT_REJECTED', parentExecutionId: decisionId, result: 'ERROR', summary: msg });
        return { ok: false as const, error: msg };
      }

      logAuditEvent({
        type: 'CONSENT_GRANTED',
        parentExecutionId: decisionId,
        result: 'OK',
        summary: `Consented to live peer action get_evidence_receipt on ${normalizedUrl} (${options.artifactVersion}).`,
      });

      // 2. Invoke live peer action via hardened iframe postMessage bridge
      const invokeRes = await invokePeerActionViaFrame(
        normalizedUrl,
        'get_evidence_receipt',
        { version: options.artifactVersion },
        { userConsented: true, timeoutMs: settings.timeoutSeconds * 1000 },
      );

      if (!invokeRes.ok || !invokeRes.result || typeof invokeRes.result !== 'object') {
        const msg = `Live peer invocation failed: ${invokeRes.error ?? 'empty response'}. No fixture fallback used.`;
        logAuditEvent({ type: 'RECEIPT_REJECTED', parentExecutionId: decisionId, result: 'ERROR', summary: msg });
        return { ok: false as const, error: msg };
      }

      const resultObj = invokeRes.result as { ok?: boolean; error?: string; receipt?: EvidenceReceipt; publicJwk?: JsonWebKey };
      if (!resultObj.ok || !resultObj.receipt) {
        const msg = `Peer returned error or missing receipt: ${resultObj.error ?? 'missing receipt'}.`;
        logAuditEvent({ type: 'RECEIPT_REJECTED', parentExecutionId: decisionId, result: 'ERROR', summary: msg });
        return { ok: false as const, error: msg };
      }

      // 3. Verify receipt with pinned-key registry (expected publisher determined by peer endpoint, NOT self-asserted receipt!)
      const expectedPublisher = normalizedUrl.includes('/verification-peer')
        ? 'pub:independent-verification-peer'
        : normalizedUrl.includes('/evidence-peer')
          ? 'pub:evidence-acquisition-peer'
          : '';
      const trustCheck = await verifyPeerReceiptWithPinnedTrust(
        resultObj.receipt,
        peerOrigin,
        {
          originBindings: expectedPublisher ? { [peerOrigin]: expectedPublisher } : {},
          keys: trustedKeys,
        },
        resultObj.publicJwk,
        {
          allowEphemeralSessionKey: true,
          expectedClaimScope: `n1-release-fixture:${options.artifactVersion}`,
        },
      );

      if (!trustCheck.accepted || !trustCheck.receipt) {
        const msg = `Live peer receipt rejected: ${trustCheck.reason}`;
        logAuditEvent({
          type: 'RECEIPT_REJECTED',
          parentExecutionId: decisionId,
          evidenceId: resultObj.receipt.receiptId,
          result: 'ERROR',
          summary: msg,
        });
        return { ok: false as const, error: msg };
      }

      const acceptedReceipt = trustCheck.receipt;
      const updatedReceipts = [...target.receipts, acceptedReceipt];
      const reEval = evaluateDecision(target.policy, updatedReceipts, {
        decisionId: target.id,
        decisionTitle: target.title,
        invalidatedIds: new Set(target.invalidatedRootIds),
      });

      const note = `${trustCheck.reason} Policy re-evaluated: ${target.outcome} → ${reEval.outcome} (polarity: ${acceptedReceipt.proposition.polarity}).`;

      setDecisions((prev) =>
        prev.map((d) =>
          d.id === decisionId
            ? {
              ...d,
              updatedAt: new Date().toISOString(),
              receipts: updatedReceipts,
              participatingAgents: [...new Set(updatedReceipts.map((r) => r.agentId))],
              outcome: reEval.outcome,
              outcomeReasons: reEval.reasons,
              contingency: reEval.contingency,
              graph: reEval.graph,
            }
            : d,
        ),
      );

      logAuditEvent({
        type: 'RECEIPT_VALIDATED',
        agentId: acceptedReceipt.agentId,
        parentExecutionId: decisionId,
        evidenceId: acceptedReceipt.receiptId,
        result: trustCheck.trustTier === 'PINNED_PUBLISHER' ? 'OK' : 'WARN',
        summary: `Live peer receipt ${acceptedReceipt.receiptId} (${trustCheck.trustTier}): ${acceptedReceipt.proposition.polarity}.`,
        payload: { requestId: invokeRes.requestId, trustTier: trustCheck.trustTier, peerOrigin },
      });

      return {
        ok: true as const,
        receipt: acceptedReceipt,
        trustTier: trustCheck.trustTier,
        requestId: invokeRes.requestId,
        note,
      };
    },
    [decisions, logAuditEvent, settings.timeoutSeconds, trustedKeys],
  );

  const recallEvidence = useCallback(
    (targetId: string) => {
      const { updatedDecisions, impacts } = invalidateEvidence(targetId, decisions);
      setDecisions(updatedDecisions);
      for (const imp of impacts) {
        logAuditEvent({
          type: 'EVIDENCE_INVALIDATED',
          parentExecutionId: imp.decisionId,
          evidenceId: targetId,
          result: imp.newOutcome === 'ALLOW' ? 'WARN' : 'ERROR',
          summary: `Invalidated ${targetId}: ${imp.previousOutcome} → ${imp.newOutcome} (R=${imp.previousMargin ?? 'N/A'} → ${imp.newMargin ?? 'N/A'}).`,
          payload: { ...imp },
        });
      }
    },
    [decisions, logAuditEvent],
  );

  const updateProviderConfig = useCallback((patch: Partial<ProviderConfig>) => {
    setProviderConfig((prev) => ({
      ...prev,
      ...patch,
      status:
        patch.provider !== undefined || patch.apiKeyInMemory !== undefined || patch.endpointUrl !== undefined
          ? 'not-configured'
          : (patch.status ?? prev.status),
    }));
  }, []);

  const testProviderConnection = useCallback(async () => {
    if (providerConfig.provider === 'none') {
      setProviderConfig((prev) => ({
        ...prev,
        status: 'not-configured',
        lastError: 'Select a hosted inference provider (Mozilla Otari, OpenRouter, or custom HTTPS endpoint).',
        lastCheckedAt: new Date().toISOString(),
      }));
      return;
    }
    if (!providerConfig.apiKeyInMemory.trim()) {
      setProviderConfig((prev) => ({
        ...prev,
        status: 'error',
        lastError: 'An API key is required for hosted inference. Keys remain in memory only and are never saved.',
        lastCheckedAt: new Date().toISOString(),
      }));
      return;
    }
    const baseUrl =
      providerConfig.provider === 'openrouter'
        ? 'https://openrouter.ai/api/v1/models'
        : providerConfig.provider === 'mozilla-otari'
          ? 'https://api.otari.ai/api/v1/models'
          : providerConfig.endpointUrl.trim();
    if (!baseUrl.startsWith('https://')) {
      setProviderConfig((prev) => ({
        ...prev,
        status: 'error',
        lastError: 'Only HTTPS endpoints are permitted. Localhost/Ollama endpoints are disallowed by policy.',
        lastCheckedAt: new Date().toISOString(),
      }));
      return;
    }
    setProviderConfig((prev) => ({ ...prev, status: 'testing', lastError: null }));
    try {
      const res = await fetch(baseUrl, {
        method: 'GET',
        headers: { Authorization: `Bearer ${providerConfig.apiKeyInMemory}` },
      });
      if (res.ok) {
        setProviderConfig((prev) => ({
          ...prev,
          status: 'connected',
          lastCheckedAt: new Date().toISOString(),
          lastError: null,
        }));
      } else {
        setProviderConfig((prev) => ({
          ...prev,
          status: 'error',
          lastCheckedAt: new Date().toISOString(),
          lastError: `Endpoint returned HTTP ${res.status}. Verify key and CORS permissions.`,
        }));
      }
    } catch (err) {
      setProviderConfig((prev) => ({
        ...prev,
        status: 'error',
        lastCheckedAt: new Date().toISOString(),
        lastError: `Connection failed: ${err instanceof Error ? err.message : 'network/CORS error'}. Deterministic engines remain available without LLM inference.`,
      }));
    }
  }, [providerConfig]);

  const updateSettings = useCallback((patch: Partial<VerificationSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const clearSessionData = useCallback(() => {
    setDecisions([]);
    setActiveDecisionId(null);
    setAuditEvents([]);
    setTrustedKeys([]);
    setCandidateAgents([]);
    setSampleInvalidReceipt(null);
    fixtureBundleRef.current = null;
    try {
      sessionStorage.removeItem(STORAGE_KEY_DECISIONS);
      sessionStorage.removeItem(STORAGE_KEY_AUDIT);
    } catch {
      // ignore
    }
  }, []);

  const exportAllSessionData = useCallback(() => {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        protocolVersion: '1.0.0',
        decisions,
        auditEvents,
        settings,
      },
      null,
      2,
    );
  }, [decisions, auditEvents, settings]);

  const activeDecision = decisions.find((d) => d.id === activeDecisionId) ?? decisions[0] ?? null;

  const rankedCandidates =
    activeDecision && candidateAgents.length > 0
      ? rankEvidenceCandidates(candidateAgents, activeDecision.receipts, activeDecision.contingency)
      : [];

  return (
    <N1StoreContext.Provider
      value={{
        decisions,
        activeDecisionId: activeDecision?.id ?? null,
        activeDecision,
        auditEvents,
        trustedKeys,
        candidateAgents,
        rankedCandidates,
        sampleInvalidReceipt,
        isRunning,
        providerConfig,
        settings,
        setActiveDecisionId,
        runControlledFixtureAnalysis,
        runLiveGitHubAnalysis,
        liveGitHubMetrics,
        cancelActiveRun,
        acquireCandidateEvidence,
        acquireLivePeerEvidence,
        recallEvidence,
        updateProviderConfig,
        testProviderConnection,
        updateSettings,
        logAuditEvent,
        clearSessionData,
        restoreSnapshot(data) {
          clearSessionData();
          setLiveGitHubMetrics(null);
          setDecisions(data.decisions);
          setActiveDecisionId(data.decisions[0]?.id ?? null);
          setAuditEvents(data.auditEvents);
          setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
        },
        exportAllSessionData,
      }}
    >
      {children}
    </N1StoreContext.Provider>
  );
}

export function useN1Store() {
  const ctx = useContext(N1StoreContext);
  if (!ctx) throw new Error('useN1Store must be used inside N1StoreProvider');
  return ctx;
}
