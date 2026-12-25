# N−1 Architecture

N−1 strictly separates **probabilistic agent orchestration** from **deterministic mathematical verification**:

```text
User request → Verification policy → Initial agent discovery (manifests + links.json)
  → User consent → Browser agent execution (caller BYOK hosted inference only; no Ollama)
  → Grounded evidence acquisition → Signed evidence receipt exchange (v1.0.0)
  → Receipt validation (schema, size, signature, issuer, revocation, digest, expiry, parents, replay)
  → Provenance DAG construction → Common-cause & shared failure-domain detection
  → Deterministic N−1 contingency & minimal cut-set analysis (zero LLM calls)
  → Adversarial cut-set-aware agent discovery & optional evidence repair
  → Decision gateway (ALLOW / QUARANTINE / BLOCK + TOCTOU revalidation)
  → Redacted audit log & session-scoped evidence recall
```

## Workspace Packages
- `@n1/shared`: Types, bounds constants, URL/origin validators, secret redaction, prompt-injection inspector.
- `@n1/cryptography`: Web Crypto SHA-256 & ECDSA P-256.
- `@n1/protocol`: Receipt creation, schema/size bounds, 9-dimension verifier, conflict detection.
- `@n1/provenance`: Typed DAG, shared dependencies, derivation-edge cycle detection, missing parents.
- `@n1/contingency`: Boolean policy evaluator (`AND`, `OR`, `K_OF_N`, mandatory roots), minimal cut sets, root & domain margins, separate diversity heuristic.
- `@n1/discovery`: Explainable candidate ranking.
- `@n1/decision-gateway`: Deterministic admission + `revalidateActionBeforeExecution()`.
- `@n1/evidence-recall`: Downstream dependency invalidation.
- `@n1/sdk`: Independent public TypeScript SDK.
