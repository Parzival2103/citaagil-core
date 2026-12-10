# citaagil-core

Shared **platform** package for Cita Ágil products — not a salones/eventos product repo.

## Layout

```
packages/platform/   # @citaagil/platform (UI, RBAC helpers, DB kit, money/time, …)
src/                 # thin Next.js demo that consumes the package
prisma/              # demo schema = platform auth fragment only
```

Product domains (Venue/Event/Occupancy/Payments, landing/vitrina, onboarding, WhatsApp/PDF ops, salones Actions matrices, commercial plan, business calendar) live in product apps such as `citaagil-single`, not here.

## Commands

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build
pnpm dev
```

## Package

See [`packages/platform/README.md`](packages/platform/README.md).
