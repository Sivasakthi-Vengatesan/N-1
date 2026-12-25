'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { AuditEventTable } from '@/components/AuditEventTable';
import { useN1Store } from '@/lib/store';

const EVENT_TYPES = [
  'ALL',
  'AGENT_DISCOVERED',
  'CONSENT_REQUESTED',
  'CONSENT_GRANTED',
  'CONSENT_DENIED',
  'AGENT_INVOKED',
  'EVIDENCE_RECEIVED',
  'RECEIPT_VALIDATED',
  'RECEIPT_REJECTED',
  'DEPENDENCY_DETECTED',
  'CONTINGENCY_EXECUTED',
  'EVIDENCE_INVALIDATED',
  'DECISION_EVALUATED',
  'ACTION_CONFIRMED',
];

export default function AuditLogPage() {
  const { auditEvents } = useN1Store();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditEvents.filter((ev) => {
      if (typeFilter !== 'ALL' && ev.type !== typeFilter) return false;
      if (
        q &&
        !ev.summary.toLowerCase().includes(q) &&
        !ev.type.toLowerCase().includes(q) &&
        !(ev.agentId ?? '').toLowerCase().includes(q) &&
        !(ev.evidenceId ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [auditEvents, search, typeFilter]);

  return (
    <AppShell
      title="Audit Log"
      subtitle="Chronological execution events with sensitive fields redacted"
    >
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[26px] font-semibold tracking-tight text-[#f2ede6]">Audit Log</h2>
            <p className="mt-0.5 text-[13px] text-[#f2ede6]/62">
              Inference credentials and signing private keys are never recorded in audit payloads.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#f2ede6]/42" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search events…"
                aria-label="Search audit events"
                className="h-9 w-52 rounded-md border border-[#f2ede6]/16 bg-[#161514] pr-3 pl-8 text-[12.5px] text-[#f2ede6]"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by event type"
              className="h-9 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2.5 text-[12.5px] text-[#f2ede6]"
            >
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t === 'ALL' ? 'All event types' : t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <AuditEventTable events={filtered} />
      </div>
    </AppShell>
  );
}
