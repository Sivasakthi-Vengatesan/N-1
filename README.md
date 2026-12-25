# N−1 — Evidence Contingency Control for the Open Agentic Web

N−1 is open-source, browser-native reliability infrastructure for multi-agent AI systems. It validates signed evidence receipts, builds typed provenance DAGs, simulates evidence and common-cause failures, computes inclusion-minimal cut sets, ranks cut-set-aware candidate agents, and enforces deterministic `ALLOW` / `QUARANTINE` / `BLOCK` policies.

## Workspace structure

- `apps/web` — Next.js App Router engineering workspace and public landing page (React Flow, Tailwind CSS, Lucide icons)
- `apps/evidence-peer` — Conforming Open Agentic Web peer manifest (`agent-manifest.json`, `agent-network.json`)
- `apps/verification-peer` — Conforming Open Agentic Web independent verification peer manifest
- `packages/shared` — Shared types, constants, and canonical JSON serializer
- `packages/cryptography` — Web Crypto API SHA-256 hashing & ECDSA P-256 signing/verification
- `packages/protocol` — N−1 Evidence Exchange Protocol v1.0.0 schema & receipt verifier
- `packages/provenance` — Deterministic typed DAG, shared root detection, cycle & contradiction checks
- `packages/contingency` — Zero-LLM Boolean policy evaluator, N−1 contingency engine, minimal cut-set solver, diversity heuristic
- `packages/discovery` — Explainable adversarial agent ranking
- `packages/decision-gateway` — Deterministic `ALLOW` / `QUARANTINE` / `BLOCK` gateway
- `packages/evidence-recall` — Downstream dependency invalidation
- `packages/sdk` — Unified `@n1/sdk` entrypoint
- `schemas/evidence-receipt.schema.json` — Public JSON Schema for v1.0.0 receipts
- `tests/engines.test.ts` — Vitest unit tests covering positive and negative verification paths

## Development

```bash
npm install
npm test
npm run typecheck
npm run build
npm run dev
```

## Epistemic boundaries & restrictions

- Probabilistic LLM reasoning is strictly separated from deterministic cryptographic and contingency verification.
- Digital signatures prove authorship and integrity — **not** factual truth.
- The continuous evidence diversity indicator is a heuristic — **not** statistical independence or probability of correctness.
- No Ollama or local LLM inference is used. Hosted inference providers (Mozilla Otari, OpenRouter, custom HTTPS OpenAI-compatible) use memory-only BYOK credentials.

## Optional encrypted workspace backup

Use Node 24 or Node 22.13+ and run `npm ci`, then `npm run dev`.
Open Settings on localhost or HTTPS. Save backup replaces one encrypted snapshot
(decisions, audit and verification settings, up to 4 MiB). Restore replaces those
local records. Delete backup removes the remote copy. Session deletion is separate.
Live connections, temporary signing keys and provider configuration are excluded.
The browser profile stores the bearer token and AES-GCM key in local storage.
Clearing site data loses access. Delete backups before clearing site data.

The Next.js Node route `/api/workspace` uses SQLite in `N1_DATA_DIR`
(default .n1-data under the server working directory). Compose mounts /data.
Use a single persistent server. Ephemeral Vercel filesystems do not support this
storage model. Keep the service private or enforce access controls, storage
quotas and rate limits at the proxy before public exposure. Any client can
create its own token. This is a personal backup service, not an authoritative
decision ledger. Concurrent saves use last-write-wins.

## Reproduce the release review

Use Node 24 and install with `npm ci`. Start `node scripts/peers.mjs` and, in
another terminal, `npm run dev`. Open http://localhost:3000/workspace?live=1.
Choose a public repository and run the decision flow. The evidence-only option
uses public GitHub API calls. A signed collector receipt establishes integrity,
not independent corroboration.

The default Live GitHub mode runs five MiniLM neural ranking passes in a browser worker.
Select Execute Decision Flow. No provider, installation or API key is needed.
The first run fetches about 35 MB from the site. Each role embeds its task,
evidence and previous findings, then selects a follow-up by cosine similarity.
The browser downloads one shared encoder. This is semantic ranking, not text generation.
GitHub public API limits apply. Separate general-purpose chat requires a provider.
Builds download checksum-pinned assets via scripts/prepare-model.mjs.

For optional generative inference choose the local Qwen option with Ollama serving
`qwen3.5:2b` on loopback, or configure OpenRouter or Otari and a model in
Settings and choose hosted review. Each role is a separate model request using
the published network instructions and selected upstream findings. These roles
share a model and do not count as independent sources. Each chooses one
follow-up from a role-specific list. Only measured values and validated options
are shown in the review. Free-form chat is separate from the release decision. Only the deterministic
policy engine issues the release verdict. The dependency inventory covers the
root package.json only. Never enter secrets in a question.

Use the two peer buttons to authorize separate read-only repository tree and
commit requests. Counts describe the returned response page. Try the GitHub
outage and restore the evidence. To see an independent repair, open the
controlled recovery example under Request. It evaluates signed fixture data
separately from live records. Model and peer observations are recorded in Audit.

GitHub Pages uses `node scripts/build-pages.mjs` on a clean checkout. It serves
the browser workspace and two peers at the same origin under /N-1/. The
server-only backup route is excluded. For separate origins use the local servers.
The landing page and peer chat use the browser runtime and require their own
provider setup. The scripted conformance workflow runs after Pages deploys and
does not test real provider billing or model acceptance.
