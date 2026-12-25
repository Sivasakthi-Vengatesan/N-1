'use client';

import { ArrowDownLeft, ArrowUpRight, X } from 'lucide-react';
import type { ProvenanceGraph, ProvenanceNode } from '@n1/sdk';
import { VerificationBadge } from './StatusBadge';
import { formatShortHash, formatTimestamp } from '@/lib/format';

export function NodeInspector({
  node,
  graph,
  onClose,
  onHighlightAncestors,
  onHighlightDescendants,
}: {
  node: ProvenanceNode;
  graph: ProvenanceGraph;
  onClose: () => void;
  onHighlightAncestors: (nodeId: string) => void;
  onHighlightDescendants: (nodeId: string) => void;
}) {
  const incoming = graph.edges.filter((e) => e.target === node.id);
  const outgoing = graph.edges.filter((e) => e.source === node.id);
  const m = node.metadata;

  const row = (label: string, value: React.ReactNode) => (
    <div className="flex flex-col gap-0.5 border-b border-[#f2ede6]/12 py-2 last:border-b-0">
      <span className="text-[10.5px] font-medium text-[#f2ede6]/62 uppercase tracking-wide">{label}</span>
      <span className="break-all text-[12px] text-[#f2ede6]">{value}</span>
    </div>
  );

  return (
    <aside
      aria-label={`Inspector for ${node.label}`}
      className="flex h-full flex-col overflow-hidden rounded-lg border border-[#f2ede6]/16 bg-[#161514]"
    >
      <div className="flex items-start justify-between gap-2 border-b border-[#f2ede6]/16 px-3.5 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-[#f2ede6]/62 uppercase">
              {node.type.replace('_', ' ')}
            </span>
            <VerificationBadge state={node.verificationState} />
          </div>
          <h3 className="mt-1 truncate font-mono text-[13px] font-semibold text-[#f2ede6]">
            {node.label}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close node inspector"
          className="rounded p-1 text-[#f2ede6]/62 hover:bg-[#1f1d1a] hover:text-[#f2ede6]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex gap-2 border-b border-[#f2ede6]/16 bg-[#101010] px-3.5 py-2">
        <button
          type="button"
          onClick={() => onHighlightAncestors(node.id)}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-[#f2ede6]/16 bg-[#161514] px-2 py-1 text-[11px] font-medium text-[#f2ede6] hover:bg-[#1f1d1a]"
        >
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
          Ancestors
        </button>
        <button
          type="button"
          onClick={() => onHighlightDescendants(node.id)}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-[#f2ede6]/16 bg-[#161514] px-2 py-1 text-[11px] font-medium text-[#f2ede6] hover:bg-[#1f1d1a]"
        >
          <ArrowDownLeft className="h-3 w-3" aria-hidden="true" />
          Descendants
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-2">
        {row('Node ID', <code className="font-mono text-[11px]">{node.id}</code>)}
        {typeof m.publisherId === 'string' &&
          row('Publisher', <code className="font-mono text-[11px]">{m.publisherId}</code>)}
        {typeof m.agentId === 'string' &&
          row('Agent', <code className="font-mono text-[11px]">{m.agentId}</code>)}
        {typeof m.observationMethod === 'string' &&
          row('Observation method', <code className="font-mono text-[11px]">{m.observationMethod}</code>)}
        {typeof m.sourceLocator === 'string' &&
          row(
            'Source locator',
            m.sourceLocator.startsWith('https://github.com/') ? (
              <a
                href={m.sourceLocator}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-[11px] text-[#ff8a3d] underline hover:text-[#ff9f5e]"
              >
                {m.sourceLocator}
              </a>
            ) : (
              <code className="font-mono text-[11px]">{m.sourceLocator}</code>
            ),
          )}
        {typeof m.receiptId === 'string' &&
          row('Receipt ID', <code className="font-mono text-[11px]">{m.receiptId}</code>)}
        {typeof m.contentDigest === 'string' &&
          row(
            'Content digest',
            <code className="font-mono text-[11px]" title={m.contentDigest}>
              {formatShortHash(m.contentDigest, 20)}
            </code>,
          )}
        {typeof m.publicKeyId === 'string' &&
          row(
            'Signing key',
            <code className="font-mono text-[11px]">
              {m.publicKeyId} ({String(m.signingAlgorithm ?? 'ECDSA_P256_SHA256')})
            </code>,
          )}
        {typeof m.observedAt === 'string' &&
          row('Observed at', <span className="font-mono text-[11px]">{formatTimestamp(m.observedAt)}</span>)}
        {typeof m.expiresAt === 'string' &&
          row(
            'Expires at',
            <span className={`font-mono text-[11px] ${m.isExpired ? 'text-[#f87171]' : ''}`}>
              {formatTimestamp(m.expiresAt)}
            </span>,
          )}
        {typeof m.statement === 'string' && row('Proposition', m.statement)}
        {typeof m.outcome === 'string' && row('Policy outcome', <span className="font-mono font-semibold">{m.outcome}</span>)}
        {Array.isArray(m.evidenceRoots) &&
          m.evidenceRoots.length > 0 &&
          row(
            'Declared roots',
            <div className="flex flex-wrap gap-1 pt-0.5">
              {(m.evidenceRoots as string[]).map((r) => (
                <code
                  key={r}
                  className="rounded border border-[#f2ede6]/16 bg-[#1f1d1a] px-1.5 py-0.5 font-mono text-[10px]"
                >
                  {r}
                </code>
              ))}
            </div>,
          )}
        {Array.isArray(m.failureDomains) &&
          m.failureDomains.length > 0 &&
          row(
            'Failure domains',
            <div className="flex flex-wrap gap-1 pt-0.5">
              {(m.failureDomains as string[]).map((fd) => (
                <code
                  key={fd}
                  className="rounded border border-[#ff8a3d]/25 bg-[#ff8a3d]/8 px-1.5 py-0.5 font-mono text-[10px] text-[#ff8a3d]"
                >
                  {fd}
                </code>
              ))}
            </div>,
          )}

        <div className="mt-3 border-t border-[#f2ede6]/16 pt-3">
          <div className="text-[10.5px] font-semibold tracking-wide text-[#f2ede6]/62 uppercase">
            Edges ({outgoing.length} out · {incoming.length} in)
          </div>
          <ul className="mt-2 space-y-1 text-[11px]">
            {outgoing.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 rounded bg-[#101010] px-2 py-1">
                <span className="font-mono text-[10px] text-[#ff8a3d]">{e.type}</span>
                <span className="truncate font-mono text-[10px] text-[#f2ede6]/80">→ {e.target}</span>
              </li>
            ))}
            {incoming.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 rounded bg-[#101010] px-2 py-1">
                <span className="truncate font-mono text-[10px] text-[#f2ede6]/80">{e.source} →</span>
                <span className="font-mono text-[10px] text-[#f2ede6]/62">{e.type}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}
