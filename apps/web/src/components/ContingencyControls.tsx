'use client';

import { Play, RotateCcw, ShieldOff } from 'lucide-react';
import type { FailureKind } from '@n1/sdk';

export function ContingencyControls({
  roots,
  domains,
  selectedFailures,
  failureKind,
  onToggleFailure,
  onChangeKind,
  onRunTest,
  onReset,
}: {
  roots: string[];
  domains: string[];
  selectedFailures: string[];
  failureKind: FailureKind;
  onToggleFailure: (id: string) => void;
  onChangeKind: (kind: FailureKind) => void;
  onRunTest: () => void;
  onReset: () => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="sim-kind" className="block text-[12px] font-medium text-[#f2ede6]">
          Simulated fault mode
        </label>
        <select
          id="sim-kind"
          value={failureKind}
          onChange={(e) => onChangeKind(e.target.value as FailureKind)}
          className="mt-1.5 h-9 w-full rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2.5 text-[12.5px] text-[#f2ede6]"
        >
          <option value="ROOT_REMOVAL">Remove evidence root</option>
          <option value="FAILURE_DOMAIN_OUTAGE">Common failure-domain outage</option>
          <option value="EXPIRED">Mark evidence as expired</option>
          <option value="WITHDRAWN">Simulate source withdrawal</option>
        </select>
      </div>

      <div>
        <div className="mb-1.5 text-[12px] font-medium text-[#f2ede6]">
          Evidence roots ({roots.length})
        </div>
        <div className="space-y-1.5">
          {roots.map((root) => {
            const checked = selectedFailures.includes(root);
            return (
              <label
                key={root}
                className={`flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-2 text-[11.5px] transition-colors ${
                  checked
                    ? 'border-[#f87171]/40 bg-[#f87171]/6 text-[#f87171]'
                    : 'border-[#f2ede6]/16 bg-[#161514] text-[#f2ede6] hover:bg-[#101010]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleFailure(root)}
                  className="h-3.5 w-3.5 accent-[#f87171]"
                />
                <span className="truncate font-mono">{root}</span>
              </label>
            );
          })}
        </div>
      </div>

      {domains.length > 0 && (
        <div>
          <div className="mb-1.5 text-[12px] font-medium text-[#f2ede6]">
            Failure domains ({domains.length})
          </div>
          <div className="space-y-1.5">
            {domains.map((fd) => {
              const checked = selectedFailures.includes(fd);
              return (
                <label
                  key={fd}
                  className={`flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-2.5 py-2 text-[11.5px] transition-colors ${
                    checked
                      ? 'border-[#f87171]/50 bg-[#f87171]/6 text-[#f87171]'
                      : 'border-[#ff8a3d]/40 bg-[#ff8a3d]/4 text-[#f2ede6] hover:bg-[#ff8a3d]/8'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleFailure(fd)}
                    className="h-3.5 w-3.5 accent-[#f87171]"
                  />
                  <ShieldOff className="h-3 w-3 shrink-0 text-[#ff8a3d]" aria-hidden="true" />
                  <span className="truncate font-mono">{fd}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 pt-1">
        <button
          type="button"
          onClick={onRunTest}
          className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-[#ff8a3d] px-3 text-[12.5px] font-medium text-[#101010] hover:bg-[#ff9f5e]"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          Run Contingency Test
        </button>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-3 text-[12.5px] font-medium text-[#f2ede6] hover:bg-[#1f1d1a]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Simulation
        </button>
      </div>

      <p className="rounded-md border border-[#f2ede6]/16 bg-[#101010] p-2.5 text-[11px] leading-relaxed text-[#f2ede6]/62">
        Non-mutating simulation: original evidence receipts remain untouched unless you explicitly trigger Evidence Recall.
      </p>
    </div>
  );
}
