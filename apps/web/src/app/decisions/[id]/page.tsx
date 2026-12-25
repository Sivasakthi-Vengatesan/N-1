'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { DecisionReport } from '@/components/DecisionReport';
import { useN1Store } from '@/lib/store';

export default function DecisionDetailPage() {
  const params = useParams<{ id: string }>();
  const { decisions } = useN1Store();
  const decision = decisions.find((d) => d.id === params.id);

  return (
    <AppShell
      title={decision?.title ?? 'Decision Report'}
      subtitle="Detailed deterministic decision evaluation"
    >
      <div className="mx-auto max-w-6xl space-y-4">
        <Link
          href="/decisions"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#f2ede6]/80 hover:text-[#f2ede6]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All Decision Reports
        </Link>

        {!decision ? (
          <div className="rounded-lg border border-dashed border-[#f2ede6]/16 bg-[#161514] p-10 text-center">
            <p className="text-[13px] text-[#f2ede6]/62">
              Decision <code className="font-mono">{params.id}</code> was not found in the current session.
            </p>
            <Link
              href="/workspace"
              className="mt-4 inline-flex h-9 items-center rounded-md bg-[#ff8a3d] px-4 text-[12.5px] font-medium text-[#101010] hover:bg-[#ff9f5e]"
            >
              Launch Decision Workspace
            </Link>
          </div>
        ) : (
          <DecisionReport decision={decision} />
        )}
      </div>
    </AppShell>
  );
}
