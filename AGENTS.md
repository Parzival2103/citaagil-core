# AGENTS.md — citaagil-core

This repository is the **shared platform base** (`@citaagil/platform`) plus a thin demo app.

## Scope

- **In:** tokens/UI, generic RBAC helpers, DB kit (`withTx`, auth fragment), money/time, Result/errors, logger, phone MX, layout/toast/shell slots, idempotency, login-throttle, file helpers, minimal pg-boss.
- **Out:** salones/eventos product domain (Venue/Event/Occupancy/Payments, landing/vitrina, onboarding, WhatsApp/PDF/ops salones, commercial plan, business event calendar, salones Actions matrix).

Do not reintroduce salones niche code here. Do not touch `citaagil-single` from this repo’s work unless the user explicitly asks.

## Local demo

```bash
cp .env.demo .env && pnpm db:up && pnpm db:deploy && pnpm seed:demo && pnpm dev
```

Demo login: `demo@citaagil.local` / `DemoPass123!` (`APP_MODE=rehearsal`). Details: `docs/demo.md`.

## Verify before claiming done

- `pnpm typecheck`
- `pnpm test`
- `pnpm build` (when UI/app or package exports change)
- `pnpm lint` / `pnpm format` as needed

## Docs

- Root README describes the repo shape and local demo.
- Package details: `packages/platform/README.md`
- Product/spec docs for salones belong in the product app, not here.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
