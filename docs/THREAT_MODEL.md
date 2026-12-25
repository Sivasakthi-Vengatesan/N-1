# N−1 Threat Model

## Assets
- **Caller BYOK inference credentials** (OpenRouter / Mozilla Otari / custom HTTPS).
- **Evidence receipt integrity & issuer binding** (ECDSA P-256 public keys and signed claims).
- **Deterministic contingency & decision outcomes** (`ALLOW` / `QUARANTINE` / `BLOCK`).
- **Private local session context** and user consent boundaries.

## Trust Boundaries
1. **Browser runtime ↔ Hosted inference provider**: API keys stay strictly in memory; never persisted or transmitted to peer websites.
2. **Browser runtime ↔ External peer websites**: HTTPS required outside loopback; explicit user consent dialog before external contact; private context stripped by default.
3. **Probabilistic LLM ↔ Deterministic `@n1/sdk` engines**: LLMs cannot alter signature verification, minimal cut sets, resilience margins, or gateway policy outcomes.
4. **Publisher signing keys ↔ Public browser bundle**: Private keys remain publisher-controlled; never embedded in public manifests or production client bundles.

## Attacker Capabilities & Mitigations
| Threat | Mitigation |
|---|---|
| Tampered receipt or forged claim | ECDSA P-256 SHA-256 signature verification over canonical JSON + SHA-256 digest check |
| Compromised or revoked issuer key | `revokedKeyIds`, `revokedReceiptIds`, `validFrom` / `validUntil` checks |
| Replay or conflicting `receiptId` | `seenReceiptIds` duplicate check and `seenReceiptDigests` conflict detection |
| Oversized payload / DoS | 64 KiB `N1_MAX_RECEIPT_BYTES`, max array length (64), bounded cut-set budget returning `BUDGET_EXCEEDED` |
| Circular derivation graph | Derivation-edge-only cycle detection triggering fail-closed `BLOCK` |
| TOCTOU evidence swap post-approval | `revalidateActionBeforeExecution()` verifies `boundReceiptDigests`, `argumentsDigest`, `policyId`, and `userAuthorized` |
| Prompt injection / credential extraction | `inspectPeerInstructions()`, tool allowlists, `redactSecrets()` |
| XSS / untrusted HTML in evidence | `sanitizeUntrustedText()` escapes `<`, `>`, `&`, `"`, `'` + CSP header in `next.config.ts` |
| Slow / hanging peer or abusive burst | `fetchWithTimeout()` (`AbortController`) + `createRateLimiter()` sliding-window guard |
| Unsafe peer URLs / redirects | `validateSafeUrl()` enforces HTTPS outside loopback and blocks embedded credentials |

## Residual Risks
- Cryptographic signatures prove authorship and integrity, never factual truth.
- Unrecorded upstream APIs and proprietary model training-data overlap fall outside the declared fault set.
- Browser-session recall does not provide persistent background monitoring across closed tabs.
- Live cross-origin HTTPS peer execution and cloud BYOK inference require deployed origins and user-supplied API keys.
