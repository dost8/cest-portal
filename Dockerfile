# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS base

WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*

FROM base AS deps

ENV DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/cest_portal
ENV DIRECT_URL=postgresql://postgres:postgres@127.0.0.1:5432/cest_portal

COPY package.json package-lock.json .npmrc ./
COPY prisma ./prisma

RUN --mount=type=cache,target=/root/.npm \
  npm ci --no-audit --no-fund

FROM deps AS tools

COPY . .

CMD ["npm", "run", "db:generate"]

FROM deps AS builder

ARG NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder
ARG NEXT_PUBLIC_BASE_URL=http://localhost:3000
ARG NEXT_PUBLIC_JITSI_DOMAIN=meet.jit.si
ARG VERCEL_PREVIEW_FEEDBACK_ENABLED=0

COPY . .

RUN NODE_ENV=production \
  NEXT_PUBLIC_SUPABASE_URL="$NEXT_PUBLIC_SUPABASE_URL" \
  NEXT_PUBLIC_SUPABASE_ANON_KEY="$NEXT_PUBLIC_SUPABASE_ANON_KEY" \
  NEXT_PUBLIC_BASE_URL="$NEXT_PUBLIC_BASE_URL" \
  NEXT_PUBLIC_JITSI_DOMAIN="$NEXT_PUBLIC_JITSI_DOMAIN" \
  VERCEL_PREVIEW_FEEDBACK_ENABLED="$VERCEL_PREVIEW_FEEDBACK_ENABLED" \
  AUTH_URL="$NEXT_PUBLIC_BASE_URL" \
  NEXTAUTH_URL="$NEXT_PUBLIC_BASE_URL" \
  SUPABASE_SERVICE_ROLE_KEY=build-placeholder \
  AUTH_SECRET=build-placeholder \
  SYSTEM_SETTINGS_ENCRYPTION_KEY=build-placeholder \
  MFA_SECRET_ENCRYPTION_KEY=build-placeholder \
  npm run build

FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates \
    dumb-init \
    fontconfig \
    fonts-liberation \
    openssl \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs nextjs

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma

RUN mkdir -p .next/cache \
  && chown -R nextjs:nodejs /app

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/', { redirect: 'manual' }).then((r) => process.exit(r.status < 500 ? 0 : 1)).catch(() => process.exit(1))"

CMD ["dumb-init", "node", "server.js"]
