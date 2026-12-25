# N−1 Evidence Exchange Protocol v1.0.0

Extends the Open Agentic Web MVP 0.3 profile without replacing `agent-manifest.json`, resolved `agent-network.json`, or `links.json`.

- Canonical JSON: deterministic recursive sorted-key serialization (`canonicalJson`).
- Digest: `sha256:<64 lowercase hex>` over canonical payload.
- Signature: Web Crypto `ECDSA_P256_SHA256` Base64URL over canonical signable fields.
- Bounds: max 64 KiB serialized receipt, max 64 array items, max 4096 chars per string.

## Nine Independent Validation Checks
1. Schema validity & size bounds
2. Protocol compatibility
3. Cryptographic signature validity
4. Publisher identity & issuer-to-key binding (including revocation & validity windows)
5. Artifact integrity (SHA-256 digest match)
6. Expiry window
7. Provenance completeness (`evidenceRoots` presence)
8. Parent receipt references (missing / self-referential checks)
9. Replay / duplicate / conflicting `receiptId` detection

Schema URL: `/schemas/evidence-receipt.schema.json`.
