# N−1 Final Verification Report

Updated: 2026-12-25 · Repository: https://github.com/Sivasakthi-Vengatesan/N-1

## Live Public HTTPS Deployments (Verified HTTP 200, `Access-Control-Allow-Origin: *`)
- **Public landing & manifests**: https://sivasakthi-vengatesan.github.io/N-1/ (`86,066 B`, `ACAO: *`)
  - `agent-manifest.json`: https://sivasakthi-vengatesan.github.io/N-1/agent-manifest.json (`2,067 B`, `ACAO: *`)
  - `agent-network.json`: https://sivasakthi-vengatesan.github.io/N-1/agent-network.json (`5,720 B`, `ACAO: *`)
  - `links.json`: https://sivasakthi-vengatesan.github.io/N-1/links.json (`577 B`, `ACAO: *`)
  - `actions.json`: https://sivasakthi-vengatesan.github.io/N-1/actions.json (`1,688 B`, `ACAO: *`)
  - Receipt schema: https://sivasakthi-vengatesan.github.io/N-1/schemas/evidence-receipt.schema.json (`2,752 B`, `ACAO: *`)
- **Executable Evidence Acquisition Peer**: https://sivasakthi-vengatesan.github.io/N-1/evidence-peer/ (`3,082 B`, `site-actions.js`: `4,102 B`, `ACAO: *`)
- **Executable Independent Verification Peer**: https://sivasakthi-vengatesan.github.io/N-1/verification-peer/ (`3,139 B`, `site-actions.js`: `4,733 B`, `ACAO: *`)

## CI & Deployment Runs (GitHub Actions)
- **N-1 CI (`51753028193`)**: `completed success` (48s) — `npm ci`, `npm test` (11/11 suites, 40/40 tests), `tsc --noEmit`, `next build` (15/15 routes).
- **Deploy GitHub Pages (`51753130825`)**: `completed success` (22s) — `https_enforced: true`.

## Status Checklist (Strict Honest Reporting)

| Requirement | Status | Evidence / Remaining Limitation |
|---|---|---|
| Live official MVP Profile 0.3 spec & schema alignment | **PASSED** | `brand`, `networks[].front_man`, `hocon`, `llm_router.base_url = https://api.otari.ai/api/v1`, `agent_mcp`, Neuro SAN resolved `agent-network.json` |
| Public HTTPS deployment of manifests + both executable peer sites | **PASSED** | 12/12 live GitHub Pages URLs returned `200` with `ACAO: *`. *(Note: both peers share origin `sivasakthi-vengatesan.github.io` under distinct subpaths; full separate-domain isolation requires deploying each peer to its own Vercel/Netlify site.)* |
| Zero `.local` URLs in active manifests/fixtures | **PASSED** | All replaced with `https://sivasakthi-vengatesan.github.io/N-1/...` |
| Cross-origin peer bridge & strict origin/requestId/schema validation | **PASSED (unit)** | `apps/web/src/lib/peer-bridge.ts` + `tests/peer-bridge.test.ts` |
| Pinned publisher-to-signing-key trust (never auto-trust attached keys) | **PASSED (unit)** | `verifyPeerReceiptWithPinnedTrust()` rejects self-asserted unpinned keys (`UNTRUSTED_SIGNING_KEY`) and enforces `origin → publisherId` bindings |
| `n1-release-fixture` (`version-a`, `version-b` hidden bug, `version-c`) + 5-agent false consensus | **PASSED** | `tests/n1-release-fixture.test.ts`: Version B approves 5/5 under majority, quarantined `R=1` by N−1, then blocked by signed contradictory peer receipt |
| Live GitHub REST API evidence integration | **PASSED** | `tests/github-evidence.test.ts` + live probe against `datahub-project/datahub` (`200`, immutable SHA, canonical roots) |
| 500-case brute-force solver proof & 120-scenario benchmark | **PASSED** | 500/500 exact matches (0 mismatches); 120 scenarios: Majority 84 FA / 0 FR / 0 Abs; Prov-Vote 12 FA / 12 FR / 84 Abs; N−1 no repair 0 FA / 12 FR / 60 Abs; N−1 with repair 0 FA / 0 FR / 48 Abs, 12/12 repaired |
| Third-party manifest & resolved network retrieval | **PASSED** | Live HTTP 200 valid JSON for Open Agentic Guard, MeshWeave Studio, CiteGuard Desk. Live third-party action execution remains **UNVERIFIED** |
| Next.js interactive workspace (`/workspace`, `/evaluation`, `/verify`) hosted on Vercel/Netlify | **UNVERIFIED** | Builds & runs cleanly locally (`next build` 15/15); GitHub Pages hosts static landing + peers, not the Node/Next.js SSR app |
| Official vendored WWAW/`nsdeploy` browser runtime & `conformance/check_site.mjs` run | **UNVERIFIED** | Official files located at `cognizant-ai-labs/agentic-web/skills/agentify-website/runtime/` and `conformance/check_site.mjs`; not yet vendored or executed against deployed URLs |
| Live browser E2E & visual QA screenshots | **UNVERIFIED** | Blocked locally until Chrome remote debugging (`chrome://inspect/#remote-debugging`) is enabled |
| Live cloud BYOK LLM inference (OpenRouter / Otari) | **UNVERIFIED** | Requires user-supplied API key in `/settings` (zero Ollama / local LLM used anywhere) |
