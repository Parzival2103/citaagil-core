# V3a Pagos, saldo y confirmación por anticipo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Registrar y anular abonos con idempotencia, saldo derivado, confirmación automática por anticipo y asientos de comisión `ACCRUAL`/`REVERSAL`, incluidas las combinaciones "Apartar y abonar", "Re-apartar y abonar" y "Extender y abonar", con la pestaña Pagos del Detalle funcionando.

**Architecture:** Módulo nuevo `src/modules/payments/` (dueño de `payments` y `payment_reversals`; `domain/balance.ts` y `domain/movements.ts` puros) y `src/modules/commissions/` (dueño de `commission_entries`; `domain/entries.ts` puro). Un ayudante de caso de uso, `postPaymentInTx`, concentra la regla de abono (estado, fecha efectiva, pago, confirmación condicional, asiento, auditoría) y lo reutilizan `registerPayment`, `holdEvent` y `extendHold`. Orden en toda mutación: `authorize` → `withTx` → `lockEventInScope` → `withIdempotency` → reglas → efectos → auditoría. D-14 (`cobrado > 0`) se aplica en `expireHoldIfDue` y en las listas de vencidos a través de un filtro en `src/usecases/`, porque `scheduling` no puede importar `payments`.

**Tech Stack:** El mismo de V2 (Next.js 16.4, React 19, Prisma 7.10.0 + `@prisma/adapter-pg`, PostgreSQL 16, Zod 4, Vitest, Playwright). Sin paquetes nuevos.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (§3.2, §3.4, §3.6, §4.3, §5.1, §5.2 I-03/I-04/I-07/I-07b/I-07c/I-08/I-11, §5.4, §5.5, §5.6, §7.2). **Alcance aprobado:** `docs/superpowers/plans/2026-10-16-v3-pagos-saldo-scope.md` (decisiones 1–12; este plan es la parte V3a). V3b (devoluciones, cambio de líneas con pagos, ficha del cliente) es otro plan y empieza solo con V3a fusionado.

## Global Constraints

- **Predecesor:** `main` con `e33ef7b` (cierre 2) y `bf2a398` (alcance de V3). Antes de la Task 0, `git log --oneline main | grep -c "e33ef7b\|Merge branch 'v2-correcciones-2'"` ≥ 1 y `ls prisma/migrations` termina en `20261016202742_event_lines_removed_at`. Si no, **detente** y avisa al coordinador.
- Dinero: `bigint` centavos en servidor y BD; cadena decimal entera en JSON y en props de componentes cliente; entrada con `parseMoney`; `applyBps` half-up simétrico; prohibido `number` para importes salvo `assertSafeInteger` al formatear.
- Tiempo: solo `src/lib/time` (`instantToLocal`, `localToInstant`, `addLocalDays`). Prohibido `new Date(y, m, d)`. La fecha efectiva usa la zona **del evento** (`Event.timeZone`).
- Permisos: `ctx` solo de `requireCtx()`; `authorize(ctx, acción, venueId?)` en toda vía; acciones ya existentes (`payment.register`, `payment.reverse`, `event.hold`, `event.manage`). El actor de sistema no abona (CA-23).
- Concurrencia: `READ COMMITTED`; candado de `events` antes de leer saldo o escribir hijos; cambios de estado con `updateMany({ where: { id, status } })` + `count === 1`; reintento solo vía `withTx` (§5.4).
- Idempotencia (I-11): `withIdempotency` después del candado; scopes `payment.register`, `payment.reverse`, `event.hold` (con pago), `event.extend` (nuevo, solo con pago). Las respuestas no llevan `bigint` (la repetición devuelve exactamente lo mismo).
- Módulos: un módulo escribe solo sus tablas; `usecases/*` coordinan. Dirección de imports de dominio: `commissions → payments → events → scheduling`. `scheduling` no importa `payments`.
- **Una migración** (Task 1). No editar migraciones aplicadas.
- UI: español, tokens semánticos (sin hex), `min-h-11`, etiquetas además de color, nunca éxito antes de la respuesta del servidor, formularios sin `<form action>` (patrón `useSubmit` de C-8/C-9). Ningún texto nuevo dice "turno".
- Pruebas de carrera: dos conexiones PostgreSQL reales con `waitForLockWait`/barreras (`tests/helpers/sync.ts`); nada de `setTimeout` como sincronización.
- Cierre de cada tarea: prueba del riesgo en verde + `pnpm typecheck` + `pnpm lint`; `pnpm build` si toca `src/app`. Antes de cualquier comando: `export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"` y `pnpm db:up` si Postgres no corre. No correr `pnpm test:db` y `pnpm test:e2e` a la vez.
- Commits por tarea, `feat|fix|test|chore|docs(scope): …`, terminando con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. El ejecutor **no** edita `AGENTS.md`, `docs/status.md`, `docs/decisions.md`, `docs/agent/*`, el spec ni el plan maestro.

---

## File Structure

| Ruta | Responsabilidad |
|---|---|
| `src/app/(app)/(v0)/layout.tsx`, `src/components/shell/app-shell.tsx`, `src/app/(app)/clientes/[id]/page.tsx` | Task 0: sin desborde a 390 px; ficha inexistente → 404 |
| `prisma/schema.prisma` + `prisma/migrations/<ts>_v3a_payments/` | `Payment`, `PaymentReversal`, `CommissionEntry`, enums, CHECK y triggers I-03 |
| `tests/helpers/migrations.ts` | `latestMigrationName()` para health/cli |
| `src/modules/payments/domain/balance.ts` | Saldo, anticipo mínimo, indicadores, `isExpirable` (puro) |
| `src/modules/payments/domain/movements.ts` | Qué abono admite cada estado y rol; fecha efectiva (puro) |
| `src/modules/commissions/domain/entries.ts` | `accrualFor`, `reversalOf`, `consumedBase`, `isOverBase` (puro) |
| `src/modules/payments/schemas.ts` | `paymentInputSchema`, `toPaymentDraft`, esquemas de registrar/anular |
| `src/modules/payments/service.ts` | Escribe `payments`/`payment_reversals`; `collectedFor` |
| `src/modules/payments/queries.ts` | `forEvent` (Detalle), `collectedByEvents` (interna) |
| `src/modules/commissions/service.ts` | Escribe `commission_entries`; `consumedBase`, `findAccrual` |
| `src/usecases/post-payment.ts` | `postPaymentInTx` (regla de abono común) |
| `src/usecases/register-payment.ts`, `reverse-payment.ts`, `expirable-holds.ts` | Casos de uso nuevos |
| `src/usecases/hold-event.ts`, `extend-hold.ts`, `expire-hold.ts`, `inline-expiry.ts`, `src/jobs/handlers/holds-expire.ts` | Abono combinado y D-14 |
| `src/app/(app)/payment-form.ts` | `readPaymentFields(fd, prefix)` |
| `src/app/(app)/eventos/[id]/payment-fields.tsx`, `payments-tab.tsx` | UI de abono y lista de pagos |
| `src/app/(app)/eventos/[id]/{actions.ts,page.tsx,event-detail-view.tsx,scheduling-actions.tsx}` | Cableado de saldo, pestaña Pagos y formularios con abono |

Orden obligatorio: Tasks 0 → 12 en secuencia.

---

### Task 0: Sin desborde horizontal a 390 px y ficha de cliente inexistente → 404

**Req/CA:** CA-25 / D-25 (sin scroll horizontal en móvil); alcance V3 decisión 12. Medido el 2026-10-16 con Playwright a 390×844: la etiqueta "(próximamente)" de Cobros en la barra inferior mide 82.9 px en una columna de ~78 px (documento de 392 px en todas las pantallas con barra), y el menú heredado de `(v0)/layout.tsx` pone 7 enlaces más "Salir" en una fila (documento de **604 px** en `/inicio` y `/configuracion/*` para el propietario). `/clientes/<id>` inexistente responde HTTP 500 porque `getWithEventsInScope` lanza `NotFoundError` sin capturar.

**Files:**
- Modify: `src/components/shell/app-shell.tsx`, `src/app/(app)/(v0)/layout.tsx`, `src/app/(app)/clientes/[id]/page.tsx`
- Test: `tests/e2e/layout-mobile.spec.ts` (nueva)

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/e2e/layout-mobile.spec.ts`:

```ts
import { expect } from '@playwright/test'
import { createDraftAndOpen, login, test } from './helpers'

test('a 390 px ninguna pantalla desborda horizontalmente (CA-25)', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, { name: 'Cliente Ancho', phone: '6645550201', date: '2026-12-21' })
  const eventPath = new URL(page.url()).pathname
  const paths = [
    '/inicio',
    '/calendario',
    '/calendario?vista=agenda',
    '/calendario?reserva=1',
    '/clientes',
    eventPath,
    '/configuracion/empresa',
    '/configuracion/apariencia',
    '/configuracion/salones',
    '/configuracion/equipo',
  ]
  for (const path of paths) {
    await page.goto(path)
    const size = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }))
    expect(size.scroll, path).toBeLessThanOrEqual(size.client)
  }
})

test('una ficha de cliente inexistente responde 404, no 500', async ({ page }) => {
  await login(page)
  const response = await page.goto('/clientes/no-existe')
  expect(response?.status()).toBe(404)
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm exec playwright test tests/e2e/layout-mobile.spec.ts`
Expected: FAIL — `/inicio` con `scroll` 604 > 390 (o `/calendario` con 392) y la ficha con status 500.

- [ ] **Step 3: Barra inferior**

En `src/components/shell/app-shell.tsx`, dentro de la rama `placement === 'bottom'` del ítem deshabilitado, reemplaza:

```tsx
              <span className="text-[0.6875rem] leading-tight">(próximamente)</span>
```

por:

```tsx
              <span className="block w-full truncate text-[0.6875rem] leading-tight">(pronto)</span>
```

(La barra lateral conserva "(próximamente)": allí hay ancho.)

- [ ] **Step 4: Menú heredado de V0**

En `src/app/(app)/(v0)/layout.tsx`, en el `className` del `<nav aria-label="Principal">`, cambia `order-last flex justify-around` por `order-last flex flex-wrap justify-center gap-x-1`. El resto de clases (`md:…`) no cambia.

- [ ] **Step 5: Ficha inexistente → 404**

En `src/app/(app)/clientes/[id]/page.tsx`:

1. Añade `import { notFound } from 'next/navigation'` y `import { isAppError } from '@/lib/errors'`.
2. Reemplaza el `Promise.all` y su destructuración por:

```tsx
  const [company, venueList, found] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    customersQueries.getWithEventsInScope(ctx, id).catch((error: unknown) => {
      if (isAppError(error) && error.code === 'NOT_FOUND') return null
      throw error
    }),
  ])
  if (!found) notFound()
  const { customer, events } = found
```

- [ ] **Step 6: Ejecutar y comprobar que pasa**

Run: `pnpm exec playwright test tests/e2e/layout-mobile.spec.ts`
Expected: PASS. Si la ficha respondiera 200 con la página de "no encontrado" por streaming, **no** relajes la aserción: anótalo en el informe de la tarea y avisa al coordinador.

- [ ] **Step 7: typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`

```bash
git add src/components/shell/app-shell.tsx "src/app/(app)/(v0)/layout.tsx" "src/app/(app)/clientes/[id]/page.tsx" tests/e2e/layout-mobile.spec.ts
git commit -m "fix(ui): sin desborde a 390 px y ficha de cliente inexistente responde 404

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1: Esquema de pagos, anulaciones y asientos (I-03, I-07b)

**Req/CA:** §5.1 (`Payment`, `PaymentReversal`, `CommissionEntry`), I-03 (hechos monetarios inmutables), I-07b (unicidad de asientos), I-08, I-10; alcance V3 "Modelo de datos".

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/<timestamp>_v3a_payments/migration.sql` (generada + SQL manual)
- Create: `tests/helpers/migrations.ts`
- Modify: `tests/db/health.test.ts`, `tests/db/cli.test.ts`
- Test: `tests/db/payments-schema.test.ts`

**Interfaces:**
- Produces: modelos Prisma `Payment` (`eventId`, `amount`, `method: PaymentMethod`, `paidAt`, `recordedAt`, `reference`, `note`, `registeredById`, `status: PaymentStatus`, relaciones `event`, `registeredBy`, `reversal`), `PaymentReversal` (`paymentId` único, `reason`, `byId`, `at`), `CommissionEntry` (`eventId`, `beneficiaryUserId`, `rateBps`, `kind: CommissionEntryKind`, `amount`, `baseAmount`, `sourceType: CommissionSourceType`, `sourceId`, `reason`, `createdAt`). Enums `PaymentMethod { CASH TRANSFER OTHER }`, `PaymentStatus { POSTED REVERSED }`, `CommissionEntryKind { ACCRUAL REVERSAL REFUND_ADJ MANUAL_ADJ PAYOUT }`, `CommissionSourceType { PAYMENT REVERSAL REFUND REFUND_VOID }`. `latestMigrationName(): string`.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/db/payments-schema.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { withPgClient } from '../helpers/db'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

async function seedPayment() {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id, { status: 'HOLD' })
  const payment = await prisma.payment.create({
    data: {
      eventId: event.id,
      amount: 100_000n,
      method: 'CASH',
      paidAt: new Date(),
      registeredById: 'u-owner',
    },
  })
  return { event, payment }
}

describe('esquema de pagos (I-03, I-07b)', () => {
  beforeEach(resetScheduling)

  it('un pago no admite importe cero', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    await expect(
      prisma.payment.create({
        data: { eventId: event.id, amount: 0n, method: 'CASH', paidAt: new Date(), registeredById: 'u-owner' },
      }),
    ).rejects.toThrow()
  })

  it('importe, método y fecha no se editan; el estado solo pasa de POSTED a REVERSED; no se borra', async () => {
    const { payment } = await seedPayment()
    await withPgClient(async (c) => {
      await expect(c.query('UPDATE payments SET amount = 1 WHERE id = $1', [payment.id])).rejects.toThrow(/I-03/)
      await expect(c.query(`UPDATE payments SET method = 'TRANSFER' WHERE id = $1`, [payment.id])).rejects.toThrow(/I-03/)
      await expect(
        c.query(`UPDATE payments SET paid_at = paid_at - interval '1 day' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
      await c.query(`UPDATE payments SET status = 'REVERSED' WHERE id = $1`, [payment.id])
      await expect(c.query(`UPDATE payments SET status = 'POSTED' WHERE id = $1`, [payment.id])).rejects.toThrow(/I-03/)
      await expect(c.query('DELETE FROM payments WHERE id = $1', [payment.id])).rejects.toThrow(/I-03/)
    })
  })

  it('un asiento no se edita ni se borra y es único por origen, tipo y beneficiario', async () => {
    const { event, payment } = await seedPayment()
    const data = {
      eventId: event.id,
      beneficiaryUserId: 'u-seller',
      rateBps: 1000,
      kind: 'ACCRUAL' as const,
      amount: 10_000n,
      baseAmount: 100_000n,
      sourceType: 'PAYMENT' as const,
      sourceId: payment.id,
    }
    const entry = await prisma.commissionEntry.create({ data })
    await expect(prisma.commissionEntry.create({ data })).rejects.toThrow()
    await withPgClient(async (c) => {
      await expect(c.query('UPDATE commission_entries SET amount = 1 WHERE id = $1', [entry.id])).rejects.toThrow(/I-03/)
      await expect(c.query('DELETE FROM commission_entries WHERE id = $1', [entry.id])).rejects.toThrow(/I-03/)
    })
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/payments-schema.test.ts`
Expected: FAIL — `prisma.payment` no existe.

- [ ] **Step 3: Esquema Prisma**

En `prisma/schema.prisma`:

1. En `model User`, añade:

```prisma
  paymentsRegistered   Payment[]         @relation("PaymentRegisteredBy")
  commissionEntries    CommissionEntry[] @relation("CommissionBeneficiary")
```

2. En `model Event`, junto a `lines` y `occupancies`, añade:

```prisma
  payments                 Payment[]
  commissionEntries        CommissionEntry[]
```

3. Al final de la sección de eventos, añade:

```prisma
// ---------- Pagos (V3a; I-03: solo `status` cambia, y solo POSTED → REVERSED) ----------
enum PaymentMethod {
  CASH
  TRANSFER
  OTHER
}

enum PaymentStatus {
  POSTED
  REVERSED
}

model Payment {
  id             String           @id @default(uuid(7))
  eventId        String           @map("event_id")
  amount         BigInt
  method         PaymentMethod
  paidAt         DateTime         @map("paid_at")
  recordedAt     DateTime         @default(now()) @map("recorded_at")
  reference      String?
  note           String?
  registeredById String           @map("registered_by_id")
  status         PaymentStatus    @default(POSTED)
  event          Event            @relation(fields: [eventId], references: [id])
  registeredBy   User             @relation("PaymentRegisteredBy", fields: [registeredById], references: [id])
  reversal       PaymentReversal?

  @@index([eventId])
  @@map("payments")
}

model PaymentReversal {
  id        String   @id @default(uuid(7))
  paymentId String   @unique @map("payment_id")
  reason    String
  byId      String   @map("by_id")
  at        DateTime @default(now())
  payment   Payment  @relation(fields: [paymentId], references: [id])

  @@map("payment_reversals")
}

// ---------- Comisiones (asientos desde V3a; D-19, I-07, I-07b, I-07c) ----------
enum CommissionEntryKind {
  ACCRUAL
  REVERSAL
  REFUND_ADJ
  MANUAL_ADJ
  PAYOUT
}

enum CommissionSourceType {
  PAYMENT
  REVERSAL
  REFUND
  REFUND_VOID
}

model CommissionEntry {
  id                String               @id @default(uuid(7))
  eventId           String               @map("event_id")
  beneficiaryUserId String               @map("beneficiary_user_id")
  rateBps           Int                  @map("rate_bps")
  kind              CommissionEntryKind
  amount            BigInt
  baseAmount        BigInt               @map("base_amount")
  sourceType        CommissionSourceType @map("source_type")
  sourceId          String               @map("source_id")
  reason            String?
  createdAt         DateTime             @default(now()) @map("created_at")
  event             Event                @relation(fields: [eventId], references: [id])
  beneficiary       User                 @relation("CommissionBeneficiary", fields: [beneficiaryUserId], references: [id])

  @@unique([sourceType, sourceId, kind, beneficiaryUserId])
  @@index([eventId])
  @@index([beneficiaryUserId])
  @@map("commission_entries")
}
```

- [ ] **Step 4: Migración**

Run: `pnpm prisma migrate dev --create-only --name v3a_payments`

Al final del `migration.sql` generado (después de las sentencias de Prisma), añade:

```sql
-- I-03 / I-10: hechos monetarios inmutables (SQL manual, no lo gestiona Prisma).
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_positive" CHECK ("amount" > 0);

CREATE FUNCTION forbid_fact_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'I-03: % es un hecho histórico y no se modifica', TG_TABLE_NAME
    USING ERRCODE = 'P0001';
END $$;

CREATE FUNCTION payments_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.event_id, NEW.amount, NEW.method, NEW.paid_at, NEW.recorded_at, NEW.reference, NEW.note, NEW.registered_by_id)
     IS DISTINCT FROM
     ROW(OLD.event_id, OLD.amount, OLD.method, OLD.paid_at, OLD.recorded_at, OLD.reference, OLD.note, OLD.registered_by_id) THEN
    RAISE EXCEPTION 'I-03: un pago no se edita; se anula' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status = 'POSTED' AND NEW.status = 'REVERSED') THEN
    RAISE EXCEPTION 'I-03: un pago solo pasa de POSTED a REVERSED' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER payments_guard BEFORE UPDATE ON "payments"
  FOR EACH ROW EXECUTE FUNCTION payments_guard();
CREATE TRIGGER payments_no_delete BEFORE DELETE ON "payments"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();
CREATE TRIGGER payment_reversals_frozen BEFORE UPDATE OR DELETE ON "payment_reversals"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();
CREATE TRIGGER commission_entries_frozen BEFORE UPDATE OR DELETE ON "commission_entries"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();
```

(`TRUNCATE` de las pruebas no dispara triggers de fila.)

Run: `pnpm prisma migrate dev`
Expected: aplica la migración sin crear otra.

- [ ] **Step 5: Las pruebas de health y CLI dejan de fijar el nombre de la migración**

Crea `tests/helpers/migrations.ts`:

```ts
import fs from 'node:fs'
import path from 'node:path'

/** Última carpeta de `prisma/migrations`; health y verify-restore deben reportarla. */
export function latestMigrationName(): string {
  const names = fs
    .readdirSync(path.resolve('prisma/migrations'))
    .filter((name) => /^\d{14}_/.test(name))
    .sort()
  const last = names.at(-1)
  if (!last) throw new Error('sin migraciones')
  return last
}
```

En `tests/db/health.test.ts` reemplaza `toBe('20261016202742_event_lines_removed_at')` por `toBe(latestMigrationName())`, y lo mismo en `tests/db/cli.test.ts`; añade en ambos `import { latestMigrationName } from '../helpers/migrations'`.

- [ ] **Step 6: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/payments-schema.test.ts tests/db/health.test.ts tests/db/cli.test.ts`
Expected: PASS.

Run: `pnpm prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma`
Expected: `No difference detected.`

- [ ] **Step 7: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add prisma tests/helpers/migrations.ts tests/db/payments-schema.test.ts tests/db/health.test.ts tests/db/cli.test.ts
git commit -m "feat(db): pagos, anulaciones y asientos de comisión inmutables (I-03, I-07b)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Saldo, anticipo mínimo e indicadores (dominio puro)

**Req/CA:** §3.4 (fórmulas e indicadores), I-04, D-14, D-16; alcance V3 decisiones 2, 5, 7 y 10; CA-9.

**Files:**
- Create: `src/modules/payments/domain/balance.ts`
- Test: `tests/unit/balance.test.ts`

**Interfaces:**
- Produces:
  - `type Balance = { contracted: Cents; collected: Cents; exigible: Cents; pending: Cents; credit: Cents }`
  - `type DepositRule = { type: 'PERCENT' | 'FIXED'; value: bigint }`
  - `contracted(lines: readonly { amount: Cents; removedAt?: Date | null }[]): Cents`
  - `collected(payments: readonly { amount: Cents; status: 'POSTED' | 'REVERSED' }[]): Cents`
  - `balanceOf(p: { status: EventStatus; cancellationChargeAmount: Cents | null; contracted: Cents; collected: Cents }): Balance`
  - `depositRuleFor(venue: { depositRuleType: 'PERCENT' | 'FIXED' | null; depositRuleValue: bigint | null }, settings: { depositRuleType: 'PERCENT' | 'FIXED'; depositRuleValue: bigint }): DepositRule`
  - `minDeposit(rule: DepositRule, contracted: Cents): Cents | null`
  - `type Indicators = { sinPagos; conAnticipo; anticipoInsuficiente; apartadoVencidoConAbono; liquidado; conSaldoAFavor; liquidacionVencida: boolean; settleBy: LocalDate }`
  - `indicators(p: { status: EventStatus; holdExpiresAt: Date | null; eventDate: LocalDate; balance: Balance; minDeposit: Cents | null; settlementDaysBefore: number; today: LocalDate; now: Date }): Indicators`
  - `isExpirable(p: { status: EventStatus; holdExpiresAt: Date | null; collected: Cents; now: Date }): boolean`

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/unit/balance.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  balanceOf,
  collected,
  contracted,
  depositRuleFor,
  indicators,
  isExpirable,
  minDeposit,
} from '@/modules/payments/domain/balance'

const settings = { depositRuleType: 'PERCENT' as const, depositRuleValue: 3000n }
const now = new Date('2030-03-10T18:00:00Z')

describe('saldo (§3.4)', () => {
  it('contratado suma solo líneas vigentes; cobrado solo pagos POSTED', () => {
    expect(contracted([{ amount: 1_000_000n }, { amount: -100_000n }, { amount: 50_000n, removedAt: now }])).toBe(900_000n)
    expect(collected([{ amount: 300_000n, status: 'POSTED' }, { amount: 200_000n, status: 'REVERSED' }])).toBe(300_000n)
  })

  it('exigible = contratado; en CANCELLED, el cargo (D-16)', () => {
    expect(balanceOf({ status: 'CONFIRMED', cancellationChargeAmount: null, contracted: 1_500_000n, collected: 400_000n })).toEqual({
      contracted: 1_500_000n,
      collected: 400_000n,
      exigible: 1_500_000n,
      pending: 1_100_000n,
      credit: 0n,
    })
    expect(balanceOf({ status: 'CANCELLED', cancellationChargeAmount: 200_000n, contracted: 1_500_000n, collected: 500_000n })).toEqual({
      contracted: 1_500_000n,
      collected: 500_000n,
      exigible: 200_000n,
      pending: 0n,
      credit: 300_000n,
    })
    expect(balanceOf({ status: 'CANCELLED', cancellationChargeAmount: null, contracted: 1_500_000n, collected: 0n }).exigible).toBe(0n)
  })
})

describe('anticipo mínimo (decisión 5)', () => {
  it('la regla del salón gana; si no, la de Settings', () => {
    expect(depositRuleFor({ depositRuleType: 'FIXED', depositRuleValue: 100_000n }, settings)).toEqual({ type: 'FIXED', value: 100_000n })
    expect(depositRuleFor({ depositRuleType: null, depositRuleValue: null }, settings)).toEqual({ type: 'PERCENT', value: 3000n })
  })

  it('PERCENT con applyBps; FIXED topado al contratado; contratado 0 → null', () => {
    expect(minDeposit({ type: 'PERCENT', value: 3000n }, 1_500_000n)).toBe(450_000n)
    expect(minDeposit({ type: 'PERCENT', value: 3333n }, 100n)).toBe(33n)
    expect(minDeposit({ type: 'FIXED', value: 2_000_000n }, 1_500_000n)).toBe(1_500_000n)
    expect(minDeposit({ type: 'FIXED', value: 100_000n }, 1_500_000n)).toBe(100_000n)
    expect(minDeposit({ type: 'PERCENT', value: 3000n }, 0n)).toBeNull()
  })
})

describe('indicadores (§3.4, decisiones 2, 7, 10)', () => {
  const base = { eventDate: '2030-03-20', settlementDaysBefore: 7, today: '2030-03-10', now }
  const bal = (status: 'HOLD' | 'CONFIRMED', got: bigint) =>
    balanceOf({ status, cancellationChargeAmount: null, contracted: 1_500_000n, collected: got })

  it('confirmado sin el anticipo (aun por excepción) → anticipoInsuficiente', () => {
    const r = indicators({ ...base, status: 'CONFIRMED', holdExpiresAt: null, balance: bal('CONFIRMED', 0n), minDeposit: 450_000n })
    expect(r).toMatchObject({ sinPagos: true, conAnticipo: false, anticipoInsuficiente: true })
    const ok = indicators({ ...base, status: 'CONFIRMED', holdExpiresAt: null, balance: bal('CONFIRMED', 450_000n), minDeposit: 450_000n })
    expect(ok).toMatchObject({ conAnticipo: true, anticipoInsuficiente: false })
  })

  it('HOLD vencido con cobrado > 0 → apartadoVencidoConAbono; sin cobro, no', () => {
    const due = new Date(now.getTime() - 1_000)
    expect(indicators({ ...base, status: 'HOLD', holdExpiresAt: due, balance: bal('HOLD', 1n), minDeposit: 450_000n }).apartadoVencidoConAbono).toBe(true)
    expect(indicators({ ...base, status: 'HOLD', holdExpiresAt: due, balance: bal('HOLD', 0n), minDeposit: 450_000n }).apartadoVencidoConAbono).toBe(false)
  })

  it('liquidar antes de eventDate − N; vencida solo pasada esa fecha con pendiente', () => {
    const r = indicators({ ...base, status: 'CONFIRMED', holdExpiresAt: null, balance: bal('CONFIRMED', 450_000n), minDeposit: 450_000n })
    expect(r).toMatchObject({ settleBy: '2030-03-13', liquidacionVencida: false })
    const late = indicators({ ...base, today: '2030-03-14', status: 'CONFIRMED', holdExpiresAt: null, balance: bal('CONFIRMED', 450_000n), minDeposit: 450_000n })
    expect(late.liquidacionVencida).toBe(true)
    const paid = indicators({ ...base, today: '2030-03-14', status: 'CONFIRMED', holdExpiresAt: null, balance: bal('CONFIRMED', 1_500_000n), minDeposit: 450_000n })
    expect(paid).toMatchObject({ liquidacionVencida: false, liquidado: true })
  })
})

describe('isExpirable (D-14 con cobrado > 0, decisión 2)', () => {
  const due = new Date(now.getTime() - 1)
  it('HOLD vencido sin cobro → sí; con cobro, vigente u otro estado → no', () => {
    expect(isExpirable({ status: 'HOLD', holdExpiresAt: due, collected: 0n, now })).toBe(true)
    expect(isExpirable({ status: 'HOLD', holdExpiresAt: due, collected: 1n, now })).toBe(false)
    expect(isExpirable({ status: 'HOLD', holdExpiresAt: new Date(now.getTime() + 1), collected: 0n, now })).toBe(false)
    expect(isExpirable({ status: 'CONFIRMED', holdExpiresAt: null, collected: 0n, now })).toBe(false)
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project unit tests/unit/balance.test.ts`
Expected: FAIL — el módulo no existe.

- [ ] **Step 3: Implementar**

Crea `src/modules/payments/domain/balance.ts`:

```ts
import type { EventStatus } from '@/generated/prisma/enums'
import { applyBps, type Cents } from '@/lib/money'
import { addLocalDays, type LocalDate } from '@/lib/time'

/** §3.4: el saldo se deriva de movimientos y nunca se guarda (I-04). */
export type Balance = {
  contracted: Cents
  collected: Cents
  exigible: Cents
  pending: Cents
  credit: Cents
}

export type DepositRule = { type: 'PERCENT' | 'FIXED'; value: bigint }

export function contracted(lines: readonly { amount: Cents; removedAt?: Date | null }[]): Cents {
  return lines.filter((l) => !l.removedAt).reduce((sum, l) => sum + l.amount, 0n)
}

/** V3a: solo pagos. V3b resta las devoluciones POSTED. */
export function collected(payments: readonly { amount: Cents; status: 'POSTED' | 'REVERSED' }[]): Cents {
  return payments.filter((p) => p.status === 'POSTED').reduce((sum, p) => sum + p.amount, 0n)
}

export function balanceOf(p: {
  status: EventStatus
  cancellationChargeAmount: Cents | null
  contracted: Cents
  collected: Cents
}): Balance {
  const exigible = p.status === 'CANCELLED' ? (p.cancellationChargeAmount ?? 0n) : p.contracted
  return {
    contracted: p.contracted,
    collected: p.collected,
    exigible,
    pending: exigible > p.collected ? exigible - p.collected : 0n,
    credit: p.collected > exigible ? p.collected - exigible : 0n,
  }
}

/** La regla del salón, si existe, gana sobre la de Settings. */
export function depositRuleFor(
  venue: { depositRuleType: 'PERCENT' | 'FIXED' | null; depositRuleValue: bigint | null },
  settings: { depositRuleType: 'PERCENT' | 'FIXED'; depositRuleValue: bigint },
): DepositRule {
  if (venue.depositRuleType !== null && venue.depositRuleValue !== null) {
    return { type: venue.depositRuleType, value: venue.depositRuleValue }
  }
  return { type: settings.depositRuleType, value: settings.depositRuleValue }
}

/**
 * Decisión 5 de V3: `FIXED` se topa al contratado vigente; con contratado 0 no hay anticipo y
 * ningún abono confirma automáticamente (`null`).
 */
export function minDeposit(rule: DepositRule, contractedNow: Cents): Cents | null {
  if (contractedNow <= 0n) return null
  if (rule.type === 'PERCENT') return applyBps(contractedNow, Number(rule.value))
  return rule.value < contractedNow ? rule.value : contractedNow
}

export type Indicators = {
  sinPagos: boolean
  conAnticipo: boolean
  anticipoInsuficiente: boolean
  apartadoVencidoConAbono: boolean
  liquidado: boolean
  conSaldoAFavor: boolean
  liquidacionVencida: boolean
  settleBy: LocalDate
}

export function indicators(p: {
  status: EventStatus
  holdExpiresAt: Date | null
  eventDate: LocalDate
  balance: Balance
  minDeposit: Cents | null
  settlementDaysBefore: number
  today: LocalDate
  now: Date
}): Indicators {
  const { balance } = p
  const reached = p.minDeposit !== null && balance.collected >= p.minDeposit
  const settleBy = addLocalDays(p.eventDate, -p.settlementDaysBefore)
  return {
    sinPagos: balance.collected === 0n,
    conAnticipo: reached,
    // Decisión 10: también tras "confirmar sin anticipo"; el Detalle lo explica.
    anticipoInsuficiente: p.status === 'CONFIRMED' && p.minDeposit !== null && !reached,
    apartadoVencidoConAbono:
      p.status === 'HOLD' &&
      p.holdExpiresAt !== null &&
      p.now >= p.holdExpiresAt &&
      balance.collected > 0n,
    liquidado: balance.pending === 0n && balance.credit === 0n,
    conSaldoAFavor: balance.credit > 0n,
    liquidacionVencida:
      (p.status === 'HOLD' || p.status === 'CONFIRMED') && balance.pending > 0n && p.today > settleBy,
    settleBy,
  }
}

/** D-14 con el criterio de V3 (decisión 2): vencido y sin dinero neto recibido. */
export function isExpirable(p: {
  status: EventStatus
  holdExpiresAt: Date | null
  collected: Cents
  now: Date
}): boolean {
  return (
    p.status === 'HOLD' && p.holdExpiresAt !== null && p.now >= p.holdExpiresAt && p.collected === 0n
  )
}
```

- [ ] **Step 4: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project unit tests/unit/balance.test.ts`
Expected: PASS.

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/payments/domain/balance.ts tests/unit/balance.test.ts
git commit -m "feat(payments): saldo derivado, anticipo mínimo e indicadores (§3.4)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Qué abono admite cada estado y rol, y fecha efectiva (dominio puro)

**Req/CA:** §3.4 "Estados que admiten movimientos", D-15, §4.3 ("Registrar abono … V no en apartado vencido"); alcance V3 decisiones 3 y 6.

**Files:**
- Create: `src/modules/payments/domain/movements.ts`
- Test: `tests/unit/movements.test.ts`

**Interfaces:**
- Produces:
  - `type PaymentAvailability = { allowed: true } | { allowed: false; code: string; message: string; status: number }`
  - `paymentAvailability(p: { role: Role; status: EventStatus; holdExpired: boolean }): PaymentAvailability` (lo usa también la UI para ocultar el formulario con una explicación)
  - `assertCanRegisterPayment(p: { role: Role; status: EventStatus; holdExpired: boolean; amount: Cents; pending: Cents }): void` — códigos `HOLD_EXPIRED_ADMIN_REQUIRED`, `HOLD_EXPIRED_USE_EXTEND`, `PAYMENT_NOT_ALLOWED_IN_STATE` (409), `FORBIDDEN` (403), `AMOUNT_EXCEEDS_PENDING` (422, campo `amount`)
  - `resolveEffectiveDate(p: { role: Role; date: LocalDate | null; timeZone: string; now: Date }): Date` — `PAID_AT_INVALID` (422, campo `paidOn`)

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/unit/movements.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { localToInstant } from '@/lib/time'
import {
  assertCanRegisterPayment,
  paymentAvailability,
  resolveEffectiveDate,
} from '@/modules/payments/domain/movements'

/** Devuelve el error lanzado (o null) para compararlo con `toMatchObject`. */
function thrown(fn: () => unknown): unknown {
  try {
    fn()
  } catch (e) {
    return e
  }
  return null
}

const TZ = 'America/Tijuana'
const now = new Date('2030-03-10T20:00:00Z') // 13:00 en Tijuana (PDT)

describe('abonar según estado y rol (§3.4, D-15, decisión 3)', () => {
  it('HOLD vigente, CONFIRMED y COMPLETED: todos', () => {
    for (const status of ['HOLD', 'CONFIRMED', 'COMPLETED'] as const) {
      expect(paymentAvailability({ role: 'SELLER', status, holdExpired: false })).toEqual({ allowed: true })
    }
  })

  it('HOLD vencido: V pide a un administrador; P/A usan Extender y abonar', () => {
    expect(paymentAvailability({ role: 'SELLER', status: 'HOLD', holdExpired: true })).toMatchObject({
      allowed: false,
      code: 'HOLD_EXPIRED_ADMIN_REQUIRED',
    })
    expect(paymentAvailability({ role: 'ADMIN', status: 'HOLD', holdExpired: true })).toMatchObject({
      allowed: false,
      code: 'HOLD_EXPIRED_USE_EXTEND',
    })
  })

  it('DRAFT, QUOTED y EXPIRED: se aparta y abona en un paso', () => {
    for (const status of ['DRAFT', 'QUOTED', 'EXPIRED'] as const) {
      expect(paymentAvailability({ role: 'OWNER', status, holdExpired: false })).toMatchObject({
        allowed: false,
        code: 'PAYMENT_NOT_ALLOWED_IN_STATE',
      })
    }
  })

  it('CANCELLED: solo P/A y hasta el cargo pendiente', () => {
    expect(
      thrown(() =>
        assertCanRegisterPayment({ role: 'SELLER', status: 'CANCELLED', holdExpired: false, amount: 1n, pending: 100n }),
      ),
    ).toMatchObject({ code: 'FORBIDDEN' })
    expect(
      thrown(() =>
        assertCanRegisterPayment({ role: 'ADMIN', status: 'CANCELLED', holdExpired: false, amount: 101n, pending: 100n }),
      ),
    ).toMatchObject({ code: 'AMOUNT_EXCEEDS_PENDING', field: 'amount' })
    expect(
      thrown(() =>
        assertCanRegisterPayment({ role: 'ADMIN', status: 'CANCELLED', holdExpired: false, amount: 100n, pending: 100n }),
      ),
    ).toBeNull()
  })
})

describe('fecha efectiva (decisión 6)', () => {
  it('hoy (o sin fecha) → la hora real', () => {
    expect(resolveEffectiveDate({ role: 'SELLER', date: null, timeZone: TZ, now })).toEqual(now)
    expect(resolveEffectiveDate({ role: 'SELLER', date: '2030-03-10', timeZone: TZ, now })).toEqual(now)
  })

  it('día pasado: P/A sí (12:00 locales); V no', () => {
    expect(resolveEffectiveDate({ role: 'ADMIN', date: '2030-03-01', timeZone: TZ, now })).toEqual(
      localToInstant('2030-03-01', '12:00', TZ),
    )
    expect(thrown(() => resolveEffectiveDate({ role: 'SELLER', date: '2030-03-01', timeZone: TZ, now }))).toMatchObject({
      code: 'PAID_AT_INVALID',
      field: 'paidOn',
    })
  })

  it('día futuro: nadie', () => {
    expect(thrown(() => resolveEffectiveDate({ role: 'OWNER', date: '2030-03-11', timeZone: TZ, now }))).toMatchObject({
      code: 'PAID_AT_INVALID',
    })
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project unit tests/unit/movements.test.ts`
Expected: FAIL — el módulo no existe.

- [ ] **Step 3: Implementar**

Crea `src/modules/payments/domain/movements.ts`:

```ts
import type { EventStatus } from '@/generated/prisma/enums'
import type { Role } from '@/lib/authz'
import { AppError, ForbiddenError } from '@/lib/errors'
import { formatMoney, type Cents } from '@/lib/money'
import { instantToLocal, localToInstant, type LocalDate } from '@/lib/time'

export type PaymentAvailability =
  | { allowed: true }
  | { allowed: false; code: string; message: string; status: number }

const ALLOWED: PaymentAvailability = { allowed: true }

/** §3.4 + D-15 + decisión 3 de V3. La UI usa el mensaje para explicar por qué no hay formulario. */
export function paymentAvailability(p: {
  role: Role
  status: EventStatus
  holdExpired: boolean
}): PaymentAvailability {
  switch (p.status) {
    case 'HOLD':
      if (!p.holdExpired) return ALLOWED
      return p.role === 'SELLER'
        ? {
            allowed: false,
            code: 'HOLD_EXPIRED_ADMIN_REQUIRED',
            message: 'El apartado venció. Pide a un administrador que lo extienda junto con el abono.',
            status: 409,
          }
        : {
            allowed: false,
            code: 'HOLD_EXPIRED_USE_EXTEND',
            message: 'El apartado venció. Usa «Extender apartado» con «Registrar abono ahora».',
            status: 409,
          }
    case 'CONFIRMED':
    case 'COMPLETED':
      return ALLOWED
    case 'CANCELLED':
      return p.role === 'SELLER'
        ? {
            allowed: false,
            code: 'FORBIDDEN',
            message: 'Solo un administrador cobra el cargo de un evento cancelado.',
            status: 403,
          }
        : ALLOWED
    default:
      return {
        allowed: false,
        code: 'PAYMENT_NOT_ALLOWED_IN_STATE',
        message: 'Aparta la fecha y registra el abono en el mismo paso.',
        status: 409,
      }
  }
}

export function assertCanRegisterPayment(p: {
  role: Role
  status: EventStatus
  holdExpired: boolean
  amount: Cents
  pending: Cents
}): void {
  const availability = paymentAvailability(p)
  if (!availability.allowed) {
    if (availability.code === 'FORBIDDEN') throw new ForbiddenError(availability.message)
    throw new AppError(availability.code, availability.message, availability.status)
  }
  if (p.status === 'CANCELLED' && p.amount > p.pending) {
    throw new AppError(
      'AMOUNT_EXCEEDS_PENDING',
      `El abono no puede pasar del cargo pendiente (${formatMoney(p.pending)})`,
      422,
      'amount',
    )
  }
}

/**
 * Decisión 6 de V3: V solo hoy; P/A hoy o un día pasado; nadie un día futuro. Hoy → la hora real;
 * día pasado → 12:00 locales de ese día, en la zona del evento.
 */
export function resolveEffectiveDate(p: {
  role: Role
  date: LocalDate | null
  timeZone: string
  now: Date
}): Date {
  const today = instantToLocal(p.now, p.timeZone).date
  const date = p.date ?? today
  if (date > today) {
    throw new AppError('PAID_AT_INVALID', 'La fecha efectiva no puede ser futura', 422, 'paidOn')
  }
  if (date === today) return p.now
  if (p.role === 'SELLER') {
    throw new AppError(
      'PAID_AT_INVALID',
      'Solo un administrador registra abonos con fecha anterior',
      422,
      'paidOn',
    )
  }
  return localToInstant(date, '12:00', p.timeZone)
}
```

- [ ] **Step 4: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project unit tests/unit/movements.test.ts`
Expected: PASS.

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/payments/domain/movements.ts tests/unit/movements.test.ts
git commit -m "feat(payments): reglas de abono por estado y rol y fecha efectiva (§3.4, D-15)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Aritmética de asientos de comisión (dominio puro)

**Req/CA:** §5.6 "Comisión por movimiento con base limitada al contratado", I-07, I-07c, D-19; CA-12 (tramo de pagos y anulación); CA-9 (`applyBps`).

**Files:**
- Create: `src/modules/commissions/domain/entries.ts`
- Test: `tests/unit/commission-entries.test.ts`

**Interfaces:**
- Produces:
  - `type EntryKind = 'ACCRUAL' | 'REVERSAL' | 'REFUND_ADJ'`
  - `type EntryDraft = { kind: EntryKind; beneficiaryUserId: string; rateBps: number; amount: Cents; baseAmount: Cents }`
  - `consumedBase(entries: readonly { baseAmount: Cents }[]): Cents`
  - `accrualFor(p: { paymentAmount: Cents; contracted: Cents; consumedBase: Cents; rateBps: number; beneficiaryUserId: string }): EntryDraft` — siempre un `ACCRUAL` por pago (con base y comisión 0 si no queda base)
  - `reversalOf(accrual: { beneficiaryUserId: string; rateBps: number; amount: Cents; baseAmount: Cents }): EntryDraft`
  - `isOverBase(contracted: Cents, consumedBase: Cents): boolean`

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/unit/commission-entries.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  accrualFor,
  consumedBase,
  isOverBase,
  reversalOf,
  type EntryDraft,
} from '@/modules/commissions/domain/entries'

describe('asientos (§5.6, D-19)', () => {
  it('la base no pasa del contratado; el exceso no comisiona', () => {
    expect(accrualFor({ paymentAmount: 700_000n, contracted: 1_500_000n, consumedBase: 1_000_000n, rateBps: 800, beneficiaryUserId: 's2' })).toEqual({
      kind: 'ACCRUAL',
      beneficiaryUserId: 's2',
      rateBps: 800,
      baseAmount: 500_000n,
      amount: 40_000n,
    })
    expect(accrualFor({ paymentAmount: 100n, contracted: 1_000n, consumedBase: 1_000n, rateBps: 1000, beneficiaryUserId: 's1' })).toMatchObject({
      baseAmount: 0n,
      amount: 0n,
    })
  })

  it('el REVERSAL copia en negativo exacto beneficiario, tasa, base e importe', () => {
    const accrual = { beneficiaryUserId: 's1', rateBps: 1000, amount: 100_000n, baseAmount: 1_000_000n }
    expect(reversalOf(accrual)).toEqual({
      kind: 'REVERSAL',
      beneficiaryUserId: 's1',
      rateBps: 1000,
      amount: -100_000n,
      baseAmount: -1_000_000n,
    })
  })

  it('CA-12 (pagos y anulación): S1 1000 bps, cambio a S2 800 bps, contratado 1 500 000', () => {
    const contracted = 1_500_000n
    const entries: EntryDraft[] = []
    const pay = (amount: bigint, rateBps: number, who: string) => {
      const e = accrualFor({ paymentAmount: amount, contracted, consumedBase: consumedBase(entries), rateBps, beneficiaryUserId: who })
      entries.push(e)
      return e
    }
    const p1 = pay(1_000_000n, 1000, 's1')
    expect(p1).toMatchObject({ baseAmount: 1_000_000n, amount: 100_000n })
    const p2 = pay(700_000n, 800, 's2')
    expect(p2).toMatchObject({ baseAmount: 500_000n, amount: 40_000n })
    entries.push(reversalOf(p1))
    expect(consumedBase(entries)).toBe(500_000n)
    const p3 = pay(300_000n, 800, 's2')
    expect(p3).toMatchObject({ baseAmount: 300_000n, amount: 24_000n })
    const balanceOf = (who: string) => entries.filter((e) => e.beneficiaryUserId === who).reduce((s, e) => s + e.amount, 0n)
    expect(balanceOf('s1')).toBe(0n)
    expect(balanceOf('s2')).toBe(64_000n)
  })

  it('comisionSobreBase cuando el contratado baja por debajo de la base consumida', () => {
    expect(isOverBase(200_000n, 800_000n)).toBe(true)
    expect(isOverBase(800_000n, 800_000n)).toBe(false)
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project unit tests/unit/commission-entries.test.ts`
Expected: FAIL — el módulo no existe.

- [ ] **Step 3: Implementar**

Crea `src/modules/commissions/domain/entries.ts`:

```ts
import { applyBps, type Cents } from '@/lib/money'

/** V3 produce estos tres; `MANUAL_ADJ` y `PAYOUT` llegan con V6. */
export type EntryKind = 'ACCRUAL' | 'REVERSAL' | 'REFUND_ADJ'

export type EntryDraft = {
  kind: EntryKind
  beneficiaryUserId: string
  rateBps: number
  amount: Cents
  baseAmount: Cents
}

/** §5.6: Σ `baseAmount` de los asientos vigentes (los negativos liberan base). */
export function consumedBase(entries: readonly { baseAmount: Cents }[]): Cents {
  return entries.reduce((sum, e) => sum + e.baseAmount, 0n)
}

/**
 * §5.6 / D-19: `baseAmount = min(pago, max(contratado − baseConsumida, 0))`; la tasa es la congelada
 * en el evento y el beneficiario el vendedor actual. Siempre hay un ACCRUAL por pago, aunque sea 0.
 */
export function accrualFor(p: {
  paymentAmount: Cents
  contracted: Cents
  consumedBase: Cents
  rateBps: number
  beneficiaryUserId: string
}): EntryDraft {
  const available = p.contracted - p.consumedBase
  const baseAmount = available <= 0n ? 0n : p.paymentAmount < available ? p.paymentAmount : available
  return {
    kind: 'ACCRUAL',
    beneficiaryUserId: p.beneficiaryUserId,
    rateBps: p.rateBps,
    baseAmount,
    amount: applyBps(baseAmount, p.rateBps),
  }
}

/** I-07: la anulación copia el asiento origen en negativo exacto, nunca el vendedor actual. */
export function reversalOf(accrual: {
  beneficiaryUserId: string
  rateBps: number
  amount: Cents
  baseAmount: Cents
}): EntryDraft {
  return {
    kind: 'REVERSAL',
    beneficiaryUserId: accrual.beneficiaryUserId,
    rateBps: accrual.rateBps,
    amount: -accrual.amount,
    baseAmount: -accrual.baseAmount,
  }
}

/** `comisionSobreBase` (§5.6): el contratado bajó por debajo de la base ya comisionada. */
export function isOverBase(contracted: Cents, consumed: Cents): boolean {
  return consumed > contracted
}
```

- [ ] **Step 4: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project unit tests/unit/commission-entries.test.ts`
Expected: PASS.

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/commissions/domain/entries.ts tests/unit/commission-entries.test.ts
git commit -m "feat(commissions): aritmética de asientos con base limitada al contratado (§5.6)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: `registerPayment` con confirmación automática y `ACCRUAL` (CA-4, CA-16 a)

**Req/CA:** §3.2 (`HOLD → CONFIRMED` por anticipo), §3.6, §5.4 (`registerPayment`), §5.5, §5.6, D-14, D-15, D-19, I-03, I-07, I-09, I-11; CA-1, CA-4 (primera mitad), CA-12 (ACCRUAL), CA-16 (a), CA-23; alcance V3 decisiones 1, 3, 5 y 6.

**Files:**
- Modify: `src/modules/scheduling/schemas.ts` (exporta `reasonSchema`)
- Create: `src/modules/payments/schemas.ts`, `src/modules/payments/service.ts`, `src/modules/commissions/service.ts`, `src/usecases/post-payment.ts`, `src/usecases/register-payment.ts`
- Test: `tests/db/register-payment.test.ts`

**Interfaces:**
- Consumes: Tasks 1–4; `lockEventInScope`, `stateChanged` (`src/modules/events/lock.ts`); `withIdempotency`; `audit.record`; `parseInput`, `idempotencyKeySchema` (`src/modules/scheduling/schemas.ts`).
- Produces:
  - `paymentInputSchema` (`amount: string`, `method: 'CASH'|'TRANSFER'|'OTHER'`, `paidOn?: LocalDate`, `reference?`, `note?`), `type PaymentInput = z.input<typeof paymentInputSchema>`
  - `type PaymentDraft = { amount: Cents; method: 'CASH'|'TRANSFER'|'OTHER'; paidOn: string | null; reference: string | null; note: string | null }`, `toPaymentDraft(raw: PaymentInput): PaymentDraft` (importe > 0, campo `amount`)
  - `registerPaymentSchema`, `type RegisterPaymentInput`
  - `paymentsService.insert(tx, { eventId, draft, paidAt, registeredById }): Promise<{ id: string }>`, `paymentsService.collectedFor(tx, eventId): Promise<Cents>`, `paymentsService.reverse(tx, { paymentId, reason, byId }): Promise<{ reversalId: string }>`
  - `commissionsService.consumedBase(tx, eventId)`, `commissionsService.insert(tx, entry)`, `commissionsService.findAccrual(tx, paymentId)`
  - `type PostedPayment = { paymentId: string; confirmed: boolean }`, `postPaymentInTx(tx: Tx, ctx: Ctx, eventId: string, draft: PaymentDraft): Promise<PostedPayment>` — **el llamador ya tiene el candado del evento**
  - `registerPayment(ctx, eventId, raw: RegisterPaymentInput): Promise<PostedPayment>`

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/db/register-payment.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { localToInstant } from '@/lib/time'
import { registerPayment } from '@/usecases/register-payment'
import { testDatabaseUrl } from '../helpers/db'
import {
  auditOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
  TZ,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const inOneHour = () => new Date(Date.now() + 3_600_000)
const pay = (amount: string, extra: Record<string, unknown> = {}) => ({
  idempotencyKey: randomUUID(),
  amount,
  method: 'CASH' as const,
  ...extra,
})

/** HOLD vigente en salón FULL_DAY, vendedora u-seller a 1000 bps, contratado 15 000.00 (30 % = 4 500.00). */
async function heldEvent(contracted = 1_500_000n) {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
  await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
  if (contracted > 0n) {
    await prisma.eventLine.create({
      data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: contracted, amount: contracted },
    })
  }
  return { venue, event }
}

describe('registerPayment', () => {
  beforeEach(resetScheduling)

  it('abono bajo el anticipo: sigue HOLD, un Payment POSTED y su ACCRUAL', async () => {
    const { venue, event } = await heldEvent()
    const result = await registerPayment(sellerOf(venue.id), event.id, pay('1000.00'))
    expect(result).toMatchObject({ confirmed: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: result.paymentId } })
    expect(payment).toMatchObject({ amount: 100_000n, method: 'CASH', status: 'POSTED', registeredById: 'u-seller' })
    const entries = await prisma.commissionEntry.findMany({ where: { eventId: event.id } })
    expect(entries.map((e) => [e.kind, e.beneficiaryUserId, e.rateBps, e.baseAmount, e.amount, e.sourceType, e.sourceId])).toEqual([
      ['ACCRUAL', 'u-seller', 1000, 100_000n, 10_000n, 'PAYMENT', result.paymentId],
    ])
  })

  it('el abono que alcanza el anticipo confirma en la misma transacción (§3.2)', async () => {
    const { event } = await heldEvent()
    const result = await registerPayment(owner, event.id, pay('4500.00'))
    expect(result.confirmed).toBe(true)
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after).toMatchObject({ status: 'CONFIRMED', holdExpiresAt: null })
    // Misma transacción: se comparan sin orden (los id UUIDv7 no garantizan el orden dentro del mismo ms).
    expect((await auditOf(event.id)).map((a) => a.action).sort()).toEqual(['event.confirm', 'payment.register'])
  })

  it('la regla de anticipo del salón gana sobre la de Settings', async () => {
    const { venue, event } = await heldEvent()
    await prisma.venue.update({ where: { id: venue.id }, data: { depositRuleType: 'FIXED', depositRuleValue: 100_000n } })
    expect((await registerPayment(owner, event.id, pay('1000.00'))).confirmed).toBe(true)
  })

  it('con contratado 0 ningún abono confirma (decisión 5)', async () => {
    const { event } = await heldEvent(0n)
    expect((await registerPayment(owner, event.id, pay('5000.00'))).confirmed).toBe(false)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
  })

  it('CA-4: misma clave y payload → un efecto y la misma respuesta; importe distinto → IDEMPOTENCY_MISMATCH', async () => {
    const { event } = await heldEvent()
    const input = pay('1000.00')
    const first = await registerPayment(owner, event.id, input)
    expect(await registerPayment(owner, event.id, input)).toEqual(first)
    await expect(registerPayment(owner, event.id, { ...input, amount: '1000.01' })).rejects.toMatchObject({
      code: 'IDEMPOTENCY_MISMATCH',
    })
    expect(await prisma.payment.count({ where: { eventId: event.id } })).toBe(1)
    expect(await prisma.commissionEntry.count({ where: { eventId: event.id, kind: 'ACCRUAL' } })).toBe(1)
  })

  it('estados: DRAFT no; HOLD vencido según rol; CANCELLED solo P/A hasta el cargo pendiente', async () => {
    const venue = await seedVenue()
    const draft = await seedEvent(venue.id, { eventDate: '2030-04-01' })
    await expect(registerPayment(owner, draft.id, pay('100.00'))).rejects.toMatchObject({ code: 'PAYMENT_NOT_ALLOWED_IN_STATE' })

    const expired = await seedHeldEvent(venue.id, { eventDate: '2030-04-02', holdExpiresAt: new Date(Date.now() - 1_000) })
    await expect(registerPayment(sellerOf(venue.id), expired.id, pay('100.00'))).rejects.toMatchObject({ code: 'HOLD_EXPIRED_ADMIN_REQUIRED' })
    await expect(registerPayment(owner, expired.id, pay('100.00'))).rejects.toMatchObject({ code: 'HOLD_EXPIRED_USE_EXTEND' })

    const cancelled = await seedEvent(venue.id, { eventDate: '2030-04-03', status: 'CANCELLED' })
    await prisma.event.update({ where: { id: cancelled.id }, data: { cancellationChargeAmount: 200_000n } })
    await expect(registerPayment(sellerOf(venue.id), cancelled.id, pay('100.00'))).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(registerPayment(owner, cancelled.id, pay('2000.01'))).rejects.toMatchObject({ code: 'AMOUNT_EXCEEDS_PENDING', field: 'amount' })
    expect((await registerPayment(owner, cancelled.id, pay('2000.00'))).confirmed).toBe(false)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: cancelled.id } })).status).toBe('CANCELLED')
  })

  it('fecha efectiva: P/A con fecha pasada (12:00 locales); V no; nadie futura; importe 0 no', async () => {
    const { venue, event } = await heldEvent()
    const past = await registerPayment(owner, event.id, pay('100.00', { paidOn: '2026-01-15' }))
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: past.paymentId } })).paidAt).toEqual(
      localToInstant('2026-01-15', '12:00', TZ),
    )
    await expect(registerPayment(sellerOf(venue.id), event.id, pay('100.00', { paidOn: '2026-01-15' }))).rejects.toMatchObject({
      code: 'PAID_AT_INVALID',
    })
    await expect(registerPayment(owner, event.id, pay('100.00', { paidOn: '2099-01-01' }))).rejects.toMatchObject({
      code: 'PAID_AT_INVALID',
    })
    await expect(registerPayment(owner, event.id, pay('0'))).rejects.toMatchObject({ code: 'VALIDATION', field: 'amount' })
  })

  it('CA-1 y CA-23: fuera de alcance y actor de sistema → Forbidden', async () => {
    const { event } = await heldEvent()
    const other = await seedVenue({ name: 'Otro' })
    await expect(registerPayment(sellerOf(other.id), event.id, pay('100.00'))).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(registerPayment(systemCtx('worker:holds.expire'), event.id, pay('100.00'))).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    expect(await prisma.payment.count()).toBe(0)
  })

  it('CA-16 (a): dos abonos simultáneos que juntos alcanzan el anticipo → una sola confirmación', async () => {
    const { event } = await heldEvent()
    await prisma.settings.update({ where: { id: 1 }, data: { depositRuleType: 'FIXED', depositRuleValue: 500_000n } })
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
      const a = registerPayment(owner, event.id, pay('3000.00'))
      await waitForLockWait(observer, 1)
      const b = registerPayment(owner, event.id, pay('3000.00'))
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      const results = [await a, await b]
      expect(results.map((r) => r.confirmed)).toEqual([false, true])
    } finally {
      await holder.end()
      await observer.end()
    }
    expect((await auditOf(event.id)).filter((r) => r.action === 'event.confirm')).toHaveLength(1)
    const accruals = await prisma.commissionEntry.findMany({ where: { eventId: event.id, kind: 'ACCRUAL' } })
    expect(accruals.map((e) => e.baseAmount)).toEqual([300_000n, 300_000n])
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/register-payment.test.ts`
Expected: FAIL — `@/usecases/register-payment` no existe.

- [ ] **Step 3: Esquemas de pagos**

En `src/modules/scheduling/schemas.ts`, cambia `const reasonSchema = z` por `export const reasonSchema = z`.

Crea `src/modules/payments/schemas.ts`:

```ts
import { z } from 'zod'
import { ValidationError } from '@/lib/errors'
import { parseMoney, type Cents } from '@/lib/money'
import { localDateSchema } from '@/modules/events/schemas'
import { idempotencyKeySchema, parseInput, reasonSchema } from '@/modules/scheduling/schemas'

export const paymentInputSchema = z.object({
  amount: z.string().trim().min(1, 'Escribe el importe'),
  method: z.enum(['CASH', 'TRANSFER', 'OTHER'], { message: 'Elige un método' }),
  paidOn: localDateSchema.optional(),
  reference: z.string().trim().max(120, 'La referencia no puede pasar de 120 caracteres').optional(),
  note: z.string().trim().max(500, 'La nota no puede pasar de 500 caracteres').optional(),
})
export type PaymentInput = z.input<typeof paymentInputSchema>

export type PaymentDraft = {
  amount: Cents
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  paidOn: string | null
  reference: string | null
  note: string | null
}

/** Importe en centavos (> 0) y campos opcionales normalizados; se usa también en el hash idempotente. */
export function toPaymentDraft(raw: PaymentInput): PaymentDraft {
  const input = parseInput(paymentInputSchema, raw)
  const amount = parseMoney(input.amount)
  if (amount <= 0n) throw new ValidationError('El importe debe ser mayor que cero', 'amount')
  return {
    amount,
    method: input.method,
    paidOn: input.paidOn ?? null,
    reference: input.reference || null,
    note: input.note || null,
  }
}

export const registerPaymentSchema = paymentInputSchema.extend({
  idempotencyKey: idempotencyKeySchema,
})
export type RegisterPaymentInput = z.input<typeof registerPaymentSchema>

export const reversePaymentSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
})
export type ReversePaymentInput = z.input<typeof reversePaymentSchema>
```

- [ ] **Step 4: Servicios de módulo**

Crea `src/modules/payments/service.ts`:

```ts
import type { Tx } from '@/lib/db'
import { ConflictError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import type { PaymentDraft } from './schemas'

/** Único escritor de `payments` y `payment_reversals`. Siempre con la `tx` del caso de uso (§5.4). */
export const paymentsService = {
  insert(
    tx: Tx,
    p: { eventId: string; draft: PaymentDraft; paidAt: Date; registeredById: string },
  ): Promise<{ id: string }> {
    return tx.payment.create({
      data: {
        eventId: p.eventId,
        amount: p.draft.amount,
        method: p.draft.method,
        paidAt: p.paidAt,
        reference: p.draft.reference,
        note: p.draft.note,
        registeredById: p.registeredById,
      },
      select: { id: true },
    })
  },

  /** Cobrado del evento (V3a: pagos POSTED; V3b resta devoluciones). Bajo el candado del evento. */
  async collectedFor(tx: Tx, eventId: string): Promise<Cents> {
    const r = await tx.payment.aggregate({
      where: { eventId, status: 'POSTED' },
      _sum: { amount: true },
    })
    return r._sum.amount ?? 0n
  },

  /** I-03: la anulación es un hecho nuevo; el pago solo cambia de estado. */
  async reverse(
    tx: Tx,
    p: { paymentId: string; reason: string; byId: string },
  ): Promise<{ reversalId: string }> {
    const updated = await tx.payment.updateMany({
      where: { id: p.paymentId, status: 'POSTED' },
      data: { status: 'REVERSED' },
    })
    if (updated.count !== 1) throw new ConflictError('PAYMENT_REVERSED', 'Este abono ya está anulado')
    const reversal = await tx.paymentReversal.create({
      data: { paymentId: p.paymentId, reason: p.reason, byId: p.byId },
      select: { id: true },
    })
    return { reversalId: reversal.id }
  },
}
```

Crea `src/modules/commissions/service.ts`:

```ts
import type { CommissionSourceType } from '@/generated/prisma/enums'
import type { Tx } from '@/lib/db'
import type { Cents } from '@/lib/money'
import type { EntryDraft } from './domain/entries'

/** Único escritor de `commission_entries` (I-07b la protege la base). */
export const commissionsService = {
  async consumedBase(tx: Tx, eventId: string): Promise<Cents> {
    const r = await tx.commissionEntry.aggregate({ where: { eventId }, _sum: { baseAmount: true } })
    return r._sum.baseAmount ?? 0n
  },

  async insert(
    tx: Tx,
    e: EntryDraft & {
      eventId: string
      sourceType: CommissionSourceType
      sourceId: string
      reason?: string | null
    },
  ): Promise<void> {
    await tx.commissionEntry.create({
      data: {
        eventId: e.eventId,
        beneficiaryUserId: e.beneficiaryUserId,
        rateBps: e.rateBps,
        kind: e.kind,
        amount: e.amount,
        baseAmount: e.baseAmount,
        sourceType: e.sourceType,
        sourceId: e.sourceId,
        reason: e.reason ?? null,
      },
    })
  },

  findAccrual(tx: Tx, paymentId: string) {
    return tx.commissionEntry.findFirst({
      where: { sourceType: 'PAYMENT', sourceId: paymentId, kind: 'ACCRUAL' },
    })
  },
}
```

- [ ] **Step 5: `postPaymentInTx` y `registerPayment`**

Crea `src/usecases/post-payment.ts`:

```ts
import { actorId, actorLabel, type Ctx } from '@/lib/authz'
import type { Tx } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { accrualFor } from '@/modules/commissions/domain/entries'
import { commissionsService } from '@/modules/commissions/service'
import { stateChanged } from '@/modules/events/lock'
import { balanceOf, contracted, depositRuleFor, minDeposit } from '@/modules/payments/domain/balance'
import { assertCanRegisterPayment, resolveEffectiveDate } from '@/modules/payments/domain/movements'
import type { PaymentDraft } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'

export type PostedPayment = { paymentId: string; confirmed: boolean }

/**
 * Regla común de abono (§5.4 `registerPayment`). El llamador ya tiene el candado del evento y lee
 * aquí el estado vigente (en "Apartar y abonar" el evento acaba de pasar a HOLD en esta misma `tx`).
 * Pago → saldo → confirmación condicional por anticipo → ACCRUAL → auditoría, todo o nada.
 */
export async function postPaymentInTx(
  tx: Tx,
  ctx: Ctx,
  eventId: string,
  draft: PaymentDraft,
): Promise<PostedPayment> {
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const role = ctx.actor.role
  const event = await tx.event.findUniqueOrThrow({
    where: { id: eventId },
    select: {
      status: true,
      holdExpiresAt: true,
      cancellationChargeAmount: true,
      sellerId: true,
      commissionRateBps: true,
      timeZone: true,
      venue: { select: { depositRuleType: true, depositRuleValue: true } },
      lines: { where: { removedAt: null }, select: { amount: true } },
    },
  })
  const now = new Date()
  const contractedNow = contracted(event.lines)
  const collectedBefore = await paymentsService.collectedFor(tx, eventId)
  const before = balanceOf({
    status: event.status,
    cancellationChargeAmount: event.cancellationChargeAmount,
    contracted: contractedNow,
    collected: collectedBefore,
  })
  const holdExpired =
    event.status === 'HOLD' && event.holdExpiresAt !== null && event.holdExpiresAt <= now
  assertCanRegisterPayment({
    role,
    status: event.status,
    holdExpired,
    amount: draft.amount,
    pending: before.pending,
  })
  const paidAt = resolveEffectiveDate({ role, date: draft.paidOn, timeZone: event.timeZone, now })
  const payment = await paymentsService.insert(tx, {
    eventId,
    draft,
    paidAt,
    registeredById: ctx.actor.id,
  })

  let confirmed = false
  if (event.status === 'HOLD') {
    const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
    const min = minDeposit(depositRuleFor(event.venue, settings), contractedNow)
    if (min !== null && collectedBefore + draft.amount >= min) {
      const moved = await tx.event.updateMany({
        where: { id: eventId, status: 'HOLD' },
        data: { status: 'CONFIRMED', holdExpiresAt: null },
      })
      if (moved.count !== 1) throw stateChanged()
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'event.confirm',
        entity: 'Event',
        entityId: eventId,
        before: { status: 'HOLD', holdExpiresAt: event.holdExpiresAt },
        after: { status: 'CONFIRMED', paymentId: payment.id, minDeposit: min },
      })
      confirmed = true
    }
  }

  // D-19 / I-07: beneficiario = vendedor actual, tasa congelada en el evento; siempre, aunque el
  // módulo de comisiones esté apagado (decisión 1 de V3).
  const accrual = accrualFor({
    paymentAmount: draft.amount,
    contracted: contractedNow,
    consumedBase: await commissionsService.consumedBase(tx, eventId),
    rateBps: event.commissionRateBps,
    beneficiaryUserId: event.sellerId,
  })
  await commissionsService.insert(tx, {
    ...accrual,
    eventId,
    sourceType: 'PAYMENT',
    sourceId: payment.id,
  })
  await audit.record(tx, {
    actorId: actorId(ctx),
    actorLabel: actorLabel(ctx),
    action: 'payment.register',
    entity: 'Event',
    entityId: eventId,
    after: {
      paymentId: payment.id,
      amount: draft.amount,
      method: draft.method,
      paidAt,
      reference: draft.reference,
    },
  })
  return { paymentId: payment.id, confirmed }
}
```

Crea `src/usecases/register-payment.ts`:

```ts
import { actorId, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { withIdempotency } from '@/lib/idempotency'
import { lockEventInScope } from '@/modules/events/lock'
import {
  registerPaymentSchema,
  toPaymentDraft,
  type RegisterPaymentInput,
} from '@/modules/payments/schemas'
import { parseInput } from '@/modules/scheduling/schemas'
import { postPaymentInTx, type PostedPayment } from './post-payment'

/** §3.6 / §5.4: candado → idempotencia → regla de abono. La repetición se re-autoriza (§5.5). */
export async function registerPayment(
  ctx: Ctx,
  eventId: string,
  raw: RegisterPaymentInput,
): Promise<PostedPayment> {
  authorize(ctx, 'payment.register')
  const input = parseInput(registerPaymentSchema, raw)
  const draft = toPaymentDraft(input)
  return withTx(async (tx) => {
    await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'payment.register',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { eventId, ...draft },
      },
      () => postPaymentInTx(tx, ctx, eventId, draft),
    )
    return data
  })
}
```

- [ ] **Step 6: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/register-payment.test.ts tests/db/payments-schema.test.ts`
Expected: PASS.

- [ ] **Step 7: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/scheduling/schemas.ts src/modules/payments src/modules/commissions src/usecases/post-payment.ts src/usecases/register-payment.ts tests/db/register-payment.test.ts
git commit -m "feat(payments): registrar abono con confirmación por anticipo y ACCRUAL (CA-4, CA-16 a)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: `reversePayment` con `REVERSAL` exacto (CA-4, CA-12)

**Req/CA:** D-12, I-03, I-07 (beneficiario y tasa de origen), §5.4 `reversePayment`, §5.5 (`payment.reverse`), D-14 (anular no cambia el estado del evento); CA-4 (segunda mitad), CA-12 (pagos y anulación, integración), CA-1.

**Files:**
- Create: `src/usecases/reverse-payment.ts`
- Test: `tests/db/reverse-payment.test.ts`

**Interfaces:**
- Consumes: `paymentsService.reverse`, `commissionsService.findAccrual`, `commissionsService.insert`, `reversalOf`, `reversePaymentSchema`, `eventsService.changeSeller`.
- Produces: `reversePayment(ctx, paymentId, raw: ReversePaymentInput): Promise<{ paymentId: string; eventId: string }>` — `NotFoundError('Pago')`, `ConflictError('PAYMENT_REVERSED')`; acción `payment.reverse` (P/A). V3b añadirá `PAYMENT_HAS_REFUNDS`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/db/reverse-payment.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { eventsService } from '@/modules/events/service'
import { registerPayment } from '@/usecases/register-payment'
import { reversePayment } from '@/usecases/reverse-payment'
import {
  adminOf,
  auditOf,
  owner,
  resetScheduling,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const inOneHour = () => new Date(Date.now() + 3_600_000)
const pay = (amount: string) => ({ idempotencyKey: randomUUID(), amount, method: 'CASH' as const })
const reverse = (reason = 'Se capturó dos veces') => ({ idempotencyKey: randomUUID(), reason })

async function heldEvent() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
  await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
  })
  return { venue, event }
}

describe('reversePayment', () => {
  beforeEach(resetScheduling)

  it('CA-4: REVERSED, el pago sigue listado, el cobrado baja y el REVERSAL es exacto; el estado no cambia', async () => {
    const { event } = await heldEvent()
    const { paymentId } = await registerPayment(owner, event.id, pay('4500.00'))
    await reversePayment(owner, paymentId, reverse())
    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { reversal: true } })
    expect(payment.status).toBe('REVERSED')
    expect(payment.reversal).toMatchObject({ reason: 'Se capturó dos veces', byId: 'u-owner' })
    const sum = await prisma.payment.aggregate({ where: { eventId: event.id, status: 'POSTED' }, _sum: { amount: true } })
    expect(sum._sum.amount ?? 0n).toBe(0n)
    const entries = await prisma.commissionEntry.findMany({ where: { eventId: event.id }, orderBy: { createdAt: 'asc' } })
    expect(entries.map((e) => [e.kind, e.beneficiaryUserId, e.rateBps, e.baseAmount, e.amount, e.sourceType])).toEqual([
      ['ACCRUAL', 'u-seller', 1000, 450_000n, 45_000n, 'PAYMENT'],
      ['REVERSAL', 'u-seller', 1000, -450_000n, -45_000n, 'REVERSAL'],
    ])
    expect(entries[1]?.sourceId).toBe(payment.reversal?.id)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('CONFIRMED')
    const audit = (await auditOf(event.id)).at(-1)
    expect(audit).toMatchObject({ action: 'payment.reverse', reason: 'Se capturó dos veces' })
  })

  it('misma clave repite; otra clave sobre un anulado → PAYMENT_REVERSED', async () => {
    const { event } = await heldEvent()
    const { paymentId } = await registerPayment(owner, event.id, pay('1000.00'))
    const input = reverse()
    const first = await reversePayment(owner, paymentId, input)
    expect(await reversePayment(owner, paymentId, input)).toEqual(first)
    await expect(reversePayment(owner, paymentId, reverse())).rejects.toMatchObject({ code: 'PAYMENT_REVERSED' })
    expect(await prisma.commissionEntry.count({ where: { kind: 'REVERSAL' } })).toBe(1)
  })

  it('permisos: V no anula; A de otro salón tampoco (CA-1); pago inexistente → NotFound', async () => {
    const { venue, event } = await heldEvent()
    const { paymentId } = await registerPayment(owner, event.id, pay('1000.00'))
    const other = await seedVenue({ name: 'Otro' })
    await expect(reversePayment(sellerOf(venue.id), paymentId, reverse())).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(reversePayment(adminOf(other.id), paymentId, reverse())).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(reversePayment(owner, 'no-existe', reverse())).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('CA-12 (pagos y anulación): la anulación usa beneficiario y tasa de origen aunque el vendedor cambió', async () => {
    const { venue, event } = await heldEvent()
    await prisma.user.create({ data: { id: 's2', name: 'Vendedor 2', email: 's2@x.test', role: 'SELLER', defaultCommissionBps: 800 } })
    await prisma.userVenueAssignment.create({ data: { userId: 's2', venueId: venue.id } })
    const p1 = await registerPayment(owner, event.id, pay('10000.00'))
    await eventsService.changeSeller(owner, event.id, { sellerId: 's2', reason: 'Reparto de cartera' })
    await registerPayment(owner, event.id, pay('7000.00'))
    await reversePayment(owner, p1.paymentId, reverse())
    await registerPayment(owner, event.id, pay('3000.00'))
    const entries = await prisma.commissionEntry.findMany({ where: { eventId: event.id }, orderBy: { createdAt: 'asc' } })
    expect(entries.map((e) => [e.kind, e.beneficiaryUserId, e.baseAmount, e.amount])).toEqual([
      ['ACCRUAL', 'u-seller', 1_000_000n, 100_000n],
      ['ACCRUAL', 's2', 500_000n, 40_000n],
      ['REVERSAL', 'u-seller', -1_000_000n, -100_000n],
      ['ACCRUAL', 's2', 300_000n, 24_000n],
    ])
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/reverse-payment.test.ts`
Expected: FAIL — `@/usecases/reverse-payment` no existe.

- [ ] **Step 3: Implementar**

Crea `src/usecases/reverse-payment.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { reversalOf } from '@/modules/commissions/domain/entries'
import { commissionsService } from '@/modules/commissions/service'
import { lockEventInScope } from '@/modules/events/lock'
import { reversePaymentSchema, type ReversePaymentInput } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'
import { parseInput } from '@/modules/scheduling/schemas'

/**
 * D-12 / §5.4: anular corrige un registro; no devuelve dinero ni cambia el estado del evento (D-14).
 * `event_id` de un pago es inmutable (trigger I-03), así que leerlo antes del candado es seguro.
 */
export async function reversePayment(
  ctx: Ctx,
  paymentId: string,
  raw: ReversePaymentInput,
): Promise<{ paymentId: string; eventId: string }> {
  authorize(ctx, 'payment.reverse')
  const input = parseInput(reversePaymentSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const byId = ctx.actor.id
  const head = await prisma.payment.findUnique({ where: { id: paymentId }, select: { eventId: true } })
  if (!head) throw new NotFoundError('Pago')
  const eventId = head.eventId
  return withTx(async (tx) => {
    await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'payment.reverse',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { paymentId, reason: input.reason },
      },
      async () => {
        const payment = await tx.payment.findUniqueOrThrow({
          where: { id: paymentId },
          select: { amount: true, status: true },
        })
        const { reversalId } = await paymentsService.reverse(tx, { paymentId, reason: input.reason, byId })
        const accrual = await commissionsService.findAccrual(tx, paymentId)
        if (accrual) {
          await commissionsService.insert(tx, {
            ...reversalOf(accrual),
            eventId,
            sourceType: 'REVERSAL',
            sourceId: reversalId,
          })
        }
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'payment.reverse',
          entity: 'Event',
          entityId: eventId,
          before: { paymentId, status: payment.status, amount: payment.amount },
          after: { paymentId, status: 'REVERSED', reversalId },
          reason: input.reason,
        })
        return { paymentId, eventId }
      },
    )
    return data
  })
}
```

- [ ] **Step 4: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/reverse-payment.test.ts tests/db/register-payment.test.ts`
Expected: PASS.

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/usecases/reverse-payment.ts tests/db/reverse-payment.test.ts
git commit -m "feat(payments): anular abono con REVERSAL exacto del asiento origen (CA-4, CA-12)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: D-14 con cobrado > 0 en la expiración (CA-3 con pagos, CA-16 d)

**Req/CA:** D-14, §3.2 P-03, §8.3 `holds.expire`; alcance V3 decisión 2; CA-3 (tramo con pagos), CA-16 (d). El cierre 2 ya dejó la regla "un no-op no deja registro idempotente".

**Files:**
- Create: `src/modules/payments/queries.ts` (con `collectedByEvents`), `src/usecases/expirable-holds.ts`
- Modify: `src/usecases/expire-hold.ts`, `src/usecases/inline-expiry.ts`, `src/jobs/handlers/holds-expire.ts`
- Test: `tests/db/hold-payments-expiry.test.ts`

**Interfaces:**
- Produces: `paymentsQueries.collectedByEvents(eventIds: string[]): Promise<Map<string, Cents>>` (interna, sin `ctx`: la usan el worker y la expiración en línea, que ya corren como sistema); `withoutCollected(eventIds: string[]): Promise<string[]>` en `src/usecases/expirable-holds.ts`. `expireHoldIfDue` devuelve `{ expired: false }` sin registro si `cobrado > 0`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/db/hold-payments-expiry.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { runHoldsExpire } from '@/jobs/handlers/holds-expire'
import { expireHoldIfDue } from '@/usecases/expire-hold'
import { holdEvent } from '@/usecases/hold-event'
import { registerPayment } from '@/usecases/register-payment'
import { reversePayment } from '@/usecases/reverse-payment'
import { testDatabaseUrl } from '../helpers/db'
import { owner, resetScheduling, seedEvent, seedHeldEvent, seedVenue, sellerOf } from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const worker = systemCtx('worker:holds.expire')
const pay = (amount: string) => ({ idempotencyKey: randomUUID(), amount, method: 'CASH' as const })

/** HOLD con un abono de 1 000.00 (bajo el anticipo de 4 500.00) y luego vencido. */
async function expiredHoldWithPayment() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
  })
  const { paymentId } = await registerPayment(owner, event.id, pay('1000.00'))
  await prisma.event.update({ where: { id: event.id }, data: { holdExpiresAt: new Date(Date.now() - 1_000) } })
  return { venue, event, paymentId }
}

describe('D-14: un apartado vencido con dinero no se libera solo (CA-3)', () => {
  beforeEach(resetScheduling)

  it('ni el cron ni la expiración en línea lo expiran; un apartado solapado choca; V no puede abonar', async () => {
    const { venue, event } = await expiredHoldWithPayment()
    expect(await runHoldsExpire()).toEqual({ checked: 0, expired: 0 })
    expect(await expireHoldIfDue(worker, event.id)).toEqual({ expired: false })
    expect(await prisma.idempotencyRecord.count({ where: { key: { startsWith: 'hold-expire:' } } })).toBe(0)
    const rival = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await expect(holdEvent(owner, rival.id, { idempotencyKey: randomUUID() })).rejects.toMatchObject({
      code: 'OCCUPANCY_CONFLICT',
    })
    await expect(registerPayment(sellerOf(venue.id), event.id, pay('500.00'))).rejects.toMatchObject({
      code: 'HOLD_EXPIRED_ADMIN_REQUIRED',
    })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
  })

  it('con el abono anulado (cobrado = 0) vuelve a expirar solo (decisión 2)', async () => {
    const { event, paymentId } = await expiredHoldWithPayment()
    await reversePayment(owner, paymentId, { idempotencyKey: randomUUID(), reason: 'Error de captura' })
    expect(await runHoldsExpire()).toEqual({ checked: 1, expired: 1 })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('EXPIRED')
  })

  it('CA-16 (d): expiración y abono sobre el mismo apartado vencido nunca ocurren ambos', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() - 1_000) })
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
      const expiring = expireHoldIfDue(worker, event.id)
      await waitForLockWait(observer, 1)
      const paying = registerPayment(owner, event.id, pay('100.00')).then(
        () => 'ok' as const,
        (e: unknown) => e,
      )
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      expect(await expiring).toEqual({ expired: true })
      expect(await paying).toMatchObject({ code: 'PAYMENT_NOT_ALLOWED_IN_STATE' })
    } finally {
      await holder.end()
      await observer.end()
    }
    expect(await prisma.payment.count()).toBe(0)
  })

  it('un apartado confirmado por abono ya no se expira', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await prisma.eventLine.create({
      data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
    })
    await registerPayment(owner, event.id, pay('4500.00'))
    expect(await expireHoldIfDue(worker, event.id)).toEqual({ expired: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('CONFIRMED')
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/hold-payments-expiry.test.ts`
Expected: FAIL — en el primer caso `runHoldsExpire` expira el apartado (`expired: 1`).

- [ ] **Step 3: Consulta interna de cobrado**

Crea `src/modules/payments/queries.ts`:

```ts
import { prisma } from '@/lib/db'
import type { Cents } from '@/lib/money'

export const paymentsQueries = {
  /** Interna (worker `holds.expire` y expiración en línea, que corren como sistema): cobrado por evento. */
  async collectedByEvents(eventIds: string[]): Promise<Map<string, Cents>> {
    if (eventIds.length === 0) return new Map()
    const rows = await prisma.payment.groupBy({
      by: ['eventId'],
      where: { eventId: { in: eventIds }, status: 'POSTED' },
      _sum: { amount: true },
    })
    return new Map(rows.map((r) => [r.eventId, r._sum.amount ?? 0n]))
  },
}
```

Crea `src/usecases/expirable-holds.ts`:

```ts
import { paymentsQueries } from '@/modules/payments/queries'

/**
 * D-14 (decisión 2 de V3): de una lista de apartados vencidos, solo los que no tienen dinero neto
 * recibido. Vive aquí porque `scheduling` no puede importar `payments`. `expireHoldIfDue` lo vuelve
 * a comprobar bajo el candado.
 */
export async function withoutCollected(eventIds: string[]): Promise<string[]> {
  const collected = await paymentsQueries.collectedByEvents(eventIds)
  return eventIds.filter((id) => (collected.get(id) ?? 0n) === 0n)
}
```

- [ ] **Step 4: `expireHoldIfDue`, cron y expiración en línea**

En `src/usecases/expire-hold.ts`:

1. Imports: `import { isExpirable } from '@/modules/payments/domain/balance'` y `import { paymentsService } from '@/modules/payments/service'`.
2. Reemplaza el comentario `// D-14: V3 añade aquí …` (y su segunda línea) por:

```ts
    // D-14 (decisión 2 de V3): con dinero neto recibido no expira. Sin registro idempotente, para
    // que expire en cuanto el cobrado vuelva a 0 (anulación o devolución).
    const collectedNow = await paymentsService.collectedFor(tx, eventId)
    if (
      !isExpirable({
        status: current.status,
        holdExpiresAt: current.holdExpiresAt,
        collected: collectedNow,
        now,
      })
    ) {
      return { expired: false }
    }
```

En `src/jobs/handlers/holds-expire.ts`, importa `import { withoutCollected } from '@/usecases/expirable-holds'` y cambia `const ids = await schedulingQueries.listDueHoldIds(now)` por:

```ts
  const ids = await withoutCollected(await schedulingQueries.listDueHoldIds(now))
```

En `src/usecases/inline-expiry.ts`, importa `import { withoutCollected } from './expirable-holds'` y reemplaza la construcción de `ids` por:

```ts
    const ids = await withoutCollected(
      (await schedulingQueries.findExpirableHoldsOverlapping(e.venueId, e.period, new Date())).filter(
        (id) => id !== excludeEventId,
      ),
    )
```

- [ ] **Step 5: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/hold-payments-expiry.test.ts tests/db/expire-hold.test.ts tests/db/hold-event.test.ts tests/db/hold-lifecycle.test.ts tests/db/reschedule-event.test.ts`
Expected: PASS.

- [ ] **Step 6: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/payments/queries.ts src/usecases/expirable-holds.ts src/usecases/expire-hold.ts src/usecases/inline-expiry.ts src/jobs/handlers/holds-expire.ts tests/db/hold-payments-expiry.test.ts
git commit -m "feat(scheduling): un apartado vencido con cobrado > 0 no expira solo (D-14, CA-3)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Apartar, Re-apartar y Extender con abono en una transacción

**Req/CA:** §3.2 ("opcionalmente Apartar y abonar en la misma transacción"; "Extender y abonar"; re-apartar con abono solo P/A), D-15, §4.3, §5.5, I-11; CA-3 ("Extender y abonar de A actualiza vencimiento, registra el pago y deja AuditLog con motivo en una transacción"); alcance V3 decisión 8.

**Files:**
- Modify: `src/usecases/hold-event.ts`, `src/usecases/extend-hold.ts`
- Test: `tests/db/hold-and-pay.test.ts`

**Interfaces:**
- Consumes: `postPaymentInTx`, `toPaymentDraft`, `paymentInputSchema`, `reasonSchema`, `idempotencyKeySchema`.
- Produces:
  - `type HoldEventRequest = z.input<typeof holdRequestSchema>` (horario + `idempotencyKey` + `reason?` + `payment?: PaymentInput`); `holdEvent(ctx, eventId, raw: HoldEventRequest): Promise<HoldEventResult>` con `HoldEventResult` = lo de antes + `payment: PostedPayment | null`. Desde `EXPIRED` con `payment`: solo quien tiene `event.manage` y con `reason`.
  - `type ExtendHoldRequest = z.input<typeof extendRequestSchema>` (`reason`, `idempotencyKey?`, `payment?`); `extendHold(ctx, eventId, raw): Promise<{ holdExpiresAt: string; payment: PostedPayment | null }>`. Con `payment` exige `idempotencyKey` y usa el scope `event.extend`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/db/hold-and-pay.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { extendHold } from '@/usecases/extend-hold'
import { holdEvent } from '@/usecases/hold-event'
import {
  adminOf,
  auditOf,
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const payment = (amount: string) => ({ amount, method: 'TRANSFER' as const, reference: 'SPEI 123' })

async function quotedEvent(status: 'QUOTED' | 'EXPIRED' = 'QUOTED') {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id, { status })
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
  })
  return { venue, event }
}

describe('Apartar y abonar (D-15)', () => {
  beforeEach(resetScheduling)

  it('V aparta y abona el anticipo: ocupación, pago, confirmación y asiento en una transacción', async () => {
    const { venue, event } = await quotedEvent()
    const result = await holdEvent(sellerOf(venue.id), event.id, {
      idempotencyKey: randomUUID(),
      payment: payment('4500.00'),
    })
    expect(result.payment).toMatchObject({ confirmed: true })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('CONFIRMED')
    expect(await occupancyOf(event.id)).not.toBeNull()
    expect(await prisma.payment.count({ where: { eventId: event.id } })).toBe(1)
    expect(await prisma.commissionEntry.count({ where: { eventId: event.id, kind: 'ACCRUAL' } })).toBe(1)
    expect((await auditOf(event.id)).map((a) => a.action).sort()).toEqual(['event.confirm', 'event.hold', 'payment.register'])
  })

  it('si el abono falla, no queda ni apartado ni pago', async () => {
    const { venue, event } = await quotedEvent()
    await expect(
      holdEvent(sellerOf(venue.id), event.id, { idempotencyKey: randomUUID(), payment: payment('0') }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'amount' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('QUOTED')
    expect(await occupancyOf(event.id)).toBeNull()
    expect(await prisma.payment.count()).toBe(0)
  })

  it('la misma clave repite el apartado con abono sin duplicar el pago', async () => {
    const { venue, event } = await quotedEvent()
    const input = { idempotencyKey: randomUUID(), payment: payment('1000.00') }
    const first = await holdEvent(sellerOf(venue.id), event.id, input)
    expect(await holdEvent(sellerOf(venue.id), event.id, input)).toEqual(first)
    expect(await prisma.payment.count()).toBe(1)
  })

  it('Re-apartar y abonar desde EXPIRED: V no; P/A con motivo', async () => {
    const { venue, event } = await quotedEvent('EXPIRED')
    await expect(
      holdEvent(sellerOf(venue.id), event.id, { idempotencyKey: randomUUID(), payment: payment('1000.00') }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      holdEvent(adminOf(venue.id), event.id, { idempotencyKey: randomUUID(), payment: payment('1000.00') }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'reason' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('EXPIRED')
    const result = await holdEvent(adminOf(venue.id), event.id, {
      idempotencyKey: randomUUID(),
      reason: 'El cliente volvió con el anticipo',
      payment: payment('1000.00'),
    })
    expect(result.payment).toMatchObject({ confirmed: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect((await auditOf(event.id)).find((a) => a.action === 'event.hold')?.reason).toBe('El cliente volvió con el anticipo')
  })
})

describe('Extender y abonar (CA-3)', () => {
  beforeEach(resetScheduling)

  it('A extiende un apartado vencido y registra el abono con motivo en una transacción', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() - 1_000) })
    const input = { idempotencyKey: randomUUID(), reason: 'Pagó por transferencia', payment: payment('1000.00') }
    const result = await extendHold(adminOf(venue.id), event.id, input)
    expect(new Date(result.holdExpiresAt).getTime()).toBeGreaterThan(Date.now())
    expect(result.payment).toMatchObject({ confirmed: false })
    expect(await extendHold(adminOf(venue.id), event.id, input)).toEqual(result)
    expect(await prisma.payment.count()).toBe(1)
    const actions = (await auditOf(event.id)).map((a) => [a.action, a.reason])
    expect(actions).toHaveLength(2)
    expect(actions).toEqual(
      expect.arrayContaining([
        ['event.extendHold', 'Pagó por transferencia'],
        ['payment.register', null],
      ]),
    )
  })

  it('con abono exige clave; sin abono sigue como en V2', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await expect(
      extendHold(owner, event.id, { reason: 'Más tiempo', payment: payment('100.00') }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'idempotencyKey' })
    expect((await extendHold(owner, event.id, { reason: 'Más tiempo' })).payment).toBeNull()
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/hold-and-pay.test.ts`
Expected: FAIL — `holdEvent` ignora `payment` (sin pago ni confirmación) y `extendHold` no devuelve `payment`.

- [ ] **Step 3: `holdEvent` con abono**

En `src/usecases/hold-event.ts`:

1. Imports nuevos:

```ts
import { z } from 'zod'
import { can } from '@/lib/authz'
import { ForbiddenError } from '@/lib/errors'
import { paymentInputSchema, toPaymentDraft } from '@/modules/payments/schemas'
import { reasonSchema } from '@/modules/scheduling/schemas'
import { postPaymentInTx, type PostedPayment } from './post-payment'
```

(fusiona con los imports existentes de `@/lib/authz`, `@/lib/errors` y `@/modules/scheduling/schemas`; quita `type HoldEventInput` de este último).

2. Debajo de `HOLDABLE`, define:

```ts
/** "Apartar y abonar" / "Re-apartar y abonar" (D-15): el esquema vive aquí porque `scheduling` no
 * puede importar `payments`. */
const holdRequestSchema = holdEventSchema.extend({
  reason: reasonSchema.optional(),
  payment: paymentInputSchema.optional(),
})
export type HoldEventRequest = z.input<typeof holdRequestSchema>
```

3. `HoldEventResult` pasa a:

```ts
export type HoldEventResult = {
  eventId: string
  holdExpiresAt: string
  start: string
  end: string
  payment: PostedPayment | null
}
```

4. Firma y parseo: `raw: HoldEventRequest`, `const input = parseInput(holdRequestSchema, raw)` y debajo `const draft = input.payment ? toPaymentDraft(input.payment) : null`.
5. En el `request` de `withIdempotency`, añade `reason: input.reason ?? null, payment: draft,`.
6. Dentro de `run`, justo después de `assertStatus(locked, HOLDABLE)`, añade:

```ts
          if (draft && locked.status === 'EXPIRED') {
            // §4.3: re-apartar con abono es de P/A, con motivo.
            if (!can(ctx, 'event.manage'))
              throw new ForbiddenError('Re-apartar con abono lo hace un administrador')
            if (!input.reason) throw new ValidationError('Escribe el motivo', 'reason')
          }
```

7. En la auditoría `event.hold`, añade `...(input.reason ? { reason: input.reason } : {}),`.
8. Después de esa auditoría y antes del `return`, añade:

```ts
          const payment = draft ? await postPaymentInTx(tx, ctx, eventId, draft) : null
```

y añade `payment,` al objeto que se devuelve.

- [ ] **Step 4: `extendHold` con abono**

Reemplaza `src/usecases/extend-hold.ts` completo por:

```ts
import { z } from 'zod'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { assertStatus, lockEventInScope, stateChanged } from '@/modules/events/lock'
import { paymentInputSchema, toPaymentDraft } from '@/modules/payments/schemas'
import { idempotencyKeySchema, parseInput, reasonSchema } from '@/modules/scheduling/schemas'
import { postPaymentInTx, type PostedPayment } from './post-payment'

const extendRequestSchema = z
  .object({
    reason: reasonSchema,
    idempotencyKey: idempotencyKeySchema.optional(),
    payment: paymentInputSchema.optional(),
  })
  .refine((v) => !v.payment || v.idempotencyKey, {
    message: 'Clave de operación inválida; recarga la página',
    path: ['idempotencyKey'],
  })
export type ExtendHoldRequest = z.input<typeof extendRequestSchema>
export type ExtendHoldResult = { holdExpiresAt: string; payment: PostedPayment | null }

/**
 * §3.2: `HOLD → HOLD` con vencimiento `now + Settings.holdHours`, con motivo; sirve también sobre un
 * apartado vencido. "Extender y abonar" (D-15) registra el pago en la misma transacción y solo
 * entonces lleva idempotencia (scope `event.extend`, I-11).
 */
export async function extendHold(
  ctx: Ctx,
  eventId: string,
  raw: ExtendHoldRequest,
): Promise<ExtendHoldResult> {
  authorize(ctx, 'event.manage')
  const input = parseInput(extendRequestSchema, raw)
  const draft = input.payment ? toPaymentDraft(input.payment) : null
  return withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
    const run = async (): Promise<ExtendHoldResult> => {
      assertStatus(locked, ['HOLD'])
      const before = await tx.event.findUniqueOrThrow({
        where: { id: eventId },
        select: { holdExpiresAt: true },
      })
      const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
      const holdExpiresAt = new Date(Date.now() + settings.holdHours * 3_600_000)
      const updated = await tx.event.updateMany({
        where: { id: eventId, status: 'HOLD' },
        data: { holdExpiresAt },
      })
      if (updated.count !== 1) throw stateChanged()
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'event.extendHold',
        entity: 'Event',
        entityId: eventId,
        before: { holdExpiresAt: before.holdExpiresAt },
        after: { holdExpiresAt },
        reason: input.reason,
      })
      const payment = draft ? await postPaymentInTx(tx, ctx, eventId, draft) : null
      return { holdExpiresAt: holdExpiresAt.toISOString(), payment }
    }
    if (!draft) return run()
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'event.extend',
        key: input.idempotencyKey!,
        actorId: actorId(ctx),
        request: { eventId, reason: input.reason, payment: draft },
      },
      run,
    )
    return data
  })
}
```

(El `!` es seguro: el `refine` exige la clave cuando hay pago.)

- [ ] **Step 5: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/hold-and-pay.test.ts tests/db/hold-event.test.ts tests/db/hold-lifecycle.test.ts tests/db/idempotency-replay.test.ts tests/db/venue-reservations.test.ts`
Expected: PASS (los casos de V2 siguen igual: sin `payment` el resultado trae `payment: null`; si alguna prueba de V2 compara el resultado completo con `toEqual`, añade `payment: null` a lo esperado).

- [ ] **Step 6: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

(`src/app/(app)/eventos/[id]/actions.ts` sigue compilando: pasa a `holdEvent` y `extendHold` objetos compatibles con los tipos nuevos.)

```bash
git add src/usecases/hold-event.ts src/usecases/extend-hold.ts tests/db/hold-and-pay.test.ts
git commit -m "feat(scheduling): apartar, re-apartar y extender con abono en una transacción (D-15)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Saldo y pagos del evento para el Detalle

**Req/CA:** §3.4, I-04 (el saldo no se calcula en el cliente), §4.1 (lecturas con `ctx` y alcance), CA-1; alcance V3 "Pantallas" (cabecera e indicadores).

**Files:**
- Modify: `src/modules/payments/queries.ts`
- Test: `tests/db/payments-queries.test.ts`

**Interfaces:**
- Produces:
  - `type PaymentRow = { id: string; amount: Cents; method: 'CASH'|'TRANSFER'|'OTHER'; status: 'POSTED'|'REVERSED'; paidAt: Date; recordedAt: Date; reference: string | null; note: string | null; registeredByName: string; reversal: { at: Date; reason: string } | null }`
  - `type EventMoney = { balance: Balance; minDeposit: Cents | null; indicators: Indicators }`
  - `paymentsQueries.forEvent(ctx: Ctx, eventId: string, now?: Date): Promise<{ money: EventMoney; payments: PaymentRow[]; timeZone: string }>` — `venue.read` + alcance del salón del evento.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/db/payments-queries.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { paymentsQueries } from '@/modules/payments/queries'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { registerPayment } from '@/usecases/register-payment'
import { reversePayment } from '@/usecases/reverse-payment'
import { owner, resetScheduling, seedHeldEvent, seedVenue, sellerOf } from '../helpers/scheduling-seed'

const pay = (amount: string) => ({ idempotencyKey: randomUUID(), amount, method: 'CASH' as const })

async function heldEvent() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { eventDate: '2030-03-20', holdExpiresAt: new Date(Date.now() + 3_600_000) })
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
  })
  return { venue, event }
}

describe('paymentsQueries.forEvent', () => {
  beforeEach(resetScheduling)

  it('saldo con pagos vigentes y anulados, lista con quién registró y la anulación', async () => {
    const { event } = await heldEvent()
    const a = await registerPayment(owner, event.id, pay('1000.00'))
    await registerPayment(owner, event.id, pay('500.00'))
    await reversePayment(owner, a.paymentId, { idempotencyKey: randomUUID(), reason: 'Duplicado' })
    const { money, payments, timeZone } = await paymentsQueries.forEvent(owner, event.id)
    expect(timeZone).toBe('America/Tijuana')
    expect(money.balance).toEqual({ contracted: 1_500_000n, collected: 50_000n, exigible: 1_500_000n, pending: 1_450_000n, credit: 0n })
    expect(money.minDeposit).toBe(450_000n)
    expect(payments.map((p) => [p.amount, p.status, p.registeredByName, p.reversal?.reason ?? null])).toEqual([
      [100_000n, 'REVERSED', 'Dueña', 'Duplicado'],
      [50_000n, 'POSTED', 'Dueña', null],
    ])
  })

  it('indicadores: confirmado sin anticipo y fecha límite de liquidación', async () => {
    const { event } = await heldEvent()
    await confirmWithoutDeposit(owner, event.id, { reason: 'Cliente de confianza' })
    const { money } = await paymentsQueries.forEvent(owner, event.id, new Date('2030-03-14T20:00:00Z'))
    expect(money.indicators).toMatchObject({
      anticipoInsuficiente: true,
      settleBy: '2030-03-13',
      liquidacionVencida: true,
    })
  })

  it('apartado vencido con abono', async () => {
    const { event } = await heldEvent()
    await registerPayment(owner, event.id, pay('1000.00'))
    await prisma.event.update({ where: { id: event.id }, data: { holdExpiresAt: new Date(Date.now() - 1_000) } })
    expect((await paymentsQueries.forEvent(owner, event.id)).money.indicators.apartadoVencidoConAbono).toBe(true)
  })

  it('CA-1: fuera de alcance → Forbidden; inexistente → NotFound', async () => {
    const { event } = await heldEvent()
    const other = await seedVenue({ name: 'Otro' })
    await expect(paymentsQueries.forEvent(sellerOf(other.id), event.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(paymentsQueries.forEvent(owner, 'no-existe')).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/payments-queries.test.ts`
Expected: FAIL — `forEvent` no existe.

- [ ] **Step 3: Implementar**

Reemplaza `src/modules/payments/queries.ts` completo por:

```ts
import { authorize, inScope, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import { instantToLocal } from '@/lib/time'
import {
  balanceOf,
  collected,
  contracted,
  depositRuleFor,
  indicators,
  minDeposit,
  type Balance,
  type Indicators,
} from './domain/balance'

export type PaymentRow = {
  id: string
  amount: Cents
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  status: 'POSTED' | 'REVERSED'
  paidAt: Date
  recordedAt: Date
  reference: string | null
  note: string | null
  registeredByName: string
  reversal: { at: Date; reason: string } | null
}

export type EventMoney = { balance: Balance; minDeposit: Cents | null; indicators: Indicators }

export const paymentsQueries = {
  /** Detalle del evento: saldo derivado (I-04), anticipo, indicadores y pagos, con alcance (CA-1). */
  async forEvent(
    ctx: Ctx,
    eventId: string,
    now: Date = new Date(),
  ): Promise<{ money: EventMoney; payments: PaymentRow[]; timeZone: string }> {
    authorize(ctx, 'venue.read')
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: {
        venueId: true,
        status: true,
        holdExpiresAt: true,
        eventDate: true,
        timeZone: true,
        cancellationChargeAmount: true,
        venue: { select: { depositRuleType: true, depositRuleValue: true } },
        lines: { where: { removedAt: null }, select: { amount: true } },
      },
    })
    if (!event) throw new NotFoundError('Evento')
    if (!inScope(ctx, event.venueId)) throw new ForbiddenError('Este salón está fuera de tu alcance')
    const [rows, settings] = await Promise.all([
      prisma.payment.findMany({
        where: { eventId },
        orderBy: [{ paidAt: 'asc' }, { id: 'asc' }],
        include: {
          registeredBy: { select: { name: true } },
          reversal: { select: { at: true, reason: true } },
        },
      }),
      prisma.settings.findUniqueOrThrow({ where: { id: 1 } }),
    ])
    const contractedNow = contracted(event.lines)
    const balance = balanceOf({
      status: event.status,
      cancellationChargeAmount: event.cancellationChargeAmount,
      contracted: contractedNow,
      collected: collected(rows),
    })
    const min = minDeposit(depositRuleFor(event.venue, settings), contractedNow)
    return {
      timeZone: event.timeZone,
      money: {
        balance,
        minDeposit: min,
        indicators: indicators({
          status: event.status,
          holdExpiresAt: event.holdExpiresAt,
          eventDate: event.eventDate,
          balance,
          minDeposit: min,
          settlementDaysBefore: settings.settlementDaysBefore,
          today: instantToLocal(now, event.timeZone).date,
          now,
        }),
      },
      payments: rows.map((r) => ({
        id: r.id,
        amount: r.amount,
        method: r.method,
        status: r.status,
        paidAt: r.paidAt,
        recordedAt: r.recordedAt,
        reference: r.reference,
        note: r.note,
        registeredByName: r.registeredBy.name,
        reversal: r.reversal,
      })),
    }
  },

  /** Interna (worker `holds.expire` y expiración en línea, que corren como sistema): cobrado por evento. */
  async collectedByEvents(eventIds: string[]): Promise<Map<string, Cents>> {
    if (eventIds.length === 0) return new Map()
    const rows = await prisma.payment.groupBy({
      by: ['eventId'],
      where: { eventId: { in: eventIds }, status: 'POSTED' },
      _sum: { amount: true },
    })
    return new Map(rows.map((r) => [r.eventId, r._sum.amount ?? 0n]))
  },
}
```

- [ ] **Step 4: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project db tests/db/payments-queries.test.ts tests/db/hold-payments-expiry.test.ts`
Expected: PASS.

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/payments/queries.ts tests/db/payments-queries.test.ts
git commit -m "feat(payments): saldo, indicadores y pagos del evento para el Detalle (I-04, CA-1)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Cabecera con saldo real y pestaña Pagos (registrar y anular)

**Req/CA:** §7.2 (Detalle: contratado/cobrado/pendiente/saldo a favor; Registrar abono: importe decimal, método, fecha efectiva, referencia, saldo resultante, botón bloqueado, éxito solo tras el servidor), §7.2 "confirmación con resumen en acciones irreversibles", D-25, I-04; alcance V3 "Pantallas"; CA-25.

**Files:**
- Create: `src/app/(app)/payment-form.ts`, `src/app/(app)/eventos/[id]/payment-fields.tsx`, `src/app/(app)/eventos/[id]/payments-tab.tsx`
- Modify: `src/app/(app)/eventos/[id]/actions.ts`, `src/app/(app)/eventos/[id]/scheduling-actions.tsx` (exporta `useSubmit` y `FormError`; `onSuccess`), `src/app/(app)/eventos/[id]/page.tsx`, `src/app/(app)/eventos/[id]/event-detail-view.tsx`, `tests/e2e/helpers.ts`
- Test: `tests/e2e/v3a-pagos.spec.ts` (nueva)

**Interfaces:**
- Consumes: `paymentsQueries.forEvent`, `paymentAvailability`, `registerPayment`, `reversePayment`.
- Produces:
  - `readPaymentFields(fd: FormData, prefix?: '' | 'pay'): PaymentInput` (campos `amount|payAmount`, `method|payMethod`, `paidOn|payPaidOn`, `reference|payReference`, `note|payNote`)
  - `registerPaymentAction(eventId: string, fd: FormData): Promise<Result<PostedPayment>>`, `reversePaymentAction(eventId: string, paymentId: string, fd: FormData): Promise<Result<{ paymentId: string; eventId: string }>>`
  - `PaymentFields({ prefix, amount, onAmountChange, canBackdate, today })`
  - `type MoneyView`, `type PaymentView`, `type AvailabilityView`, `PaymentsTab(props)`
  - `useSubmit(run, { idempotent?, onSuccess? })` y `FormError` exportados desde `scheduling-actions.tsx`
  - Helper e2e `addFreeLine(page, description, amount)`

- [ ] **Step 1: Helper e2e y prueba que falla**

En `tests/e2e/helpers.ts`, añade al final:

```ts
/** Agrega una línea de importe libre desde la pestaña Precio (solo P/A). */
export async function addFreeLine(page: Page, description: string, amount: string): Promise<void> {
  await page.getByRole('tab', { name: 'Precio' }).click()
  await page.getByLabel('Tipo de línea').selectOption('BASE')
  await page.getByLabel('Descripción').fill(description)
  await page.getByLabel('Importe unitario').fill(amount)
  await page.getByRole('button', { name: 'Agregar línea' }).click()
  await expect(page.getByText(description)).toBeVisible()
}
```

Crea `tests/e2e/v3a-pagos.spec.ts`:

```ts
import { expect } from '@playwright/test'
import { withPgClient } from '../helpers/db'
import { addFreeLine, createDraftAndOpen, login, test } from './helpers'

test('V3a: abonos desde la pestaña Pagos → confirmación por anticipo → anular un abono', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, { name: 'Cliente Abonos', phone: '6645550301', date: '2026-12-23' })
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Datos' }).click()
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(page.getByText('Apartado', { exact: true })).toBeVisible()

  await page.getByRole('tab', { name: 'Pagos' }).click()
  await expect(page.getByText('Todavía no hay abonos.')).toBeVisible()
  await page.getByLabel('Importe').fill('1000.00')
  await expect(page.getByText('Saldo después de este abono: pendiente $14,000.00 · a favor $0.00')).toBeVisible()
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect(page.getByText('Efectivo · E2E')).toBeVisible()
  await expect(page.getByText('Apartado', { exact: true })).toBeVisible()

  await page.getByLabel('Importe').fill('3500.00')
  await expect(page.getByText('Con este abono el evento queda confirmado.')).toBeVisible()
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect(page.getByText('Confirmado', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Anular abono de $1,000.00' }).click()
  await page.getByLabel('Motivo de la anulación').fill('Se capturó por error')
  await page.getByRole('button', { name: 'Confirmar anulación' }).click()
  await expect(page.getByText(/Anulado el .* · Motivo: Se capturó por error/)).toBeVisible()
  await expect(page.getByText(/Confirmado sin anticipo completo/)).toBeVisible()

  const rows = await withPgClient(async (c) => {
    const r = await c.query<{ status: string; n: number }>(
      `SELECT p.status::text AS status, count(*)::int AS n FROM payments p
       JOIN events e ON e.id = p.event_id JOIN customers cu ON cu.id = e.customer_id
       WHERE cu.phone = '6645550301' GROUP BY p.status ORDER BY p.status`,
    )
    return r.rows
  })
  expect(rows).toEqual([
    { status: 'POSTED', n: 1 },
    { status: 'REVERSED', n: 1 },
  ])
})
```

Run: `pnpm exec playwright test tests/e2e/v3a-pagos.spec.ts`
Expected: FAIL — la pestaña Pagos dice "Disponible en una próxima entrega.".

- [ ] **Step 2: Lectura de campos de abono y acciones**

Crea `src/app/(app)/payment-form.ts`:

```ts
import type { PaymentInput } from '@/modules/payments/schemas'

const FIELDS = ['amount', 'method', 'paidOn', 'reference', 'note'] as const

/** Lee los campos de `PaymentFields`. Con `prefix = 'pay'` (formularios combinados) son `payAmount`… */
export function readPaymentFields(fd: FormData, prefix: '' | 'pay' = ''): PaymentInput {
  const name = (field: (typeof FIELDS)[number]) =>
    prefix ? `${prefix}${field[0]!.toUpperCase()}${field.slice(1)}` : field
  const text = (field: (typeof FIELDS)[number]) => String(fd.get(name(field)) ?? '').trim()
  return {
    amount: text('amount'),
    method: text('method') as PaymentInput['method'],
    ...(text('paidOn') ? { paidOn: text('paidOn') } : {}),
    ...(text('reference') ? { reference: text('reference') } : {}),
    ...(text('note') ? { note: text('note') } : {}),
  }
}
```

En `src/app/(app)/eventos/[id]/actions.ts`, añade los imports:

```ts
import { registerPayment } from '@/usecases/register-payment'
import { reversePayment } from '@/usecases/reverse-payment'
import type { PostedPayment } from '@/usecases/post-payment'
import { readPaymentFields } from '../../payment-form'
```

y al final del archivo:

```ts
export async function registerPaymentAction(
  eventId: string,
  fd: FormData,
): Promise<Result<PostedPayment>> {
  try {
    const ctx = await requireCtx()
    const result = await registerPayment(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      ...readPaymentFields(fd),
    })
    revalidateEvent(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function reversePaymentAction(
  eventId: string,
  paymentId: string,
  fd: FormData,
): Promise<Result<{ paymentId: string; eventId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await reversePayment(ctx, paymentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    revalidateEvent(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
```

- [ ] **Step 3: `useSubmit` reutilizable**

En `src/app/(app)/eventos/[id]/scheduling-actions.tsx`:

1. Cambia `function useSubmit<T>(` por `export function useSubmit<T>(` y su segundo parámetro por `opts: { idempotent?: boolean; onSuccess?: () => void } = {},`.
2. Dentro, en la rama `if (result.ok) {`, después de `form.reset()`, añade `opts.onSuccess?.()`.
3. Cambia `function FormError(` por `export function FormError(`.

- [ ] **Step 4: Campos de abono**

Crea `src/app/(app)/eventos/[id]/payment-fields.tsx`:

```tsx
const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'

type Field = 'amount' | 'method' | 'paidOn' | 'reference' | 'note'

/**
 * Campos de un abono (§7.2). Los usan "Registrar abono" y los formularios combinados de Apartar y
 * Extender (`prefix = 'pay'`). El importe es controlado para mostrar el saldo resultante.
 */
export function PaymentFields({
  prefix = '',
  amount,
  onAmountChange,
  canBackdate,
  today,
}: {
  prefix?: '' | 'pay'
  amount: string
  onAmountChange: (value: string) => void
  canBackdate: boolean
  today: string
}) {
  const name = (field: Field) => (prefix ? `pay${field[0]!.toUpperCase()}${field.slice(1)}` : field)
  return (
    <>
      <label className="grid gap-1">
        <span>Importe</span>
        <input
          name={name('amount')}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          required
          placeholder="0.00"
          value={amount}
          onChange={(e) => onAmountChange(e.target.value)}
          className={fieldClass}
        />
      </label>
      <label className="grid gap-1">
        <span>Método</span>
        <select name={name('method')} defaultValue="CASH" className={fieldClass}>
          <option value="CASH">Efectivo</option>
          <option value="TRANSFER">Transferencia</option>
          <option value="OTHER">Otro</option>
        </select>
      </label>
      {canBackdate ? (
        <label className="grid gap-1">
          <span>Fecha efectiva</span>
          <input
            name={name('paidOn')}
            type="date"
            defaultValue={today}
            max={today}
            className={fieldClass}
          />
        </label>
      ) : (
        <p className="text-sm text-muted-foreground">Fecha efectiva: hoy.</p>
      )}
      <label className="grid gap-1">
        <span>Referencia (opcional)</span>
        <input name={name('reference')} maxLength={120} autoComplete="off" className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Nota (opcional)</span>
        <input name={name('note')} maxLength={500} autoComplete="off" className={fieldClass} />
      </label>
    </>
  )
}
```

- [ ] **Step 5: Pestaña Pagos**

Crea `src/app/(app)/eventos/[id]/payments-tab.tsx`:

```tsx
'use client'

import { useState } from 'react'
import type { EventStatus } from '@/generated/prisma/enums'
import { formatShortDate } from '@/lib/calendar-format'
import { formatMoney, parseMoney } from '@/lib/money'
import type { LocalDate } from '@/lib/time'
import { registerPaymentAction, reversePaymentAction } from './actions'
import { PaymentFields } from './payment-fields'
import { FormError, fieldClass, primaryButton, useSubmit } from './scheduling-actions'

export type MoneyView = {
  contracted: string
  collected: string
  pending: string
  credit: string
  minDeposit: string | null
  anticipoInsuficiente: boolean
  apartadoVencidoConAbono: boolean
  liquidacionVencida: boolean
  settleBy: string
}

export type PaymentView = {
  id: string
  amount: string
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  status: 'POSTED' | 'REVERSED'
  paidOn: string
  recordedOn: string
  reference: string | null
  note: string | null
  registeredByName: string
  reversal: { on: string; reason: string } | null
}

export type AvailabilityView = { allowed: true } | { allowed: false; message: string }

const METHOD_LABEL = { CASH: 'Efectivo', TRANSFER: 'Transferencia', OTHER: 'Otro' } as const
const dangerButton =
  'inline-flex min-h-11 w-fit items-center border border-destructive px-3.5 text-destructive disabled:opacity-100'

/** Importe escrito en centavos, o 0 si todavía no es un importe válido (solo para la vista previa). */
function typedCents(text: string): bigint {
  try {
    const cents = parseMoney(text)
    return cents > 0n ? cents : 0n
  } catch {
    return 0n
  }
}

function ReverseForm({ eventId, payment }: { eventId: string; payment: PaymentView }) {
  const [open, setOpen] = useState(false)
  const { onSubmit, pending, error } = useSubmit(
    (fd) => reversePaymentAction(eventId, payment.id, fd),
    { idempotent: true, onSuccess: () => setOpen(false) },
  )
  const amount = formatMoney(BigInt(payment.amount))
  if (!open) {
    return (
      <button type="button" className={dangerButton} onClick={() => setOpen(true)}>
        Anular abono de {amount}
      </button>
    )
  }
  return (
    <form onSubmit={onSubmit} className="mt-2 grid gap-2 border border-destructive p-3">
      <p className="font-semibold">Anular abono de {amount}</p>
      <p className="text-sm">
        El abono queda en la lista como anulado y el cobrado baja {amount}. El estado del evento no
        cambia.
      </p>
      <label className="grid gap-1">
        <span>Motivo de la anulación</span>
        <input name="reason" required minLength={3} maxLength={500} className={fieldClass} />
      </label>
      <FormError message={error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={dangerButton} disabled={pending}>
          {pending ? 'Anulando…' : 'Confirmar anulación'}
        </button>
        <button type="button" className="min-h-11 px-3" onClick={() => setOpen(false)}>
          No anular
        </button>
      </div>
    </form>
  )
}

function PaymentItem({
  eventId,
  payment,
  canReverse,
}: {
  eventId: string
  payment: PaymentView
  canReverse: boolean
}) {
  const reversed = payment.status === 'REVERSED'
  return (
    <li className="border-t border-border py-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold" style={{ overflowWrap: 'anywhere' }}>
          {formatShortDate(payment.paidOn as LocalDate)}
        </p>
        <p className={`whitespace-nowrap tabular-nums ${reversed ? 'line-through' : ''}`}>
          {formatMoney(BigInt(payment.amount))}
        </p>
      </div>
      <p className="mt-0.5 text-sm text-muted-foreground" style={{ overflowWrap: 'anywhere' }}>
        {METHOD_LABEL[payment.method]} · {payment.registeredByName}
        {payment.reference ? ` · ${payment.reference}` : ''}
      </p>
      {payment.recordedOn !== payment.paidOn ? (
        <p className="text-sm text-muted-foreground">
          Registrado el {formatShortDate(payment.recordedOn as LocalDate)}
        </p>
      ) : null}
      {payment.note ? <p className="text-sm">{payment.note}</p> : null}
      {payment.reversal ? (
        <p className="text-sm font-semibold text-destructive">
          Anulado el {formatShortDate(payment.reversal.on as LocalDate)} · Motivo:{' '}
          {payment.reversal.reason}
        </p>
      ) : null}
      {canReverse && !reversed ? (
        <div className="mt-2">
          <ReverseForm eventId={eventId} payment={payment} />
        </div>
      ) : null}
    </li>
  )
}

function RegisterPaymentForm({
  eventId,
  status,
  money,
  canBackdate,
  today,
}: {
  eventId: string
  status: EventStatus
  money: MoneyView
  canBackdate: boolean
  today: string
}) {
  const [amount, setAmount] = useState('')
  const { onSubmit, pending, error } = useSubmit((fd) => registerPaymentAction(eventId, fd), {
    idempotent: true,
    onSuccess: () => setAmount(''),
  })
  const typed = typedCents(amount)
  const collectedAfter = BigInt(money.collected) + typed
  const exigible = BigInt(money.collected) + BigInt(money.pending) - BigInt(money.credit)
  const pendingAfter = exigible > collectedAfter ? exigible - collectedAfter : 0n
  const creditAfter = collectedAfter > exigible ? collectedAfter - exigible : 0n
  const confirms =
    status === 'HOLD' &&
    typed > 0n &&
    money.minDeposit !== null &&
    collectedAfter >= BigInt(money.minDeposit)
  return (
    <form onSubmit={onSubmit} className="mt-6 grid max-w-md gap-3 border-t border-border pt-4">
      <h2 className="text-sm font-semibold">Registrar abono</h2>
      <PaymentFields
        amount={amount}
        onAmountChange={setAmount}
        canBackdate={canBackdate}
        today={today}
      />
      <p aria-live="polite">
        Saldo después de este abono: pendiente {formatMoney(pendingAfter)} · a favor{' '}
        {formatMoney(creditAfter)}
      </p>
      {confirms ? <p className="font-semibold">Con este abono el evento queda confirmado.</p> : null}
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Registrando…' : 'Registrar abono'}
      </button>
    </form>
  )
}

/** §7.2: pagos del evento, registrar abono y anular (P/A). Sin recibos hasta V4. */
export function PaymentsTab({
  eventId,
  status,
  money,
  payments,
  availability,
  canBackdate,
  canReverse,
  today,
}: {
  eventId: string
  status: EventStatus
  money: MoneyView
  payments: PaymentView[]
  availability: AvailabilityView
  canBackdate: boolean
  canReverse: boolean
  today: string
}) {
  return (
    <div>
      {payments.length === 0 ? (
        <p className="text-muted-foreground">Todavía no hay abonos.</p>
      ) : (
        <ul>
          {payments.map((payment) => (
            <PaymentItem key={payment.id} eventId={eventId} payment={payment} canReverse={canReverse} />
          ))}
        </ul>
      )}
      {availability.allowed ? (
        <RegisterPaymentForm
          eventId={eventId}
          status={status}
          money={money}
          canBackdate={canBackdate}
          today={today}
        />
      ) : (
        <p className="mt-6 text-muted-foreground">{availability.message}</p>
      )}
    </div>
  )
}
```

- [ ] **Step 6: Página y cabecera**

En `src/app/(app)/eventos/[id]/page.tsx`:

1. Imports: `import { paymentsQueries } from '@/modules/payments/queries'` y `import { paymentAvailability } from '@/modules/payments/domain/movements'`.
2. Cambia el segundo `Promise.all` para traer también los pagos:

```tsx
  const [history, occupancy, sellers, paid] = await Promise.all([
    eventsQueries.listHistory(ctx, event.id),
    schedulingQueries.getEventOccupancy(ctx, event.id),
    canManage ? eventsQueries.listSellerCandidates(ctx, event.venueId) : Promise.resolve([]),
    paymentsQueries.forEvent(ctx, event.id),
  ])
  const role = ctx.actor.kind === 'user' ? ctx.actor.role : 'SELLER'
  const now = new Date()
  const localDay = (at: Date) => instantToLocal(at, paid.timeZone).date
  const { balance, minDeposit, indicators } = paid.money
  const availability = paymentAvailability({
    role,
    status: event.status,
    holdExpired: event.status === 'HOLD' && event.holdExpiresAt !== null && event.holdExpiresAt <= now,
  })
```

3. En las props de `EventDetailView`, cambia `role={ctx.actor.kind === 'user' ? ctx.actor.role : 'SELLER'}` por `role={role}` y añade:

```tsx
        money={{
          contracted: balance.contracted.toString(),
          collected: balance.collected.toString(),
          pending: balance.pending.toString(),
          credit: balance.credit.toString(),
          minDeposit: minDeposit?.toString() ?? null,
          anticipoInsuficiente: indicators.anticipoInsuficiente,
          apartadoVencidoConAbono: indicators.apartadoVencidoConAbono,
          liquidacionVencida: indicators.liquidacionVencida,
          settleBy: indicators.settleBy,
        }}
        payments={paid.payments.map((p) => ({
          id: p.id,
          amount: p.amount.toString(),
          method: p.method,
          status: p.status,
          paidOn: localDay(p.paidAt),
          recordedOn: localDay(p.recordedAt),
          reference: p.reference,
          note: p.note,
          registeredByName: p.registeredByName,
          reversal: p.reversal ? { on: localDay(p.reversal.at), reason: p.reversal.reason } : null,
        }))}
        availability={
          availability.allowed ? { allowed: true } : { allowed: false, message: availability.message }
        }
        canBackdate={role !== 'SELLER'}
        canReverse={can(ctx, 'payment.reverse')}
        today={localDay(now)}
```

En `src/app/(app)/eventos/[id]/event-detail-view.tsx`:

1. Imports: `import { PaymentsTab, type AvailabilityView, type MoneyView, type PaymentView } from './payments-tab'`.
2. En `ACTION_LABEL`, añade:

```ts
  'event.confirm': 'Confirmado por anticipo',
  'payment.register': 'Abono registrado',
  'payment.reverse': 'Abono anulado',
```

3. Añade a las props de `EventDetailView` (destructuración y tipo): `money: MoneyView`, `payments: PaymentView[]`, `availability: AvailabilityView`, `canBackdate: boolean`, `canReverse: boolean`, `today: string`.
4. Reemplaza el bloque que calcula `sum`, `exigible`, `pending` y `credit` por:

```tsx
  // I-04: el saldo viene del servidor (`paymentsQueries.forEvent`); aquí solo se formatea.
  const contracted = BigInt(money.contracted)
  const showSettle =
    (event.status === 'HOLD' || event.status === 'CONFIRMED') && BigInt(money.pending) > 0n
```

5. En la cabecera, reemplaza los cuatro `<dd>` por `formatMoney(contracted)`, `formatMoney(BigInt(money.collected))`, `formatMoney(BigInt(money.pending))` y `formatMoney(BigInt(money.credit))`. Justo después del `</dl>` añade:

```tsx
        {money.anticipoInsuficiente && money.minDeposit !== null ? (
          <p className="font-semibold text-warning">
            Confirmado sin anticipo completo: faltan{' '}
            {formatMoney(BigInt(money.minDeposit) - BigInt(money.collected))} para el anticipo mínimo.
          </p>
        ) : null}
        {money.apartadoVencidoConAbono ? (
          <p className="font-semibold text-warning">
            Apartado vencido con abono: decide un administrador.
          </p>
        ) : null}
        {showSettle ? (
          <p className={money.liquidacionVencida ? 'font-semibold text-destructive' : 'text-sm'}>
            {money.liquidacionVencida ? 'Liquidación vencida: era antes del ' : 'Liquidar antes del '}
            {formatLongDate(money.settleBy as LocalDate)}
          </p>
        ) : null}
```

6. Reemplaza `{tab === 'pagos' ? <Soon /> : null}` por:

```tsx
        {tab === 'pagos' ? (
          <PaymentsTab
            eventId={event.id}
            status={event.status}
            money={money}
            payments={payments}
            availability={availability}
            canBackdate={canBackdate}
            canReverse={canReverse}
            today={today}
          />
        ) : null}
```

7. En `CancelForm`, cambia `maxCharge={(sum > 0n ? sum : 0n).toString()}` por `maxCharge={money.contracted}`.

- [ ] **Step 7: Ejecutar y comprobar que pasa**

Run: `pnpm exec playwright test tests/e2e/v3a-pagos.spec.ts`
Expected: PASS.

- [ ] **Step 8: typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`

```bash
git add "src/app/(app)/payment-form.ts" "src/app/(app)/eventos/[id]" tests/e2e/helpers.ts tests/e2e/v3a-pagos.spec.ts
git commit -m "feat(eventos): cabecera con saldo real y pestaña Pagos para registrar y anular

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: "Registrar abono ahora" en Apartar, Re-apartar y Extender (CA-11, tramo V3)

**Req/CA:** D-15 ("Apartar y abonar" atómico), §3.2, §4.3; alcance V3 decisión 8 (solo en el Detalle); CA-11 (tramo cliente → apartar → abono → confirmación automática); CA-25.

**Files:**
- Modify: `src/app/(app)/eventos/[id]/scheduling-actions.tsx`, `src/app/(app)/eventos/[id]/actions.ts`, `src/app/(app)/eventos/[id]/event-detail-view.tsx`
- Test: `tests/e2e/v3a-pagos.spec.ts`

**Interfaces:**
- Consumes: `PaymentFields`, `readPaymentFields`, `holdEvent` (`HoldEventRequest`), `extendHold` (`ExtendHoldRequest`).
- Produces: `SchedulingActions` recibe además `canBackdate: boolean` y `today: string`. Campos del formulario combinado: casilla `withPayment` (`value="1"`), campos `pay*`, y `reason` (Re-apartar con abono y Extender).

- [ ] **Step 1: Escribir la prueba que falla**

En `tests/e2e/v3a-pagos.spec.ts`, añade:

```ts
test('CA-11 (tramo V3): cotizar → Apartar y abonar el anticipo → Confirmado en un paso', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, { name: 'Cliente Anticipo', phone: '6645550302', date: '2026-12-24' })
  await addFreeLine(page, 'Paquete boda', '15000.00')
  await page.getByRole('tab', { name: 'Datos' }).click()
  await page.getByLabel('Registrar abono ahora').check()
  await page.getByLabel('Importe').fill('4500.00')
  await page.getByLabel('Método').selectOption('TRANSFER')
  await page.getByLabel('Referencia (opcional)').fill('SPEI 778')
  await page.getByRole('button', { name: 'Apartar y abonar' }).click()
  await expect(page.getByText('Confirmado', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await expect(page.getByText('Transferencia · E2E · SPEI 778')).toBeVisible()

  const counts = await withPgClient(async (c) => {
    const r = await c.query<{ payments: number; accruals: number; occupancies: number }>(
      `SELECT
         (SELECT count(*)::int FROM payments p WHERE p.event_id = e.id) AS payments,
         (SELECT count(*)::int FROM commission_entries ce WHERE ce.event_id = e.id AND ce.kind = 'ACCRUAL') AS accruals,
         (SELECT count(*)::int FROM occupancies o WHERE o.event_id = e.id) AS occupancies
       FROM events e JOIN customers cu ON cu.id = e.customer_id WHERE cu.phone = '6645550302'`,
    )
    return r.rows[0]
  })
  expect(counts).toEqual({ payments: 1, accruals: 1, occupancies: 1 })
})
```

Run: `pnpm exec playwright test tests/e2e/v3a-pagos.spec.ts`
Expected: FAIL — no existe la casilla "Registrar abono ahora".

- [ ] **Step 2: Acciones**

En `src/app/(app)/eventos/[id]/actions.ts`:

`holdEventAction` pasa a:

```ts
export async function holdEventAction(
  eventId: string,
  fd: FormData,
): Promise<Result<HoldEventResult>> {
  try {
    const ctx = await requireCtx()
    const reason = String(fd.get('reason') ?? '').trim()
    const result = await holdEvent(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      ...readSlotTimes(fd),
      ...(reason ? { reason } : {}),
      ...(fd.get('withPayment') === '1' ? { payment: readPaymentFields(fd, 'pay') } : {}),
    })
    revalidateEvent(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
```

`extendHoldAction` pasa a:

```ts
export async function extendHoldAction(
  eventId: string,
  fd: FormData,
): Promise<Result<ExtendHoldResult>> {
  try {
    const ctx = await requireCtx()
    const key = String(fd.get('idempotencyKey') ?? '')
    const result = await extendHold(ctx, eventId, {
      reason: String(fd.get('reason') ?? ''),
      ...(key ? { idempotencyKey: key } : {}),
      ...(fd.get('withPayment') === '1' ? { payment: readPaymentFields(fd, 'pay') } : {}),
    })
    revalidateEvent(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
```

y cambia el import de `extend-hold` a `import { extendHold, type ExtendHoldResult } from '@/usecases/extend-hold'`.

- [ ] **Step 3: Formularios con abono**

En `src/app/(app)/eventos/[id]/scheduling-actions.tsx`:

1. Importa `import { PaymentFields } from './payment-fields'`.
2. Añade el componente:

```tsx
/** Casilla y campos de "Registrar abono ahora" (D-15). Sin marcar, el formulario no envía abono. */
function PaymentOption({
  checked,
  onChange,
  amount,
  onAmountChange,
  canBackdate,
  today,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  amount: string
  onAmountChange: (value: string) => void
  canBackdate: boolean
  today: string
}) {
  return (
    <>
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          name="withPayment"
          value="1"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="size-5"
        />
        <span>Registrar abono ahora</span>
      </label>
      {checked ? (
        <fieldset className="grid gap-3 border border-border p-3">
          <legend className="px-1 text-sm font-semibold">Abono</legend>
          <PaymentFields
            prefix="pay"
            amount={amount}
            onAmountChange={onAmountChange}
            canBackdate={canBackdate}
            today={today}
          />
        </fieldset>
      ) : null}
    </>
  )
}
```

3. Reemplaza `HoldForm` por:

```tsx
function HoldForm({
  event,
  canManage,
  canBackdate,
  today,
}: {
  event: SchedulingEvent
  canManage: boolean
  canBackdate: boolean
  today: string
}) {
  const [withPayment, setWithPayment] = useState(false)
  const [amount, setAmount] = useState('')
  const { onSubmit, pending, error } = useSubmit((fd) => holdEventAction(event.id, fd), {
    idempotent: true,
    onSuccess: () => {
      setWithPayment(false)
      setAmount('')
    },
  })
  const reHold = event.status === 'EXPIRED'
  const label = reHold ? 'Re-apartar' : 'Apartar'
  // §4.3: re-apartar con abono es de P/A, con motivo.
  const paymentAllowed = !reHold || canManage
  if (event.occupancyMode === 'SHIFTS') {
    return <p className="text-muted-foreground">{UNSUPPORTED_VENUE}</p>
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-2">
      <h3 className="font-semibold">{label} la fecha</h3>
      {event.occupancyMode === 'TIME_RANGE' ? (
        <TimeRangeFields defaults={event} />
      ) : (
        <p className="text-sm text-muted-foreground">Se aparta el día completo.</p>
      )}
      <p className="text-sm text-muted-foreground">
        El apartado vence si no se confirma antes del plazo.
      </p>
      {paymentAllowed ? (
        <PaymentOption
          checked={withPayment}
          onChange={setWithPayment}
          amount={amount}
          onAmountChange={setAmount}
          canBackdate={canBackdate}
          today={today}
        />
      ) : null}
      {reHold && withPayment ? (
        <label className="grid gap-1">
          <span>Motivo</span>
          <input name="reason" required minLength={3} className={fieldClass} />
        </label>
      ) : null}
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Apartando…' : withPayment ? `${label} y abonar` : label}
      </button>
    </form>
  )
}
```

4. Añade `ExtendForm`:

```tsx
function ExtendForm({
  eventId,
  canBackdate,
  today,
}: {
  eventId: string
  canBackdate: boolean
  today: string
}) {
  const [withPayment, setWithPayment] = useState(false)
  const [amount, setAmount] = useState('')
  const { onSubmit, pending, error } = useSubmit((fd) => extendHoldAction(eventId, fd), {
    idempotent: true,
    onSuccess: () => {
      setWithPayment(false)
      setAmount('')
    },
  })
  return (
    <form onSubmit={onSubmit} className="grid gap-2">
      <h3 className="font-semibold">Extender apartado</h3>
      <label className="grid gap-1">
        <span>Motivo</span>
        <input name="reason" required minLength={3} className={fieldClass} />
      </label>
      <PaymentOption
        checked={withPayment}
        onChange={setWithPayment}
        amount={amount}
        onAmountChange={setAmount}
        canBackdate={canBackdate}
        today={today}
      />
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Extendiendo…' : withPayment ? 'Extender y abonar' : 'Extender apartado'}
      </button>
    </form>
  )
}
```

5. En `SchedulingActions`: añade `canBackdate: boolean` y `today: string` a sus props; cambia `<HoldForm event={event} />` por `<HoldForm event={event} canManage={canManage} canBackdate={canBackdate} today={today} />`; reemplaza el `ReasonForm` de "Extender apartado" por `<ExtendForm eventId={event.id} canBackdate={canBackdate} today={today} />`.

En `src/app/(app)/eventos/[id]/event-detail-view.tsx`, pasa `canBackdate={canBackdate}` y `today={today}` a `<SchedulingActions … />`.

- [ ] **Step 4: Ejecutar y comprobar que pasa**

Run: `pnpm exec playwright test tests/e2e/v3a-pagos.spec.ts tests/e2e/quick-capture.spec.ts tests/e2e/v2-correcciones.spec.ts`
Expected: PASS (los recorridos de V2 siguen usando "Apartar" sin abono; si alguno buscaba el botón por nombre exacto, sigue llamándose "Apartar" cuando la casilla no está marcada).

- [ ] **Step 5: typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`

```bash
git add "src/app/(app)/eventos/[id]" tests/e2e/v3a-pagos.spec.ts
git commit -m "feat(eventos): apartar, re-apartar y extender con «Registrar abono ahora» (D-15, CA-11)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Puerta de V3a y revisión renderizada con los tres roles (CA-25)

**Req/CA:** AGENTS.md "Comandos de verificación" e "Inicio y cierre de cada tarea"; alcance V3 "Pruebas y criterios de cierre — V3a"; CA-25. El ejecutor **no** edita `docs/status.md`.

**Files:**
- Ninguno nuevo. Solo se corrigen fallos que aparezcan, en el archivo de la tarea correspondiente, con su propio commit `fix(…)`.

- [ ] **Step 1: Suite completa**

Run (uno por uno; anota el resultado literal):

```bash
pnpm check:versions
pnpm typecheck
pnpm lint
pnpm test
pnpm test:db
pnpm build
pnpm test:e2e
```

Expected: todo en verde. `pnpm test` incluye `balance`, `movements`, `commission-entries`; `pnpm test:db` incluye `payments-schema`, `register-payment`, `reverse-payment`, `hold-payments-expiry`, `hold-and-pay`, `payments-queries`; `pnpm test:e2e` incluye `layout-mobile` y `v3a-pagos`.

- [ ] **Step 2: Comprobaciones de alcance**

Run: `ls prisma/migrations` → exactamente una carpeta nueva (`<timestamp>_v3a_payments`).

Run: `pnpm prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma` → `No difference detected.`

Run: `grep -rn "formatMoney(0n)\|Disponible en una próxima entrega" "src/app/(app)/eventos"` → solo la pestaña Documentos (`Soon`).

Run: `grep -rln "withIdempotency" src/usecases` → `cancel-event.ts`, `expire-hold.ts`, `extend-hold.ts`, `hold-event.ts`, `register-payment.ts`, `reschedule-event.ts`, `reverse-payment.ts`.

Run: `grep -rn "from '@/modules/payments" src/modules/scheduling src/modules/events` → sin coincidencias (dirección de dependencias, §6.3).

Run: `grep -rn -i "turno" "src/app/(app)/eventos"` → sin coincidencias.

- [ ] **Step 3: Revisión renderizada (CA-25)**

Con `pnpm dev`: propietario, un administrador y una vendedora asignados al salón A (Configuración → Equipo); salón B sin ellos. Datos en A: un evento cotizado con contratado de $15,000.00; uno apartado con un abono bajo el anticipo; uno confirmado por abono; uno confirmado sin anticipo; uno apartado vencido con abono; uno cancelado con cargo de $2,000.00 y $500.00 cobrados; uno con 12 abonos (lista larga) y cliente de nombre largo. Recorre en **390×844** y **≥ 1280**; anota carga, error, vacío y contenido extenso.

| Rol | Pantalla | Qué comprobar |
|---|---|---|
| Vendedora | Detalle → cabecera | Contratado/Cobrado/Pendiente/Saldo a favor reales; "Liquidar antes del …"; "Apartado vencido con abono: decide un administrador" en el vencido |
| Vendedora | Detalle → Pagos | "Todavía no hay abonos." en el cotizado; formulario sin "Fecha efectiva" ("Fecha efectiva: hoy."); saldo resultante al escribir; "Con este abono el evento queda confirmado."; en el vencido y en el cancelado, el mensaje en lugar del formulario; sin "Anular abono" |
| Vendedora | Datos (cotizado) | "Registrar abono ahora" y "Apartar y abonar"; en un `EXPIRED`, "Re-apartar" sin la casilla |
| Administrador | Detalle → Pagos | "Fecha efectiva" con máximo hoy; abono con fecha pasada muestra "Registrado el …"; "Anular abono de $…" con confirmación, motivo y efecto; error del servidor conserva lo escrito |
| Administrador | Datos (apartado vencido) | "Extender apartado" con "Registrar abono ahora" → "Extender y abonar" |
| Administrador | Cancelado con cargo | Pagos permite abonar hasta el pendiente; un importe mayor muestra "El abono no puede pasar del cargo pendiente ($1,500.00)" |
| Propietario | Detalle confirmado sin anticipo | "Confirmado sin anticipo completo: faltan $… para el anticipo mínimo." |
| Propietario | `/inicio`, `/configuracion/*` a 390 px | Sin desplazamiento horizontal (Task 0) |
| Todos | Historial | "Abono registrado", "Confirmado por anticipo", "Abono anulado" con motivo |

- [ ] **Step 4: Informe al coordinador**

Devuelve (sin editar `docs/status.md`): `git log --oneline <base>..HEAD`, salida resumida de los Steps 1–2, la tabla del Step 3 llena (rol × pantalla × tamaño × carga/error/vacío/extenso, con capturas si hubo fallos) y estas notas:

1. **Decisiones [spec] del alcance de V3 que el coordinador debe llevar al spec con aprobación del usuario:** asientos aunque comisiones esté apagado (1); D-14 con `cobrado > 0` (2); cobro del cargo en `CANCELLED` por P/A (3); anticipo `min(regla, contratado)` y sin confirmación con contratado 0 (5); fecha efectiva (6); `settlementDaysBefore` como aviso (7); combinaciones con abono solo en el Detalle (8); etapa Cotizado automática (11); scope `event.extend` en §5.5.
2. **Nuevos códigos de error:** `HOLD_EXPIRED_ADMIN_REQUIRED`, `HOLD_EXPIRED_USE_EXTEND`, `PAYMENT_NOT_ALLOWED_IN_STATE`, `AMOUNT_EXCEEDS_PENDING`, `PAID_AT_INVALID`, `PAYMENT_REVERSED`.
3. **Lo que espera a V3b:** devoluciones y su anulación, `REFUND_ADJ`, `PAYMENT_HAS_REFUNDS`, cambio de líneas en `HOLD`/`CONFIRMED` con motivo, `comisionSobreBase` en la cabecera, pestaña Pagos de la ficha del cliente. `collected()` y `paymentsService.collectedFor` deberán restar devoluciones `POSTED`.
4. **Copia:** en la barra inferior, Cobros dice "(pronto)" en lugar de "(próximamente)" por ancho (Task 0).
