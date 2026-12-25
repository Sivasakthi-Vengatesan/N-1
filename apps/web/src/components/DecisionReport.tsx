'use client';

import { Download, AlertTriangle } from 'lucide-react';
import type { DecisionRecord } from '@n1/sdk';
import { OutcomeBadge, VerificationBadge } from './StatusBadge';
import { ResilienceIndicator } from './ResilienceIndicator';
import { EvidenceDiversityIndicator } from './EvidenceDiversityIndicator';
import { downloadTextFile, formatShortHash, formatTimestamp } from '@/lib/format';

export function derivePolicyReportStatus(decision: DecisionRecord): {
  label: 'RESILIENT' | 'VULNERABLE' | 'INSUFFICIENT EVIDENCE' | 'CONFLICTING EVIDENCE' | 'REQUIRES HUMAN REVIEW';
  cls: string;
} {
  if (decision.graph.contradictions.length > 0) {
    return {
      label: 'CONFLICTING EVIDENCE',
      cls: 'border-[#f87171]/40 bg-[#f87171]/12 text-[#f87171]',
    };
  }
  if (!decision.contingency.baselineSupported) {
    return {
      label: 'INSUFFICIENT EVIDENCE',
      cls: 'border-[#f87171]/40 bg-[#f87171]/12 text-[#f87171]',
    };
  }
  if (decision.contingency.analysisCompleteness !== 'COMPLETE') {
    return {
      label: 'REQUIRES HUMAN REVIEW',
      cls: 'border-[#ff8a3d]/40 bg-[#ff8a3d]/12 text-[#ff8a3d]',
    };
  }
  const margin = decision.contingency.resilienceMargin ?? 0;
  if (margin >= decision.policy.requiredResilienceMargin && decision.outcome === 'ALLOW') {
    return {
      label: 'RESILIENT',
      cls: 'border-[#4ade80]/40 bg-[#4ade80]/12 text-[#4ade80]',
    };
  }
  if (margin === 1) {
    return {
      label: 'VULNERABLE',
      cls: 'border-[#ff8a3d]/40 bg-[#ff8a3d]/12 text-[#ff8a3d]',
    };
  }
  return {
    label: 'REQUIRES HUMAN REVIEW',
    cls: 'border-[#ff8a3d]/40 bg-[#ff8a3d]/12 text-[#ff8a3d]',
  };
}

export function DecisionReport({ decision }: { decision: DecisionRecord }) {
  const reportStatus = derivePolicyReportStatus(decision);
  const qualified = decision.receipts.filter(
    (r) => r.provenanceAncestry === 'VERIFIED' || r.provenanceAncestry === 'PARTIALLY_VERIFIED',
  );
  const contradictory = decision.receipts.filter((r) => r.proposition.polarity === 'CONTRADICTS');
  const unknown = decision.receipts.filter(
    (r) => r.evidenceRoots.length === 0 || r.provenanceAncestry === 'UNKNOWN',
  );
  const supportingAgents = new Set(
    decision.receipts.filter((r) => r.proposition.polarity === 'SUPPORTS').map((r) => r.agentId),
  ).size;
  const totalAgents = Math.max(1, decision.participatingAgents.length);
  const uniqueRoots = new Set(
    qualified.flatMap((r) => r.evidenceRoots.map((rt) => rt.trim().toLowerCase().replace(/\/+$/, ''))),
  ).size;
  const totalScenarios = decision.contingency.testedScenarios.length;
  const survivedPct = totalScenarios > 0
    ? Math.round((decision.contingency.survivingScenarios.length / totalScenarios) * 100)
    : 0;

  const exportMarkdown = () => {
    const md = [
      `# N−1 Decision Report: ${decision.title}`,
      '',
      `**Policy Status:** ${reportStatus.label} (${decision.outcome})`,
      `**Apparent Agent Agreement:** ${supportingAgents}/${totalAgents} agents`,
      `**Verified Independent Roots:** ${uniqueRoots}`,
      `**Resilience Margin:** R = ${decision.contingency.resilienceMargin ?? 'N/A'} (Required R ≥ ${decision.policy.requiredResilienceMargin})`,
      `**Contingencies Survived:** ${survivedPct}% (${decision.contingency.survivingScenarios.length}/${totalScenarios})`,
      `**Updated:** ${decision.updatedAt}`,
      decision.isControlledFixture ? `**Fixture Notice:** ${decision.fixtureLabel}` : '',
      '',
      '> A resilient decision satisfies the configured evidence policy under the modeled fault set. It is not guaranteed to be factually true.',
      '',
      '## Request',
      decision.request,
      '',
      '## Reasons',
      ...decision.outcomeReasons.map((r) => `- ${r}`),
      '',
      '## Minimal Cut Sets',
      ...decision.contingency.minimalCutSets.map((c) => `- {${c.members.join(', ')}} (size ${c.size})`),
      '',
      '## Limitations',
      ...decision.contingency.limitations.map((l) => `- ${l}`),
    ]
      .filter((line) => line !== undefined)
      .join('\n');
    downloadTextFile(`${decision.id}-report.md`, md, 'text/markdown');
  };

  return (
    <div className="space-y-5">
      {/* Principal Outcome Banner */}
      <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wide ${reportStatus.cls}`}>
                {reportStatus.label}
              </span>
              <OutcomeBadge outcome={decision.outcome} />
              <ResilienceIndicator
                margin={decision.contingency.resilienceMargin}
                threshold={decision.policy.requiredResilienceMargin}
              />
              {decision.isControlledFixture && (
                <span className="rounded border border-[#f2ede6]/16 bg-[#1f1d1a] px-2 py-0.5 text-[11px] font-medium text-[#f2ede6]/80">
                  Controlled Scenario — Not Live Data
                </span>
              )}
            </div>
            <h2 className="mt-2.5 text-[22px] font-semibold tracking-tight text-[#f2ede6]">
              {decision.title}
            </h2>
            <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-[#f2ede6]/80">
              {decision.outcomeReasons.join(' ')}
            </p>
            <p className="mt-2 flex items-center gap-1.5 text-[12px] text-[#f2ede6]/62">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#ff8a3d]" aria-hidden="true" />
              A resilient result means the configured evidence policy is satisfied under the modeled fault set; it does NOT guarantee factual truth or independently authorise an external action.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadTextFile(`${decision.id}-report.json`, JSON.stringify(decision, null, 2))}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2.5 text-[12px] font-medium text-[#f2ede6] hover:bg-[#1f1d1a]"
            >
              <Download className="h-3.5 w-3.5" />
              JSON report
            </button>
            <button
              type="button"
              onClick={exportMarkdown}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2.5 text-[12px] font-medium text-[#f2ede6] hover:bg-[#1f1d1a]"
            >
              <Download className="h-3.5 w-3.5" />
              Readable report
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(`${decision.id}-receipts.json`, JSON.stringify(decision.receipts, null, 2))
              }
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2.5 text-[12px] font-medium text-[#f2ede6] hover:bg-[#1f1d1a]"
            >
              <Download className="h-3.5 w-3.5" />
              Receipts
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(`${decision.id}-graph.json`, JSON.stringify(decision.graph, null, 2))
              }
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2.5 text-[12px] font-medium text-[#f2ede6] hover:bg-[#1f1d1a]"
            >
              <Download className="h-3.5 w-3.5" />
              Graph
            </button>
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          {/* Request & Policy */}
          <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
            <h3 className="text-[15px] font-semibold text-[#f2ede6]">Request &amp; configured requirements</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-[#f2ede6]/80">{decision.request}</p>
            <dl className="mt-3 grid gap-3 border-t border-[#f2ede6]/16 pt-3 text-[12px] sm:grid-cols-3">
              <div>
                <dt className="text-[#f2ede6]/62">Required resilience</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#f2ede6]">
                  R ≥ {decision.policy.requiredResilienceMargin}
                </dd>
              </div>
              <div>
                <dt className="text-[#f2ede6]/62">Unknown provenance</dt>
                <dd className="mt-0.5 font-mono text-[#f2ede6]">
                  {decision.policy.allowUnknownProvenance ? 'Allowed' : 'Disallowed'}
                </dd>
              </div>
              <div>
                <dt className="text-[#f2ede6]/62">Updated</dt>
                <dd className="mt-0.5 font-mono text-[#f2ede6]">{formatTimestamp(decision.updatedAt)}</dd>
              </div>
            </dl>
          </section>

          {/* Qualified evidence */}
          <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
            <h3 className="text-[15px] font-semibold text-[#f2ede6]">
              Qualified evidence ({qualified.length})
            </h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-[12px]">
                <thead className="border-b border-[#f2ede6]/16 text-[11px] font-medium text-[#f2ede6]/62">
                  <tr>
                    <th className="py-2 pr-3">Receipt</th>
                    <th className="py-2 pr-3">Agent</th>
                    <th className="py-2 pr-3">Evidence roots</th>
                    <th className="py-2 pr-3">Digest</th>
                    <th className="py-2">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f2ede6]/12">
                  {qualified.map((r) => (
                    <tr key={r.receiptId}>
                      <td className="py-2 pr-3 font-mono text-[11.5px] font-medium text-[#f2ede6]">{r.receiptId}</td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-[#f2ede6]/80">{r.agentId}</td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-[#f2ede6]/62">
                        {r.evidenceRoots.join(', ')}
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-[#f2ede6]/62">
                        {formatShortHash(r.contentDigest, 8)}
                      </td>
                      <td className="py-2">
                        <VerificationBadge state={r.provenanceAncestry ?? 'UNKNOWN'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Contradictions & Unknown Ancestry */}
          <div className="grid gap-4 sm:grid-cols-2">
            <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
              <h3 className="text-[14px] font-semibold text-[#f2ede6]">
                Contradictory evidence ({contradictory.length})
              </h3>
              <p className="mt-2 text-[12px] text-[#f2ede6]/62">
                {contradictory.length === 0
                  ? 'No contradictory receipts recorded for this decision.'
                  : contradictory.map((r) => `${r.receiptId}: ${r.proposition.statement}`).join(' ')}
              </p>
            </section>
            <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
              <h3 className="text-[14px] font-semibold text-[#f2ede6]">
                Unknown ancestry ({unknown.length})
              </h3>
              <p className="mt-2 text-[12px] text-[#f2ede6]/62">
                {unknown.length === 0
                  ? 'All submitted receipts declare upstream evidence roots.'
                  : `${unknown.map((r) => r.receiptId).join(', ')} lack declared roots and are excluded from qualified support.`}
              </p>
            </section>
          </div>

          {/* Minimal cut sets & limitations */}
          <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
            <h3 className="text-[15px] font-semibold text-[#f2ede6]">
              Contingency &amp; minimal cut sets ({decision.contingency.minimalCutSets.length})
            </h3>
            <ul className="mt-2.5 space-y-1.5 text-[12px]">
              {decision.contingency.minimalCutSets.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#f2ede6]/16 bg-[#101010] px-3 py-2"
                >
                  <code className="font-mono text-[11.5px] font-medium text-[#f2ede6]">
                    {`{${c.members.join(', ')}}`}
                  </code>
                  <span className="font-mono text-[11px] text-[#f2ede6]/62">
                    size {c.size} · {c.memberKind}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 border-t border-[#f2ede6]/16 pt-3">
              <h4 className="text-[12px] font-semibold text-[#f2ede6]">Analysis limitations</h4>
              <ul className="mt-1.5 space-y-1 text-[12px] text-[#f2ede6]/62">
                {decision.contingency.limitations.map((lim, i) => (
                  <li key={i}>• {lim}</li>
                ))}
              </ul>
            </div>
          </section>
        </div>

        {/* Side summary */}
        <div className="space-y-4">
          <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
            <h3 className="text-[13px] font-semibold text-[#f2ede6]">Participating agents</h3>
            <ul className="mt-2 space-y-1 text-[11.5px] font-mono text-[#f2ede6]/80">
              {decision.participatingAgents.map((a) => (
                <li key={a} className="truncate rounded bg-[#101010] px-2 py-1">{a}</li>
              ))}
            </ul>
          </section>

          <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
            <h3 className="text-[13px] font-semibold text-[#f2ede6]">Shared failure domains</h3>
            {decision.graph.sharedRoots.length === 0 ? (
              <p className="mt-2 text-[12px] text-[#f2ede6]/62">None detected across declared metadata.</p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-[11.5px]">
                {decision.graph.sharedRoots.map((s) => (
                  <li key={s.rootId} className="rounded border border-[#ff8a3d]/25 bg-[#ff8a3d]/6 p-2">
                    <div className="font-mono font-medium text-[#f2ede6]">{s.label}</div>
                    <div className="mt-0.5 text-[11px] text-[#ff8a3d]">
                      {s.affectedAgentIds.length} agent(s) · {s.kind}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <EvidenceDiversityIndicator diversity={decision.contingency.diversity} />
        </div>
      </div>
    </div>
  );
}
