# AGENTS.md — citaagil-core

This repository is the **shared platform base** (`@citaagil/platform`) plus a thin demo app.

## Scope

- **In:** tokens/UI, generic RBAC helpers, DB kit (`withTx`, auth fragment), money/time, Result/errors, logger, phone MX, layout/toast/shell slots, idempotency, login-throttle, file helpers, minimal pg-boss.
- **Out:** salones/eventos product domain (Venue/Event/Occupancy/Payments, landing/vitrina, onboarding, WhatsApp/PDF/ops salones, commercial plan, business event calendar, salones Actions matrix).

Do not reintroduce salones niche code here. Do not touch `citaagil-single` from this repo’s work unless the user explicitly asks.

## Verify before claiming done

- `pnpm typecheck`
- `pnpm test`
- `pnpm build` (when UI/app or package exports change)
- `pnpm lint` / `pnpm format` as needed

## Docs

- Root README describes the repo shape.
- Package details: `packages/platform/README.md`
- Product/spec docs for salones belong in the product app, not here.
