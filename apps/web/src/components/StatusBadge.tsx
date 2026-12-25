'use client';

import type { CandidateSelectionStatus, DecisionOutcome, EvidenceAncestryState } from '@n1/sdk';
import { candidateStatusTone, outcomeTone, verificationTone } from '@/lib/format';

export function VerificationBadge({ state }: { state: EvidenceAncestryState }) {
  const tone = verificationTone(state);
  return (
    <span
      className={`type-badge inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${tone.bg} ${tone.text} ${tone.border}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
      {tone.label}
    </span>
  );
}

export function OutcomeBadge({ outcome }: { outcome: DecisionOutcome }) {
  const tone = outcomeTone(outcome);
  return (
    <span
      className={`type-badge inline-flex items-center rounded border px-2 py-0.5 ${tone.bg} ${tone.text} ${tone.border}`}
    >
      {tone.label}
    </span>
  );
}

export function CandidateStatusBadge({ status }: { status: CandidateSelectionStatus }) {
  const tone = candidateStatusTone(status);
  return (
    <span
      className={`type-badge inline-flex items-center rounded border px-2 py-0.5 whitespace-nowrap ${tone.bg} ${tone.text} ${tone.border}`}
    >
      {tone.label}
    </span>
  );
}
