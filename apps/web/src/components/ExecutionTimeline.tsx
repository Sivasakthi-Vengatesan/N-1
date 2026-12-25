'use client';

import { CheckCircle2, Circle, Loader2, XCircle } from 'lucide-react';
import type { ExecutionStepState } from '@n1/sdk';

export function ExecutionTimeline({ steps }: { steps: ExecutionStepState[] }) {
  return (
    <ol className="space-y-1.5" aria-label="Execution progress">
      {steps.map((step) => {
        const icon =
          step.status === 'completed' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ade80]" aria-hidden="true" />
          ) : step.status === 'active' ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#60a5fa]" aria-hidden="true" />
          ) : step.status === 'failed' || step.status === 'cancelled' ? (
            <XCircle className="h-4 w-4 shrink-0 text-[#f87171]" aria-hidden="true" />
          ) : (
            <Circle className="h-4 w-4 shrink-0 text-[#f2ede6]/42" aria-hidden="true" />
          );

        return (
          <li
            key={step.id}
            className={`flex items-start gap-2.5 rounded-md border px-2.5 py-1.5 text-[12px] ${
              step.status === 'active'
                ? 'border-[#60a5fa]/30 bg-[#60a5fa]/6'
                : step.status === 'completed'
                  ? 'border-[#f2ede6]/16 bg-[#161514]'
                  : step.status === 'failed'
                    ? 'border-[#f87171]/30 bg-[#f87171]/6'
                    : 'border-transparent bg-[#1e1c1a]/60'
            }`}
          >
            <div className="mt-0.5">{icon}</div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className={`font-medium ${step.status === 'pending' ? 'text-[#f2ede6]/62' : 'text-[#f2ede6]'}`}>
                  {step.id}. {step.label}
                </span>
                <span className="font-mono text-[10px] text-[#f2ede6]/62 uppercase">{step.status}</span>
              </div>
              {step.detail && (
                <div className="mt-0.5 truncate text-[11px] text-[#f2ede6]/62">{step.detail}</div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
