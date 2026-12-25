'use client';

import { WorkspaceBackup } from '@/components/WorkspaceBackup';
import { Download, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ProviderSettings } from '@/components/ProviderSettings';
import { useN1Store } from '@/lib/store';
import { downloadTextFile } from '@/lib/format';

export default function SettingsPage() {
  const {
    settings,
    updateSettings,
    decisions,
    auditEvents,
    clearSessionData,
    exportAllSessionData,
  } = useN1Store();

  return (
    <AppShell
      title="Settings"
      subtitle="Inference provider, verification policy, execution limits, and privacy"
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h2 className="type-page-title text-[#f2ede6]">Settings</h2>
          <p className="type-body mt-1 text-[#f2ede6]/62">
            Configure hosted BYOK inference, deterministic policy defaults, and browser session privacy.
          </p>
        </div>

        {!process.env.NEXT_PUBLIC_PAGES_BASE && <WorkspaceBackup />}
        <ProviderSettings />

        {/* Verification policy */}
        <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-5">
          <h2 className="type-section-heading text-[#f2ede6]">Verification policy defaults</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pol-margin" className="block text-[12px] font-medium text-[#f2ede6]">
                Required resilience margin
              </label>
              <select
                id="pol-margin"
                value={settings.defaultResilienceMargin}
                onChange={(e) =>
                  updateSettings({ defaultResilienceMargin: Number(e.target.value) })
                }
                className="mt-1.5 h-9 w-full rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2.5 text-[13px] text-[#f2ede6]"
              >
                <option value={1}>R ≥ 1 (Baseline support)</option>
                <option value={2}>R ≥ 2 (N−1 resilient)</option>
                <option value={3}>R ≥ 3 (N−2 resilient)</option>
              </select>
            </div>
            <div>
              <label htmlFor="pol-age" className="block text-[12px] font-medium text-[#f2ede6]">
                Max evidence age (hours)
              </label>
              <input
                id="pol-age"
                type="number"
                min={1}
                max={720}
                value={settings.maxEvidenceAgeHours}
                onChange={(e) => updateSettings({ maxEvidenceAgeHours: Number(e.target.value) })}
                className="mt-1.5 h-9 w-full rounded-md border border-[#f2ede6]/16 bg-[#161514] px-3 font-mono text-[13px] text-[#f2ede6]"
              />
            </div>
            <label className="flex items-center gap-2.5 text-[12.5px] text-[#f2ede6]">
              <input
                type="checkbox"
                checked={settings.allowUnknownProvenance}
                onChange={(e) => updateSettings({ allowUnknownProvenance: e.target.checked })}
                className="h-4 w-4 accent-[#ff8a3d]"
              />
              Allow UNKNOWN provenance for autonomous ALLOW
            </label>
            <label className="flex items-center gap-2.5 text-[12.5px] text-[#f2ede6]">
              <input
                type="checkbox"
                checked={settings.blockOnContradiction}
                onChange={(e) => updateSettings({ blockOnContradiction: e.target.checked })}
                className="h-4 w-4 accent-[#ff8a3d]"
              />
              Block decision on unresolved contradictions
            </label>
          </div>
        </section>

        {/* Execution limits */}
        <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-5">
          <h2 className="type-section-heading text-[#f2ede6]">Execution limits</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ['maxAgentInvocations', 'Max agent invocations'],
              ['maxDiscoveryDepth', 'Max discovery depth'],
              ['maxRepairAttempts', 'Max repair attempts'],
              ['maxContingencyCombinations', 'Contingency budget'],
              ['timeoutSeconds', 'Timeout (seconds)'],
            ].map(([key, label]) => {
              const k = key as keyof typeof settings;
              return (
                <div key={key}>
                  <label htmlFor={`lim-${key}`} className="block text-[12px] font-medium text-[#f2ede6]">
                    {label}
                  </label>
                  <input
                    id={`lim-${key}`}
                    type="number"
                    min={1}
                    value={Number(settings[k])}
                    onChange={(e) => updateSettings({ [k]: Number(e.target.value) })}
                    className="mt-1.5 h-9 w-full rounded-md border border-[#f2ede6]/16 bg-[#161514] px-3 font-mono text-[13px] text-[#f2ede6]"
                  />
                </div>
              );
            })}
          </div>
        </section>

        {/* Privacy */}
        <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-5">
          <h2 className="type-section-heading text-[#f2ede6]">Privacy &amp; session storage</h2>
          <p className="mt-1 text-[12.5px] text-[#f2ede6]/62">
            Stored in browser sessionStorage: <strong>{decisions.length}</strong> decision(s) and{' '}
            <strong>{auditEvents.length}</strong> audit event(s). API keys are never persisted.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => downloadTextFile('n1-session-export.json', exportAllSessionData())}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#f2ede6]/16 bg-[#161514] px-3.5 text-[12.5px] font-medium text-[#f2ede6] hover:bg-[#1f1d1a]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export session data
            </button>
            <button
              type="button"
              onClick={clearSessionData}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#f87171]/30 bg-[#f87171]/8 px-3.5 text-[12.5px] font-medium text-[#f87171] hover:bg-[#f87171]/14"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete session data
            </button>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
