# Reference Repositories & Attribution

N−1 is an **original clean-room implementation** combining reliability engineering, database provenance, and signed evidence exchange for the Open Agentic Web. **No source code was copied** from any of the reference repositories below.

| Repository | Verified License | Concepts Studied | Code Reused |
|---|---|---|---|
| [datahub-project/datahub](https://github.com/datahub-project/datahub) | Apache License 2.0 | Upstream/downstream lineage relationships, dependency impact analysis, affected-node highlighting | None |
| [Arize-ai/phoenix](https://github.com/Arize-ai/phoenix) | Elastic License 2.0 (ELv2) | Agent observability, structured execution timelines, evaluation dashboards | None |
| [eprogressing/citeguard](https://github.com/eprogressing/citeguard) | Apache License 2.0 | Cryptographic evidence provenance, tamper-evident receipts, cross-origin verification | None |
| [xgbtxy/open-agentic-guard](https://github.com/xgbtxy/open-agentic-guard) | MIT License | Prompt-injection pattern inspection, credential isolation, fail-closed policies | None |
| [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) (`skills/agentify-website/runtime/`, from nsdeploy `53a787c`) | Apache License 2.0 | Open Agentic Web browser runtime, action transport, BYOK router integration | Unmodified runtime vendored into `apps/web/public/runtime/` with `LICENSE.txt` preserved |
| [TUPRAM/Claim-Graph](https://github.com/TUPRAM/Claim-Graph) | Unverified (not publicly indexed at review time) | Claim/evidence/counterclaim graph modeling and missing-evidence display | None |
| [szilagyib/RAMSey](https://github.com/szilagyib/RAMSey) | Unverified (not publicly indexed at review time) | Fault-tree analysis, minimal cut-set enumeration, browser-based deterministic solvers | None |
| [marsone507-jpg/quorumbus](https://github.com/marsone507-jpg/quorumbus) | Unverified (not publicly indexed at review time) | Adversarial review, decision validation gates, human approval flows | None |
| [cocvn157/meshweave-studio](https://github.com/cocvn157/meshweave-studio) | Unverified (not publicly indexed at review time) | Cross-site agent discovery, workflow DAG execution, interoperability | None |
| [MohammedAbadi1991/agent-crash-test](https://github.com/MohammedAbadi1991/agent-crash-test) | Unverified (not publicly indexed at review time) | Failure injection, adversarial regression testing, vulnerable vs protected comparisons | None |

## Original Contributions by N−1
1. **Contingency-constrained agent composition**: applies N−1 power-grid contingency analysis and Boolean policy minimal cut sets directly to multi-agent evidence DAGs (`@n1/contingency`).
2. **Cut-set-aware adversarial evidence discovery**: ranks external verifier agents by predicted resilience margin delta, root/failure-domain overlap penalty, diagnostic value, cost, and latency (`@n1/discovery`).
3. **Strict separation of diversity heuristic vs deterministic margin**: explicitly prevents continuous diversity scores from overriding failed hard contingency policies.
4. **9-dimension receipt verification + TOCTOU action revalidation**: combines ECDSA P-256 receipt checking with revocation, parent-reference checks, conflict detection, and post-approval digest binding (`@n1/protocol`, `@n1/decision-gateway`).
5. **Zero-key deterministic judge workspace + CRT-dive landing page**: full browser-native experience requiring zero local LLM, zero GPU, and zero API key to evaluate core reliability algorithms.
