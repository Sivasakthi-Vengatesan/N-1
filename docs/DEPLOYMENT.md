# Deployment Guide (Zero-Key Judge Demo)

## Architecture
N−1 requires **no backend database, no server-side LLM, and no GPU**. Deploy three lightweight HTTPS origins:

1. **Main N−1 App** (`apps/web`): Next.js 15 App Router (zero-key deterministic workspace + CRT-dive landing page).
2. **Evidence Acquisition Peer** (`apps/evidence-peer/public`): Static HTTPS site publishing `agent-manifest.json`, `agent-network.json`, `site-actions.js`, and `links.json` with CORS (`Access-Control-Allow-Origin: *`).
3. **Independent Verification Peer** (`apps/verification-peer/public`): Static HTTPS site publishing `agent-manifest.json`, `agent-network.json`, `site-actions.js`, and `links.json` with CORS.

## Running with Docker (Local or Container Hosts)
`apps/web/next.config.ts` uses `output: 'standalone'`, paired with the multi-stage `Dockerfile`, `.dockerignore`, and `docker-compose.yml` at the repository root. The Geist Sans and Geist Mono variable fonts are bundled locally inside `apps/web/src/app/fonts/`, so image builds require zero external font downloads.

```bash
# Build and start on http://localhost:3000
docker compose up --build

# Or build directly with Docker
docker build -t n1-evidence-contingency:latest .
docker run --rm -p 3000:3000 n1-evidence-contingency:latest
```

The container runs as a non-root user (`nextjs:nodejs`), exposes port `3000`, and includes a `/overview` healthcheck.

## Deploying `apps/web` to Vercel
1. Push the repository to GitHub.
2. Import the repository in Vercel with:
   - Root Directory: `.` (monorepo workspace)
   - Build Command: `npm run build`
   - Output Directory: `apps/web/.next`
3. No environment variables or API keys are required for the core deterministic judge workflow. Optional hosted BYOK inference (OpenRouter / Mozilla Otari) is configured strictly in browser memory via `/settings`.

## Live Public GitHub Pages Status
- **Main landing, manifests & official runtime**: https://sivasakthi-vengatesan.github.io/N-1/ (`https_enforced: true`, 22/22 official file-check conformance `pass`)
- **Evidence Acquisition Peer**: https://sivasakthi-vengatesan.github.io/N-1/evidence-peer/ (22/22 file-check `pass`)
- **Independent Verification Peer**: https://sivasakthi-vengatesan.github.io/N-1/verification-peer/ (22/22 file-check `pass`)
- **Docker image build**: `Dockerfile` / `docker-compose.yml` added and configured with Next.js `standalone` output (local `docker build` was not executed on this machine because Docker CLI is not installed).
