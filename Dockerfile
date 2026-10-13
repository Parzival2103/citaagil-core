FROM node:24-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
# Prisma no detecta libssl en bookworm-slim si falta el binario openssl.
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@12.11.2 --activate
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml .npmrc pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION NEXT_TELEMETRY_DISABLED=1
# Variables mínimas para que la validación de configuración no falle durante el build (no se usan en runtime)
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build BETTER_AUTH_SECRET=build-secret-build-secret-build-secret-1234 \
    BETTER_AUTH_URL=http://localhost:3000 APP_URL=http://localhost:3000 APP_MODE=production FILES_DIR=/app/files WHATSAPP_PROVIDER=fake
RUN pnpm prisma generate && pnpm next build
RUN pnpm prune --prod

FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
COPY --from=build --chown=node:node /app/package.json /app/pnpm-lock.yaml /app/.npmrc /app/pnpm-workspace.yaml /app/tsconfig.json /app/next.config.ts /app/prisma.config.ts /app/postcss.config.mjs ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/src ./src
RUN mkdir -p /app/files && chown node:node /app/files
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.status===200||r.status===503?0:1)).catch(()=>process.exit(1))"
CMD ["pnpm", "start"]
