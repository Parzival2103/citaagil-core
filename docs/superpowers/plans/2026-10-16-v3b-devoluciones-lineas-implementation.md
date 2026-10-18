# V3b Devoluciones, cambio de líneas con pagos y pagos del cliente — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cerrar V3 con devoluciones asignadas a un pago y su anulación (con `REFUND_ADJ`), la regla `PAYMENT_HAS_REFUNDS`, el cambio de líneas y datos en `HOLD`/`CONFIRMED` según la matriz §4.3, el indicador `comisionSobreBase` y la pestaña Pagos de la ficha del cliente.

**Architecture:** Sobre V3a. `payments` gana `Refund`/`RefundVoid` (servicio, consultas y dominio: el cobrado resta devoluciones `POSTED`); `commissions` gana `refundAdjFor` e `inverseOf` y una consulta de base consumida para P/A. Los casos de uso nuevos (`registerRefund`, `voidRefund`) siguen el orden `authorize` → `withTx` → `lockEventInScope` → `withIdempotency` → reglas → efectos → auditoría. El cambio de líneas sigue en `quoteEventLine`/`removeEventLine`, ahora gobernado por `lineChangePolicy` (dominio puro) y con motivo cuando hay dinero o el evento está confirmado. Los datos no monetarios usan `nonMonetaryFields` (dominio puro de `events`): la fecha nunca se edita con ocupación viva.

**Tech Stack:** El mismo de V3a. Sin paquetes nuevos.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (§3.4 movimientos y saldo, §3.6, §4.3, §5.2 I-03/I-07/I-07c/I-10, §5.4 `registerRefund`/`voidRefund`/`reversePayment`, §5.5, §5.6 `REFUND_ADJ`, CA-12, CA-16 b/e, CA-17). **Alcance aprobado:** `docs/superpowers/plans/2026-10-16-v3-pagos-saldo-scope.md` (parte V3b; decisiones 4 y 9). **Plan predecesor:** `docs/superpowers/plans/2026-10-16-v3a-pagos-implementation.md` (debe estar ejecutado y fusionado).

## Pendientes de V3a (empezar por aquí)

Revisión del coordinador del 2026-10-17 sobre `v3a-pagos` (`f68380e`, 15 commits sobre `54abbc3`), ejecutado con Cursor. Las Tasks 0–11 están implementadas y la puerta automática pasa en el worktree: `check:versions` OK; `typecheck` y `lint` exit 0 (warning preexistente de `prettier.config.mjs`); `pnpm test` 153/153; `pnpm test:db` 200/200; `build` exit 0; `pnpm test:e2e` 11/11; `migrate diff` → `No difference detected.`; las comprobaciones de alcance del Step 2 de la Task 12 coinciden.

**Antes de la Task 0 (coordinador, no el ejecutor):**

- [x] Fusionar `v3a-pagos` en `main`: merge `68e85b6` (2026-10-17). `origin/v3a-pagos` no se publicó.
- [ ] Task 12 Step 3 de V3a, la revisión renderizada con P, A y V a 390×844 y ≥ 1280: no hay evidencia en el árbol. Se hace aquí o se suma a la Task 13 de este plan. Step 4, el informe del ejecutor: no se encontró.
- [ ] Llevar al spec, con aprobación del usuario, las decisiones [spec] del alcance de V3: 1, 2, 3, 5, 6, 7, 8 y 11, más el scope `event.extend` en §5.5. Ver la nota 1 del Step 4 de la Task 12 de V3a.
- [ ] Registrar el cierre de V3a en `docs/status.md` y marcar las casillas del plan de V3a.

### Task 0: Correcciones de la revisión de V3a

**Req/CA:** CA-1 (también por repetición de clave), §3.4 / decisión 6 de V3 (fecha efectiva), AGENTS.md "`authorize(ctx, action, venueId?)` en cada vía". Una sola tarea con un commit `fix(…)` por punto. Sin migración: el punto 5 va en la migración de la Task 1.

- [x] **1. La fecha efectiva prellenada atrasa el abono sin avisar.** En `src/app/(app)/eventos/[id]/payment-fields.tsx`, el campo "Fecha efectiva" de P/A trae `defaultValue={today}`, y `today` se calcula al renderizar la página. Si el formulario queda abierto después de medianoche (zona del evento), se envía la fecha de ayer y `resolveEffectiveDate` guarda las 12:00 de ayer en lugar de la hora real. Corrección: quitar `defaultValue`, dejar `max={today}` y poner el texto "Déjala vacía si el abono es de hoy." (`readPaymentFields` ya omite `paidOn` vacío, así que el servidor usa su propio hoy). Prueba: en `tests/e2e/v3a-pagos.spec.ts`, como propietario, `Fecha efectiva` empieza vacía y el abono registrado no muestra "Registrado el …".
- [x] **2. El abono combinado no autoriza `payment.register`.** `holdEvent` y `extendHold` llaman a `postPaymentInTx` y solo autorizan `event.hold` o `event.manage`. Corrección: `authorize(ctx, 'payment.register')` al inicio de `postPaymentInTx` (`src/usecases/post-payment.ts`), después del chequeo de `ctx.actor.kind`. Ningún rol de hoy separa los dos permisos. Prueba: `pnpm test:db -- hold-and-pay register-payment` en verde.
- [x] **3. Falta probar CA-1 al repetir una clave.** Es el criterio de cierre "CA-1 (… también por repetición de clave)" y no tiene prueba. En `tests/db/register-payment.test.ts`, `tests/db/reverse-payment.test.ts` y `tests/db/hold-and-pay.test.ts` (Extender y abonar): el propietario ejecuta con la clave `K`; un usuario de otro salón repite `K` con el mismo payload → `FORBIDDEN`. Ni pago ni anulación nuevos, y la respuesta guardada no se filtra. El código ya cumple (`lockEventInScope` va antes de `withIdempotency`). La prueba protege ese orden.
- [x] **4. Revalidar el evento real al anular.** `reversePaymentAction` (`src/app/(app)/eventos/[id]/actions.ts`) revalida el `eventId` que manda el cliente. Debe revalidar `result.eventId`, que el caso de uso toma del pago.
- [x] **5. Falta la FK de `payment_reversals.by_id`.** Esa columna no tiene FK a `user`, a diferencia de `payments.registered_by_id`. Va en la migración de la Task 1 de este plan (`ALTER TABLE "payment_reversals" ADD CONSTRAINT "payment_reversals_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE`), con su relación en `prisma/schema.prisma`, y con el mismo criterio para `refunds.by_id` y `refund_voids.by_id`. No se edita la migración de V3a.
- [x] **6. Una sola regla para los nombres `pay…`.** `payment-fields.tsx` (cliente) y `src/app/(app)/payment-form.ts` (servidor) tienen cada uno su función de prefijo (`payAmount`, …). Si una cambia, el formulario combinado llega vacío sin error de compilación. Exportar `paymentFieldName(prefix, field)` desde `payment-form.ts` (solo importa tipos, así que el cliente lo puede importar) y usarla en ambos. `fieldClass` también está duplicado en `payment-fields.tsx`: moverlo con `primaryButton` a `src/app/(app)/eventos/[id]/form-styles.ts` y reexportarlo desde `scheduling-actions.tsx`, para no romper las interfaces que consume este plan.
- [x] **7. `exigible` llega del servidor.** `RegisterPaymentForm` (`payments-tab.tsx`) lo reconstruye como `collected + pending − credit`. Añadir `exigible` a `MoneyView` (desde `balance.exigible` en `page.tsx`) antes de que la Task 9 cambie `collected` con las devoluciones.

Cierre: prueba de cada punto en verde + `pnpm typecheck` + `pnpm lint` + `pnpm build`.

Descartado en la revisión: `reversePayment` responde `NOT_FOUND` o `FORBIDDEN` según exista el pago. Es la misma convención de `paymentsQueries.forEvent` y de las pruebas de CA-1, así que no se cambia. Anotado sin tarea: `paymentsQueries.forEvent` vuelve a leer el evento y `Settings`, que `page.tsx` ya cargó.

## Global Constraints

- **Predecesor:** `main` con V3a fusionado. Antes de la Task 1 comprueba que existen `src/usecases/register-payment.ts`, `src/usecases/reverse-payment.ts`, `src/usecases/post-payment.ts`, `src/modules/payments/{schemas,service,queries}.ts`, `src/modules/payments/domain/{balance,movements}.ts`, `src/modules/commissions/{service.ts,domain/entries.ts}`, `src/app/(app)/eventos/[id]/payments-tab.tsx` y una migración `*_v3a_payments`. Si falta algo, **detente** y avisa al coordinador.
- Interfaces de V3a que este plan consume tal cual: `collected`, `balanceOf`, `contracted`, `minDeposit`, `depositRuleFor`, `indicators`, `isExpirable` (`balance.ts`); `paymentAvailability`, `assertCanRegisterPayment`, `resolveEffectiveDate` (`movements.ts`); `accrualFor`, `reversalOf`, `consumedBase`, `isOverBase`, `EntryDraft` (`entries.ts`); `paymentsService.{insert,collectedFor,reverse}`; `commissionsService.{consumedBase,insert,findAccrual}`; `paymentsQueries.{forEvent,collectedByEvents}`; `toPaymentDraft`, `paymentInputSchema`; `useSubmit`, `FormError`, `fieldClass`, `primaryButton` (exportados de `scheduling-actions.tsx`); `PaymentsTab`, `MoneyView`, `PaymentView`, `AvailabilityView`; `PaymentFields`; `latestMigrationName`; helpers e2e `createDraftAndOpen`, `addFreeLine`.
- Dinero en `bigint` centavos; cadenas en props de cliente; `applyBps` half-up. Tiempo solo en `src/lib/time`, zona del evento.
- Permisos: `refund.manage` (A+) para devolver y anular devoluciones; `event.manage` para cambiar líneas con motivo; `commission.manage` para ver `comisionSobreBase`. Nada nuevo en `src/lib/authz.ts`.
- Idempotencia: scopes `refund.register`, `refund.void`, `event.line.add` y `event.line.remove` (§5.5), después del candado.
- Módulos: `payments` no importa `commissions` (dirección `commissions → payments → events → scheduling`); los casos de uso coordinan.
- **Una migración** (Task 1). No editar migraciones aplicadas.
- UI: español, tokens semánticos, `min-h-11`, etiquetas además de color, nunca éxito antes de la respuesta del servidor, confirmación con resumen en acciones irreversibles (anular devolución). Ningún texto nuevo dice "turno".
- Carreras con dos conexiones PostgreSQL reales y `waitForLockWait`. Auditorías escritas en la misma transacción se comparan **sin orden** (los `id` UUIDv7 no garantizan el orden dentro del mismo milisegundo).
- Cierre de cada tarea: prueba del riesgo en verde + `pnpm typecheck` + `pnpm lint`; `pnpm build` si toca `src/app`. `export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"`; `pnpm db:up` si hace falta; no correr `test:db` y `test:e2e` a la vez.
- Commits por tarea, terminando con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. El ejecutor **no** edita `AGENTS.md`, `docs/status.md`, `docs/decisions.md`, `docs/agent/*`, el spec ni el plan maestro.

---

## File Structure

| Ruta | Responsabilidad |
|---|---|
| `prisma/schema.prisma` + `prisma/migrations/<ts>_v3b_refunds/` | `Refund`, `RefundVoid`, `RefundStatus`, CHECK y triggers I-03 |
| `src/modules/payments/domain/balance.ts` | `collected(payments, refunds)`, `refundAvailable` |
| `src/modules/payments/domain/movements.ts` | `assertCanRefund`, `lineChangePolicy` |
| `src/modules/events/domain/non-monetary.ts` | `nonMonetaryFields(role, status)` (nuevo, puro) |
| `src/modules/commissions/domain/entries.ts` | `refundAdjFor`, `inverseOf` |
| `src/modules/payments/schemas.ts` | `registerRefundSchema`, `voidRefundSchema` |
| `src/modules/payments/service.ts` | Escribe `refunds`/`refund_voids`; `collectedFor` resta devoluciones |
| `src/modules/payments/queries.ts` | `forEvent` con devoluciones, `collectedByEvents` resta devoluciones, `listForCustomer` |
| `src/modules/commissions/service.ts`, `src/modules/commissions/queries.ts` | `refundAdjBase`, `findBySource`; `forEvent` (base consumida, sobre base) |
| `src/usecases/register-refund.ts`, `void-refund.ts` | Casos de uso nuevos |
| `src/usecases/reverse-payment.ts` | `PAYMENT_HAS_REFUNDS` |
| `src/usecases/quote-event-line.ts`, `src/modules/events/service.ts` | Líneas y datos según §4.3; agregar y quitar líneas idempotentes; precio de catálogo leído bajo candado (`FOR SHARE`) |
| `src/app/(app)/eventos/[id]/{payments-tab.tsx,actions.ts,page.tsx,event-detail-view.tsx}` | Devolver, anular devolución, sobre base, Precio y Datos por estado |
| `src/app/(app)/clientes/[id]/page.tsx` | Pestaña Pagos del cliente |

Orden obligatorio: Tasks 1 → 13 en secuencia.

---

### Task 1: Esquema de devoluciones (I-03)

**Req/CA:** §5.1 (`Refund`, `RefundVoid`), I-03, I-10; alcance V3 "Modelo de datos — migración de V3b".

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/<timestamp>_v3b_refunds/migration.sql` (generada + SQL manual)
- Test: `tests/db/refunds-schema.test.ts`

**Interfaces:**
- Produces: `Refund` (`paymentId`, `eventId`, `amount`, `method: PaymentMethod`, `refundedAt`, `recordedAt`, `reason`, `byId`, `status: RefundStatus`, relaciones `payment`, `event`, `void`), `RefundVoid` (`refundId` único, `reason`, `byId`, `at`), enum `RefundStatus { POSTED VOIDED }`. `Payment.refunds`, `Event.refunds`.

- [x] **Step 1: Escribir la prueba que falla**

Crea `tests/db/refunds-schema.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { withPgClient } from '../helpers/db'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

async function seedRefund() {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
  const payment = await prisma.payment.create({
    data: { eventId: event.id, amount: 200_000n, method: 'CASH', paidAt: new Date(), registeredById: 'u-owner' },
  })
  const refund = await prisma.refund.create({
    data: {
      paymentId: payment.id,
      eventId: event.id,
      amount: 50_000n,
      method: 'TRANSFER',
      refundedAt: new Date(),
      reason: 'Cambio de paquete',
      byId: 'u-owner',
    },
  })
  return { event, payment, refund }
}

describe('esquema de devoluciones (I-03)', () => {
  beforeEach(resetScheduling)

  it('una devolución no admite importe cero', async () => {
    const { event, payment } = await seedRefund()
    await expect(
      prisma.refund.create({
        data: { paymentId: payment.id, eventId: event.id, amount: 0n, method: 'CASH', refundedAt: new Date(), reason: 'x', byId: 'u-owner' },
      }),
    ).rejects.toThrow()
  })

  it('importe y fecha no se editan; solo POSTED → VOIDED; no se borra; la anulación es inmutable', async () => {
    const { refund } = await seedRefund()
    await withPgClient(async (c) => {
      await expect(c.query('UPDATE refunds SET amount = 1 WHERE id = $1', [refund.id])).rejects.toThrow(/I-03/)
      await expect(
        c.query(`UPDATE refunds SET refunded_at = refunded_at - interval '1 day' WHERE id = $1`, [refund.id]),
      ).rejects.toThrow(/I-03/)
      await c.query(`UPDATE refunds SET status = 'VOIDED' WHERE id = $1`, [refund.id])
      await expect(c.query(`UPDATE refunds SET status = 'POSTED' WHERE id = $1`, [refund.id])).rejects.toThrow(/I-03/)
      await expect(c.query('DELETE FROM refunds WHERE id = $1', [refund.id])).rejects.toThrow(/I-03/)
    })
    const v = await prisma.refundVoid.create({ data: { refundId: refund.id, reason: 'Error', byId: 'u-owner' } })
    await expect(prisma.refundVoid.create({ data: { refundId: refund.id, reason: 'Otra', byId: 'u-owner' } })).rejects.toThrow()
    await withPgClient(async (c) => {
      await expect(c.query('DELETE FROM refund_voids WHERE id = $1', [v.id])).rejects.toThrow(/I-03/)
    })
  })
})
```

- [x] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/refunds-schema.test.ts`
Expected: FAIL — `prisma.refund` no existe.

- [x] **Step 3: Esquema Prisma**

En `prisma/schema.prisma`: en `model Payment` añade `refunds Refund[]`; en `model Event` añade `refunds Refund[]`; después de `PaymentReversal` añade:

```prisma
// ---------- Devoluciones (V3b; asignadas a un pago; I-03) ----------
enum RefundStatus {
  POSTED
  VOIDED
}

model Refund {
  id         String        @id @default(uuid(7))
  paymentId  String        @map("payment_id")
  eventId    String        @map("event_id")
  amount     BigInt
  method     PaymentMethod
  refundedAt DateTime      @map("refunded_at")
  recordedAt DateTime      @default(now()) @map("recorded_at")
  reason     String
  byId       String        @map("by_id")
  status     RefundStatus  @default(POSTED)
  payment    Payment       @relation(fields: [paymentId], references: [id])
  event      Event         @relation(fields: [eventId], references: [id])
  void       RefundVoid?

  @@index([paymentId])
  @@index([eventId])
  @@map("refunds")
}

model RefundVoid {
  id       String   @id @default(uuid(7))
  refundId String   @unique @map("refund_id")
  reason   String
  byId     String   @map("by_id")
  at       DateTime @default(now())
  refund   Refund   @relation(fields: [refundId], references: [id])

  @@map("refund_voids")
}
```

- [x] **Step 4: Migración**

Run: `pnpm prisma migrate dev --create-only --name v3b_refunds`

Al final del `migration.sql` generado añade (la función `forbid_fact_change()` ya existe desde V3a):

```sql
-- I-03 / I-10: devoluciones inmutables (SQL manual).
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_amount_positive" CHECK ("amount" > 0);

CREATE FUNCTION refunds_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.payment_id, NEW.event_id, NEW.amount, NEW.method, NEW.refunded_at, NEW.recorded_at, NEW.reason, NEW.by_id)
     IS DISTINCT FROM
     ROW(OLD.payment_id, OLD.event_id, OLD.amount, OLD.method, OLD.refunded_at, OLD.recorded_at, OLD.reason, OLD.by_id) THEN
    RAISE EXCEPTION 'I-03: una devolución no se edita; se anula' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status = 'POSTED' AND NEW.status = 'VOIDED') THEN
    RAISE EXCEPTION 'I-03: una devolución solo pasa de POSTED a VOIDED' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER refunds_guard BEFORE UPDATE ON "refunds"
  FOR EACH ROW EXECUTE FUNCTION refunds_guard();
CREATE TRIGGER refunds_no_delete BEFORE DELETE ON "refunds"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();
CREATE TRIGGER refund_voids_frozen BEFORE UPDATE OR DELETE ON "refund_voids"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();
```

Run: `pnpm prisma migrate dev`

- [x] **Step 5: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project db tests/db/refunds-schema.test.ts tests/db/payments-schema.test.ts tests/db/health.test.ts tests/db/cli.test.ts`
Expected: PASS (health y CLI usan `latestMigrationName()` desde V3a).

Run: `pnpm prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma` → `No difference detected.`

- [x] **Step 6: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add prisma tests/db/refunds-schema.test.ts
git commit -m "feat(db): devoluciones asignadas a un pago e inmutables (I-03)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Aritmética de devoluciones y asientos (dominio puro)

**Req/CA:** §3.4 (`cobrado = Σ pagos POSTED − Σ devoluciones POSTED`; devolución ≤ disponible del pago), §5.6 (`REFUND_ADJ`: libera primero la base comisionada; `RefundVoid` crea el inverso exacto), CA-12 (tramo de devoluciones), CA-17.

**Files:**
- Modify: `src/modules/payments/domain/balance.ts`, `src/modules/commissions/domain/entries.ts`
- Test: `tests/unit/balance.test.ts`, `tests/unit/commission-entries.test.ts`

**Interfaces:**
- Produces:
  - `collected(payments, refunds?: readonly { amount: Cents; status: 'POSTED' | 'VOIDED' }[]): Cents` (el segundo parámetro, por defecto `[]`)
  - `refundAvailable(payment: { amount: Cents; status: 'POSTED' | 'REVERSED' }, refunds: readonly { amount: Cents; status: 'POSTED' | 'VOIDED' }[]): Cents` (0 si el pago está anulado)
  - `refundAdjFor(p: { refundAmount: Cents; accrual: { beneficiaryUserId: string; rateBps: number; baseAmount: Cents }; priorRefundAdjBase: Cents }): EntryDraft | null` (`null` si no queda base que liberar)
  - `inverseOf(entry: EntryDraft): EntryDraft` (mismo `kind`, signos invertidos)

- [x] **Step 1: Escribir las pruebas que fallan**

En `tests/unit/balance.test.ts`, añade `refundAvailable` al import y, dentro del `describe('saldo (§3.4)'…)`, añade:

```ts
  it('el cobrado resta devoluciones POSTED; el disponible de un pago es su importe menos sus devoluciones', () => {
    const payments = [{ amount: 200_000n, status: 'POSTED' as const }]
    const refunds = [
      { amount: 50_000n, status: 'POSTED' as const },
      { amount: 30_000n, status: 'VOIDED' as const },
    ]
    expect(collected(payments, refunds)).toBe(150_000n)
    expect(refundAvailable(payments[0]!, refunds)).toBe(150_000n)
    expect(refundAvailable({ amount: 200_000n, status: 'REVERSED' }, [])).toBe(0n)
  })
```

En `tests/unit/commission-entries.test.ts`, añade `refundAdjFor` e `inverseOf` al import y añade:

```ts
describe('devoluciones (§5.6 REFUND_ADJ)', () => {
  const accrual = { beneficiaryUserId: 's2', rateBps: 800, baseAmount: 500_000n }

  it('CA-12: tres devoluciones del pago 2 liberan primero su base y después el exceso sin base', () => {
    const a = refundAdjFor({ refundAmount: 200_000n, accrual, priorRefundAdjBase: 0n })
    expect(a).toEqual({ kind: 'REFUND_ADJ', beneficiaryUserId: 's2', rateBps: 800, baseAmount: -200_000n, amount: -16_000n })
    const b = refundAdjFor({ refundAmount: 200_000n, accrual, priorRefundAdjBase: -200_000n })
    expect(b).toMatchObject({ baseAmount: -200_000n, amount: -16_000n })
    const c = refundAdjFor({ refundAmount: 300_000n, accrual, priorRefundAdjBase: -400_000n })
    expect(c).toMatchObject({ baseAmount: -100_000n, amount: -8_000n })
    expect(refundAdjFor({ refundAmount: 50_000n, accrual, priorRefundAdjBase: -500_000n })).toBeNull()
  })

  it('anular una devolución crea el inverso exacto de su ajuste', () => {
    const adj = refundAdjFor({ refundAmount: 200_000n, accrual, priorRefundAdjBase: 0n })!
    expect(inverseOf(adj)).toEqual({ kind: 'REFUND_ADJ', beneficiaryUserId: 's2', rateBps: 800, baseAmount: 200_000n, amount: 16_000n })
  })
})
```

- [x] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project unit tests/unit/balance.test.ts tests/unit/commission-entries.test.ts`
Expected: FAIL — `refundAvailable`, `refundAdjFor` e `inverseOf` no existen y `collected` ignora devoluciones.

- [x] **Step 3: Implementar**

En `src/modules/payments/domain/balance.ts`, reemplaza `collected` por:

```ts
/** §3.4: Σ pagos POSTED − Σ devoluciones POSTED. Nunca negativo: cada devolución ≤ disponible de su pago. */
export function collected(
  payments: readonly { amount: Cents; status: 'POSTED' | 'REVERSED' }[],
  refunds: readonly { amount: Cents; status: 'POSTED' | 'VOIDED' }[] = [],
): Cents {
  const paid = payments.filter((p) => p.status === 'POSTED').reduce((sum, p) => sum + p.amount, 0n)
  const returned = refunds.filter((r) => r.status === 'POSTED').reduce((sum, r) => sum + r.amount, 0n)
  return paid - returned
}

/** §3.4: lo que aún se puede devolver de un pago. Un pago anulado no tiene disponible. */
export function refundAvailable(
  payment: { amount: Cents; status: 'POSTED' | 'REVERSED' },
  refunds: readonly { amount: Cents; status: 'POSTED' | 'VOIDED' }[],
): Cents {
  if (payment.status !== 'POSTED') return 0n
  const returned = refunds.filter((r) => r.status === 'POSTED').reduce((sum, r) => sum + r.amount, 0n)
  return payment.amount - returned
}
```

En `src/modules/commissions/domain/entries.ts`, añade al final:

```ts
/**
 * §5.6: `baseLiberada = min(devolución, ACCRUAL.baseAmount + Σ base de REFUND_ADJ previos del pago)`
 * (los previos son negativos; las anulaciones de devolución los compensan). Las devoluciones liberan
 * primero la base comisionada; devolver un exceso sin base no genera ajuste (`null`).
 */
export function refundAdjFor(p: {
  refundAmount: Cents
  accrual: { beneficiaryUserId: string; rateBps: number; baseAmount: Cents }
  priorRefundAdjBase: Cents
}): EntryDraft | null {
  const remaining = p.accrual.baseAmount + p.priorRefundAdjBase
  const released =
    remaining <= 0n ? 0n : p.refundAmount < remaining ? p.refundAmount : remaining
  if (released === 0n) return null
  return {
    kind: 'REFUND_ADJ',
    beneficiaryUserId: p.accrual.beneficiaryUserId,
    rateBps: p.accrual.rateBps,
    baseAmount: -released,
    amount: -applyBps(released, p.accrual.rateBps),
  }
}

/** `RefundVoid` (§5.6): el inverso exacto del ajuste, con el mismo tipo, beneficiario y tasa. */
export function inverseOf(entry: EntryDraft): EntryDraft {
  return { ...entry, amount: -entry.amount, baseAmount: -entry.baseAmount }
}
```

- [x] **Step 4: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project unit tests/unit/balance.test.ts tests/unit/commission-entries.test.ts`
Expected: PASS.

- [x] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/payments/domain/balance.ts src/modules/commissions/domain/entries.ts tests/unit/balance.test.ts tests/unit/commission-entries.test.ts
git commit -m "feat(payments): cobrado con devoluciones y REFUND_ADJ en el orden de §5.6

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Políticas de devolución, precio y datos (dominio puro)

**Req/CA:** §3.4 "Registrar devolución: HOLD, CONFIRMED, COMPLETED, CANCELLED, EXPIRED"; §4.3 (líneas: `HOLD` V de catálogo y descuento con tope, P/A todo; `CONFIRMED` o cualquier estado con pagos: solo P/A con motivo; `COMPLETED`/`CANCELLED`: nadie. Datos no monetarios: `DRAFT`/`QUOTED`/`HOLD` todos; `CONFIRMED` P/A, V solo comentarios y asistentes); I-02b (fecha y horario solo con Reprogramar cuando hay ocupación); alcance V3 decisión 4.

> El alcance decía "V solo asistentes, tipo y notas" en `CONFIRMED`; el spec §4.3 dice "solo comentarios y asistentes". Gana el spec (regla de `docs/decisions.md`): V no cambia el tipo en `CONFIRMED`.

**Files:**
- Modify: `src/modules/payments/domain/movements.ts`
- Create: `src/modules/events/domain/non-monetary.ts`
- Test: `tests/unit/movements.test.ts`, `tests/unit/non-monetary.test.ts`

**Interfaces:**
- Produces:
  - `assertCanRefund(status: EventStatus): void` — `REFUND_NOT_ALLOWED_IN_STATE` (409)
  - `type LineChangePolicy = { allowed: true; reasonRequired: boolean } | { allowed: false; code: 'FORBIDDEN' | 'VALIDATION'; message: string }`
  - `lineChangePolicy(p: { role: Role; status: EventStatus; collected: Cents }): LineChangePolicy`
  - `type NonMonetaryFields = { editable: boolean; date: boolean; type: boolean }`, `nonMonetaryFields(role: Role, status: EventStatus): NonMonetaryFields`

- [ ] **Step 1: Escribir las pruebas que fallan**

En `tests/unit/movements.test.ts`, añade `assertCanRefund` y `lineChangePolicy` al import y añade:

```ts
describe('devolver según estado (§3.4)', () => {
  it('se devuelve donde puede haber dinero; no en borrador ni cotizado', () => {
    for (const status of ['HOLD', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'EXPIRED'] as const) {
      expect(thrown(() => assertCanRefund(status))).toBeNull()
    }
    for (const status of ['DRAFT', 'QUOTED'] as const) {
      expect(thrown(() => assertCanRefund(status))).toMatchObject({ code: 'REFUND_NOT_ALLOWED_IN_STATE' })
    }
  })
})

describe('cambiar líneas según §4.3 (decisión 4)', () => {
  it('borrador, cotizado y apartado sin pagos: todos, sin motivo', () => {
    for (const status of ['DRAFT', 'QUOTED', 'HOLD'] as const) {
      expect(lineChangePolicy({ role: 'SELLER', status, collected: 0n })).toEqual({ allowed: true, reasonRequired: false })
    }
  })

  it('con pagos o confirmado: solo P/A y con motivo', () => {
    expect(lineChangePolicy({ role: 'ADMIN', status: 'HOLD', collected: 1n })).toEqual({ allowed: true, reasonRequired: true })
    expect(lineChangePolicy({ role: 'OWNER', status: 'CONFIRMED', collected: 0n })).toEqual({ allowed: true, reasonRequired: true })
    expect(lineChangePolicy({ role: 'SELLER', status: 'CONFIRMED', collected: 0n })).toMatchObject({ allowed: false, code: 'FORBIDDEN' })
    expect(lineChangePolicy({ role: 'SELLER', status: 'HOLD', collected: 1n })).toMatchObject({ allowed: false, code: 'FORBIDDEN' })
  })

  it('realizado, cancelado y vencido: nadie', () => {
    for (const status of ['COMPLETED', 'CANCELLED', 'EXPIRED'] as const) {
      expect(lineChangePolicy({ role: 'OWNER', status, collected: 0n })).toMatchObject({ allowed: false, code: 'VALIDATION' })
    }
  })
})
```

Crea `tests/unit/non-monetary.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { nonMonetaryFields } from '@/modules/events/domain/non-monetary'

describe('datos no monetarios (§4.3, I-02b)', () => {
  it('borrador y cotizado: todo, fecha incluida', () => {
    expect(nonMonetaryFields('SELLER', 'QUOTED')).toEqual({ editable: true, date: true, type: true })
  })
  it('apartado: todos, sin fecha (se reprograma)', () => {
    expect(nonMonetaryFields('SELLER', 'HOLD')).toEqual({ editable: true, date: false, type: true })
  })
  it('confirmado: P/A sin fecha; V solo asistentes y notas', () => {
    expect(nonMonetaryFields('ADMIN', 'CONFIRMED')).toEqual({ editable: true, date: false, type: true })
    expect(nonMonetaryFields('SELLER', 'CONFIRMED')).toEqual({ editable: true, date: false, type: false })
  })
  it('realizado, cancelado y vencido: nada', () => {
    for (const status of ['COMPLETED', 'CANCELLED', 'EXPIRED'] as const) {
      expect(nonMonetaryFields('OWNER', status)).toEqual({ editable: false, date: false, type: false })
    }
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project unit tests/unit/movements.test.ts tests/unit/non-monetary.test.ts`
Expected: FAIL — funciones inexistentes.

- [ ] **Step 3: Implementar**

En `src/modules/payments/domain/movements.ts`, añade al final:

```ts
const REFUNDABLE: readonly EventStatus[] = ['HOLD', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'EXPIRED']

/** §3.4: se devuelve en los estados donde puede haber dinero recibido. */
export function assertCanRefund(status: EventStatus): void {
  if (!REFUNDABLE.includes(status)) {
    throw new AppError(
      'REFUND_NOT_ALLOWED_IN_STATE',
      'Este evento no tiene abonos que devolver en su estado actual',
      409,
    )
  }
}

export type LineChangePolicy =
  | { allowed: true; reasonRequired: boolean }
  | { allowed: false; code: 'FORBIDDEN' | 'VALIDATION'; message: string }

/**
 * §4.3 (decisión 4 de V3): borrador, cotizado y apartado sin dinero → todos (V con sus límites de
 * catálogo y descuento); confirmado o con cobrado > 0 → solo P/A con motivo; el resto, nadie.
 */
export function lineChangePolicy(p: {
  role: Role
  status: EventStatus
  collected: Cents
}): LineChangePolicy {
  if (p.status === 'DRAFT' || p.status === 'QUOTED') return { allowed: true, reasonRequired: false }
  if (p.status === 'HOLD' && p.collected === 0n) return { allowed: true, reasonRequired: false }
  if (p.status === 'HOLD' || p.status === 'CONFIRMED') {
    return p.role === 'SELLER'
      ? {
          allowed: false,
          code: 'FORBIDDEN',
          message: 'Con abonos o con el evento confirmado, solo un administrador cambia el precio.',
        }
      : { allowed: true, reasonRequired: true }
  }
  return {
    allowed: false,
    code: 'VALIDATION',
    message: 'El evento ya no admite cambios de precio en este estado',
  }
}
```

Crea `src/modules/events/domain/non-monetary.ts`:

```ts
import type { EventStatus } from '@/generated/prisma/enums'
import type { Role } from '@/lib/authz'

export type NonMonetaryFields = { editable: boolean; date: boolean; type: boolean }

/**
 * §4.3 + I-02b: con ocupación viva (HOLD/CONFIRMED) la fecha y el horario solo cambian con
 * Reprogramar. En CONFIRMED, V solo cambia asistentes y notas ("comentarios").
 */
export function nonMonetaryFields(role: Role, status: EventStatus): NonMonetaryFields {
  if (status === 'DRAFT' || status === 'QUOTED') return { editable: true, date: true, type: true }
  if (status === 'HOLD') return { editable: true, date: false, type: true }
  if (status === 'CONFIRMED') return { editable: true, date: false, type: role !== 'SELLER' }
  return { editable: false, date: false, type: false }
}
```

- [ ] **Step 4: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project unit tests/unit/movements.test.ts tests/unit/non-monetary.test.ts`
Expected: PASS.

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/payments/domain/movements.ts src/modules/events/domain/non-monetary.ts tests/unit/movements.test.ts tests/unit/non-monetary.test.ts
git commit -m "feat(events): políticas de devolución, precio y datos según §4.3

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: `registerRefund` con `REFUND_ADJ` (CA-17, CA-16 b)

**Req/CA:** §3.4 (devolución asignada a un pago, máximo = disponible), §5.4 `registerRefund`, §5.5 (`refund.register`), §5.6 `REFUND_ADJ`, I-03, I-07 (beneficiario y tasa del `ACCRUAL` origen), D-14 (una devolución no cambia el estado); CA-17, CA-16 (b), CA-1.

**Files:**
- Modify: `src/modules/payments/schemas.ts`, `src/modules/payments/service.ts`, `src/modules/payments/queries.ts` (`collectedByEvents`), `src/modules/commissions/service.ts`
- Create: `src/usecases/register-refund.ts`
- Test: `tests/db/register-refund.test.ts`

**Interfaces:**
- Produces:
  - `registerRefundSchema` (`idempotencyKey`, `amount`, `method`, `refundedOn?`, `reason`), `type RegisterRefundInput`
  - `paymentsService.refundedFor(tx, paymentId): Promise<Cents>`, `paymentsService.insertRefund(tx, { paymentId, eventId, amount, method, refundedAt, reason, byId }): Promise<{ id: string }>`, `paymentsService.refundAdjSources(tx, paymentId): Promise<string[]>` (ids de sus devoluciones y de sus anulaciones de devolución); `collectedFor` resta devoluciones `POSTED`.
  - `commissionsService.refundAdjBase(tx, sourceIds: string[]): Promise<Cents>`, `commissionsService.findBySource(tx, sourceType, sourceId, kind)`
  - `registerRefund(ctx, paymentId, raw): Promise<{ refundId: string; paymentId: string; eventId: string }>` — códigos `PAYMENT_REVERSED`, `REFUND_EXCEEDS_AVAILABLE` (409, campo `amount`), `REFUND_NOT_ALLOWED_IN_STATE`, `PAID_AT_INVALID` (campo `refundedOn`)

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/db/register-refund.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { runHoldsExpire } from '@/jobs/handlers/holds-expire'
import { registerPayment } from '@/usecases/register-payment'
import { registerRefund } from '@/usecases/register-refund'
import { reversePayment } from '@/usecases/reverse-payment'
import { testDatabaseUrl } from '../helpers/db'
import { adminOf, owner, resetScheduling, seedHeldEvent, seedVenue, sellerOf } from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const pay = (amount: string) => ({ idempotencyKey: randomUUID(), amount, method: 'CASH' as const })
const refund = (amount: string, reason = 'Cambio de paquete') => ({
  idempotencyKey: randomUUID(),
  amount,
  method: 'TRANSFER' as const,
  reason,
})
const collectedOf = async (eventId: string) => {
  const p = await prisma.payment.aggregate({ where: { eventId, status: 'POSTED' }, _sum: { amount: true } })
  const r = await prisma.refund.aggregate({ where: { eventId, status: 'POSTED' }, _sum: { amount: true } })
  return (p._sum.amount ?? 0n) - (r._sum.amount ?? 0n)
}

async function confirmedWithPayment(amount = '2000.00') {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 400_000n, amount: 400_000n },
  })
  const { paymentId } = await registerPayment(owner, event.id, pay(amount))
  return { venue, event, paymentId }
}

describe('registerRefund', () => {
  beforeEach(resetScheduling)

  it('CA-17: devolver 500.00 de un pago de 2 000.00 → cobrado 1 500.00, disponible 1 500.00, REFUND_ADJ', async () => {
    const { event, paymentId } = await confirmedWithPayment()
    const result = await registerRefund(owner, paymentId, refund('500.00'))
    expect(await collectedOf(event.id)).toBe(150_000n)
    const r = await prisma.refund.findUniqueOrThrow({ where: { id: result.refundId } })
    expect(r).toMatchObject({ amount: 50_000n, method: 'TRANSFER', status: 'POSTED', reason: 'Cambio de paquete' })
    const adj = await prisma.commissionEntry.findFirstOrThrow({ where: { kind: 'REFUND_ADJ' } })
    expect(adj).toMatchObject({ beneficiaryUserId: 'u-seller', rateBps: 1000, baseAmount: -50_000n, amount: -5_000n, sourceType: 'REFUND', sourceId: result.refundId })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('CONFIRMED')
  })

  it('CA-17: devolver más que el disponible → REFUND_EXCEEDS_AVAILABLE; un pago anulado no se devuelve', async () => {
    const { event, paymentId } = await confirmedWithPayment()
    await expect(registerRefund(owner, paymentId, refund('2500.00'))).rejects.toMatchObject({
      code: 'REFUND_EXCEEDS_AVAILABLE',
      field: 'amount',
    })
    const other = await registerPayment(owner, event.id, pay('100.00'))
    await reversePayment(owner, other.paymentId, { idempotencyKey: randomUUID(), reason: 'Duplicado' })
    await expect(registerRefund(owner, other.paymentId, refund('50.00'))).rejects.toMatchObject({ code: 'PAYMENT_REVERSED' })
  })

  it('misma clave repite sin duplicar; V no devuelve; A de otro salón tampoco (CA-1)', async () => {
    const { venue, paymentId } = await confirmedWithPayment()
    const input = refund('100.00')
    const first = await registerRefund(owner, paymentId, input)
    expect(await registerRefund(owner, paymentId, input)).toEqual(first)
    expect(await prisma.refund.count()).toBe(1)
    const other = await seedVenue({ name: 'Otro' })
    await expect(registerRefund(sellerOf(venue.id), paymentId, refund('100.00'))).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(registerRefund(adminOf(other.id), paymentId, refund('100.00'))).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('una devolución total de un apartado vencido lo vuelve expirable (cobrado = 0)', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await prisma.eventLine.create({
      data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
    })
    const { paymentId } = await registerPayment(owner, event.id, pay('1000.00'))
    await prisma.event.update({ where: { id: event.id }, data: { holdExpiresAt: new Date(Date.now() - 1_000) } })
    expect(await runHoldsExpire()).toEqual({ checked: 0, expired: 0 })
    await registerRefund(owner, paymentId, refund('1000.00'))
    expect(await runHoldsExpire()).toEqual({ checked: 1, expired: 1 })
  })

  it('CA-16 (b): dos devoluciones simultáneas de 15.00 sobre un pago de 20.00 → la segunda excede', async () => {
    const { paymentId } = await confirmedWithPayment('20.00')
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    const eventId = (await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).eventId
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [eventId])
      const a = registerRefund(owner, paymentId, refund('15.00')).then(() => 'ok' as const, (e: unknown) => e)
      await waitForLockWait(observer, 1)
      const b = registerRefund(owner, paymentId, refund('15.00')).then(() => 'ok' as const, (e: unknown) => e)
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      expect(await a).toBe('ok')
      expect(await b).toMatchObject({ code: 'REFUND_EXCEEDS_AVAILABLE' })
    } finally {
      await holder.end()
      await observer.end()
    }
    expect(await prisma.refund.count()).toBe(1)
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/register-refund.test.ts`
Expected: FAIL — `@/usecases/register-refund` no existe.

- [ ] **Step 3: Esquema, servicios y consulta interna**

En `src/modules/payments/schemas.ts`, añade:

```ts
export const registerRefundSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  amount: z.string().trim().min(1, 'Escribe el importe'),
  method: z.enum(['CASH', 'TRANSFER', 'OTHER'], { message: 'Elige un método' }),
  refundedOn: localDateSchema.optional(),
  reason: reasonSchema,
})
export type RegisterRefundInput = z.input<typeof registerRefundSchema>

export const voidRefundSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
})
export type VoidRefundInput = z.input<typeof voidRefundSchema>
```

En `src/modules/payments/service.ts`:

1. Reemplaza `collectedFor` por:

```ts
  /** §3.4: pagos POSTED − devoluciones POSTED del evento. Bajo el candado del evento. */
  async collectedFor(tx: Tx, eventId: string): Promise<Cents> {
    const [paid, returned] = await Promise.all([
      tx.payment.aggregate({ where: { eventId, status: 'POSTED' }, _sum: { amount: true } }),
      tx.refund.aggregate({ where: { eventId, status: 'POSTED' }, _sum: { amount: true } }),
    ])
    return (paid._sum.amount ?? 0n) - (returned._sum.amount ?? 0n)
  },
```

2. Añade:

```ts
  async refundedFor(tx: Tx, paymentId: string): Promise<Cents> {
    const r = await tx.refund.aggregate({ where: { paymentId, status: 'POSTED' }, _sum: { amount: true } })
    return r._sum.amount ?? 0n
  },

  insertRefund(
    tx: Tx,
    p: {
      paymentId: string
      eventId: string
      amount: Cents
      method: 'CASH' | 'TRANSFER' | 'OTHER'
      refundedAt: Date
      reason: string
      byId: string
    },
  ): Promise<{ id: string }> {
    return tx.refund.create({ data: p, select: { id: true } })
  },

  /** Orígenes de los REFUND_ADJ de un pago: sus devoluciones y las anulaciones de esas devoluciones. */
  async refundAdjSources(tx: Tx, paymentId: string): Promise<string[]> {
    const refunds = await tx.refund.findMany({
      where: { paymentId },
      select: { id: true, void: { select: { id: true } } },
    })
    return refunds.flatMap((r) => (r.void ? [r.id, r.void.id] : [r.id]))
  },
```

En `src/modules/payments/queries.ts`, reemplaza `collectedByEvents` por:

```ts
  /** Interna (worker `holds.expire` y expiración en línea): cobrado neto por evento (§3.4). */
  async collectedByEvents(eventIds: string[]): Promise<Map<string, Cents>> {
    if (eventIds.length === 0) return new Map()
    const [paid, returned] = await Promise.all([
      prisma.payment.groupBy({
        by: ['eventId'],
        where: { eventId: { in: eventIds }, status: 'POSTED' },
        _sum: { amount: true },
      }),
      prisma.refund.groupBy({
        by: ['eventId'],
        where: { eventId: { in: eventIds }, status: 'POSTED' },
        _sum: { amount: true },
      }),
    ])
    const out = new Map(paid.map((r) => [r.eventId, r._sum.amount ?? 0n]))
    for (const r of returned) out.set(r.eventId, (out.get(r.eventId) ?? 0n) - (r._sum.amount ?? 0n))
    return out
  },
```

En `src/modules/commissions/service.ts`, añade:

```ts
  async refundAdjBase(tx: Tx, sourceIds: string[]): Promise<Cents> {
    if (sourceIds.length === 0) return 0n
    const r = await tx.commissionEntry.aggregate({
      where: { kind: 'REFUND_ADJ', sourceId: { in: sourceIds } },
      _sum: { baseAmount: true },
    })
    return r._sum.baseAmount ?? 0n
  },

  findBySource(tx: Tx, sourceType: CommissionSourceType, sourceId: string, kind: CommissionEntryKind) {
    return tx.commissionEntry.findFirst({ where: { sourceType, sourceId, kind } })
  },
```

y cambia su import de enums a `import type { CommissionEntryKind, CommissionSourceType } from '@/generated/prisma/enums'`.

- [ ] **Step 4: Caso de uso**

Crea `src/usecases/register-refund.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { formatMoney, parseMoney } from '@/lib/money'
import { audit } from '@/modules/audit/service'
import { refundAdjFor } from '@/modules/commissions/domain/entries'
import { commissionsService } from '@/modules/commissions/service'
import { lockEventInScope } from '@/modules/events/lock'
import { assertCanRefund, resolveEffectiveDate } from '@/modules/payments/domain/movements'
import { registerRefundSchema, type RegisterRefundInput } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'
import { parseInput } from '@/modules/scheduling/schemas'

export type RegisterRefundResult = { refundId: string; paymentId: string; eventId: string }

/**
 * §3.4 / §5.4: devolución de dinero real asignada a un pago (≤ disponible). Libera base comisionada
 * con el beneficiario y la tasa del ACCRUAL origen (§5.6). No cambia el estado del evento (D-14).
 */
export async function registerRefund(
  ctx: Ctx,
  paymentId: string,
  raw: RegisterRefundInput,
): Promise<RegisterRefundResult> {
  authorize(ctx, 'refund.manage')
  const input = parseInput(registerRefundSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  const amount = parseMoney(input.amount)
  if (amount <= 0n) throw new ValidationError('El importe debe ser mayor que cero', 'amount')
  const head = await prisma.payment.findUnique({ where: { id: paymentId }, select: { eventId: true } })
  if (!head) throw new NotFoundError('Pago')
  const eventId = head.eventId
  return withTx(async (tx) => {
    await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'refund.register',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: {
          paymentId,
          amount,
          method: input.method,
          refundedOn: input.refundedOn ?? null,
          reason: input.reason,
        },
      },
      async (): Promise<RegisterRefundResult> => {
        const event = await tx.event.findUniqueOrThrow({
          where: { id: eventId },
          select: { status: true, timeZone: true },
        })
        assertCanRefund(event.status)
        const payment = await tx.payment.findUniqueOrThrow({
          where: { id: paymentId },
          select: { amount: true, status: true },
        })
        if (payment.status !== 'POSTED') {
          throw new ConflictError('PAYMENT_REVERSED', 'No se puede devolver un abono anulado')
        }
        const available = payment.amount - (await paymentsService.refundedFor(tx, paymentId))
        if (amount > available) {
          throw new AppError(
            'REFUND_EXCEEDS_AVAILABLE',
            `La devolución no puede pasar del disponible del abono (${formatMoney(available)})`,
            409,
            'amount',
          )
        }
        let refundedAt: Date
        try {
          refundedAt = resolveEffectiveDate({
            role: actor.role,
            date: input.refundedOn ?? null,
            timeZone: event.timeZone,
            now: new Date(),
          })
        } catch (e) {
          if (e instanceof AppError && e.code === 'PAID_AT_INVALID') {
            throw new AppError(e.code, e.message, e.status, 'refundedOn')
          }
          throw e
        }
        const accrual = await commissionsService.findAccrual(tx, paymentId)
        const priorSources = await paymentsService.refundAdjSources(tx, paymentId)
        const refund = await paymentsService.insertRefund(tx, {
          paymentId,
          eventId,
          amount,
          method: input.method,
          refundedAt,
          reason: input.reason,
          byId: actor.id,
        })
        if (accrual) {
          const adj = refundAdjFor({
            refundAmount: amount,
            accrual,
            priorRefundAdjBase: await commissionsService.refundAdjBase(tx, priorSources),
          })
          if (adj) {
            await commissionsService.insert(tx, { ...adj, eventId, sourceType: 'REFUND', sourceId: refund.id })
          }
        }
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'refund.register',
          entity: 'Event',
          entityId: eventId,
          after: { refundId: refund.id, paymentId, amount, method: input.method, refundedAt },
          reason: input.reason,
        })
        return { refundId: refund.id, paymentId, eventId }
      },
    )
    return data
  })
}
```

- [ ] **Step 5: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/register-refund.test.ts tests/db/register-payment.test.ts tests/db/hold-payments-expiry.test.ts tests/db/payments-queries.test.ts`
Expected: PASS.

- [ ] **Step 6: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/payments src/modules/commissions src/usecases/register-refund.ts tests/db/register-refund.test.ts
git commit -m "feat(payments): devolución asignada a un pago con REFUND_ADJ (CA-17, CA-16 b)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: `voidRefund` y `PAYMENT_HAS_REFUNDS` (CA-17, CA-16 e)

**Req/CA:** §3.4 (anular pago rechazado si tiene devoluciones POSTED; anular devolución P/A con motivo), §5.4 `voidRefund` y `reversePayment`, §5.6 (inverso exacto); CA-17 (secuencia completa), CA-16 (e).

**Files:**
- Modify: `src/modules/payments/service.ts`, `src/usecases/reverse-payment.ts`
- Create: `src/usecases/void-refund.ts`
- Test: `tests/db/void-refund.test.ts`

**Interfaces:**
- Produces: `paymentsService.voidRefund(tx, { refundId, reason, byId }): Promise<{ voidId: string }>` (`REFUND_VOIDED` si ya estaba anulada); `voidRefund(ctx, refundId, raw: VoidRefundInput): Promise<{ refundId: string; eventId: string }>`; `reversePayment` lanza `ConflictError('PAYMENT_HAS_REFUNDS', …)`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/db/void-refund.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { registerPayment } from '@/usecases/register-payment'
import { registerRefund } from '@/usecases/register-refund'
import { reversePayment } from '@/usecases/reverse-payment'
import { voidRefund } from '@/usecases/void-refund'
import { testDatabaseUrl } from '../helpers/db'
import { owner, resetScheduling, seedHeldEvent, seedVenue, sellerOf } from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const key = () => randomUUID()
const collectedOf = async (eventId: string) => {
  const p = await prisma.payment.aggregate({ where: { eventId, status: 'POSTED' }, _sum: { amount: true } })
  const r = await prisma.refund.aggregate({ where: { eventId, status: 'POSTED' }, _sum: { amount: true } })
  return (p._sum.amount ?? 0n) - (r._sum.amount ?? 0n)
}

async function paidEvent() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 400_000n, amount: 400_000n },
  })
  const { paymentId } = await registerPayment(owner, event.id, { idempotencyKey: key(), amount: '2000.00', method: 'CASH' })
  return { venue, event, paymentId }
}

describe('voidRefund y PAYMENT_HAS_REFUNDS', () => {
  beforeEach(resetScheduling)

  it('CA-17: con devolución vigente no se anula el pago; anular la devolución lo permite', async () => {
    const { event, paymentId } = await paidEvent()
    const { refundId } = await registerRefund(owner, paymentId, { idempotencyKey: key(), amount: '500.00', method: 'CASH', reason: 'Ajuste' })
    await expect(reversePayment(owner, paymentId, { idempotencyKey: key(), reason: 'Error' })).rejects.toMatchObject({
      code: 'PAYMENT_HAS_REFUNDS',
    })
    expect(await collectedOf(event.id)).toBe(150_000n)
    await voidRefund(owner, refundId, { idempotencyKey: key(), reason: 'La devolución no se hizo' })
    expect(await collectedOf(event.id)).toBe(200_000n)
    const adjs = await prisma.commissionEntry.findMany({ where: { kind: 'REFUND_ADJ' }, orderBy: { createdAt: 'asc' } })
    expect(adjs.map((e) => [e.sourceType, e.baseAmount, e.amount])).toEqual([
      ['REFUND', -50_000n, -5_000n],
      ['REFUND_VOID', 50_000n, 5_000n],
    ])
    await reversePayment(owner, paymentId, { idempotencyKey: key(), reason: 'Error de captura' })
    expect(await collectedOf(event.id)).toBe(0n)
  })

  it('anular dos veces → REFUND_VOIDED; misma clave repite; V no anula', async () => {
    const { venue, paymentId } = await paidEvent()
    const { refundId } = await registerRefund(owner, paymentId, { idempotencyKey: key(), amount: '100.00', method: 'CASH', reason: 'Ajuste' })
    const input = { idempotencyKey: key(), reason: 'No procedía' }
    const first = await voidRefund(owner, refundId, input)
    expect(await voidRefund(owner, refundId, input)).toEqual(first)
    await expect(voidRefund(owner, refundId, { idempotencyKey: key(), reason: 'Otra vez' })).rejects.toMatchObject({ code: 'REFUND_VOIDED' })
    await expect(voidRefund(sellerOf(venue.id), refundId, { idempotencyKey: key(), reason: 'x x x' })).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('después de anular una devolución, la siguiente libera la base restaurada (§5.6)', async () => {
    const { paymentId } = await paidEvent()
    const r1 = await registerRefund(owner, paymentId, { idempotencyKey: key(), amount: '2000.00', method: 'CASH', reason: 'Total' })
    await voidRefund(owner, r1.refundId, { idempotencyKey: key(), reason: 'No se hizo' })
    await registerRefund(owner, paymentId, { idempotencyKey: key(), amount: '1000.00', method: 'CASH', reason: 'Parcial' })
    const last = await prisma.commissionEntry.findFirstOrThrow({ where: { kind: 'REFUND_ADJ', sourceType: 'REFUND' }, orderBy: { createdAt: 'desc' } })
    expect(last).toMatchObject({ baseAmount: -100_000n, amount: -10_000n })
  })

  for (const winner of ['refund', 'reverse'] as const) {
    it(`CA-16 (e): anulación contra devolución del mismo pago — gana ${winner}`, async () => {
      const { event, paymentId } = await paidEvent()
      const holder = new pg.Client({ connectionString: testDatabaseUrl })
      const observer = new pg.Client({ connectionString: testDatabaseUrl })
      await holder.connect()
      await observer.connect()
      const doRefund = () =>
        registerRefund(owner, paymentId, { idempotencyKey: key(), amount: '100.00', method: 'CASH', reason: 'Ajuste' }).then(() => 'ok' as const, (e: unknown) => e)
      const doReverse = () =>
        reversePayment(owner, paymentId, { idempotencyKey: key(), reason: 'Error' }).then(() => 'ok' as const, (e: unknown) => e)
      try {
        await holder.query('BEGIN')
        await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
        const first = winner === 'refund' ? doRefund() : doReverse()
        await waitForLockWait(observer, 1)
        const second = winner === 'refund' ? doReverse() : doRefund()
        await waitForLockWait(observer, 2)
        await holder.query('COMMIT')
        expect(await first).toBe('ok')
        expect(await second).toMatchObject({ code: winner === 'refund' ? 'PAYMENT_HAS_REFUNDS' : 'PAYMENT_REVERSED' })
      } finally {
        await holder.end()
        await observer.end()
      }
    })
  }
})
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/void-refund.test.ts`
Expected: FAIL — `@/usecases/void-refund` no existe.

- [ ] **Step 3: Servicio, caso de uso y regla de anulación**

En `src/modules/payments/service.ts`, añade:

```ts
  /** I-03: la anulación de una devolución es un hecho nuevo; la devolución solo cambia de estado. */
  async voidRefund(
    tx: Tx,
    p: { refundId: string; reason: string; byId: string },
  ): Promise<{ voidId: string }> {
    const updated = await tx.refund.updateMany({
      where: { id: p.refundId, status: 'POSTED' },
      data: { status: 'VOIDED' },
    })
    if (updated.count !== 1) throw new ConflictError('REFUND_VOIDED', 'Esta devolución ya está anulada')
    const v = await tx.refundVoid.create({
      data: { refundId: p.refundId, reason: p.reason, byId: p.byId },
      select: { id: true },
    })
    return { voidId: v.id }
  },
```

Crea `src/usecases/void-refund.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { inverseOf } from '@/modules/commissions/domain/entries'
import { commissionsService } from '@/modules/commissions/service'
import { lockEventInScope } from '@/modules/events/lock'
import { assertCanRefund } from '@/modules/payments/domain/movements'
import { voidRefundSchema, type VoidRefundInput } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'
import { parseInput } from '@/modules/scheduling/schemas'

/** §3.4 / §5.6: anular una devolución (P/A, motivo) restaura el cobrado y crea el inverso exacto del ajuste. */
export async function voidRefund(
  ctx: Ctx,
  refundId: string,
  raw: VoidRefundInput,
): Promise<{ refundId: string; eventId: string }> {
  authorize(ctx, 'refund.manage')
  const input = parseInput(voidRefundSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const byId = ctx.actor.id
  const head = await prisma.refund.findUnique({ where: { id: refundId }, select: { eventId: true } })
  if (!head) throw new NotFoundError('Devolución')
  const eventId = head.eventId
  return withTx(async (tx) => {
    await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'refund.void',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { refundId, reason: input.reason },
      },
      async () => {
        const event = await tx.event.findUniqueOrThrow({ where: { id: eventId }, select: { status: true } })
        assertCanRefund(event.status)
        const { voidId } = await paymentsService.voidRefund(tx, { refundId, reason: input.reason, byId })
        const adj = await commissionsService.findBySource(tx, 'REFUND', refundId, 'REFUND_ADJ')
        if (adj) {
          await commissionsService.insert(tx, {
            ...inverseOf({
              kind: 'REFUND_ADJ',
              beneficiaryUserId: adj.beneficiaryUserId,
              rateBps: adj.rateBps,
              amount: adj.amount,
              baseAmount: adj.baseAmount,
            }),
            eventId,
            sourceType: 'REFUND_VOID',
            sourceId: voidId,
          })
        }
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'refund.void',
          entity: 'Event',
          entityId: eventId,
          after: { refundId, voidId, status: 'VOIDED' },
          reason: input.reason,
        })
        return { refundId, eventId }
      },
    )
    return data
  })
}
```

En `src/usecases/reverse-payment.ts`, dentro del callback de `withIdempotency`, justo después de leer `payment` y antes de `paymentsService.reverse`, añade:

```ts
        // §3.4 / CA-17: un pago con devoluciones vigentes no se anula; primero se anulan ellas.
        if ((await paymentsService.refundedFor(tx, paymentId)) > 0n) {
          throw new ConflictError(
            'PAYMENT_HAS_REFUNDS',
            'Este abono tiene devoluciones vigentes; anúlalas antes de anular el abono',
          )
        }
```

y añade `ConflictError` al import de `@/lib/errors`.

- [ ] **Step 4: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/void-refund.test.ts tests/db/reverse-payment.test.ts tests/db/register-refund.test.ts`
Expected: PASS.

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/payments/service.ts src/usecases/void-refund.ts src/usecases/reverse-payment.ts tests/db/void-refund.test.ts
git commit -m "feat(payments): anular devolución con ajuste inverso y PAYMENT_HAS_REFUNDS (CA-17, CA-16 e)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Cambio de líneas en `HOLD`/`CONFIRMED` con motivo y CA-12 completo

**Req/CA:** §4.3 (líneas por estado y rol; motivo con pagos o confirmado), D-08, I-06, I-07c ("cambios de precio posteriores no tocan asientos"), §5.6 (`comisionSobreBase`); alcance V3 decisión 4; CA-12 completo salvo `payCommission` (V6).

**Files:**
- Modify: `src/usecases/quote-event-line.ts`
- Create: `src/modules/commissions/queries.ts`
- Modify: `tests/db/v1-mutations-lock.test.ts` (dos casos cambian de regla)
- Test: `tests/db/line-changes.test.ts`, `tests/db/ca12-commissions.test.ts`

**Interfaces:**
- Consumes: `lineChangePolicy`, `paymentsService.collectedFor`, `reasonSchema`.
- Produces:
  - `quoteEventLine(ctx, eventId, raw: AddLineInput, opts?: { reason?: string }): Promise<{ lineId: string }>` y `removeEventLine(ctx, eventId, lineId, opts?: { reason?: string }): Promise<void>` — `LINE_CHANGE_REASON_REQUIRED` (422, campo `reason`); el motivo se audita.
  - `commissionsQueries.forEvent(ctx, eventId): Promise<{ consumedBase: Cents; overBase: boolean }>` (`commission.manage` + alcance)

- [ ] **Step 1: Ajustar las pruebas del cierre 1 que contradicen §4.3**

En `tests/db/v1-mutations-lock.test.ts`, los casos `'agregar línea contra un apartado concurrente: falla y el evento sigue HOLD'` y `'quitar línea contra un apartado concurrente: falla y la línea sigue'` esperaban `VALIDATION` porque V2 cerraba el precio fuera de borrador y cotizado. Con §4.3 (decisión 4), en `HOLD` sin pagos el propietario sí cambia líneas. Reemplázalos por:

```ts
  it('agregar línea contra un apartado concurrente: espera el candado y el evento sigue HOLD (no vuelve a QUOTED)', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    const pkg = await prisma.package.create({ data: { name: 'Paquete', price: 1_000_000n } })
    const outcome = await raceAgainstHold(event.id, () =>
      quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 }),
    )
    expect(outcome).toBe('ok')
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(await prisma.eventLine.count({ where: { eventId: event.id } })).toBe(1)
  })

  it('quitar línea contra un apartado concurrente: espera el candado y la anula sin cambiar el estado', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'QUOTED' })
    const line = await prisma.eventLine.create({
      data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 500_000n, amount: 500_000n },
    })
    const outcome = await raceAgainstHold(event.id, () => removeEventLine(owner, event.id, line.id))
    expect(outcome).toBe('ok')
    expect((await prisma.eventLine.findUniqueOrThrow({ where: { id: line.id } })).removedAt).not.toBeNull()
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
  })
```

(El caso de guardar datos sigue igual: la fecha no se mueve con ocupación viva.)

- [ ] **Step 2: Escribir las pruebas nuevas que fallan**

Crea `tests/db/line-changes.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { quoteEventLine, removeEventLine } from '@/usecases/quote-event-line'
import { registerPayment } from '@/usecases/register-payment'
import { adminOf, auditOf, owner, resetScheduling, seedEvent, seedHeldEvent, seedVenue, sellerOf } from '../helpers/scheduling-seed'

async function held() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  const base = await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
  })
  const pkg = await prisma.package.create({ data: { name: 'Mesa de dulces', price: 200_000n } })
  return { venue, event, base, pkg }
}

describe('cambio de líneas según §4.3', () => {
  beforeEach(resetScheduling)

  it('HOLD sin pagos: V agrega de catálogo sin motivo; el estado no cambia', async () => {
    const { venue, event, pkg } = await held()
    await quoteEventLine(sellerOf(venue.id), event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    expect(await prisma.eventLine.count({ where: { eventId: event.id, removedAt: null } })).toBe(2)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
  })

  it('HOLD con abono: V no; A sí con motivo, que queda auditado', async () => {
    const { venue, event, pkg, base } = await held()
    await registerPayment(owner, event.id, { idempotencyKey: randomUUID(), amount: '1000.00', method: 'CASH' })
    await expect(
      quoteEventLine(sellerOf(venue.id), event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      quoteEventLine(adminOf(venue.id), event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 }),
    ).rejects.toMatchObject({ code: 'LINE_CHANGE_REASON_REQUIRED', field: 'reason' })
    await quoteEventLine(adminOf(venue.id), event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 }, { reason: 'Agregó mesa de dulces' })
    await removeEventLine(adminOf(venue.id), event.id, base.id, { reason: 'Cambio de renta' })
    const audit = await auditOf(event.id)
    expect(audit.find((a) => a.action === 'event.addLine')?.reason).toBe('Agregó mesa de dulces')
    expect(audit.find((a) => a.action === 'event.removeLine')?.reason).toBe('Cambio de renta')
  })

  it('CONFIRMED sin pagos (por excepción): solo P/A con motivo', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
    await prisma.eventLine.create({
      data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_000_000n, amount: 1_000_000n },
    })
    await expect(
      quoteEventLine(sellerOf(venue.id), event.id, { kind: 'DISCOUNT', description: 'Promo', amount: '-10.00' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await quoteEventLine(owner, event.id, { kind: 'DISCOUNT', description: 'Promo', amount: '-100.00' }, { reason: 'Negociación final' })
  })

  it('COMPLETED y CANCELLED: nadie cambia líneas', async () => {
    const venue = await seedVenue()
    for (const status of ['COMPLETED', 'CANCELLED'] as const) {
      const event = await seedEvent(venue.id, { status, eventDate: status === 'COMPLETED' ? '2030-05-01' : '2030-05-02' })
      await expect(
        quoteEventLine(owner, event.id, { kind: 'BASE', description: 'Extra', unitAmount: '10.00', quantity: 1 }, { reason: 'Prueba de cierre' }),
      ).rejects.toMatchObject({ code: 'VALIDATION' })
    }
  })
})
```

Crea `tests/db/ca12-commissions.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { commissionsQueries } from '@/modules/commissions/queries'
import { eventsService } from '@/modules/events/service'
import { quoteEventLine } from '@/usecases/quote-event-line'
import { registerPayment } from '@/usecases/register-payment'
import { registerRefund } from '@/usecases/register-refund'
import { reversePayment } from '@/usecases/reverse-payment'
import { owner, resetScheduling, seedHeldEvent, seedVenue } from '../helpers/scheduling-seed'

const k = () => randomUUID()
const pay = (eventId: string, amount: string) => registerPayment(owner, eventId, { idempotencyKey: k(), amount, method: 'CASH' })
const refund = (paymentId: string, amount: string) =>
  registerRefund(owner, paymentId, { idempotencyKey: k(), amount, method: 'CASH', reason: 'Devolución CA-12' })

describe('CA-12 completo (salvo payCommission, V6)', () => {
  beforeEach(resetScheduling)

  it('asientos con beneficiario y tasa de origen, base limitada al contratado y comisionSobreBase', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await prisma.user.update({ where: { id: 'u-seller' }, data: { defaultCommissionBps: 1000 } })
    await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
    await prisma.user.create({ data: { id: 's2', name: 'S2', email: 's2@x.test', role: 'SELLER', defaultCommissionBps: 800 } })
    await prisma.userVenueAssignment.create({ data: { userId: 's2', venueId: venue.id } })
    await prisma.eventLine.create({
      data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
    })
    // Cambiar el default de S1 después no altera el evento (D-19).
    await prisma.user.update({ where: { id: 'u-seller' }, data: { defaultCommissionBps: 1500 } })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).commissionRateBps).toBe(1000)

    const p1 = await pay(event.id, '10000.00')
    await eventsService.changeSeller(owner, event.id, { sellerId: 's2', reason: 'Reparto' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).commissionRateBps).toBe(800)
    const p2 = await pay(event.id, '7000.00')
    await reversePayment(owner, p1.paymentId, { idempotencyKey: k(), reason: 'Error' })
    await pay(event.id, '3000.00')
    await refund(p2.paymentId, '2000.00')
    await refund(p2.paymentId, '2000.00')
    await refund(p2.paymentId, '3000.00')

    const entries = await prisma.commissionEntry.findMany({ where: { eventId: event.id }, orderBy: { createdAt: 'asc' } })
    expect(entries.map((e) => [e.kind, e.beneficiaryUserId, e.baseAmount, e.amount])).toEqual([
      ['ACCRUAL', 'u-seller', 1_000_000n, 100_000n],
      ['ACCRUAL', 's2', 500_000n, 40_000n],
      ['REVERSAL', 'u-seller', -1_000_000n, -100_000n],
      ['ACCRUAL', 's2', 300_000n, 24_000n],
      ['REFUND_ADJ', 's2', -200_000n, -16_000n],
      ['REFUND_ADJ', 's2', -200_000n, -16_000n],
      ['REFUND_ADJ', 's2', -100_000n, -8_000n],
    ])
    const balance = (who: string) => entries.filter((e) => e.beneficiaryUserId === who).reduce((s, e) => s + e.amount, 0n)
    expect(balance('u-seller')).toBe(0n)
    expect(balance('s2')).toBe(24_000n)

    // Reducir el contratado a 200 000 con pagos vigentes: los asientos no cambian y aparece comisionSobreBase.
    await quoteEventLine(owner, event.id, { kind: 'DISCOUNT', description: 'Ajuste CA-12', amount: '-13000.00' }, { reason: 'Reducción pactada' })
    expect(await prisma.commissionEntry.count({ where: { eventId: event.id } })).toBe(7)
    expect(await commissionsQueries.forEvent(owner, event.id)).toEqual({ consumedBase: 300_000n, overBase: true })
  })
})
```

Run: `pnpm vitest run --project db tests/db/line-changes.test.ts tests/db/ca12-commissions.test.ts tests/db/v1-mutations-lock.test.ts`
Expected: FAIL — en `HOLD`/`CONFIRMED` las líneas se rechazan con "ya no admite cambios de precio", `quoteEventLine` no acepta motivo y `commissionsQueries` no existe.

- [ ] **Step 3: Implementar la política en `quoteEventLine` y `removeEventLine`**

En `src/usecases/quote-event-line.ts`:

1. Imports: `import { AppError } from '@/lib/errors'` (fusiona con el existente), `import { lineChangePolicy } from '@/modules/payments/domain/movements'`, `import { paymentsService } from '@/modules/payments/service'`, `import { reasonSchema } from '@/modules/scheduling/schemas'`, `import type { Tx } from '@/lib/db'`.
2. Antes de `quoteEventLine`, añade:

```ts
type LineChangeOpts = { reason?: string }

/** §4.3 (decisión 4 de V3): quién cambia líneas en qué estado y cuándo hace falta motivo. */
async function assertLineChange(
  tx: Tx,
  ctx: Ctx,
  locked: { id: string; status: EventStatus },
  opts: LineChangeOpts,
): Promise<string | null> {
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const policy = lineChangePolicy({
    role: ctx.actor.role,
    status: locked.status,
    collected: await paymentsService.collectedFor(tx, locked.id),
  })
  if (!policy.allowed) {
    if (policy.code === 'FORBIDDEN') throw new ForbiddenError(policy.message)
    throw new ValidationError(policy.message)
  }
  if (!policy.reasonRequired) return null
  const parsed = reasonSchema.safeParse(opts.reason ?? '')
  if (!parsed.success) {
    throw new AppError('LINE_CHANGE_REASON_REQUIRED', 'Escribe el motivo del cambio', 422, 'reason')
  }
  return parsed.data
}
```

con `import type { EventStatus } from '@/generated/prisma/enums'`.

3. `quoteEventLine` gana el parámetro `opts: LineChangeOpts = {}`. Reemplaza:

```ts
    if (locked.status !== 'DRAFT' && locked.status !== 'QUOTED') {
      throw new ValidationError('El evento ya no admite cambios de precio en este estado')
    }
```

por:

```ts
    const reason = await assertLineChange(tx, ctx, locked, opts)
```

y en su auditoría `event.addLine` añade `...(reason ? { reason } : {}),`.

4. `removeEventLine` gana `opts: LineChangeOpts = {}`; mismo reemplazo de la comprobación de estado por `const reason = await assertLineChange(tx, ctx, locked, opts)`, y `...(reason ? { reason } : {}),` en su auditoría `event.removeLine`.

(Las reglas de V —sin importe libre, tope de descuento— y de §5.6 —contratado ≥ 0— siguen igual. La transición `DRAFT → QUOTED` solo ocurre desde `DRAFT`.)

- [ ] **Step 4: Consulta de base consumida**

Crea `src/modules/commissions/queries.ts`:

```ts
import { authorize, inScope, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import { isOverBase } from './domain/entries'

export const commissionsQueries = {
  /** §5.6 `comisionSobreBase` para P/A: base ya comisionada contra el contratado vigente. */
  async forEvent(ctx: Ctx, eventId: string): Promise<{ consumedBase: Cents; overBase: boolean }> {
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { venueId: true, lines: { where: { removedAt: null }, select: { amount: true } } },
    })
    if (!event) throw new NotFoundError('Evento')
    authorize(ctx, 'commission.manage')
    if (!inScope(ctx, event.venueId)) throw new ForbiddenError('Este salón está fuera de tu alcance')
    const sum = await prisma.commissionEntry.aggregate({ where: { eventId }, _sum: { baseAmount: true } })
    const consumedBase = sum._sum.baseAmount ?? 0n
    const contracted = event.lines.reduce((s, l) => s + l.amount, 0n)
    return { consumedBase, overBase: isOverBase(contracted, consumedBase) }
  },
}
```

- [ ] **Step 5: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/line-changes.test.ts tests/db/ca12-commissions.test.ts tests/db/v1-mutations-lock.test.ts tests/db/quote-event-line.test.ts tests/db/ca1-isolation.test.ts`
Expected: PASS.

- [ ] **Step 6: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/usecases/quote-event-line.ts src/modules/commissions/queries.ts tests/db/line-changes.test.ts tests/db/ca12-commissions.test.ts tests/db/v1-mutations-lock.test.ts
git commit -m "feat(events): cambiar líneas en apartado y confirmado según §4.3 y CA-12 completo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Agregar y quitar líneas idempotentes; precio de catálogo bajo candado

**Req/CA:** I-11 (toda mutación con efecto monetario usa `IdempotencyRecord`; una línea cambia el contratado, que decide el anticipo y la confirmación), §5.5 (la clave la genera el formulario; la repetición devuelve la respuesta guardada después del candado y de re-autorizar), §5.4 (orden de candados: `events` → filas hijas; aquí la fila del catálogo en `FOR SHARE`), I-06 y D-20 (V cotiza a precio vigente del catálogo). Hallazgos de la revisión del 2026-10-16: (Alta) un reintento de "Agregar línea" duplica la línea; (Media) el precio de catálogo se lee antes de la transacción, así que un cambio de precio concurrente puede quedar fuera.

**Files:**
- Modify: `src/usecases/quote-event-line.ts`
- Test: `tests/db/line-idempotency.test.ts` (nueva)

**Interfaces:**
- Consumes: `withIdempotency`, `idempotencyKeySchema`, `parseInput` (`src/modules/scheduling/schemas.ts`), `assertLineChange` (Task 6).
- Produces:
  - `type LineChangeOpts = { reason?: string; idempotencyKey?: string }`
  - `quoteEventLine(ctx, eventId, raw: AddLineInput, opts?: LineChangeOpts): Promise<{ lineId: string }>` — scope `event.line.add`
  - `removeEventLine(ctx, eventId, lineId, opts?: LineChangeOpts): Promise<{ lineId: string }>` — scope `event.line.remove` (antes devolvía `void`)
  - `idempotencyKey` ausente = llamada interna (pruebas, otros casos de uso) sin registro; si viene, debe ser UUID (`VALIDATION`, campo `idempotencyKey`). Las Server Actions **siempre** envían la clave del formulario (Task 11).
  - Paquete o servicio archivado o inexistente → `NotFoundError('Paquete' | 'Servicio')`, leído dentro de la transacción.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/db/line-idempotency.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { quoteEventLine, removeEventLine } from '@/usecases/quote-event-line'
import { testDatabaseUrl } from '../helpers/db'
import { auditOf, owner, resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

async function draftWithPackage() {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id)
  const pkg = await prisma.package.create({ data: { name: 'Paquete boda', price: 1_000_000n } })
  return { event, pkg }
}

describe('líneas idempotentes (I-11, §5.5)', () => {
  beforeEach(resetScheduling)

  it('agregar con la misma clave y datos → una línea y la misma respuesta; datos distintos → IDEMPOTENCY_MISMATCH', async () => {
    const { event, pkg } = await draftWithPackage()
    const idempotencyKey = randomUUID()
    const line = { kind: 'PACKAGE' as const, sourceId: pkg.id, quantity: 1 }
    const first = await quoteEventLine(owner, event.id, line, { idempotencyKey })
    expect(await quoteEventLine(owner, event.id, line, { idempotencyKey })).toEqual(first)
    expect(await prisma.eventLine.count({ where: { eventId: event.id, removedAt: null } })).toBe(1)
    await expect(quoteEventLine(owner, event.id, { ...line, quantity: 2 }, { idempotencyKey })).rejects.toMatchObject({
      code: 'IDEMPOTENCY_MISMATCH',
    })
    expect((await auditOf(event.id)).filter((a) => a.action === 'event.addLine')).toHaveLength(1)
  })

  it('quitar con la misma clave repite el éxito; sin clave, el segundo intento no encuentra la línea', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'QUOTED' })
    const line = await prisma.eventLine.create({
      data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 500_000n, amount: 500_000n },
    })
    const idempotencyKey = randomUUID()
    const first = await removeEventLine(owner, event.id, line.id, { idempotencyKey })
    expect(first).toEqual({ lineId: line.id })
    expect(await removeEventLine(owner, event.id, line.id, { idempotencyKey })).toEqual(first)
    expect((await auditOf(event.id)).filter((a) => a.action === 'event.removeLine')).toHaveLength(1)
    await expect(removeEventLine(owner, event.id, line.id)).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('una clave que no es UUID se rechaza sin efectos', async () => {
    const { event, pkg } = await draftWithPackage()
    await expect(
      quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 }, { idempotencyKey: '' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'idempotencyKey' })
    expect(await prisma.eventLine.count()).toBe(0)
  })
})

describe('precio de catálogo bajo candado (I-06, D-20)', () => {
  beforeEach(resetScheduling)

  it('un cambio de precio en curso se espera y la línea toma el precio vigente al confirmar', async () => {
    const { event, pkg } = await draftWithPackage()
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('UPDATE packages SET price = 1200000 WHERE id = $1', [pkg.id])
      const pending = quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
      await waitForLockWait(observer, 1)
      await holder.query('COMMIT')
      const { lineId } = await pending
      expect((await prisma.eventLine.findUniqueOrThrow({ where: { id: lineId } })).amount).toBe(1_200_000n)
    } finally {
      await holder.end()
      await observer.end()
    }
  })

  it('un paquete archivado no se cotiza', async () => {
    const { event, pkg } = await draftWithPackage()
    await prisma.package.update({ where: { id: pkg.id }, data: { archivedAt: new Date() } })
    await expect(quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/line-idempotency.test.ts`
Expected: FAIL — la repetición crea una segunda línea; quitar devuelve `undefined` y la repetición `NOT_FOUND`; la clave vacía se ignora; la prueba del precio no encuentra espera (`timeout esperando 1 transacción(es) bloqueada(s)`), porque hoy el precio se lee fuera de la transacción.

- [ ] **Step 3: Precio de catálogo dentro de la transacción**

En `src/usecases/quote-event-line.ts`:

1. Imports: añade `withIdempotency` (`@/lib/idempotency`) e `idempotencyKeySchema`, `parseInput` al import de `@/modules/scheduling/schemas`; quita `catalogQueries` (ya no se usa).
2. Reemplaza `resolveLine` completa por estas tres funciones:

```ts
/** Permisos por tipo de línea, antes de abrir la transacción (D-20). */
function authorizeLineKind(ctx: Ctx, kind: ParsedAddLine['kind']): void {
  authorize(ctx, kind === 'BASE' ? 'event.price.free' : 'event.price.catalog')
}

/**
 * Precio vigente del catálogo bajo `FOR SHARE` (I-06, D-20): un cambio de precio en curso se espera
 * y la línea toma el precio con que ese cambio quede. Orden: `events` (ya bloqueado) → catálogo.
 */
async function catalogItem(
  tx: Tx,
  kind: 'PACKAGE' | 'SERVICE',
  id: string,
): Promise<{ id: string; name: string; price: bigint }> {
  const rows =
    kind === 'PACKAGE'
      ? await tx.$queryRaw<{ id: string; name: string; price: bigint; archived_at: Date | null }[]>`
          SELECT id, name, price, archived_at FROM packages WHERE id = ${id} FOR SHARE`
      : await tx.$queryRaw<{ id: string; name: string; price: bigint; archived_at: Date | null }[]>`
          SELECT id, name, price, archived_at FROM services WHERE id = ${id} FOR SHARE`
  const row = rows[0]
  if (!row || row.archived_at) throw new NotFoundError(kind === 'PACKAGE' ? 'Paquete' : 'Servicio')
  return { id: row.id, name: row.name, price: row.price }
}

async function resolveLine(tx: Tx, input: ParsedAddLine) {
  if (input.kind === 'PACKAGE' || input.kind === 'SERVICE') {
    const item = await catalogItem(tx, input.kind, input.sourceId)
    return {
      kind: input.kind,
      description: item.name,
      quantity: input.quantity,
      unitAmount: item.price,
      amount: item.price * BigInt(input.quantity),
      sourceId: item.id,
    }
  }
  if (input.kind === 'BASE') {
    const unitAmount = parseMoney(input.unitAmount)
    return {
      kind: 'BASE' as const,
      description: input.description,
      quantity: input.quantity,
      unitAmount,
      amount: unitAmount * BigInt(input.quantity),
      sourceId: null,
    }
  }
  const amount = parseMoney(input.amount, { allowNegative: true })
  if (amount >= 0n) throw new ValidationError('El descuento debe ser negativo', 'amount')
  return {
    kind: 'DISCOUNT' as const,
    description: input.description,
    quantity: 1,
    unitAmount: amount,
    amount,
    sourceId: null,
  }
}

/** `undefined` = llamada interna sin registro; cualquier otra cadena debe ser un UUID (§5.5). */
function parseLineKey(key: string | undefined): string | undefined {
  if (key === undefined) return undefined
  return parseInput(z.object({ idempotencyKey: idempotencyKeySchema }), { idempotencyKey: key })
    .idempotencyKey
}
```

3. Cambia `type LineChangeOpts = { reason?: string }` (Task 6) por `type LineChangeOpts = { reason?: string; idempotencyKey?: string }` y expórtalo.

- [ ] **Step 4: `quoteEventLine` idempotente**

Reestructura `quoteEventLine` así (el cuerpo de reglas de la Task 6 queda igual dentro de `run`):

```ts
export async function quoteEventLine(
  ctx: Ctx,
  eventId: string,
  raw: AddLineInput,
  opts: LineChangeOpts = {},
): Promise<{ lineId: string }> {
  const parsed = addLineSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new ValidationError(issue?.message ?? 'Datos inválidos', String(issue?.path[0] ?? ''))
  }
  const input = parsed.data
  authorizeLineKind(ctx, input.kind)
  const key = parseLineKey(opts.idempotencyKey)

  return withTx(async (tx) => {
    // §5.4 / §5.5: candado y alcance antes de la idempotencia (la repetición se re-autoriza).
    const locked = await lockEventInScope(tx, ctx, eventId)
    const run = async (): Promise<{ lineId: string }> => {
      const reason = await assertLineChange(tx, ctx, locked, opts)
      const resolved = await resolveLine(tx, input)
      const event = await tx.event.findUniqueOrThrow({
        where: { id: eventId },
        include: { lines: { where: { removedAt: null } } },
      })
      // … aquí, sin cambios: tope de descuento de V, contratado ≥ 0 (§5.6), `tx.eventLine.create`,
      // DRAFT → QUOTED condicional con la etapa Cotizado, y la auditoría `event.addLine` con `reason` …
      return { lineId: line.id }
    }
    if (!key) return run()
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'event.line.add',
        key,
        actorId: actorId(ctx),
        request: { eventId, line: input, reason: opts.reason ?? null },
      },
      run,
    )
    return data
  })
}
```

El bloque marcado "sin cambios" es exactamente el código que ya está en la función tras la Task 6, desde la comprobación `if (resolved.kind === 'DISCOUNT' && … role === 'SELLER')` hasta la auditoría; muévelo dentro de `run` sin editarlo.

- [ ] **Step 5: `removeEventLine` idempotente**

Reestructura `removeEventLine` igual:

```ts
export async function removeEventLine(
  ctx: Ctx,
  eventId: string,
  lineId: string,
  opts: LineChangeOpts = {},
): Promise<{ lineId: string }> {
  authorize(ctx, 'event.price.catalog')
  const key = parseLineKey(opts.idempotencyKey)
  return withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
    const run = async (): Promise<{ lineId: string }> => {
      const reason = await assertLineChange(tx, ctx, locked, opts)
      // … aquí, sin cambios: lectura de la línea (NotFound si no es vigente), contratado restante ≥ 0,
      // reglas de V (sin importe libre, descuentos dentro del tope), anulación con `removedAt` y la
      // auditoría `event.removeLine` con `reason` …
      return { lineId }
    }
    if (!key) return run()
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'event.line.remove',
        key,
        actorId: actorId(ctx),
        request: { eventId, lineId, reason: opts.reason ?? null },
      },
      run,
    )
    return data
  })
}
```

Igual que arriba: el bloque "sin cambios" es el cuerpo actual de la función tras la Task 6, movido dentro de `run`.

Run: `grep -n "catalogQueries\|withIdempotency" src/usecases/quote-event-line.ts`
Expected: sin `catalogQueries`; `withIdempotency` aparece dos veces (agregar y quitar).

- [ ] **Step 6: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/line-idempotency.test.ts tests/db/quote-event-line.test.ts tests/db/line-changes.test.ts tests/db/ca12-commissions.test.ts tests/db/v1-mutations-lock.test.ts tests/db/catalog.test.ts tests/db/ca1-isolation.test.ts`
Expected: PASS. Los casos existentes llaman sin clave (llamada interna) y conservan sus errores; si alguno comparaba el resultado de `removeEventLine` con `undefined`, ahora es `{ lineId }`.

- [ ] **Step 7: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

(`src/app/(app)/eventos/[id]/actions.ts` sigue compilando: llama sin clave hasta la Task 11, que la añade.)

```bash
git add src/usecases/quote-event-line.ts tests/db/line-idempotency.test.ts
git commit -m "fix(events): agregar y quitar líneas idempotentes; precio de catálogo bajo candado (I-11)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Datos no monetarios en `HOLD`/`CONFIRMED` sin mover la fecha

**Req/CA:** §4.3 ("Evento: editar datos no monetarios"), I-02b (la fecha solo cambia con Reprogramar cuando hay ocupación); alcance V3 "Casos de uso — V3b".

**Files:**
- Modify: `src/modules/events/service.ts`
- Test: `tests/db/events-service.test.ts`

**Interfaces:**
- Consumes: `nonMonetaryFields`.
- Produces: `updateNonMonetary` acepta `HOLD` y `CONFIRMED`. Con ocupación viva rechaza fecha u horario (`ValidationError('La fecha y el horario se cambian con «Reprogramar»', 'interestDate')`); V en `CONFIRMED` que envía `type` → `ForbiddenError('En un evento confirmado solo puedes cambiar asistentes y notas')`; `COMPLETED`/`CANCELLED`/`EXPIRED` → `ValidationError('El evento ya no admite cambios de datos en este estado')`.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `tests/db/events-service.test.ts`, dentro del `describe`, añade:

```ts
  it('HOLD y CONFIRMED: asistentes y notas sí; la fecha solo con Reprogramar; V no cambia el tipo en confirmado', async () => {
    const { venue, event } = await seedEvent()
    const seller: Ctx = { actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'S1' }, venueIds: [venue.id] }
    const admin: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: [venue.id] }
    await prisma.event.update({ where: { id: event.id }, data: { status: 'HOLD' } })
    await eventsService.updateNonMonetary(seller, event.id, { attendees: 150, type: 'XV años', notes: 'Pastel de tres pisos' })
    await expect(eventsService.updateNonMonetary(seller, event.id, { interestDate: '2026-11-28' })).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'interestDate',
    })
    await prisma.event.update({ where: { id: event.id }, data: { status: 'CONFIRMED' } })
    await eventsService.updateNonMonetary(seller, event.id, { attendees: 160, notes: 'Confirmó menú' })
    await expect(eventsService.updateNonMonetary(seller, event.id, { type: 'Boda' })).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await eventsService.updateNonMonetary(admin, event.id, { type: 'Boda' })
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toMatchObject({
      attendees: 160,
      type: 'Boda',
      notes: 'Confirmó menú',
      eventDate: '2026-11-14',
    })
    await prisma.event.update({ where: { id: event.id }, data: { status: 'COMPLETED' } })
    await expect(eventsService.updateNonMonetary(admin, event.id, { notes: 'Tarde' })).rejects.toMatchObject({ code: 'VALIDATION' })
  })
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/events-service.test.ts`
Expected: FAIL — en `HOLD` se rechaza con "ya no admite cambios de datos".

- [ ] **Step 3: Implementar**

En `src/modules/events/service.ts`:

1. Import: `import { nonMonetaryFields } from './domain/non-monetary'` y añade `ForbiddenError` al import de `@/lib/errors` si no está.
2. Borra la función `assertDraftOrQuoted`.
3. En `updateNonMonetary`, reemplaza `assertDraftOrQuoted(locked.status)` por:

```ts
      if (ctx.actor.kind !== 'user') throw new ForbiddenError()
      const fields = nonMonetaryFields(ctx.actor.role, locked.status)
      if (!fields.editable) {
        throw new ValidationError('El evento ya no admite cambios de datos en este estado')
      }
      const touchesDate =
        input.interestDate !== undefined ||
        input.startLocal !== undefined ||
        input.endLocal !== undefined ||
        input.endsNextDay !== undefined
      // I-02b: con ocupación viva la fecha y el horario solo cambian con Reprogramar.
      if (touchesDate && !fields.date) {
        throw new ValidationError('La fecha y el horario se cambian con «Reprogramar»', 'interestDate')
      }
      if (input.type !== undefined && !fields.type) {
        throw new ForbiddenError('En un evento confirmado solo puedes cambiar asistentes y notas')
      }
```

- [ ] **Step 4: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project db tests/db/events-service.test.ts tests/db/v1-mutations-lock.test.ts`
Expected: PASS.

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/events/service.ts tests/db/events-service.test.ts
git commit -m "feat(events): datos no monetarios en apartado y confirmado sin mover la fecha (§4.3, I-02b)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Devoluciones en el Detalle y pagos del cliente (consultas)

**Req/CA:** §3.4, §7.2 (ficha del cliente: Pagos en alcance), D-20 (fuera de alcance no se revela nada), CA-1; alcance V3 decisión 9.

**Files:**
- Modify: `src/modules/payments/queries.ts`
- Test: `tests/db/payments-queries.test.ts`

**Interfaces:**
- Produces:
  - `RefundRow = { id: string; amount: Cents; method: 'CASH'|'TRANSFER'|'OTHER'; status: 'POSTED'|'VOIDED'; refundedAt: Date; recordedAt: Date; reason: string; void: { at: Date; reason: string } | null }`
  - `PaymentRow` gana `refunds: RefundRow[]` y `available: Cents`; el `balance.collected` de `forEvent` resta devoluciones.
  - `CustomerPaymentRow = { id: string; eventId: string; eventDate: string; venueName: string; amount: Cents; method; status: 'POSTED'|'REVERSED'; paidAt: Date; timeZone: string; refunded: Cents }`
  - `paymentsQueries.listForCustomer(ctx: Ctx, customerId: string): Promise<CustomerPaymentRow[]>` (solo eventos en alcance, más recientes primero)

- [ ] **Step 1: Escribir las pruebas que fallan**

En `tests/db/payments-queries.test.ts`, añade `import { registerRefund } from '@/usecases/register-refund'` y `import { voidRefund } from '@/usecases/void-refund'`, y añade:

```ts
  it('las devoluciones aparecen bajo su pago, restan del cobrado y del disponible', async () => {
    const { event } = await heldEvent()
    const { paymentId } = await registerPayment(owner, event.id, pay('2000.00'))
    const r1 = await registerRefund(owner, paymentId, { idempotencyKey: randomUUID(), amount: '500.00', method: 'TRANSFER', reason: 'Ajuste' })
    await registerRefund(owner, paymentId, { idempotencyKey: randomUUID(), amount: '300.00', method: 'CASH', reason: 'Otro ajuste' })
    await voidRefund(owner, r1.refundId, { idempotencyKey: randomUUID(), reason: 'No se hizo' })
    const { money, payments } = await paymentsQueries.forEvent(owner, event.id)
    expect(money.balance.collected).toBe(170_000n)
    expect(payments[0]?.available).toBe(170_000n)
    expect(payments[0]?.refunds.map((r) => [r.amount, r.status, r.void?.reason ?? null])).toEqual([
      [50_000n, 'VOIDED', 'No se hizo'],
      [30_000n, 'POSTED', null],
    ])
  })

  it('listForCustomer: solo pagos de eventos en el alcance del usuario (D-20)', async () => {
    const { event } = await heldEvent()
    await registerPayment(owner, event.id, pay('1000.00'))
    const otherVenue = await seedVenue({ name: 'Salón Norte' })
    const otherEvent = await seedHeldEvent(otherVenue.id, { eventDate: '2030-04-10', holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await prisma.event.update({ where: { id: otherEvent.id }, data: { customerId: event.customerId } })
    await registerPayment(owner, otherEvent.id, pay('700.00'))
    const amounts = (await paymentsQueries.listForCustomer(owner, event.customerId)).map((p) => p.amount)
    expect(amounts.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))).toEqual([70_000n, 100_000n])
    const seller = sellerOf(event.venueId)
    const visible = await paymentsQueries.listForCustomer(seller, event.customerId)
    expect(visible.map((p) => [p.amount, p.eventId])).toEqual([[100_000n, event.id]])
  })
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/payments-queries.test.ts`
Expected: FAIL — `refunds`/`available` no existen y `listForCustomer` tampoco.

- [ ] **Step 3: Implementar**

En `src/modules/payments/queries.ts`:

1. Imports: añade `scopeFilter` al de `@/lib/authz` y `refundAvailable` al de `./domain/balance`.
2. Añade los tipos:

```ts
export type RefundRow = {
  id: string
  amount: Cents
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  status: 'POSTED' | 'VOIDED'
  refundedAt: Date
  recordedAt: Date
  reason: string
  void: { at: Date; reason: string } | null
}

export type CustomerPaymentRow = {
  id: string
  eventId: string
  eventDate: string
  venueName: string
  amount: Cents
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  status: 'POSTED' | 'REVERSED'
  paidAt: Date
  timeZone: string
  refunded: Cents
}
```

y en `PaymentRow` añade `refunds: RefundRow[]` y `available: Cents`.

3. En `forEvent`, en el `include` de `prisma.payment.findMany`, añade:

```ts
          refunds: {
            orderBy: [{ refundedAt: 'asc' }, { id: 'asc' }],
            include: { void: { select: { at: true, reason: true } } },
          },
```

cambia `collected: collected(rows)` por `collected: collected(rows, rows.flatMap((r) => r.refunds))`, y en el `map` de `payments` añade:

```ts
        refunds: r.refunds.map((f) => ({
          id: f.id,
          amount: f.amount,
          method: f.method,
          status: f.status,
          refundedAt: f.refundedAt,
          recordedAt: f.recordedAt,
          reason: f.reason,
          void: f.void,
        })),
        available: refundAvailable(r, r.refunds),
```

4. Añade a `paymentsQueries`:

```ts
  /** Ficha del cliente (§7.2): pagos de sus eventos en el alcance del usuario; nada fuera (D-20). */
  async listForCustomer(ctx: Ctx, customerId: string): Promise<CustomerPaymentRow[]> {
    authorize(ctx, 'venue.read')
    const rows = await prisma.payment.findMany({
      where: { event: { customerId, ...scopeFilter(ctx) } },
      orderBy: [{ paidAt: 'desc' }, { id: 'desc' }],
      include: {
        event: { select: { id: true, eventDate: true, timeZone: true, venue: { select: { name: true } } } },
        refunds: { where: { status: 'POSTED' }, select: { amount: true } },
      },
    })
    return rows.map((r) => ({
      id: r.id,
      eventId: r.event.id,
      eventDate: r.event.eventDate,
      venueName: r.event.venue.name,
      amount: r.amount,
      method: r.method,
      status: r.status,
      paidAt: r.paidAt,
      timeZone: r.event.timeZone,
      refunded: r.refunds.reduce((s, f) => s + f.amount, 0n),
    }))
  },
```

- [ ] **Step 4: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/payments-queries.test.ts`
Expected: PASS.

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/payments/queries.ts tests/db/payments-queries.test.ts
git commit -m "feat(payments): devoluciones en el Detalle y pagos del cliente en alcance (D-20)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Devolver y anular devolución desde la pestaña Pagos; comisión sobre la base

**Req/CA:** §7.2 (Detalle → Pagos; confirmación con resumen en acciones irreversibles), §5.6 `comisionSobreBase`; CA-17 en pantalla; CA-25.

**Files:**
- Modify: `src/app/(app)/eventos/[id]/payments-tab.tsx`, `src/app/(app)/eventos/[id]/actions.ts`, `src/app/(app)/eventos/[id]/page.tsx`, `src/app/(app)/eventos/[id]/event-detail-view.tsx`
- Test: `tests/e2e/v3b-devoluciones.spec.ts` (nueva)

**Interfaces:**
- Produces: `registerRefundAction(eventId, paymentId, fd)`, `voidRefundAction(eventId, refundId, fd)`; `PaymentView` gana `available: string` y `refunds: RefundView[]` (`RefundView = { id; amount: string; method; status: 'POSTED'|'VOIDED'; refundedOn: string; reason: string; void: { on: string; reason: string } | null }`); `PaymentsTab` gana `canRefund: boolean` y `refundAllowed: boolean`; `EventDetailView` gana `overBase: boolean`.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/e2e/v3b-devoluciones.spec.ts`:

```ts
import { expect } from '@playwright/test'
import { addFreeLine, createDraftAndOpen, login, test } from './helpers'

test('V3b: devolver parte de un abono, no anular el abono con devolución vigente, anular la devolución', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, { name: 'Cliente Devolución', phone: '6645550401', date: '2026-12-26' })
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Datos' }).click()
  await page.getByLabel('Registrar abono ahora').check()
  await page.getByLabel('Importe').fill('4500.00')
  await page.getByRole('button', { name: 'Apartar y abonar' }).click()
  await expect(page.getByText('Confirmado', { exact: true })).toBeVisible()

  await page.getByRole('tab', { name: 'Pagos' }).click()
  await page.getByRole('button', { name: 'Devolver de este abono' }).click()
  await page.getByLabel('Importe a devolver').fill('1000.00')
  await page.getByLabel('Motivo de la devolución').fill('Quitó la mesa de dulces')
  await page.getByRole('button', { name: 'Confirmar devolución' }).click()
  await expect(page.getByText(/Devuelto .* · \$1,000\.00 · Quitó la mesa de dulces/)).toBeVisible()
  await expect(page.getByText('$3,500.00').first()).toBeVisible()

  await page.getByRole('button', { name: 'Anular abono de $4,500.00' }).click()
  await page.getByLabel('Motivo de la anulación').fill('Prueba')
  await page.getByRole('button', { name: 'Confirmar anulación' }).click()
  await expect(page.getByText(/tiene devoluciones vigentes/)).toBeVisible()
  await page.getByRole('button', { name: 'No anular' }).click()

  await page.getByRole('button', { name: 'Anular devolución de $1,000.00' }).click()
  await page.getByLabel('Motivo para anular la devolución').fill('No se entregó el dinero')
  await page.getByRole('button', { name: 'Confirmar anulación de la devolución' }).click()
  await expect(page.getByText(/Devolución anulada el .* · Motivo: No se entregó el dinero/)).toBeVisible()
})
```

Run: `pnpm exec playwright test tests/e2e/v3b-devoluciones.spec.ts`
Expected: FAIL — no existe "Devolver de este abono".

- [ ] **Step 2: Acciones**

En `src/app/(app)/eventos/[id]/actions.ts`, importa `registerRefund` y `voidRefund` de sus casos de uso y añade:

```ts
export async function registerRefundAction(
  eventId: string,
  paymentId: string,
  fd: FormData,
): Promise<Result<{ refundId: string }>> {
  try {
    const ctx = await requireCtx()
    const refundedOn = String(fd.get('refundedOn') ?? '').trim()
    const result = await registerRefund(ctx, paymentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      amount: String(fd.get('amount') ?? ''),
      method: String(fd.get('method') ?? '') as 'CASH' | 'TRANSFER' | 'OTHER',
      reason: String(fd.get('reason') ?? ''),
      ...(refundedOn ? { refundedOn } : {}),
    })
    revalidateEvent(eventId)
    return ok({ refundId: result.refundId })
  } catch (e) {
    return formError(e)
  }
}

export async function voidRefundAction(
  eventId: string,
  refundId: string,
  fd: FormData,
): Promise<Result<{ refundId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await voidRefund(ctx, refundId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    revalidateEvent(eventId)
    return ok({ refundId: result.refundId })
  } catch (e) {
    return formError(e)
  }
}
```

- [ ] **Step 3: Pestaña Pagos con devoluciones**

En `src/app/(app)/eventos/[id]/payments-tab.tsx`:

1. Importa `registerRefundAction` y `voidRefundAction`.
2. Añade el tipo y amplía `PaymentView`:

```tsx
export type RefundView = {
  id: string
  amount: string
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  status: 'POSTED' | 'VOIDED'
  refundedOn: string
  reason: string
  void: { on: string; reason: string } | null
}
```

y en `PaymentView` añade `available: string` y `refunds: RefundView[]`.

3. Añade los formularios:

```tsx
function RefundForm({
  eventId,
  payment,
  canBackdate,
  today,
}: {
  eventId: string
  payment: PaymentView
  canBackdate: boolean
  today: string
}) {
  const [open, setOpen] = useState(false)
  const { onSubmit, pending, error } = useSubmit(
    (fd) => registerRefundAction(eventId, payment.id, fd),
    { idempotent: true, onSuccess: () => setOpen(false) },
  )
  const available = formatMoney(BigInt(payment.available))
  if (!open) {
    return (
      <button type="button" className="inline-flex min-h-11 w-fit items-center border border-border px-3.5" onClick={() => setOpen(true)}>
        Devolver de este abono
      </button>
    )
  }
  return (
    <form onSubmit={onSubmit} className="mt-2 grid gap-2 border border-border p-3">
      <p className="font-semibold">Devolver dinero de este abono</p>
      <p className="text-sm">Disponible para devolver: {available}. El cobrado baja lo que devuelvas; el estado del evento no cambia.</p>
      <label className="grid gap-1">
        <span>Importe a devolver</span>
        <input name="amount" inputMode="decimal" autoComplete="off" required placeholder="0.00" className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Método de la devolución</span>
        <select name="method" defaultValue="CASH" className={fieldClass}>
          <option value="CASH">Efectivo</option>
          <option value="TRANSFER">Transferencia</option>
          <option value="OTHER">Otro</option>
        </select>
      </label>
      {canBackdate ? (
        <label className="grid gap-1">
          <span>Fecha efectiva de la devolución</span>
          <input name="refundedOn" type="date" defaultValue={today} max={today} className={fieldClass} />
        </label>
      ) : null}
      <label className="grid gap-1">
        <span>Motivo de la devolución</span>
        <input name="reason" required minLength={3} maxLength={500} className={fieldClass} />
      </label>
      <FormError message={error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? 'Devolviendo…' : 'Confirmar devolución'}
        </button>
        <button type="button" className="min-h-11 px-3" onClick={() => setOpen(false)}>
          No devolver
        </button>
      </div>
    </form>
  )
}

function VoidRefundForm({ eventId, refund }: { eventId: string; refund: RefundView }) {
  const [open, setOpen] = useState(false)
  const { onSubmit, pending, error } = useSubmit((fd) => voidRefundAction(eventId, refund.id, fd), {
    idempotent: true,
    onSuccess: () => setOpen(false),
  })
  const amount = formatMoney(BigInt(refund.amount))
  if (!open) {
    return (
      <button type="button" className={dangerButton} onClick={() => setOpen(true)}>
        Anular devolución de {amount}
      </button>
    )
  }
  return (
    <form onSubmit={onSubmit} className="mt-2 grid gap-2 border border-destructive p-3">
      <p className="font-semibold">Anular devolución de {amount}</p>
      <p className="text-sm">Úsalo si la devolución no se hizo: el cobrado vuelve a subir {amount}.</p>
      <label className="grid gap-1">
        <span>Motivo para anular la devolución</span>
        <input name="reason" required minLength={3} maxLength={500} className={fieldClass} />
      </label>
      <FormError message={error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={dangerButton} disabled={pending}>
          {pending ? 'Anulando…' : 'Confirmar anulación de la devolución'}
        </button>
        <button type="button" className="min-h-11 px-3" onClick={() => setOpen(false)}>
          No anular
        </button>
      </div>
    </form>
  )
}
```

4. `PaymentItem` gana las props `canRefund`, `refundAllowed`, `canBackdate`, `today`. Después del bloque de `payment.reversal`, añade:

```tsx
      {payment.refunds.length > 0 ? (
        <ul className="mt-2 grid gap-2 border-l-2 border-border pl-3">
          {payment.refunds.map((refund) => (
            <li key={refund.id}>
              <p className={`text-sm ${refund.status === 'VOIDED' ? 'line-through' : ''}`}>
                Devuelto {formatShortDate(refund.refundedOn as LocalDate)} · {formatMoney(BigInt(refund.amount))} · {refund.reason}
              </p>
              {refund.void ? (
                <p className="text-sm font-semibold text-destructive">
                  Devolución anulada el {formatShortDate(refund.void.on as LocalDate)} · Motivo: {refund.void.reason}
                </p>
              ) : canRefund ? (
                <div className="mt-1">
                  <VoidRefundForm eventId={eventId} refund={refund} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {canRefund && refundAllowed && !reversed && BigInt(payment.available) > 0n ? (
        <div className="mt-2">
          <RefundForm eventId={eventId} payment={payment} canBackdate={canBackdate} today={today} />
        </div>
      ) : null}
```

5. `PaymentsTab` gana `canRefund: boolean` y `refundAllowed: boolean` y los pasa a cada `PaymentItem` junto con `canBackdate` y `today`.

- [ ] **Step 4: Página y cabecera**

En `src/app/(app)/eventos/[id]/page.tsx`:

1. Imports: `import { commissionsQueries } from '@/modules/commissions/queries'`.
2. Añade al segundo `Promise.all` un quinto elemento `can(ctx, 'commission.manage') ? commissionsQueries.forEvent(ctx, event.id) : Promise.resolve(null)` destructurado como `commission`.
3. En el `map` de `payments`, añade:

```tsx
          available: p.available.toString(),
          refunds: p.refunds.map((f) => ({
            id: f.id,
            amount: f.amount.toString(),
            method: f.method,
            status: f.status,
            refundedOn: localDay(f.refundedAt),
            reason: f.reason,
            void: f.void ? { on: localDay(f.void.at), reason: f.void.reason } : null,
          })),
```

4. Añade las props `canRefund={can(ctx, 'refund.manage')}`, `refundAllowed={['HOLD', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'EXPIRED'].includes(event.status)}` y `overBase={commission?.overBase ?? false}`.

En `src/app/(app)/eventos/[id]/event-detail-view.tsx`:

1. En `ACTION_LABEL` añade `'refund.register': 'Devolución registrada'` y `'refund.void': 'Devolución anulada'`.
2. Añade a las props `canRefund: boolean`, `refundAllowed: boolean`, `overBase: boolean` y pásalas: las dos primeras a `<PaymentsTab … />`.
3. En la cabecera, después de los indicadores de V3a, añade:

```tsx
        {overBase ? (
          <p className="font-semibold text-warning">
            Comisión sobre la base: el contratado bajó de lo ya comisionado. Se ajusta con un asiento
            manual (comisiones, V6).
          </p>
        ) : null}
```

- [ ] **Step 5: Ejecutar y comprobar que pasa**

Run: `pnpm exec playwright test tests/e2e/v3b-devoluciones.spec.ts tests/e2e/v3a-pagos.spec.ts`
Expected: PASS.

- [ ] **Step 6: typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`

```bash
git add "src/app/(app)/eventos/[id]" tests/e2e/v3b-devoluciones.spec.ts
git commit -m "feat(eventos): devolver y anular devolución desde Pagos; aviso de comisión sobre la base

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Precio y Datos editables según estado y rol

**Req/CA:** §4.3 (líneas y datos por estado), I-02b; alcance V3 "Pantallas" (campo "Motivo del cambio" para P/A con pagos o confirmado); CA-25.

**Files:**
- Modify: `src/app/(app)/eventos/[id]/event-detail-view.tsx`, `src/app/(app)/eventos/[id]/actions.ts`, `src/app/(app)/eventos/[id]/page.tsx`
- Test: `tests/e2e/v3b-devoluciones.spec.ts`

**Interfaces:**
- Consumes: `lineChangePolicy`, `nonMonetaryFields`.
- Produces: `addLineAction` lee `reason` e `idempotencyKey`; `removeLineAction(eventId, lineId, idempotencyKey, reason?)`; `updateNonMonetaryAction` solo envía los campos presentes en el formulario. El formulario de Precio genera una clave por envío de "Agregar línea" y una por línea al quitar (Task 7). `EventDetailView` gana `pricePolicy: { editable: boolean; reasonRequired: boolean; message: string | null }` y `dataFields: { editable: boolean; date: boolean; type: boolean }`.

- [ ] **Step 1: Escribir la prueba que falla**

En `tests/e2e/v3b-devoluciones.spec.ts`, añade:

```ts
test('V3b: en un evento confirmado, P/A cambia el precio con motivo; los datos no mueven la fecha', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, { name: 'Cliente Precio', phone: '6645550402', date: '2026-12-27' })
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Datos' }).click()
  await page.getByLabel('Registrar abono ahora').check()
  await page.getByLabel('Importe').fill('4500.00')
  await page.getByRole('button', { name: 'Apartar y abonar' }).click()
  await expect(page.getByText('Confirmado', { exact: true })).toBeVisible()

  await expect(page.getByLabel('Fecha de interés')).toHaveCount(0)
  await page.getByLabel('Asistentes').fill('180')
  await page.getByRole('button', { name: 'Guardar datos' }).click()
  await expect(page.getByLabel('Asistentes')).toHaveValue('180')

  await page.getByRole('tab', { name: 'Precio' }).click()
  await page.getByLabel('Tipo de línea').selectOption('DISCOUNT')
  await page.getByLabel('Descripción').fill('Descuento final')
  await page.getByLabel('Importe (negativo)').fill('-1000.00')
  await page.getByRole('button', { name: 'Agregar línea' }).click()
  await expect(page.getByText('Escribe el motivo del cambio')).toBeVisible()
  await page.getByLabel('Motivo del cambio').fill('Negociación final con el cliente')
  await page.getByRole('button', { name: 'Agregar línea' }).click()
  await expect(page.getByText('Contratado: $14,000.00')).toBeVisible()
})
```

Run: `pnpm exec playwright test tests/e2e/v3b-devoluciones.spec.ts`
Expected: FAIL — en `CONFIRMED` el Detalle muestra Datos y Precio de solo lectura.

- [ ] **Step 2: Acciones**

En `src/app/(app)/eventos/[id]/actions.ts`:

1. En `addLineAction`, cambia la llamada a `quoteEventLine(ctx, eventId, raw as Parameters<typeof quoteEventLine>[2], lineOpts(fd))` y añade arriba del archivo:

```ts
/** Motivo (si lo hay) y la clave idempotente del formulario (§5.5, Task 7). La clave siempre viaja. */
function lineOpts(fd: FormData): { reason?: string; idempotencyKey: string } {
  const reason = String(fd.get('reason') ?? '').trim()
  return { idempotencyKey: String(fd.get('idempotencyKey') ?? ''), ...(reason ? { reason } : {}) }
}
```

2. `removeLineAction` pasa a `export async function removeLineAction(eventId: string, lineId: string, idempotencyKey: string, reason?: string)` y llama `removeEventLine(ctx, eventId, lineId, { idempotencyKey, ...(reason ? { reason } : {}) })`.
3. `updateNonMonetaryAction` solo envía lo que el formulario trae:

```ts
    await eventsService.updateNonMonetary(ctx, eventId, {
      ...(fd.has('interestDate') ? { interestDate: String(fd.get('interestDate') ?? '') || undefined } : {}),
      ...(fd.has('attendees') ? { attendees: fd.get('attendees') ? Number(fd.get('attendees')) : null } : {}),
      ...(fd.has('type') ? { type: String(fd.get('type') ?? '') || null } : {}),
      ...(fd.has('notes') ? { notes: String(fd.get('notes') ?? '') || null } : {}),
    })
```

- [ ] **Step 3: Página**

En `src/app/(app)/eventos/[id]/page.tsx`, importa `lineChangePolicy` (de `@/modules/payments/domain/movements`) y `nonMonetaryFields` (de `@/modules/events/domain/non-monetary`) y calcula:

```tsx
  const policy = lineChangePolicy({ role, status: event.status, collected: balance.collected })
  const dataFields = nonMonetaryFields(role, event.status)
```

y pasa las props:

```tsx
        pricePolicy={
          policy.allowed
            ? { editable: true, reasonRequired: policy.reasonRequired, message: null }
            : { editable: false, reasonRequired: false, message: policy.message }
        }
        dataFields={dataFields}
```

- [ ] **Step 4: Vista**

En `src/app/(app)/eventos/[id]/event-detail-view.tsx`:

1. Props de `EventDetailView`: añade `pricePolicy: { editable: boolean; reasonRequired: boolean; message: string | null }` y `dataFields: { editable: boolean; date: boolean; type: boolean }`. Borra `const editable = event.status === 'DRAFT' || event.status === 'QUOTED'`.
2. En la pestaña Datos, cambia `{editable ? (<Data … event={event} />) : (<DataSummary event={event} />)}` por `{dataFields.editable ? (<Data … event={event} fields={dataFields} />) : (<DataSummary event={event} />)}` (conserva la `key`).
3. `Data` recibe `fields: { date: boolean; type: boolean }`; envuelve el `<label>` de "Fecha de interés" en `{fields.date ? (…) : null}` y el de "Tipo" en `{fields.type ? (…) : null}`.
4. En `<Price … />`, cambia `editable={editable}` por `editable={pricePolicy.editable}` y añade `reasonRequired={pricePolicy.reasonRequired}` y `lockedMessage={pricePolicy.message}`.
5. En `Price`: añade las props `reasonRequired: boolean` y `lockedMessage: string | null`, y el estado `const [reason, setReason] = useState('')`. Justo antes de la `<ul>` de líneas añade:

```tsx
      {lockedMessage ? <p className="mb-3 text-muted-foreground">{lockedMessage}</p> : null}
      {editable && reasonRequired ? (
        <label className="mb-3 grid max-w-md gap-1">
          <span>Motivo del cambio</span>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            className={fieldClass}
          />
          <span className="text-sm text-muted-foreground">
            El evento ya tiene abonos o está confirmado: todo cambio de precio queda auditado con su motivo.
          </span>
        </label>
      ) : null}
```

6. El formulario de agregar de `Price` y el de `Data` usan hoy `<form action={async (fd) => { … }}>`: React 19 vacía los campos no controlados al terminar la acción aunque el servidor responda con error (la misma clase de defecto que C-9), y con el motivo obligatorio el primer error borraría lo capturado. Conviértelos a `onSubmit`, con el mismo cuerpo. Para `Price`:

```tsx
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            const fd = new FormData(form)
            fd.set('kind', kind)
            if (reasonRequired) fd.set('reason', reason)
            // §5.5 (Task 7): la clave se crea en el primer envío y se conserva ante error o fallo de
            // red; solo un éxito la renueva.
            addKeyRef.current ??= crypto.randomUUID()
            fd.set('idempotencyKey', addKeyRef.current)
            setPending(true)
            setAddError(null)
            void addLineAction(event.id, fd)
              .then((result) => {
                if (result.ok) {
                  addKeyRef.current = null
                  form.reset()
                  setReason('')
                } else {
                  setAddError(result.error.message)
                }
              })
              .catch(() => setAddError('No se pudo completar. Revisa tu conexión e inténtalo de nuevo.'))
              .finally(() => setPending(false))
          }}
          className="mt-4 grid max-w-md gap-3"
        >
```

y para `Data`:

```tsx
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        setPending(true)
        setError(null)
        void updateNonMonetaryAction(event.id, fd).then((result) => {
          setPending(false)
          if (!result.ok) setError(result.error.message)
        })
      }}
      className="grid max-w-md gap-3"
    >
```

(`Data` no se reinicia al guardar: la `key` del componente ya lo remonta con los valores nuevos.)

7. Añade a `Price` las referencias de claves (importa `useRef` de `react`):

```tsx
  const addKeyRef = useRef<string | null>(null)
  /** Una clave por línea a quitar; se conserva si falla y se borra al tener éxito (Task 7). */
  const removeKeys = useRef(new Map<string, string>())
```

y reemplaza `handleRemove` por:

```tsx
  async function handleRemove(lineId: string) {
    setRemoveError(null)
    setRemovingId(lineId)
    const key = removeKeys.current.get(lineId) ?? crypto.randomUUID()
    removeKeys.current.set(lineId, key)
    try {
      const result = await removeLineAction(event.id, lineId, key, reasonRequired ? reason : undefined)
      if (result.ok) {
        removeKeys.current.delete(lineId)
        setReason('')
      } else {
        setRemoveError(result.error.message)
      }
    } catch {
      setRemoveError('No se pudo completar. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setRemovingId(null)
    }
  }
```

- [ ] **Step 5: Ejecutar y comprobar que pasa**

Run: `pnpm exec playwright test tests/e2e/v3b-devoluciones.spec.ts tests/e2e/v3a-pagos.spec.ts tests/e2e/quick-capture.spec.ts tests/e2e/v2-correcciones.spec.ts`
Expected: PASS. Si un recorrido de V2 esperaba Datos o Precio de solo lectura en `HOLD`, actualízalo a la regla de §4.3 en ese mismo archivo y dilo en el informe.

- [ ] **Step 6: typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`

```bash
git add "src/app/(app)/eventos/[id]" tests/e2e/v3b-devoluciones.spec.ts
git commit -m "feat(eventos): Precio y Datos editables según estado y rol, con motivo (§4.3)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Pestaña Pagos de la ficha del cliente

**Req/CA:** §7.2 (ficha con Datos · Citas · Eventos · Pagos en alcance), D-20; alcance V3 decisión 9; CA-25.

**Files:**
- Modify: `src/app/(app)/clientes/[id]/page.tsx`
- Test: `tests/e2e/v3b-devoluciones.spec.ts`

**Interfaces:**
- Consumes: `paymentsQueries.listForCustomer`.

- [ ] **Step 1: Escribir la prueba que falla**

En `tests/e2e/v3b-devoluciones.spec.ts`, añade `import { withPgClient } from '../helpers/db'` y:

```ts
test('V3b: la ficha del cliente lista sus abonos con enlace al evento', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, { name: 'Cliente Ficha Pagos', phone: '6645550403', date: '2026-12-28' })
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Datos' }).click()
  await page.getByLabel('Registrar abono ahora').check()
  await page.getByLabel('Importe').fill('2000.00')
  await page.getByRole('button', { name: 'Apartar y abonar' }).click()
  await expect(page.getByText('Apartado', { exact: true })).toBeVisible()

  const customerId = await withPgClient(async (c) => {
    const r = await c.query<{ id: string }>(`SELECT id FROM customers WHERE phone = '6645550403'`)
    return r.rows[0]!.id
  })
  await page.goto(`/clientes/${customerId}`)
  await expect(page.getByText('Sin abonos en tus salones.')).toHaveCount(0)
  const row = page.getByRole('link', { name: /\$2,000\.00/ })
  await expect(row).toBeVisible()
  await row.click()
  await expect(page.getByRole('heading', { name: 'Cliente Ficha Pagos' })).toBeVisible()
})
```

Run: `pnpm exec playwright test tests/e2e/v3b-devoluciones.spec.ts`
Expected: FAIL — la ficha dice "Disponible en una próxima entrega." en Pagos.

- [ ] **Step 2: Implementar**

En `src/app/(app)/clientes/[id]/page.tsx`:

1. Imports: `import { paymentsQueries } from '@/modules/payments/queries'`, `import { formatMoney } from '@/lib/money'` y `formatShortDate` de `@/lib/calendar-format`.
2. Después de `const { customer, events } = found`, añade `const payments = await paymentsQueries.listForCustomer(ctx, customer.id)`.
3. Reemplaza el párrafo "Disponible en una próxima entrega." que sigue al `<h2 …>Pagos</h2>` por:

```tsx
      {payments.length === 0 ? (
        <p className="text-muted-foreground">Sin abonos en tus salones.</p>
      ) : (
        <ul>
          {payments.map((p) => {
            const paidOn = instantToLocal(p.paidAt, p.timeZone).date
            const reversed = p.status === 'REVERSED'
            return (
              <li key={p.id} className="border-t border-border">
                <Link href={`/eventos/${p.eventId}`} className="flex min-h-11 flex-col justify-center py-2">
                  <span className="flex items-baseline justify-between gap-3">
                    <span>{formatShortDate(paidOn as LocalDate)}</span>
                    <span className={`whitespace-nowrap tabular-nums ${reversed ? 'line-through' : ''}`}>
                      {formatMoney(p.amount)}
                    </span>
                  </span>
                  <span className="text-sm text-muted-foreground" style={{ overflowWrap: 'anywhere' }}>
                    Evento del {formatShortDate(p.eventDate as LocalDate)} · {p.venueName}
                    {reversed ? ' · Anulado' : ''}
                    {p.refunded > 0n ? ` · Devuelto ${formatMoney(p.refunded)}` : ''}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
```

(`instantToLocal`, `LocalDate` y `Link` ya están importados en esta página.)

- [ ] **Step 3: Ejecutar y comprobar que pasa**

Run: `pnpm exec playwright test tests/e2e/v3b-devoluciones.spec.ts tests/e2e/layout-mobile.spec.ts`
Expected: PASS.

- [ ] **Step 4: typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`

```bash
git add "src/app/(app)/clientes/[id]/page.tsx" tests/e2e/v3b-devoluciones.spec.ts
git commit -m "feat(clientes): pestaña Pagos de la ficha con abonos en alcance (D-20)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Puerta de V3 completa y revisión renderizada con los tres roles (CA-25)

**Req/CA:** AGENTS.md "Comandos de verificación" e "Inicio y cierre de cada tarea"; alcance V3 "Pruebas y criterios de cierre — V3b"; CA-12, CA-16, CA-17, CA-25. El ejecutor **no** edita `docs/status.md`.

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

Expected: todo en verde. `pnpm test` incluye `non-monetary`; `pnpm test:db` incluye `refunds-schema`, `register-refund`, `void-refund`, `line-changes`, `line-idempotency`, `ca12-commissions`; `pnpm test:e2e` incluye `v3b-devoluciones`.

- [ ] **Step 2: Comprobaciones de alcance**

Run: `ls prisma/migrations` → exactamente una carpeta nueva respecto a V3a (`<timestamp>_v3b_refunds`).

Run: `pnpm prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma` → `No difference detected.`

Run: `grep -rln "withIdempotency" src/usecases` → además de los de V3a, `quote-event-line.ts`, `register-refund.ts` y `void-refund.ts`.

Run: `grep -n "catalogQueries" src/usecases/quote-event-line.ts` → sin coincidencias (el precio se lee dentro de la transacción).

Run: `grep -rn "from '@/modules/commissions" src/modules/payments src/modules/events src/modules/scheduling` → sin coincidencias.

Run: `grep -rn "Disponible en una próxima entrega" "src/app/(app)/clientes" "src/app/(app)/eventos"` → solo Citas de la ficha y Documentos del Detalle.

- [ ] **Step 3: Revisión renderizada (CA-25)**

Con `pnpm dev` y los mismos usuarios de V3a (propietario; administrador y vendedora en el salón A; salón B sin ellos). Datos en A: un confirmado con un abono de $4,500.00 y una devolución vigente de $1,000.00; otro con una devolución anulada; un apartado sin abonos; un apartado con abono; un confirmado con descuento posterior que deja `comisionSobreBase`; un cliente con eventos en A y en B y 10 abonos. Recorre en **390×844** y **≥ 1280**; anota carga, error, vacío y contenido extenso.

| Rol | Pantalla | Qué comprobar |
|---|---|---|
| Vendedora | Detalle → Pagos | Devoluciones listadas bajo su abono; sin "Devolver de este abono" ni "Anular devolución" |
| Vendedora | Precio en apartado sin abonos | Agrega de catálogo sin motivo; sin "Importe libre" |
| Vendedora | Precio en apartado con abono y en confirmado | Mensaje "Con abonos o con el evento confirmado, solo un administrador cambia el precio." y sin formulario |
| Vendedora | Datos en confirmado | Asistentes y notas editables; sin fecha ni tipo |
| Administrador | Detalle → Pagos | "Devolver de este abono" con disponible, método, fecha y motivo; exceder el disponible muestra el error y conserva lo escrito; "Anular abono" con devolución vigente muestra "tiene devoluciones vigentes"; "Anular devolución de $…" con confirmación |
| Administrador | Precio en confirmado | "Motivo del cambio"; sin motivo, "Escribe el motivo del cambio"; con motivo, el contratado cambia y el Historial muestra el motivo |
| Administrador / Propietario | Cabecera con `comisionSobreBase` | "Comisión sobre la base: …"; la vendedora no la ve |
| Propietario | Ficha del cliente → Pagos | Abonos de A y B con enlace; vendedora del salón A solo ve los de A y ningún conteo de B |
| Todos | Historial | "Devolución registrada", "Devolución anulada" con motivo |

- [ ] **Step 4: Informe al coordinador**

Devuelve (sin editar `docs/status.md`): `git log --oneline <base>..HEAD`, salida resumida de los Steps 1–2, la tabla del Step 3 llena y estas notas:

1. **Cierre de V3:** CA-3 (con pagos), CA-4, CA-12 (salvo `payCommission`), CA-16 (a, b, d, e), CA-17 y el tramo de CA-11 de V3. Los indicadores de pendientes para Inicio quedan calculados y esperan a V7.
2. **Cambio de regla anotado:** dos casos de `tests/db/v1-mutations-lock.test.ts` pasaron de "falla" a "espera el candado y conserva HOLD", porque §4.3 permite cambiar líneas en `HOLD` sin abonos.
3. **Precisión frente al alcance:** en `CONFIRMED`, V cambia asistentes y notas, no el tipo (spec §4.3, "solo comentarios y asistentes").
4. **Nuevos códigos de error:** `REFUND_EXCEEDS_AVAILABLE`, `REFUND_NOT_ALLOWED_IN_STATE`, `REFUND_VOIDED`, `PAYMENT_HAS_REFUNDS`, `LINE_CHANGE_REASON_REQUIRED`.
5. **Scopes nuevos de §5.5 para anotar en el spec:** `event.line.add` y `event.line.remove` (agregar y quitar líneas idempotentes, Task 7); el precio de catálogo se lee con `FOR SHARE` dentro de la transacción.
6. **Para V6:** `MANUAL_ADJ` para corregir `comisionSobreBase`, `payCommission`/`PAYOUT`, vista `cash_movements` y pantalla Cobros.
