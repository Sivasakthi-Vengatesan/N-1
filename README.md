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
