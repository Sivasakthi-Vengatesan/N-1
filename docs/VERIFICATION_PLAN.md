# N−1 Experimental Verification Plan

## Existing Verified Baseline (Commit `88482fa`)
- **Packages (`@n1/sdk`)**: `shared`, `cryptography`, `protocol`, `provenance`, `contingency`, `discovery`, `decision-gateway`, `evidence-recall`, `sdk` — all implemented, zero-LLM deterministic.
- **UI**: Dark phosphor CRT-dive landing page (`/`), 6-stage stateful Decision Workspace (`/workspace`), Live GitHub Mode, Evidence Graph, Contingency Lab, Agent Discovery, Evaluation Lab (`/evaluation`), Decision Reports, Protocol Explorer, Developers, Audit Log, Settings.
- **Open Agentic Web artifacts**: `agent-manifest.json`, `agent-network.json`, `links.json`, `actions.json`, `/schemas/evidence-receipt.schema.json` (CORS `*` + CSP enabled).
- **Existing tests**: 6 suites, 31/31 passing (before this upgrade).

## New Components Added by This Verification Pass
1. `n1-release-fixture/`: 3-version controlled TypeScript package (`VERSION A: healthy`, `VERSION B: hidden defect`, `VERSION C: repaired`) with separate primary and independent test suites.
2. `tests/n1-release-fixture.test.ts`: End-to-end 5-agent false-consensus proof, contradictory peer receipt reassessment, and repaired N−1 verification.
3. `tests/solver-500.test.ts`: 500 seeded random AND/OR/K_OF_N graph cases validated against an independent brute-force reference solver + property-based invariants.
4. `benchmarks/dataset-100.ts` & `tests/dataset-100.test.ts`: 120 seeded benchmark scenarios across 10 categories (A–J) with independent ground truth comparing 4 methods (Majority Voting, Provenance-Aware Voting, N−1 Without Repair, N−1 With Repair).
5. `apps/web/src/app/verify/page.tsx`: Standalone browser-based JSON report & receipt verifier (`/verify`) displaying `VALID`, `INVALID`, `TAMPERED`, `UNKNOWN SIGNER`, `UNVERIFIABLE`, `RECOMPUTATION MISMATCH`.
6. `docs/VERIFICATION_REPORT.md`: Final honest status report using `IMPLEMENTED` / `PASSED` / `FAILED` / `UNVERIFIABLE` / `NOT APPLICABLE`.

## Acceptance Criteria
- 500/500 solver-vs-brute-force exact matches (0 mismatches).
- Version B passes primary CI tests AND fails independent peer tests; 5-agent majority approves Version B while N−1 quarantines (R=1) and then blocks on contradictory peer receipt.
- 120-scenario benchmark generates real measured `results-120.json` & `results-120.csv`.
- No Ollama, no Qwen, no local GPU inference, no fabricated data.
