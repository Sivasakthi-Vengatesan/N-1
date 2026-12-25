import type {
  CandidateSelectionStatus,
  DecisionOutcome,
  EvidenceAncestryState,
  ExecutionStepState,
} from '@n1/sdk';

export function formatShortHash(hash: string, len = 10): string {
  if (!hash) return '—';
  const parts = hash.split(':');
  if (parts.length === 2 && parts[1]) {
    return `${parts[0]}:${parts[1].slice(0, len)}…`;
  }
  return hash.length > len ? `${hash.slice(0, len)}…` : hash;
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - Date.parse(iso);
  if (Number.isNaN(diffMs)) return '—';
  const sec = Math.floor(diffMs / 1000);
  if (sec < 60) return `${Math.max(0, sec)}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const d = Math.floor(hr / 24);
  return `${d}d ago`;
}

export function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function verificationTone(state: EvidenceAncestryState): {
  bg: string;
  text: string;
  border: string;
  dot: string;
  label: string;
} {
  switch (state) {
    case 'VERIFIED':
      return {
        bg: 'bg-[#4ade80]/10',
        text: 'text-[#4ade80]',
        border: 'border-[#4ade80]/30',
        dot: 'bg-[#4ade80]',
        label: 'Verified',
      };
    case 'PARTIALLY_VERIFIED':
      return {
        bg: 'bg-[#ff8a3d]/10',
        text: 'text-[#ff8a3d]',
        border: 'border-[#ff8a3d]/35',
        dot: 'bg-[#ff8a3d]',
        label: 'Partial',
      };
    case 'SELF_DECLARED':
      return {
        bg: 'bg-[#ff8a3d]/10',
        text: 'text-[#ff8a3d]',
        border: 'border-[#ff8a3d]/35',
        dot: 'bg-[#ff8a3d]',
        label: 'Self-declared',
      };
    case 'INVALID':
      return {
        bg: 'bg-[#f87171]/12',
        text: 'text-[#f87171]',
        border: 'border-[#f87171]/35',
        dot: 'bg-[#f87171]',
        label: 'Invalid',
      };
    default:
      return {
        bg: 'bg-[#a1a1aa]/12',
        text: 'text-[#d4d4d8]',
        border: 'border-[#a1a1aa]/30',
        dot: 'bg-[#a1a1aa]',
        label: 'Unknown',
      };
  }
}

export function outcomeTone(outcome: DecisionOutcome): {
  bg: string;
  text: string;
  border: string;
  label: string;
} {
  switch (outcome) {
    case 'ALLOW':
      return {
        bg: 'bg-[#4ade80]/12',
        text: 'text-[#4ade80]',
        border: 'border-[#4ade80]/35',
        label: 'ALLOW',
      };
    case 'QUARANTINE':
      return {
        bg: 'bg-[#ff8a3d]/12',
        text: 'text-[#ff8a3d]',
        border: 'border-[#ff8a3d]/40',
        label: 'QUARANTINE',
      };
    case 'BLOCK':
      return {
        bg: 'bg-[#f87171]/12',
        text: 'text-[#f87171]',
        border: 'border-[#f87171]/40',
        label: 'BLOCK',
      };
  }
}

export function candidateStatusTone(status: CandidateSelectionStatus): {
  bg: string;
  text: string;
  border: string;
  label: string;
} {
  switch (status) {
    case 'RECOMMENDED':
      return {
        bg: 'bg-[#4ade80]/12',
        text: 'text-[#4ade80]',
        border: 'border-[#4ade80]/35',
        label: 'Recommended',
      };
    case 'REDUNDANT_EVIDENCE':
      return {
        bg: 'bg-[#ff8a3d]/12',
        text: 'text-[#ff8a3d]',
        border: 'border-[#ff8a3d]/35',
        label: 'Redundant evidence',
      };
    case 'UNKNOWN_ANCESTRY':
      return {
        bg: 'bg-[#a1a1aa]/12',
        text: 'text-[#d4d4d8]',
        border: 'border-[#a1a1aa]/30',
        label: 'Unknown ancestry',
      };
    case 'REJECTED_BY_POLICY':
      return {
        bg: 'bg-[#f87171]/12',
        text: 'text-[#f87171]',
        border: 'border-[#f87171]/35',
        label: 'Rejected by policy',
      };
    default:
      return {
        bg: 'bg-[#60a5fa]/12',
        text: 'text-[#60a5fa]',
        border: 'border-[#60a5fa]/35',
        label: 'Candidate',
      };
  }
}

export function createInitialExecutionSteps(): ExecutionStepState[] {
  return [
    { id: 1, label: 'Request interpreted', status: 'pending' },
    { id: 2, label: 'Required claims identified', status: 'pending' },
    { id: 3, label: 'Candidate agents discovered', status: 'pending' },
    { id: 4, label: 'Evidence acquired', status: 'pending' },
    { id: 5, label: 'Receipts validated', status: 'pending' },
    { id: 6, label: 'Dependencies constructed', status: 'pending' },
    { id: 7, label: 'Contingency analysis performed', status: 'pending' },
    { id: 8, label: 'Evidence repair attempted', status: 'pending' },
    { id: 9, label: 'Decision evaluated', status: 'pending' },
  ];
}

export function redactSensitiveFields(obj: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!obj) return {};
  const secretKeys = /key|token|secret|password|auth|credential|private/i;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (secretKeys.test(k)) {
      out[k] = '[REDACTED]';
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = redactSensitiveFields(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function downloadTextFile(filename: string, content: string, mime = 'application/json') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
