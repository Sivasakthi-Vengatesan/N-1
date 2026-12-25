# Deployment Guide (Zero-Key Judge Demo)

## Architecture
N−1 requires **no backend database, no server-side LLM, and no GPU**. Deploy three lightweight HTTPS origins:

1. **Main N−1 App** (`apps/web`): Next.js 15 App Router (zero-key deterministic workspace + CRT-dive landing page).
2. **Evidence Acquisition Peer** (`apps/evidence-peer/public`): Static HTTPS site publishing `agent-manifest.json`, `agent-network.json`, and `links.json` with CORS (`Access-Control-Allow-Origin: *`).
3. **Independent Verification Peer** (`apps/verification-peer/public`): Static HTTPS site publishing `agent-manifest.json`, `agent-network.json`, and `links.json` with CORS.

## Deploying `apps/web` to Vercel
1. Initialize a Git repo inside this directory and push to GitHub.
2. Import the repository in Vercel with:
   - Root Directory: `.` (or monorepo workspace)
   - Build Command: `npm run build`
   - Output Directory: `apps/web/.next`
3. No environment variables or API keys are required for the core deterministic judge workflow. Optional hosted BYOK inference (OpenRouter / Mozilla Otari) is configured strictly in browser memory via `/settings`.

## Post-Deployment Verification Checklist
- Confirm `https://<main-domain>/` renders the CRT-dive landing page (`CONSENSUS IS NOT TRUST.`).
- Confirm `/agent-manifest.json`, `/agent-network.json`, `/links.json`, and `/schemas/evidence-receipt.schema.json` return HTTP 200 with valid JSON and CORS headers.
- Run the official Cognizant Open Agentic Web conformance checker against the deployed HTTPS URL.
- Update peer URLs in `apps/web/public/agent-network.json` and `links.json` to match the deployed peer HTTPS origins.

## Current Status
**UNVERIFIED / BLOCKED**: No public HTTPS URL has been deployed yet because hosting provider credentials are required.
