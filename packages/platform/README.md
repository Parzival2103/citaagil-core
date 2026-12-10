# `@citaagil/platform`

Internal workspace package (UI + generic RBAC + DB base + shared libs). **Not** published to npm.

## Consume

```ts
import { parseMoney, createAuthz, createWithTx } from '@citaagil/platform'
import { Button } from '@citaagil/platform/ui/button'
import { PlatformShell } from '@citaagil/platform/shell'
```

## Includes

- Tokens / theme / UI kit / layout / toast / shell with slots
- RBAC engine (`createAuthz`) — each app owns its Actions matrix
- `createWithTx`, `pg-error`, Prisma fragment: auth + idempotency + audit
- money, time/calendar-format, Result/errors, logger, phone MX, login-throttle, limits
- file helpers (`sha256`, `writeFileAtomically`), minimal pg-boss (`createBossManager`)

## Does not include

Venue/Event/Occupancy, salones Actions matrix, payments, WhatsApp messaging, contract PDFs, onboarding, landing/vitrina/ops, commercial plan, product migrations (each app owns migrations).

## Prisma

See `prisma/platform-auth.prisma`. Apps compose those models into their schema and generate their own migrations.
