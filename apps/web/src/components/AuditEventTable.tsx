'use client';

import { useState } from 'react';
import type { AuditEvent } from '@n1/sdk';
import { formatTimestamp, redactSensitiveFields } from '@/lib/format';

export function AuditEventTable({ events }: { events: AuditEvent[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = events.find((e) => e.id === selectedId) ?? null;

  return (
    <div className={`grid gap-4 ${selected ? 'lg:grid-cols-[1fr_340px]' : 'grid-cols-1'}`}>
      <div className="overflow-x-auto rounded-lg border border-[#f2ede6]/16 bg-[#161514]">
        <table className="w-full min-w-[760px] text-left text-[12px]">
          <thead className="border-b border-[#f2ede6]/16 bg-[#101010] text-[11px] font-medium text-[#f2ede6]/62">
            <tr>
              <th className="px-3.5 py-2.5">Timestamp</th>
              <th className="px-3.5 py-2.5">Event type</th>
              <th className="px-3.5 py-2.5">Agent</th>
              <th className="px-3.5 py-2.5">Parent ID</th>
              <th className="px-3.5 py-2.5">Summary</th>
              <th className="px-3.5 py-2.5">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f2ede6]/12">
            {events.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3.5 py-8 text-center text-[#f2ede6]/62">
                  No audit events recorded in this session yet.
                </td>
              </tr>
            ) : (
              events.map((ev) => (
                <tr
                  key={ev.id}
                  onClick={() => setSelectedId(ev.id === selectedId ? null : ev.id)}
                  className={`cursor-pointer transition-colors ${
                    ev.id === selectedId ? 'bg-[#ff8a3d]/10' : 'hover:bg-[#101010]'
                  }`}
                >
                  <td className="px-3.5 py-2 font-mono text-[11px] text-[#f2ede6]/62 whitespace-nowrap">
                    {formatTimestamp(ev.timestamp)}
                  </td>
                  <td className="px-3.5 py-2 font-mono text-[11px] font-medium text-[#f2ede6]">
                    {ev.type}
                  </td>
                  <td className="px-3.5 py-2 font-mono text-[11px] text-[#f2ede6]/80">
                    {ev.agentId ?? '—'}
                  </td>
                  <td className="px-3.5 py-2 font-mono text-[11px] text-[#f2ede6]/62">
                    {ev.parentExecutionId ?? '—'}
                  </td>
                  <td className="max-w-[300px] truncate px-3.5 py-2 text-[#f2ede6]">
                    {ev.summary}
                  </td>
                  <td className="px-3.5 py-2">
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        ev.result === 'OK'
                          ? 'border-[#4ade80]/25 bg-[#4ade80]/8 text-[#4ade80]'
                          : ev.result === 'WARN'
                            ? 'border-[#ff8a3d]/25 bg-[#ff8a3d]/8 text-[#ff8a3d]'
                            : 'border-[#f87171]/25 bg-[#f87171]/8 text-[#f87171]'
                      }`}
                    >
                      {ev.result}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <aside className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4">
          <div className="flex items-center justify-between border-b border-[#f2ede6]/16 pb-2">
            <span className="font-mono text-[11px] font-semibold text-[#f2ede6]">{selected.type}</span>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="text-[11px] text-[#f2ede6]/62 hover:text-[#f2ede6]"
            >
              Close
            </button>
          </div>
          <p className="mt-2.5 text-[12px] text-[#f2ede6]">{selected.summary}</p>
          <div className="mt-3 text-[10.5px] font-medium text-[#f2ede6]/62 uppercase">
            Redacted payload
          </div>
          <pre className="mt-1.5 max-h-[360px] overflow-auto rounded border border-[#f2ede6]/16 bg-[#101010] p-2.5 font-mono text-[11px] text-[#f2ede6]">
            {JSON.stringify(redactSensitiveFields(selected.payload), null, 2)}
          </pre>
        </aside>
      )}
    </div>
  );
}
