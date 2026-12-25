'use client';

import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { OutcomeBadge } from '@/components/StatusBadge';
import { ResilienceIndicator } from '@/components/ResilienceIndicator';
import { useN1Store } from '@/lib/store';
import { formatTimestamp } from '@/lib/format';

export default function DecisionsListPage() {
  const { decisions, setActiveDecisionId } = useN1Store();

  return (
    <AppShell title="Decision Reports" subtitle="Deterministic evaluation reports and exports">
      <div className="mx-auto max-w-5xl space-y-5">
        <div>
          <h2 className="text-[26px] font-semibold tracking-tight text-[#f2ede6]">
            Decision Reports
          </h2>
          <p className="mt-1 text-[13px] text-[#f2ede6]/62">
            Select an evaluated decision to inspect its full evidence report, minimal cut sets, limitations, and export bundles.
          </p>
        </div>

        {decisions.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#f2ede6]/16 bg-[#161514] p-10 text-center">
            <p className="text-[13px] text-[#f2ede6]/62">No decision reports generated in this session yet.</p>
            <Link
              href="/workspace"
              className="mt-4 inline-flex h-9 items-center rounded-md bg-[#ff8a3d] px-4 text-[12.5px] font-medium text-[#101010] hover:bg-[#ff9f5e]"
            >
              Go to Decision Workspace
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {decisions.map((d) => (
              <Link
                key={d.id}
                href={`/decisions/${d.id}`}
                onClick={() => setActiveDecisionId(d.id)}
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4 transition-colors hover:border-[#ff8a3d]/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-semibold text-[#f2ede6]">{d.title}</span>
                    {d.isControlledFixture && (
                      <span className="rounded bg-[#1f1d1a] px-1.5 py-0.5 text-[10px] font-medium text-[#f2ede6]/80">
                        Controlled Fixture
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-[12.5px] text-[#f2ede6]/62">{d.request}</p>
                  <div className="mt-1.5 font-mono text-[11px] text-[#f2ede6]/42">
                    {d.id} · Updated {formatTimestamp(d.updatedAt)}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <ResilienceIndicator
                    margin={d.contingency.resilienceMargin}
                    threshold={d.policy.requiredResilienceMargin}
                    compact
                  />
                  <OutcomeBadge outcome={d.outcome} />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
