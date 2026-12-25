'use client';

import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  Bot,
  Database,
  Eye,
  FileCheck2,
  GitFork,
  MessageSquareQuote,
  ShieldAlert,
} from 'lucide-react';
import type { EvidenceAncestryState, GraphNodeType } from '@n1/sdk';
import { verificationTone } from '@/lib/format';

export interface N1NodeData extends Record<string, unknown> {
  label: string;
  nodeType: GraphNodeType;
  verificationState: EvidenceAncestryState;
  subtitle?: string;
  meta?: Record<string, unknown>;
  isFailed?: boolean;
  isDimmed?: boolean;
  isHighlighted?: boolean;
  isSelected?: boolean;
}

function nodeContainerClasses(data: N1NodeData, accentBorder: string) {
  if (data.isFailed) {
    return 'border-[#f87171] bg-[#f87171]/6 ring-2 ring-[#f87171]/20';
  }
  if (data.isSelected) {
    return 'border-[#ff8a3d] bg-[#161514] ring-2 ring-[#ff8a3d]/25';
  }
  if (data.isHighlighted) {
    return 'border-[#ff8a3d] bg-[#ff8a3d]/5 ring-2 ring-[#ff8a3d]/15';
  }
  return `${accentBorder} bg-[#161514]`;
}

function NodeHeader({
  icon,
  typeLabel,
  state,
}: {
  icon: React.ReactNode;
  typeLabel: string;
  state: EvidenceAncestryState;
}) {
  const tone = verificationTone(state);
  return (
    <div className="flex items-center justify-between gap-2 border-b border-[#f2ede6]/16 px-2.5 py-1">
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold tracking-wider text-[#f2ede6]/62 uppercase">
        {icon}
        {typeLabel}
      </span>
      <span
        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-medium ${tone.bg} ${tone.text}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
        {tone.label}
      </span>
    </div>
  );
}

export function EvidenceNode({ data }: NodeProps) {
  const d = data as N1NodeData;
  return (
    <div
      className={`w-[215px] rounded-lg border text-left transition-opacity ${nodeContainerClasses(d, 'border-[#f2ede6]/16')} ${
        d.isDimmed ? 'opacity-35' : 'opacity-100'
      }`}
    >
      <NodeHeader
        icon={<Database className="h-3 w-3 text-[#ff8a3d]" aria-hidden="true" />}
        typeLabel="Evidence Source"
        state={d.isFailed ? 'INVALID' : d.verificationState}
      />
      <div className="px-2.5 py-2">
        <div className="truncate font-mono text-[11px] font-semibold text-[#f2ede6]">
          {d.label}
        </div>
        {d.subtitle && (
          <div className="mt-0.5 truncate text-[10px] text-[#f2ede6]/62">{d.subtitle}</div>
        )}
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-[#ff8a3d]" />
    </div>
  );
}

export function FailureDomainNode({ data }: NodeProps) {
  const d = data as N1NodeData;
  return (
    <div
      className={`w-[215px] rounded-lg border border-dashed text-left transition-opacity ${nodeContainerClasses(d, 'border-[#ff8a3d]/50')} ${
        d.isDimmed ? 'opacity-35' : 'opacity-100'
      }`}
    >
      <NodeHeader
        icon={<ShieldAlert className="h-3 w-3 text-[#ff8a3d]" aria-hidden="true" />}
        typeLabel="Failure Domain"
        state={d.isFailed ? 'INVALID' : d.verificationState}
      />
      <div className="px-2.5 py-2">
        <div className="truncate font-mono text-[11px] font-semibold text-[#f2ede6]">
          {d.label}
        </div>
        {d.subtitle && (
          <div className="mt-0.5 truncate text-[10px] text-[#f2ede6]/62">{d.subtitle}</div>
        )}
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-[#ff8a3d]" />
    </div>
  );
}

export function ObservationNode({ data }: NodeProps) {
  const d = data as N1NodeData;
  const method = typeof d.meta?.observationMethod === 'string' ? d.meta.observationMethod : '';
  return (
    <div
      className={`w-[215px] rounded-lg border text-left transition-opacity ${nodeContainerClasses(d, 'border-[#f2ede6]/16')} ${
        d.isDimmed ? 'opacity-35' : 'opacity-100'
      }`}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-[#9a938b]" />
      <NodeHeader
        icon={<Eye className="h-3 w-3 text-[#60a5fa]" aria-hidden="true" />}
        typeLabel="Observation"
        state={d.isFailed ? 'INVALID' : d.verificationState}
      />
      <div className="px-2.5 py-2">
        <div className="truncate font-mono text-[11px] font-semibold text-[#f2ede6]">
          {d.label}
        </div>
        {method && (
          <div className="mt-0.5 truncate font-mono text-[9.5px] text-[#f2ede6]/62">{method}</div>
        )}
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-[#9a938b]" />
    </div>
  );
}

export function AgentNode({ data }: NodeProps) {
  const d = data as N1NodeData;
  const publisher = typeof d.meta?.publisherId === 'string' ? d.meta.publisherId : '';
  return (
    <div
      className={`w-[205px] rounded-lg border text-left transition-opacity ${nodeContainerClasses(d, 'border-[#f2ede6]/16')} ${
        d.isDimmed ? 'opacity-35' : 'opacity-100'
      }`}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-[#ff8a3d]" />
      <NodeHeader
        icon={<Bot className="h-3 w-3 text-[#ff8a3d]" aria-hidden="true" />}
        typeLabel="Agent"
        state={d.isFailed ? 'INVALID' : d.verificationState}
      />
      <div className="px-2.5 py-2">
        <div className="truncate font-mono text-[11px] font-semibold text-[#f2ede6]">
          {d.label}
        </div>
        {publisher && (
          <div className="mt-0.5 truncate font-mono text-[9.5px] text-[#f2ede6]/62">{publisher}</div>
        )}
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-[#ff8a3d]" />
    </div>
  );
}

export function ClaimNode({ data }: NodeProps) {
  const d = data as N1NodeData;
  const statement = typeof d.meta?.statement === 'string' ? d.meta.statement : '';
  return (
    <div
      className={`w-[225px] rounded-lg border text-left transition-opacity ${nodeContainerClasses(d, 'border-[#f2ede6]/16')} ${
        d.isDimmed ? 'opacity-35' : 'opacity-100'
      }`}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-[#60a5fa]" />
      <NodeHeader
        icon={<MessageSquareQuote className="h-3 w-3 text-[#f2ede6]" aria-hidden="true" />}
        typeLabel="Claim"
        state={d.isFailed ? 'INVALID' : d.verificationState}
      />
      <div className="px-2.5 py-2">
        <div className="truncate font-mono text-[11px] font-semibold text-[#f2ede6]">
          {d.label}
        </div>
        {statement && (
          <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-[#f2ede6]/62">
            {statement}
          </div>
        )}
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-[#f2ede6]" />
    </div>
  );
}

export function DecisionNode({ data }: NodeProps) {
  const d = data as N1NodeData;
  const outcome = typeof d.meta?.outcome === 'string' ? d.meta.outcome : 'QUARANTINE';
  const margin = d.meta?.resilienceMargin;
  const outcomeCls =
    outcome === 'ALLOW'
      ? 'border-[#4ade80] bg-[#4ade80]/8 text-[#4ade80]'
      : outcome === 'BLOCK'
        ? 'border-[#f87171] bg-[#f87171]/8 text-[#f87171]'
        : 'border-[#ff8a3d] bg-[#ff8a3d]/8 text-[#ff8a3d]';

  return (
    <div
      className={`w-[225px] rounded-lg border text-left transition-opacity ${nodeContainerClasses(d, 'border-[#ff8a3d]/50')} ${
        d.isDimmed ? 'opacity-35' : 'opacity-100'
      }`}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-[#ff8a3d]" />
      <NodeHeader
        icon={<FileCheck2 className="h-3 w-3 text-[#ff8a3d]" aria-hidden="true" />}
        typeLabel="Decision"
        state={d.isFailed ? 'INVALID' : d.verificationState}
      />
      <div className="px-2.5 py-2">
        <div className="line-clamp-2 text-[11px] font-semibold text-[#f2ede6]">{d.label}</div>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${outcomeCls}`}>
            {outcome}
          </span>
          <span className="font-mono text-[10px] text-[#f2ede6]/62">
            {typeof margin === 'number' ? `R = ${margin}` : 'R = N/A'}
          </span>
        </div>
      </div>
    </div>
  );
}

export function TransformationNode({ data }: NodeProps) {
  const d = data as N1NodeData;
  return (
    <div
      className={`w-[195px] rounded-lg border text-left transition-opacity ${nodeContainerClasses(d, 'border-[#f2ede6]/16')} ${
        d.isDimmed ? 'opacity-35' : 'opacity-100'
      }`}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-[#9a938b]" />
      <NodeHeader
        icon={<GitFork className="h-3 w-3 text-[#f2ede6]/62" aria-hidden="true" />}
        typeLabel="Transform"
        state={d.isFailed ? 'INVALID' : d.verificationState}
      />
      <div className="px-2.5 py-2">
        <div className="truncate font-mono text-[11px] font-medium text-[#f2ede6]">{d.label}</div>
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-[#9a938b]" />
    </div>
  );
}

export const n1NodeTypes = {
  EVIDENCE_SOURCE: EvidenceNode,
  FAILURE_DOMAIN: FailureDomainNode,
  OBSERVATION: ObservationNode,
  AGENT: AgentNode,
  CLAIM: ClaimNode,
  DECISION: DecisionNode,
  TRANSFORMATION: TransformationNode,
};
