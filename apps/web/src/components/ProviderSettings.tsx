'use client';

import { useN1Store, type InferenceProviderId } from '@/lib/store';

export function ProviderSettings() {
  const { providerConfig, updateProviderConfig, testProviderConnection } = useN1Store();

  return (
    <section className="rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-semibold text-[#f2ede6]">Hosted inference provider</h2>
          <p className="mt-0.5 text-[12.5px] text-[#f2ede6]/62">
            Bring-your-own-key (BYOK) kept strictly in browser memory. Local Qwen is available separately on a local workspace.
          </p>
        </div>
        <span
          className={`rounded border px-2 py-0.5 font-mono text-[11px] font-medium ${providerConfig.status === 'connected'
            ? 'border-[#4ade80]/30 bg-[#4ade80]/8 text-[#4ade80]'
            : providerConfig.status === 'error'
              ? 'border-[#f87171]/30 bg-[#f87171]/8 text-[#f87171]'
              : 'border-[#f2ede6]/16 bg-[#1f1d1a] text-[#f2ede6]/80'
            }`}
        >
          {providerConfig.status === 'connected'
            ? 'Connected'
            : providerConfig.status === 'testing'
              ? 'Testing…'
              : providerConfig.status === 'error'
                ? 'Error'
                : 'Not configured'}
        </span>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="prov-select" className="block text-[12px] font-medium text-[#f2ede6]">
            Provider
          </label>
          <select
            id="prov-select"
            value={providerConfig.provider}
            onChange={(e) => updateProviderConfig({ provider: e.target.value as InferenceProviderId })}
            className="mt-1.5 h-9 w-full rounded-md border border-[#f2ede6]/16 bg-[#161514] px-2.5 text-[13px] text-[#f2ede6]"
          >
            <option value="none">None (free browser AI available)</option>
            <option value="mozilla-otari">Mozilla Otari (hosted)</option>
            <option value="openrouter">OpenRouter (hosted)</option>
            <option value="custom-https">Other OpenAI-compatible HTTPS provider</option>
          </select>
        </div>

        <div>
          <label htmlFor="prov-model" className="block text-[12px] font-medium text-[#f2ede6]">
            Model identifier
          </label>
          <input
            id="prov-model"
            type="text"
            placeholder="e.g. anthropic/claude-3.5-sonnet"
            value={providerConfig.model}
            onChange={(e) => updateProviderConfig({ model: e.target.value })}
            className="mt-1.5 h-9 w-full rounded-md border border-[#f2ede6]/16 bg-[#161514] px-3 font-mono text-[12px] text-[#f2ede6]"
          />
        </div>

        {providerConfig.provider === 'custom-https' && (
          <div className="sm:col-span-2">
            <label htmlFor="prov-endpoint" className="block text-[12px] font-medium text-[#f2ede6]">
              HTTPS endpoint URL
            </label>
            <input
              id="prov-endpoint"
              type="url"
              placeholder="https://api.example.com/v1/models"
              value={providerConfig.endpointUrl}
              onChange={(e) => updateProviderConfig({ endpointUrl: e.target.value })}
              className="mt-1.5 h-9 w-full rounded-md border border-[#f2ede6]/16 bg-[#161514] px-3 font-mono text-[12px] text-[#f2ede6]"
            />
          </div>
        )}

        <div className="sm:col-span-2">
          <label htmlFor="prov-key" className="block text-[12px] font-medium text-[#f2ede6]">
            API key <span className="font-normal text-[#f2ede6]/62">(memory-only, never stored or sent to peer sites)</span>
          </label>
          <input
            id="prov-key"
            type="password"
            autoComplete="off"
            placeholder="sk-..."
            value={providerConfig.apiKeyInMemory}
            onChange={(e) => updateProviderConfig({ apiKeyInMemory: e.target.value })}
            className="mt-1.5 h-9 w-full rounded-md border border-[#f2ede6]/16 bg-[#161514] px-3 font-mono text-[12px] text-[#f2ede6]"
          />
        </div>
      </div>

      {providerConfig.lastError && (
        <p className="mt-3 rounded-md border border-[#f87171]/25 bg-[#f87171]/6 px-3 py-2 text-[12px] text-[#f87171]">
          {providerConfig.lastError}
        </p>
      )}

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={testProviderConnection}
          disabled={providerConfig.status === 'testing'}
          className="h-9 rounded-md bg-[#ff8a3d] px-4 text-[12.5px] font-medium text-[#101010] hover:bg-[#ff9f5e] disabled:opacity-50"
        >
          {providerConfig.status === 'testing' ? 'Testing…' : 'Test Connection'}
        </button>
        {providerConfig.lastCheckedAt && (
          <span className="text-[11px] text-[#f2ede6]/62">
            Last checked: {new Date(providerConfig.lastCheckedAt).toLocaleTimeString()}
          </span>
        )}
      </div>
    </section>
  );
}
