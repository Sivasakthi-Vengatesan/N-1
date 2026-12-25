# N−1 Final Verification Report

Updated: 2026-12-25 · Repository: https://github.com/Sivasakthi-Vengatesan/N-1 · Commit: `6b321ee`

## Live Public HTTPS Deployments (GitHub Pages, `https_enforced: true`, `ACAO: *`)
- **Main landing, manifests & official runtime**: https://sivasakthi-vengatesan.github.io/N-1/
  - `agent-manifest.json`: https://sivasakthi-vengatesan.github.io/N-1/agent-manifest.json
  - `agent-network.json`: https://sivasakthi-vengatesan.github.io/N-1/agent-network.json
  - `links.json`: https://sivasakthi-vengatesan.github.io/N-1/links.json
  - `actions.json`: https://sivasakthi-vengatesan.github.io/N-1/actions.json
  - Receipt schema: https://sivasakthi-vengatesan.github.io/N-1/schemas/evidence-receipt.schema.json
  - Vendored unmodified official browser runtime (Apache 2.0): https://sivasakthi-vengatesan.github.io/N-1/runtime/
- **Executable Evidence Acquisition Peer**: https://sivasakthi-vengatesan.github.io/N-1/evidence-peer/
- **Executable Independent Verification Peer**: https://sivasakthi-vengatesan.github.io/N-1/verification-peer/

## GitHub Actions CI, Deployment & Conformance Runs
- **N−1 CI (`51755971361`)**: `completed success` (53s) — `npm ci`, `npm test` (11/11 suites, 42/42 tests), `npm run typecheck`, `npm run build` (15/15 routes).
- **Deploy GitHub Pages (`51755971338`)**: `completed success` (25s) — deployed commit `6b321ee`.
- **Open Agentic Web Conformance Check (`51756146752`)**: ran unmodified official `cognizant-ai-labs/agentic-web/conformance/check_site.mjs` (`--files-only --json`) on Ubuntu + Node 22.
  - Artifact: https://github.com/Sivasakthi-Vengatesan/N-1/actions/runs/51756146752
  - **Main site**: **22/22 file checks `pass`** (`S1`, `S2`, `M1`–`M5`, `L1`, `N1`–`N12`, `F1`, `R1`). Overall CLI result reported `FAIL` solely because `--files-only` skips the Chrome page checks (`P1`–`P6`).
  - **Evidence Acquisition Peer**: **22/22 file checks `pass`**. Overall CLI result reported `FAIL` solely because `--files-only` skips `P1`–`P6`.
  - **Independent Verification Peer**: **22/22 file checks `pass`**. Overall CLI result reported `FAIL` solely because `--files-only` skips `P1`–`P6`.
- Earlier conformance run `51755278868` (commit `4a0cdc0`) caught `N10 network.grounded: review` because `actions.agentTools` was missing; fixed in `6b321ee` and re-verified `22/22 pass` in `51756146752`.

## Requirement-by-Requirement Status Checklist

| Requirement | Status | Evidence / Remaining Limitation |
|---|---|---|
| Official MVP Profile 0.3 file conformance (`S1`–`R1`) | **PASSED** | Run `51756146752`: **22/22 file checks `pass`** on all three deployed HTTPS URLs using unmodified `conformance/check_site.mjs` |
| Vendored official `agentic-web` browser runtime (Apache 2.0) | **PASSED** | Unmodified `skills/agentify-website/runtime/` vendored into `apps/web/public/runtime/` with `LICENSE.txt` preserved and attributed in `docs/REFERENCES.md` |
| Hardened cross-origin peer bridge (`peer-bridge.ts`) | **PASSED (unit)** | `crypto.getRandomValues` request IDs, `validatePeerManifest()`, exact origin & `event.source` validation, replay guard, claim-scope binding, `PINNED_PUBLISHER` vs `EPHEMERAL_SESSION_KEY` trust tiers (`tests/peer-bridge.test.ts`) |
| Live peer wiring without silent fixture fallback (`store.tsx`) | **PASSED** | `acquireLivePeerEvidence()` validates manifest, invokes deployed peer via iframe bridge, binds expected publisher by endpoint path (not self-asserted receipt), keeps ephemeral keys as `SELF_DECLARED`, and returns error on failure without falling back to `bundle.issueRepairReceipt()` |
| Peer `postMessage` origin & action allowlist hardening | **PASSED** | Both `apps/evidence-peer/public/index.html` and `apps/verification-peer/public/index.html` enforce explicit origin allowlist, `requestId` regex, `Object.hasOwn` action allowlist, and `try/catch` error responses (no `'*'` targetOrigin fallback) |
| CSP `frame-src` restriction (`next.config.ts`) | **PASSED** | Added `frame-src 'self' https://sivasakthi-vengatesan.github.io` |
| Zero `.local` URLs in active manifests/fixtures | **PASSED** | All point to `https://sivasakthi-vengatesan.github.io/N-1/...` |
| Adversarial security unit suite (`tests/security.test.ts` + `peer-bridge.test.ts`) | **PASSED** | Oversized receipts, revoked keys/receipts, conflicting `receiptId`, missing/self-ref parents, circular derivation graphs (`BLOCK`), unsafe URLs, prompt injection, secret redaction, TOCTOU action gate, XSS sanitization, rate limits, unreachable/timeout peers, spoofed `event.source`, replayed IDs, fake publisher IDs, expired receipts |
| `n1-release-fixture` (`version-a`, `version-b` bug, `version-c`) + 5-agent false consensus | **PASSED** | `tests/n1-release-fixture.test.ts` |
| Live GitHub REST API evidence integration | **PASSED** | `tests/github-evidence.test.ts` + verified read-only probe against `datahub-project/datahub` (`200`, immutable SHA) |
| 500-case brute-force solver proof & 120-scenario benchmark | **PASSED** | 500/500 exact matches (0 mismatches); 120 scenarios: Majority 84 FA / 0 FR / 0 Abs; Prov-Vote 12 FA / 12 FR / 84 Abs; N−1 no repair 0 FA / 12 FR / 60 Abs; N−1 with repair 0 FA / 0 FR / 48 Abs, 12/12 repaired |
| Third-party manifest & resolved network retrieval | **PASSED** | Live HTTP 200 valid JSON for Open Agentic Guard, MeshWeave Studio, CiteGuard Desk. Live action invocation remains **UNVERIFIED** |
| Official page-check conformance (`P1`–`P6`, headless Chrome) | **UNVERIFIED** | Run `51756146752` used `--files-only`; full page check requires Chromium executing the interactive chat runtime (plus Otari API key for `P2`) |
| Full Next.js SSR interactive app hosted on separate HTTPS origin (Vercel/Netlify) | **UNVERIFIED** | Builds & passes locally (`next build` 15/15); Vercel/Netlify CLIs are not installed locally, so GitHub Pages serves static landing, manifests, runtime, and both peers on one origin under distinct subpaths |
| Pinned production publisher signing keys for static peers | **UNVERIFIED** | Static Pages peers generate ephemeral Web Crypto session keys (no private keys embedded in public JS); receipts are explicitly labeled `EPHEMERAL_SESSION_KEY` / `SELF_DECLARED` rather than falsely claiming verified publisher identity |
| Real browser E2E experiment (`Version A → B → C`) & screenshots | **UNVERIFIED** | Blocked locally because Chrome remote debugging (`DevToolsActivePort`) is disabled |
| Live cloud BYOK LLM inference (OpenRouter / Otari) | **UNVERIFIED** | Requires user-supplied API key in `/settings` (zero Ollama / local LLM used anywhere) |
