# `@citaagil/platform`

Paquete interno de workspace (UI + RBAC genérico + DB base + libs transversales). **No** se publica a npm.

## Consumo

```ts
import { parseMoney, createAuthz, createWithTx } from '@citaagil/platform'
import { Button } from '@citaagil/platform/ui/button'
import { PlatformShell } from '@citaagil/platform/shell'
```

En la app (citaagil-single) muchos paths históricos (`@/lib/money`, `@/components/ui/*`) reexportan desde aquí.

## Incluye

- Tokens / theme / kit UI / layout / toast / shell con slots
- Motor RBAC (`createAuthz`) — la matriz de Actions es de cada app
- `createWithTx`, `pg-error`, fragmento Prisma auth + idempotency + audit
- money, time/calendar-format, Result/errors, logger, phone MX, login-throttle, limits
- helpers de archivo (`sha256`, `writeFileAtomically`), pg-boss mínimo (`createBossManager`)

## No incluye

Venue/Event, matriz salones, payments, WhatsApp, PDF de contrato, onboarding, landing/vitrina/ops, plan comercial, migraciones (cada app las posee).

## Prisma

Ver `prisma/platform-auth.prisma`. La app copia/compone esos modelos en su schema y genera sus propias migraciones.
