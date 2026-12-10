# citaagil-core

Shared **platform** package for Cita Ágil products — not a salones/eventos product repo.

## Layout

```
packages/platform/   # @citaagil/platform (UI, RBAC helpers, DB kit, money/time, …)
src/                 # thin Next.js demo that consumes the package
prisma/              # demo schema = platform auth fragment only
```

## Local demo (with login)

Demo credentials (seeded; also shown on `/login` when `APP_MODE=rehearsal`):

|              |                       |
| ------------ | --------------------- |
| **Email**    | `demo@citaagil.local` |
| **Password** | `DemoPass123!`        |

```bash
pnpm install
cp .env.demo .env
pnpm db:up          # starts Postgres on 127.0.0.1:5433 via docker compose
pnpm db:deploy      # applies platform-auth migrations
pnpm seed:demo      # creates/updates the demo user
pnpm dev            # http://localhost:3000 → /login
```

Or after `db:up` once: `pnpm demo` (deploy + seed + `next dev`).

Without Docker, point `DATABASE_URL` at any Postgres and skip `pnpm db:up`.

## Other commands

```bash
pnpm typecheck
pnpm test
pnpm build
```

## Package

See [`packages/platform/README.md`](packages/platform/README.md).
