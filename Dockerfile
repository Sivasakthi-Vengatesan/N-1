# syntax=docker/dockerfile:1.7

FROM node:22-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# 1. Install workspace dependencies
FROM base AS deps
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/web/package.json ./apps/web/package.json
COPY packages/shared/package.json ./packages/shared/package.json
COPY packages/cryptography/package.json ./packages/cryptography/package.json
COPY packages/protocol/package.json ./packages/protocol/package.json
COPY packages/provenance/package.json ./packages/provenance/package.json
COPY packages/contingency/package.json ./packages/contingency/package.json
COPY packages/discovery/package.json ./packages/discovery/package.json
COPY packages/decision-gateway/package.json ./packages/decision-gateway/package.json
COPY packages/evidence-recall/package.json ./packages/evidence-recall/package.json
COPY packages/sdk/package.json ./packages/sdk/package.json
RUN npm ci

# 2. Build production Next.js standalone bundle
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# 3. Minimal non-root runtime image
FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public

RUN mkdir /data && chown nextjs:nodejs /data
USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/overview || exit 1

CMD ["node", "apps/web/server.js"]
