FROM node:24-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH COREPACK_HOME=/pnpm/corepack
# Prisma no detecta libssl en bookworm-slim si falta el binario openssl.
# tini es el PID 1 del runner: reenvía SIGTERM a Node (ver scripts/docker/entrypoint.sh).
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates tini && rm -rf /var/lib/apt/lists/*
RUN mkdir -p "$COREPACK_HOME" \
 && corepack enable \
 && corepack prepare pnpm@12.11.2 --activate \
 && pnpm --version \
 && bin="$(find "$COREPACK_HOME" -type f -name pnpm | head -n 1)" \
 && test -n "$bin" \
 && ln -sfn "$bin" /pnpm/pnpm \
 && chown -R node:node /pnpm \
 && chmod -R a+rX /pnpm \
 && su -s /bin/sh node -c "export PATH='$PATH' COREPACK_HOME='$COREPACK_HOME' COREPACK_ENABLE_NETWORK=0; pnpm --version"
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml .npmrc pnpm-workspace.yaml ./
COPY patches ./patches
RUN CI=true pnpm install --frozen-lockfile
COPY . .
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION NEXT_TELEMETRY_DISABLED=1 \
    DATABASE_URL=postgresql://build:build@localhost:5432/build \
    APP_URL=http://localhost:3000 APP_MODE=production FILES_DIR=/app/files WHATSAPP_PROVIDER=fake \
    PLAN=max MAX_VENUES=5 MAX_USERS=20
RUN BETTER_AUTH_SECRET=build-secret-build-secret-build-secret-1234 \
    BETTER_AUTH_URL=http://localhost:3000 \
    CI=true \
    sh -c 'pnpm prisma generate && pnpm next build'
RUN CI=true pnpm prune --prod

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
COPY --chmod=755 scripts/docker/entrypoint.sh /usr/local/bin/citaagil-entrypoint.sh
RUN mkdir -p /app/files && chown node:node /app/files
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.status===200||r.status===503?0:1)).catch(()=>process.exit(1))"
# El compose cambia el CMD del worker (`pnpm worker`), no la entrada: tini y el entrypoint valen para los dos.
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/citaagil-entrypoint.sh"]
CMD ["pnpm", "start"]
