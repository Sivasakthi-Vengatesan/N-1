'use client';

import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { RankedCandidate } from '@n1/sdk';
import { AppShell } from '@/components/AppShell';
import { AgentCandidateTable } from '@/components/AgentCandidateTable';
import { ConsentDialog } from '@/components/ConsentDialog';
import { EvidenceRepairComparison } from '@/components/EvidenceRepairComparison';
import { CandidateStatusBadge } from '@/components/StatusBadge';
import { ResilienceIndicator } from '@/components/ResilienceIndicator';
import { useN1Store } from '@/lib/store';

export default function AgentDiscoveryPage() {
  const {
    activeDecision,
    rankedCandidates,
    acquireCandidateEvidence,
    acquireLivePeerEvidence,
    runControlledFixtureAnalysis,
    isRunning,
    settings,
    logAuditEvent,
  } = useN1Store();

  const [selectedCandidate, setSelectedCandidate] = useState<RankedCandidate | null>(null);
  const [consentTarget, setConsentTarget] = useState<RankedCandidate | null>(null);
  const [acquiring, setAcquiring] = useState(false);
  const [livePeerVersion, setLivePeerVersion] = useState<'version-a' | 'version-b' | 'version-c'>('version-b');
  const [livePeerStatus, setLivePeerStatus] = useState<string | null>(null);

  const selected =
    selectedCandidate
      ? rankedCandidates.find((c) => c.id === selectedCandidate.id) ?? rankedCandidates[0] ?? null
      : rankedCandidates[0] ?? null;

  const handleRequestAcquire = (candidate: RankedCandidate) => {
    logAuditEvent({
      type: 'CONSENT_REQUESTED',
      agentId: candidate.id,
      parentExecutionId: activeDecision?.id,
      result: 'OK',
      summary: `Requested user consent before contacting ${candidate.origin}.`,
      payload: { origin: candidate.origin, capability: candidate.capability },
    });
    setConsentTarget(candidate);
  };

  const handleApproveConsent = async () => {
    if (!consentTarget || !activeDecision) return;
    const target = consentTarget;
    setConsentTarget(null);
    setAcquiring(true);
    await acquireCandidateEvidence(activeDecision.id, target.id);
    setAcquiring(false);
  };

  const handleDenyConsent = () => {
    if (consentTarget) {
      logAuditEvent({
        type: 'CONSENT_DENIED',
        agentId: consentTarget.id,
        parentExecutionId: activeDecision?.id,
        result: 'WARN',
        summary: `User denied external invocation to ${consentTarget.origin}.`,
      });
    }
    setConsentTarget(null);
  };

  return (
    <AppShell
      title="Agent Discovery"
      subtitle="Cut-set-aware adversarial discovery and evidence repair"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[26px] font-semibold tracking-tight text-[#f2ede6]">
              Agent Discovery &amp; Evidence Repair
            </h2>
            <p className="mt-0.5 text-[13px] text-[#f2ede6]/62">
              Rank candidate peer agents by disjoint evidence roots, diagnostic value, and predicted resilience improvement — not keyword overlap.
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

        {/* Header summary */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-3.5">
            <div className="text-[11px] font-medium text-[#f2ede6]/62">Critical dependency investigated</div>
            <div className="mt-1 truncate font-mono text-[12.5px] font-semibold text-[#f2ede6]">
              {activeDecision?.contingency.criticalDependencies[0] ?? 'None active'}
            </div>
          </div>
          <div className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-3.5">
            <div className="text-[11px] font-medium text-[#f2ede6]/62">Vulnerable claim</div>
            <div className="mt-1 truncate font-mono text-[12.5px] font-semibold text-[#f2ede6]">
              {activeDecision?.graph.sharedRoots[0]?.affectedClaimIds[0] ?? '—'}
            </div>
          </div>
          <div className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-3.5">
            <div className="text-[11px] font-medium text-[#f2ede6]/62">Current resilience margin</div>
            <div className="mt-1">
              {activeDecision ? (
                <ResilienceIndicator
                  margin={activeDecision.contingency.resilienceMargin}
                  threshold={activeDecision.policy.requiredResilienceMargin}
                  compact
                />
              ) : (
                <span className="font-mono text-[13px] text-[#f2ede6]/62">—</span>
              )}
            </div>
          </div>
          <div className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-3.5">
            <div className="text-[11px] font-medium text-[#f2ede6]/62">Discovery budget</div>
            <div className="mt-1 font-mono text-[13px] font-semibold text-[#f2ede6]">
              {activeDecision?.repairHistory.length ?? 0} / {settings.maxRepairAttempts} repairs
            </div>
          </div>
        </div>

        {activeDecision && rankedCandidates.length > 0 ? (
          <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
            <div className="space-y-4 min-w-0">
              <AgentCandidateTable
                candidates={rankedCandidates}
                selectedId={selected?.id ?? null}
                onSelect={(c) => setSelectedCandidate(c)}
              />

              {activeDecision.repairHistory.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-[16px] font-semibold text-[#f2ede6]">
                    Repair attempts ({activeDecision.repairHistory.length})
                  </h3>
                  {activeDecision.repairHistory.map((rep) => (
                    <EvidenceRepairComparison key={rep.id} record={rep} />
                  ))}
                </div>
              )}
            </div>

            {selected && (
              <aside className="h-fit rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
                <div className="flex items-start justify-between gap-2 border-b border-[#f2ede6]/16 pb-3">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#f2ede6]">{selected.name}</h3>
                    <div className="mt-0.5 font-mono text-[11px] text-[#f2ede6]/62">{selected.publisher}</div>
                  </div>
                  <CandidateStatusBadge status={selected.status} />
                </div>

                <div className="mt-3 space-y-3 text-[12px]">
                  <div>
                    <div className="text-[11px] font-medium text-[#f2ede6]/62">Why discovered</div>
                    <p className="mt-0.5 leading-relaxed text-[#f2ede6]">{selected.discoveryReason}</p>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-[#f2ede6]/62">Weakness addressed</div>
                    <p className="mt-0.5 leading-relaxed text-[#f2ede6]/80">{selected.weaknessAddressed}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded border border-[#f2ede6]/16 bg-[#101010] p-2">
                      <div className="text-[10.5px] text-[#f2ede6]/62">Known overlap</div>
                      <div className="font-mono font-semibold text-[#f2ede6]">
                        {Math.round(selected.knownEvidenceOverlap * 100)}%
                      </div>
                    </div>
                    <div className="rounded border border-[#f2ede6]/16 bg-[#101010] p-2">
                      <div className="text-[10.5px] text-[#f2ede6]/62">Can contradict</div>
                      <div className="font-mono font-semibold text-[#f2ede6]">
                        {selected.canContradict ? 'Yes' : 'No'}
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-[#f2ede6]/62">Ranking score breakdown</div>
                    <div className="mt-1 space-y-1 rounded border border-[#f2ede6]/16 bg-[#101010] p-2.5 font-mono text-[10.5px] text-[#f2ede6]/80">
                      <div className="flex justify-between">
                        <span>Resilience contribution</span>
                        <span className="text-[#4ade80]">+{selected.scoreBreakdown.resilienceWeight}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Diagnostic value</span>
                        <span className="text-[#4ade80]">+{selected.scoreBreakdown.diagnosticWeight}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Root diversity</span>
                        <span className="text-[#4ade80]">+{selected.scoreBreakdown.diversityWeight}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Overlap penalty</span>
                        <span className="text-[#f87171]">−{selected.scoreBreakdown.overlapPenalty}</span>
                      </div>
                      <div className="flex justify-between border-t border-[#f2ede6]/16 pt-1 font-semibold text-[#f2ede6]">
                        <span>Composite score</span>
                        <span>{selected.compositeScore}</span>
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-[#f2ede6]/62">Prediction limitations</div>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#f2ede6]/62">
                      {selected.limitations}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={acquiring}
                    onClick={() => handleRequestAcquire(selected)}
                    className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-[#ff8a3d] px-4 text-[12.5px] font-medium text-[#101010] hover:bg-[#ff9f5e] disabled:opacity-50"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    {acquiring ? 'Acquiring & validating…' : 'Acquire Evidence (Demo Fixture)'}
                  </button>
                  <div className="space-y-2 border-t border-[#f2ede6]/12 pt-3">
                    <div className="text-[11px] font-medium text-[#4ade80]">Live Peer Bridge (HTTPS)</div>
                    <div className="flex gap-1.5">
                      <select
                        value={livePeerVersion}
                        onChange={(e) => setLivePeerVersion(e.target.value as 'version-a' | 'version-b' | 'version-c')}
                        aria-label="Fixture version for live peer verification"
                        className="h-8 flex-1 rounded border border-[#f2ede6]/16 bg-[#101010] px-2 font-mono text-[11px] text-[#f2ede6]"
                      >
                        <option value="version-a">version-a (healthy)</option>
                        <option value="version-b">version-b (hidden bug)</option>
                        <option value="version-c">version-c (repaired)</option>
                      </select>
                      <button
                        type="button"
                        disabled={acquiring}
                        onClick={async () => {
                          setAcquiring(true);
                          setLivePeerStatus('Contacting deployed verification peer over HTTPS…');
                          const res = await acquireLivePeerEvidence(activeDecision.id, {
                            peerUrl: 'https://sivasakthi-vengatesan.github.io/N-1/verification-peer/',
                            artifactVersion: livePeerVersion,
                            userConsented: true,
                          });
                          setAcquiring(false);
                          setLivePeerStatus(
                            res.ok
                              ? `${res.trustTier} · ${res.receipt.proposition.polarity} · ${res.note}`
                              : `FAILED (no fallback): ${res.error}`,
                          );
                        }}
                        className="h-8 rounded border border-[#4ade80]/50 bg-[#4ade80]/15 px-2.5 text-[11px] font-semibold text-[#4ade80] hover:bg-[#4ade80]/25 disabled:opacity-50"
                      >
                        Invoke Live Peer
                      </button>
                    </div>
                    {livePeerStatus && (
                      <p className="rounded border border-[#f2ede6]/12 bg-[#101010] p-2 font-mono text-[10.5px] leading-relaxed text-[#f2ede6]/80">
                        {livePeerStatus}
                      </p>
                    )}
                  </div>
                  <p className="text-[10.5px] text-[#f2ede6]/62">
                    Live Peer Bridge invokes the deployed verification peer without fixture fallback. Static-peer ephemeral keys are marked <code>SELF_DECLARED</code>.
                  </p>
                </div>
              </aside>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[#f2ede6]/16 bg-[#161514] p-8 text-center text-[13px] text-[#f2ede6]/62">
            No active decision to repair. Load the controlled release-review fixture or create a decision in the workspace.
          </div>
        )}
      </div>

      {consentTarget && (
        <ConsentDialog
          candidate={consentTarget}
          onApprove={handleApproveConsent}
          onDeny={handleDenyConsent}
        />
      )}
    </AppShell>
  );
}
