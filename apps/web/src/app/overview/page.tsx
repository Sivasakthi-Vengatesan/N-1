'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, Play, Plus, ShieldAlert } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { OutcomeBadge } from '@/components/StatusBadge';
import { ResilienceIndicator } from '@/components/ResilienceIndicator';
import { useN1Store } from '@/lib/store';
import { formatRelativeTime } from '@/lib/format';

export default function OverviewPage() {
  const {
    decisions,
    auditEvents,
    setActiveDecisionId,
    runControlledFixtureAnalysis,
    isRunning,
  } = useN1Store();
  const [filterMode, setFilterMode] = useState<'all' | 'review' | 'allow'>('all');

  const filteredDecisions = decisions.filter((d) => {
    if (filterMode === 'review') return d.outcome !== 'ALLOW';
    if (filterMode === 'allow') return d.outcome === 'ALLOW';
    return true;
  });

  const totalSharedDeps = decisions.reduce((sum, d) => sum + d.graph.sharedRoots.length, 0);
  const requiringReview = decisions.filter((d) => d.outcome !== 'ALLOW').length;
  const satisfyingPolicy = decisions.filter((d) => d.outcome === 'ALLOW').length;

  const criticalDeps = decisions.flatMap((d) =>
    d.graph.sharedRoots.map((sr) => ({
      decisionId: d.id,
      decisionTitle: d.title,
      ...sr,
    })),
  );

  const evidenceChanges = auditEvents
    .filter((e) =>
      [
        'EVIDENCE_RECEIVED',
        'RECEIPT_VALIDATED',
        'RECEIPT_REJECTED',
        'EVIDENCE_INVALIDATED',
        'DEPENDENCY_DETECTED',
      ].includes(e.type),
    )
    .slice(0, 8);

  return (
    <AppShell
      title="Overview"
      subtitle="Operational summary from stored execution results"
      rightSlot={
        <div className="flex items-center gap-2">
          <select
            value={filterMode}
            onChange={(e) => setFilterMode(e.target.value as 'all' | 'review' | 'allow')}
            aria-label="Filter decisions"
            className="h-8 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2 text-[12px] text-[#f2ede6]"
          >
            <option value="all">Session: All</option>
            <option value="review">Requires review</option>
            <option value="allow">Satisfies policy</option>
          </select>
          <Link
            href="/workspace"
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#ff8a3d] px-2.5 text-[12px] font-medium text-[#101010] hover:bg-[#ff9f5e]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Decision
          </Link>
        </div>
      }
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-[26px] font-semibold tracking-tight text-[#f2ede6]">Overview</h2>
            <p className="mt-1 text-[13px] text-[#f2ede6]/62">
              All metrics are computed strictly from decision records stored in this browser session.
            </p>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Summary metrics">
          {[
            { label: 'Decisions analysed', value: decisions.length, tone: 'text-[#f2ede6]' },
            {
              label: 'Shared dependencies detected',
              value: totalSharedDeps,
              tone: totalSharedDeps > 0 ? 'text-[#ff8a3d]' : 'text-[#f2ede6]',
            },
            {
              label: 'Decisions requiring review',
              value: requiringReview,
              tone: requiringReview > 0 ? 'text-[#ff8a3d]' : 'text-[#f2ede6]',
            },
            {
              label: 'Satisfying resilience policies',
              value: satisfyingPolicy,
              tone: satisfyingPolicy > 0 ? 'text-[#4ade80]' : 'text-[#f2ede6]',
            },
          ].map((m) => (
            <div
              key={m.label}
              className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4"
            >
              <div className="text-[12px] font-medium text-[#f2ede6]/62">{m.label}</div>
              <div className={`mt-2 font-mono text-[28px] font-semibold leading-none ${m.tone}`}>
                {m.value}
              </div>
            </div>
          ))}
        </section>

        {decisions.length === 0 ? (
          <section className="rounded-lg border border-dashed border-[#f2ede6]/16 bg-[#161514] p-10 text-center">
            <h3 className="text-[16px] font-semibold text-[#f2ede6]">No decisions analysed yet</h3>
            <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-[#f2ede6]/62">
              Create a decision request in the Decision Workspace, or run the controlled
              software-release-review test fixture to inspect real signed receipts and N−1
              contingency analysis.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/workspace"
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#ff8a3d] px-4 text-[13px] font-medium text-[#101010] hover:bg-[#ff9f5e]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create Decision
              </Link>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => runControlledFixtureAnalysis()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-4 text-[13px] font-medium text-[#f2ede6] hover:bg-[#1f1d1a] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {isRunning ? 'Running fixture…' : 'Run Release-Review Fixture'}
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Recent Decisions Table */}
            <section>
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-[16px] font-semibold text-[#f2ede6]">Recent Decisions</h3>
                <Link href="/decisions" className="text-[12px] font-medium text-[#ff8a3d] hover:underline">
                  View all reports
                </Link>
              </div>
              <div className="overflow-x-auto rounded-lg border border-[#f2ede6]/16 bg-[#161514]">
                <table className="w-full min-w-[720px] text-left text-[12.5px]">
                  <thead className="border-b border-[#f2ede6]/16 bg-[#101010] text-[11px] font-medium text-[#f2ede6]/62">
                    <tr>
                      <th className="px-4 py-2.5">Decision name</th>
                      <th className="px-4 py-2.5">Agents</th>
                      <th className="px-4 py-2.5">Qualified roots</th>
                      <th className="px-4 py-2.5">Resilience margin</th>
                      <th className="px-4 py-2.5">Policy outcome</th>
                      <th className="px-4 py-2.5">Last updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f2ede6]/12">
                    {filteredDecisions.map((d) => {
                      const roots = new Set(d.receipts.flatMap((r) => r.evidenceRoots));
                      return (
                        <tr key={d.id} className="hover:bg-[#101010]">
                          <td className="px-4 py-3">
                            <Link
                              href="/workspace"
                              onClick={() => setActiveDecisionId(d.id)}
                              className="font-medium text-[#f2ede6] hover:text-[#ff8a3d]"
                            >
                              {d.title}
                            </Link>
                            {d.isControlledFixture && (
                              <span className="ml-2 rounded bg-[#1f1d1a] px-1.5 py-0.5 text-[10px] text-[#f2ede6]/62">
                                Fixture
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-[12px] text-[#f2ede6]/80">
                            {d.participatingAgents.length}
                          </td>
                          <td className="px-4 py-3 font-mono text-[12px] text-[#f2ede6]/80">
                            {roots.size}
                          </td>
                          <td className="px-4 py-3">
                            <ResilienceIndicator
                              margin={d.contingency.resilienceMargin}
                              threshold={d.policy.requiredResilienceMargin}
                              compact
                            />
                          </td>
                          <td className="px-4 py-3">
                            <OutcomeBadge outcome={d.outcome} />
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-[#f2ede6]/62">
                            {formatRelativeTime(d.updatedAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Unresolved Critical Dependencies & Recent Evidence Changes */}
            <div className="grid gap-5 lg:grid-cols-2">
              <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold text-[#f2ede6]">
                    Unresolved Critical Dependencies
                  </h3>
                  <Link
                    href="/contingency"
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[#ff8a3d] hover:underline"
                  >
                    Open Lab
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
                {criticalDeps.length === 0 ? (
                  <p className="mt-3 text-[12.5px] text-[#f2ede6]/62">
                    No shared dependencies detected across analysed decisions.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-[#f2ede6]/12">
                    {criticalDeps.map((dep, idx) => (
                      <li key={`${dep.decisionId}-${dep.rootId}-${idx}`} className="flex items-start gap-2.5 py-2.5">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#ff8a3d]" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-mono text-[12px] font-medium text-[#f2ede6]">
                            {dep.label}
                          </div>
                          <div className="mt-0.5 text-[11.5px] text-[#f2ede6]/62">
                            {dep.affectedAgentIds.length} agents · {dep.kind} · {dep.decisionTitle}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold text-[#f2ede6]">
                    Recent Evidence Changes
                  </h3>
                  <Link href="/audit" className="text-[12px] font-medium text-[#ff8a3d] hover:underline">
                    Audit Log
                  </Link>
                </div>
                {evidenceChanges.length === 0 ? (
                  <p className="mt-3 text-[12.5px] text-[#f2ede6]/62">No evidence events recorded yet.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-[#f2ede6]/12">
                    {evidenceChanges.map((ev) => (
                      <li key={ev.id} className="py-2 text-[12px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-medium text-[#f2ede6]">
                            {ev.type}
                          </span>
                          <span className="font-mono text-[10.5px] text-[#f2ede6]/62">
                            {formatRelativeTime(ev.timestamp)}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11.5px] text-[#f2ede6]/62">{ev.summary}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
