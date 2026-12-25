# N−1 Experimental Verification Report

Generated: 2026-12-25 · Repository: https://github.com/Sivasakthi-Vengatesan/N-1

## Phase-by-Phase Status Summary

| Phase | Component | Status | Actual Evidence |
|---|---|---|---|
| 0 | Audit & plan (`docs/VERIFICATION_PLAN.md`) | **PASSED** | Documented baseline & acceptance criteria |
| 1 | Controlled 3-version package (`n1-release-fixture`) | **PASSED** | `version-a` (healthy), `version-b` (hidden `discountPercent === 100` bug), `version-c` (repaired) tested via `tests/n1-release-fixture.test.ts` |
| 2 | 5-agent false consensus demonstration | **PASSED** | All 5 agents approve `version-b` via primary CI; N−1 detects 1 shared root (`R=1`, `QUARANTINE`); independent peer returns signed `CONTRADICTS` receipt → `BLOCK` |
| 3 | Live GitHub REST API integration | **PASSED** | Unit/error tests (`tests/github-evidence.test.ts`) + live read-only probe of `datahub-project/datahub` (`200`, id `46398090`, `c0c0a8ca...`, 3 runs) |
| 4 | Independent peer verification (local fixture + peer manifests) | **IMPLEMENTED** | Peer manifests exist (`apps/evidence-peer`, `apps/verification-peer`); live cross-origin HTTPS peer execution pending public deployment (**UNVERIFIED** over public HTTPS) |
| 5 | Chaos Engineering Lab / Contingency Lab | **PASSED** | Interactive non-mutating simulation, minimal cut-set explorer, failure toggles (`/contingency` & `/workspace` Stage 4) |
| 6 | 120-scenario reproducible benchmark dataset (`benchmarks/dataset-100.ts`) | **PASSED** | 120 seeded scenarios across 10 categories (A–J) with independent ground truth |
| 7 | 4-method baseline comparison (`benchmarks/results-120.json`) | **PASSED** | Measured results table below |
| 8 | Mathematical reference solver validation (`tests/solver-500.test.ts`) | **PASSED** | **500 / 500** seeded random AND/OR/K_OF_N graphs matched independent brute-force reference (**0 mismatches** in 488 ms) + property-based invariants |
| 9 | Third-party manifest probe (read-only) | **PASSED** | All 3 public manifests returned HTTP 200 valid JSON: MeshWeave Studio (3,060 B), Open Agentic Guard (2,404 B), CiteGuard (2,724 B). Live peer tool execution: **UNVERIFIED** |
| 10 | Standalone public receipt verifier (`/verify`) | **PASSED** | Built and compiled; displays `VALID`, `INVALID`, `TAMPERED`, `UNKNOWN SIGNER`, `UNVERIFIABLE`, `RECOMPUTATION MISMATCH` with zero LLM calls |
| 11 | Evaluation Lab UI (`/evaluation`) | **PASSED** | Live browser runner executing 5 strategies across 10 scenarios with JSON/CSV export |
| 12 | Security verification (`tests/security.test.ts`) | **PASSED** | **9 / 9** adversarial tests passing (size cap, revocation, conflict, parent refs, circular derivation `BLOCK`, XSS escaping, rate limit, timeout, unreachable peer, TOCTOU guard) + CSP/CORS headers |
| 13 | Automated testing & Linux CI (`.github/workflows/ci.yml`) | **PASSED** | **9 / 9 Vitest suites, 37 / 37 tests passed** in 3.78s; `tsc --noEmit` **0 errors** |
| 14 | Public HTTPS deployment & official conformance checker | **UNVERIFIED** | Ready to deploy (`vercel.json`, `docs/DEPLOYMENT.md`); requires hosting account login + live conformance run against deployed HTTPS URL |
| 15 | Automated Chrome visual QA / screenshots | **UNVERIFIED** | Requires Chrome remote debugging (`chrome://inspect/#remote-debugging`) |

## Measured 120-Scenario Benchmark Results (`benchmarks/results-120.json`)

7 unallowable categories (84 scenarios) + 3 allowable categories (36 scenarios).

| Method | False Approved (of 84) | False Approval Rate | False Rejected (of 36) | False Rejection Rate | Abstained | Extra Calls | Repairs Succeeded | Avg Latency (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Majority Voting | 84 | 1.000 | 0 | 0.000 | 0 | 0 | 0 | 0.0038 |
| Provenance-Aware Voting | 12 | 0.143 | 12 | 0.333 | 84 | 0 | 0 | 0.0109 |
| N−1 Without Repair | 0 | 0.000 | 12 | 0.333 | 60 | 0 | 0 | 0.5266 |
| N−1 With Repair | **0** | **0.000** | **0** | **0.000** | 48 | 12 | **12 / 12** | 0.5547 |

### Honest Limitations
- Benchmark dataset uses controlled synthetic evidence graphs; results measure structural policy-admission behavior, not open-web LLM accuracy or factual truth.
- Cryptographic signatures verify authorship/integrity, never ground truth.
- Public HTTPS deployment of the main app and peer websites, live optional BYOK cloud inference (OpenRouter / Otari), and official Cognizant Chrome conformance checking remain **UNVERIFIED** until external hosting/credentials/remote-debugging are connected.
- Zero Ollama, zero Qwen, zero local GPU inference, zero model downloads used anywhere.
