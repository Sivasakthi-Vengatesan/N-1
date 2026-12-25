'use client';

import { useState } from 'react';
import { Play, Square } from 'lucide-react';

export function DecisionForm({
  isRunning,
  onRun,
  onCancel,
}: {
  isRunning: boolean;
  onRun: (params: { title: string; request: string; requiredMargin: number }) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState('Release Review: @n1-demo/core v1.4.2');
  const [request, setRequest] = useState(
    'Verify whether the selected software package release is sufficiently supported for review.',
  );
  const [claimReq, setClaimReq] = useState('release-integrity AND security-clearance');
  const [requiredMargin, setRequiredMargin] = useState(2);
  const [budget, setBudget] = useState(12);
  const [agentPref, setAgentPref] = useState('prefer-disjoint-roots');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!request.trim()) return;
    onRun({ title, request, requiredMargin });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="dec-title" className="block text-[12px] font-medium text-[#f2ede6]">
          Decision title
        </label>
        <input
          id="dec-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1.5 h-9 w-full rounded-md border border-[#f2ede6]/16 bg-[#161514] px-3 text-[13px] text-[#f2ede6] focus:border-[#ff8a3d]"
          required
        />
      </div>

      <div>
        <label htmlFor="dec-request" className="block text-[12px] font-medium text-[#f2ede6]">
          Decision request
        </label>
        <textarea
          id="dec-request"
          rows={3}
          value={request}
          onChange={(e) => setRequest(e.target.value)}
          className="mt-1.5 w-full rounded-md border border-[#f2ede6]/16 bg-[#161514] px-3 py-2 text-[13px] leading-relaxed text-[#f2ede6] focus:border-[#ff8a3d]"
          required
        />
      </div>

      <div>
        <label htmlFor="dec-claims" className="block text-[12px] font-medium text-[#f2ede6]">
          Structured claim policy <span className="font-normal text-[#f2ede6]/62">(optional)</span>
        </label>
        <input
          id="dec-claims"
          type="text"
          value={claimReq}
          onChange={(e) => setClaimReq(e.target.value)}
          className="mt-1.5 h-9 w-full rounded-md border border-[#f2ede6]/16 bg-[#101010] px-3 font-mono text-[11.5px] text-[#f2ede6]"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="dec-margin" className="block text-[12px] font-medium text-[#f2ede6]">
            Resilience policy
          </label>
          <select
            id="dec-margin"
            value={requiredMargin}
            onChange={(e) => setRequiredMargin(Number(e.target.value))}
            className="mt-1.5 h-9 w-full rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2.5 text-[12.5px] text-[#f2ede6]"
          >
            <option value={1}>R ≥ 1 (Baseline only)</option>
            <option value={2}>R ≥ 2 (Survives N−1)</option>
            <option value={3}>R ≥ 3 (Survives N−2)</option>
          </select>
        </div>

        <div>
          <label htmlFor="dec-budget" className="block text-[12px] font-medium text-[#f2ede6]">
            Invocation budget
          </label>
          <input
            id="dec-budget"
            type="number"
            min={1}
            max={50}
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value))}
            className="mt-1.5 h-9 w-full rounded-md border border-[#f2ede6]/16 bg-[#161514] px-3 font-mono text-[12.5px] text-[#f2ede6]"
          />
        </div>
      </div>

      <div>
        <label htmlFor="dec-pref" className="block text-[12px] font-medium text-[#f2ede6]">
          Agent selection preference
        </label>
        <select
          id="dec-pref"
          value={agentPref}
          onChange={(e) => setAgentPref(e.target.value)}
          className="mt-1.5 h-9 w-full rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2.5 text-[12.5px] text-[#f2ede6]"
        >
          <option value="prefer-disjoint-roots">Prefer disjoint evidence roots</option>
          <option value="include-adversarial">Prioritize adversarial contradiction checks</option>
          <option value="strict-verified-only">Strict verified issuer keys only</option>
        </select>
      </div>

      <div className="rounded-md border border-[#f2ede6]/16 bg-[#101010] p-2.5 text-[11px] leading-relaxed text-[#f2ede6]/62">
        Runs real Web Crypto ECDSA P-256 receipt signing, provenance DAG construction, and deterministic N−1 contingency analysis on the controlled release-review fixture.
      </div>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={isRunning}
          className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-md bg-[#ff8a3d] px-4 text-[13px] font-medium text-[#101010] transition-colors hover:bg-[#ff9f5e] disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          {isRunning ? 'Analyzing…' : 'Run Analysis'}
        </button>
        {isRunning && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel analysis"
            className="inline-flex h-9 items-center justify-center gap-1 rounded-md border border-[#f87171]/30 bg-[#f87171]/8 px-3 text-[12px] font-medium text-[#f87171]"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            Stop
          </button>
        )}
      </div>
    </form>
  );
}
