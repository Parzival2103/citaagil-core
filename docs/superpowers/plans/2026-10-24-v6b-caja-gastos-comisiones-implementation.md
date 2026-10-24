# V6b Caja, gastos y comisiones — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cobros muestra la caja como vista de los hechos ya registrados, el Propietario y el Administrador registran y anulan gastos, y las comisiones tienen pantalla, ajuste manual, pago al vendedor y anulación de ese pago, con el 10 % por defecto en Equipo.

**Architecture:** Una migración crea `expenses`, `expense_voids`, `commission_payments`, `commission_payment_voids` y la vista SQL `cash_movements`. El módulo nuevo `src/modules/expenses/` escribe solo sus tablas. `src/modules/commissions/` escribe asientos y pagos de comisión. `src/modules/reports/` solo lee la vista con `$queryRaw` y el filtro de alcance. Los casos de uso en `src/usecases/` toman el candado (`events` para gasto de evento y ajuste; `"user"` para pagar y anular un pago de comisión).

**Tech Stack:** El de V0–V6a. Prisma 7.10.0 exacto. Sin dependencias nuevas. Dinero en `bigint` centavos. Tiempo solo por `src/lib/time`.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r7) y el alcance `docs/superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md`. Si el plan y el alcance discrepan, manda el alcance; si el alcance y el spec discrepan, manda el spec.

## Global Constraints

- Una sola entrega, una rama `v6b-caja-gastos-comisiones`, una migración, una puerta. El usuario lo decidió el 2026-10-24. No se parte en V6c.
- Dos pausas de revisión del coordinador: después de la Task 9 (antes de pantallas) y después de la Task 13 (antes de Comisiones). El ejecutor no las salta.
- `src/modules/<m>` no importa `service.ts` de otro módulo. `reports` puede leer cualquier tabla. Los casos de uso coordinan con la misma `tx`.
- `authorize(ctx, action, venueId?)` en cada vía. `venueId` nulo es ámbito global y solo pasa `inScope` si `venueIds === 'ALL'`.
- Mutaciones monetarias: `withIdempotency` dentro de la transacción, después del candado. Auditoría en la misma transacción.
- Importes: `parseMoney` / `formatMoney`. Prohibido `number` para dinero salvo el formateo.
- Fechas: `resolveEffectiveDate` de `src/modules/payments/domain/movements.ts` (hoy o pasado, nunca futura, 12:00 locales si es pasada). Zona del evento, o `Company.timeZone` si no hay evento.
- Español en la interfaz. Táctil ≥ 44 px. Éxito solo tras la respuesta del servidor. Sin hex de marca en componentes.
- No editar migraciones ya aplicadas. La de esta entrega es nueva.
- Commits `feat|fix|test|docs(scope): …` solo de los archivos de la tarea. No incluir `ventas/` ni el archivo `-`.
- Un subagente no reescribe `AGENTS.md`, `docs/status.md` ni este plan.

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `src/modules/reports/domain/cash.ts` | Signo, etiqueta y totales. Puro, sin BD. |
| `src/modules/commissions/domain/entries.ts` | Añade `manualAdj`, `payoutEntry`, `sellerBalance`. |
| `src/modules/expenses/` | Dueño de `Expense` y `ExpenseVoid`. |
| `src/modules/reports/queries.ts` | Lee `cash_movements` con alcance. |
| `src/usecases/register-expense.ts` `void-expense.ts` | Gasto con candado de evento, o de salón, o general. |
| `src/usecases/adjust-commission.ts` `pay-commission.ts` `void-commission-payment.ts` | Comisión. |
| `src/app/(app)/cobros/` | Pestañas Movimientos, Por día, Por revisar. |
| `src/app/(app)/comisiones/` | Pantalla por rol. |
| `prisma/migrations/<ts>_v6b_cash_expenses_commissions/` | Única migración. |

---

### Task 1: Dominio de caja y de asientos nuevos

**Files:**
- Create: `src/modules/reports/domain/cash.ts`
- Modify: `src/modules/commissions/domain/entries.ts`
- Test: `tests/unit/cash-movements.test.ts`, `tests/unit/commission-entries.test.ts`

**Interfaces:**
- Consumes: `Cents` de `@/lib/money`. `EntryDraft` ya existe; esta tarea amplía `EntryKind` a `'ACCRUAL' | 'REVERSAL' | 'REFUND_ADJ' | 'MANUAL_ADJ' | 'PAYOUT'`.
- Produces:
  - `export type CashSource = 'PAYMENT' | 'PAYMENT_REVERSAL' | 'REFUND' | 'REFUND_VOID' | 'EXPENSE' | 'EXPENSE_VOID' | 'COMMISSION_PAYMENT' | 'COMMISSION_PAYMENT_VOID'`
  - `export function movementSign(source: CashSource): 1 | -1`
  - `export function movementLabel(row: { source: CashSource; category: ExpenseCategory | null; beneficiaryName: string | null }): string`
  - `export type ExpenseCategory = 'STAFF' | 'EVENT_SUPPLIERS' | 'MAINTENANCE' | 'UTILITIES' | 'SUPPLIES' | 'RENT' | 'ADVERTISING' | 'OTHER'`
  - `export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string>`
  - `export function monthTotals(rows: readonly { signedAmount: Cents; method: 'CASH' | 'TRANSFER' | 'OTHER' }[]): { inflows: Cents; outflows: Cents; net: Cents; byMethod: Record<'CASH' | 'TRANSFER' | 'OTHER', { inflows: Cents; outflows: Cents; net: Cents }> }`
  - `export function collectedInPeriod(rows: readonly { source: CashSource; signedAmount: Cents }[]): Cents` — suma solo `PAYMENT`, `PAYMENT_REVERSAL`, `REFUND` y `REFUND_VOID`. No resta gastos ni comisiones.
  - `export function manualAdj(p: { beneficiaryUserId: string; rateBps: number; amount: Cents }): EntryDraft` con `baseAmount: 0n` y `kind: 'MANUAL_ADJ'`. Lanza si `amount === 0n`.
  - `export function payoutEntry(p: { beneficiaryUserId: string; amount: Cents }): EntryDraft` — `kind: 'PAYOUT'`, `amount: -p.amount`, `baseAmount: 0n`, `rateBps: 0`.
  - `export function sellerBalance(entries: readonly { amount: Cents }[]): Cents`

- [ ] **Step 1: Write the failing test**

`tests/unit/cash-movements.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  collectedInPeriod,
  movementLabel,
  movementSign,
  monthTotals,
} from '@/modules/reports/domain/cash'

describe('caja', () => {
  it('firma cada origen', () => {
    expect(movementSign('PAYMENT')).toBe(1)
    expect(movementSign('PAYMENT_REVERSAL')).toBe(-1)
    expect(movementSign('REFUND')).toBe(-1)
    expect(movementSign('REFUND_VOID')).toBe(1)
    expect(movementSign('EXPENSE')).toBe(-1)
    expect(movementSign('EXPENSE_VOID')).toBe(1)
    expect(movementSign('COMMISSION_PAYMENT')).toBe(-1)
    expect(movementSign('COMMISSION_PAYMENT_VOID')).toBe(1)
  })

  it('etiqueta en español, con signo que no depende del color', () => {
    expect(movementLabel({ source: 'PAYMENT', category: null, beneficiaryName: null })).toBe('Abono')
    expect(movementLabel({ source: 'PAYMENT_REVERSAL', category: null, beneficiaryName: null })).toBe(
      'Anulación de abono',
    )
    expect(movementLabel({ source: 'REFUND', category: null, beneficiaryName: null })).toBe('Devolución')
    expect(movementLabel({ source: 'REFUND_VOID', category: null, beneficiaryName: null })).toBe(
      'Anulación de devolución',
    )
    expect(movementLabel({ source: 'EXPENSE', category: 'MAINTENANCE', beneficiaryName: null })).toBe(
      'Gasto · Mantenimiento',
    )
    expect(movementLabel({ source: 'EXPENSE_VOID', category: 'MAINTENANCE', beneficiaryName: null })).toBe(
      'Anulación de gasto',
    )
    expect(
      movementLabel({ source: 'COMMISSION_PAYMENT', category: null, beneficiaryName: 'Ana' }),
    ).toBe('Pago de comisión · Ana')
    expect(
      movementLabel({ source: 'COMMISSION_PAYMENT_VOID', category: null, beneficiaryName: 'Ana' }),
    ).toBe('Anulación de pago de comisión')
  })

  it('separa entradas, salidas y cobros del mes', () => {
    const rows = [
      { source: 'PAYMENT' as const, signedAmount: 200_000n, method: 'CASH' as const },
      { source: 'EXPENSE' as const, signedAmount: -50_000n, method: 'CASH' as const },
      { source: 'PAYMENT' as const, signedAmount: 300_000n, method: 'TRANSFER' as const },
    ]
    const totals = monthTotals(rows)
    expect(totals.inflows).toBe(500_000n)
    expect(totals.outflows).toBe(50_000n)
    expect(totals.net).toBe(450_000n)
    expect(totals.byMethod.CASH).toEqual({ inflows: 200_000n, outflows: 50_000n, net: 150_000n })
    expect(collectedInPeriod(rows)).toBe(500_000n)
  })
})
```

En `tests/unit/commission-entries.test.ts` añade:

```ts
it('el ajuste manual no consume base y el pago resta el saldo', () => {
  const adj = manualAdj({ beneficiaryUserId: 'u', rateBps: 1000, amount: -10_000n })
  expect(adj).toMatchObject({ kind: 'MANUAL_ADJ', baseAmount: 0n, amount: -10_000n })
  expect(() => manualAdj({ beneficiaryUserId: 'u', rateBps: 1000, amount: 0n })).toThrow(/distinto de cero/)
  const pay = payoutEntry({ beneficiaryUserId: 'u', amount: 24_000n })
  expect(pay).toEqual({
    kind: 'PAYOUT',
    beneficiaryUserId: 'u',
    rateBps: 0,
    amount: -24_000n,
    baseAmount: 0n,
  })
  expect(sellerBalance([{ amount: 45_000n }, pay, { amount: 24_000n }])).toBe(45_000n)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- cash-movements commission-entries`
Expected: FAIL, `movementSign` / `manualAdj` no exportados.

- [ ] **Step 3: Write minimal implementation**

`movementSign` es un mapa literal de los ocho orígenes. `movementLabel` usa `EXPENSE_CATEGORY_LABEL`: Personal, Proveedores del evento, Mantenimiento, Servicios, Compras e insumos, Renta, Publicidad, Otro. `monthTotals` suma `signedAmount > 0` como entrada y el valor absoluto de los negativos como salida. `collectedInPeriod` suma solo las filas cuyo `source` es `PAYMENT`, `PAYMENT_REVERSAL`, `REFUND` o `REFUND_VOID`. `manualAdj` lanza `ValidationError('El importe debe ser distinto de cero', 'amount')` si el importe es 0.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- cash-movements commission-entries`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/reports/domain/cash.ts src/modules/commissions/domain/entries.ts tests/unit/cash-movements.test.ts tests/unit/commission-entries.test.ts
git commit -m "feat(caja): signo, etiquetas y saldo de comisión"
```

---

### Task 2: Migración

**Files:**
- Modify: `prisma/schema.prisma` (modelos de abajo y relaciones en `User`, `Event`, `Venue`)
- Create: `prisma/migrations/<timestamp>_v6b_cash_expenses_commissions/migration.sql` (Prisma la genera; se le añade el SQL manual)
- Test: `tests/db/v6b-schema.test.ts`

**Interfaces:**
- Consumes: nada de Task 1 (la vista no etiqueta).
- Produces: tablas `expenses`, `expense_voids`, `commission_payments`, `commission_payment_voids`; vista `cash_movements` con columnas `source`, `source_id`, `sign`, `amount`, `signed_amount`, `effective_at`, `recorded_at`, `method`, `venue_id`, `event_id`, `by_id`, `category`, `concept`, `beneficiary_name`, `fact_status`. `commission_entries.event_id` nulo. `CommissionSourceType` añade `MANUAL`, `COMMISSION_PAYMENT`, `COMMISSION_PAYMENT_VOID`. `users.default_commission_bps` default 1000.

Modelos que se añaden a `schema.prisma` (Prisma genera el `CREATE TABLE`; el SQL manual va después):

```prisma
enum ExpenseCategory {
  STAFF
  EVENT_SUPPLIERS
  MAINTENANCE
  UTILITIES
  SUPPLIES
  RENT
  ADVERTISING
  OTHER
}

enum ExpenseStatus {
  POSTED
  VOIDED
}

enum CommissionPaymentStatus {
  POSTED
  VOIDED
}

model Expense {
  id           String          @id @default(uuid(7))
  amount       BigInt
  category     ExpenseCategory
  method       PaymentMethod
  spentAt      DateTime        @map("spent_at")
  recordedAt   DateTime        @default(now()) @map("recorded_at")
  venueId      String?         @map("venue_id")
  eventId      String?         @map("event_id")
  concept      String
  supplierName String?         @map("supplier_name")
  note         String?
  byId         String          @map("by_id")
  status       ExpenseStatus   @default(POSTED)
  venue        Venue?          @relation(fields: [venueId], references: [id])
  event        Event?          @relation(fields: [eventId, venueId], references: [id, venueId])
  by           User            @relation("ExpenseBy", fields: [byId], references: [id])
  void         ExpenseVoid?

  @@index([spentAt])
  @@index([eventId])
  @@map("expenses")
}

model ExpenseVoid {
  id        String   @id @default(uuid(7))
  expenseId String   @unique @map("expense_id")
  reason    String
  byId      String   @map("by_id")
  at        DateTime @default(now())
  expense   Expense  @relation(fields: [expenseId], references: [id])
  by        User     @relation("ExpenseVoidBy", fields: [byId], references: [id])

  @@index([at])
  @@map("expense_voids")
}

model CommissionPayment {
  id                String                  @id @default(uuid(7))
  beneficiaryUserId String                  @map("beneficiary_user_id")
  amount            BigInt
  method            PaymentMethod
  paidAt            DateTime                @map("paid_at")
  recordedAt        DateTime                @default(now()) @map("recorded_at")
  note              String?
  byId              String                  @map("by_id")
  status            CommissionPaymentStatus @default(POSTED)
  beneficiary       User                    @relation("CommissionPaymentBeneficiary", fields: [beneficiaryUserId], references: [id])
  by                User                    @relation("CommissionPaymentBy", fields: [byId], references: [id])
  void              CommissionPaymentVoid?

  @@index([paidAt])
  @@index([beneficiaryUserId])
  @@map("commission_payments")
}

model CommissionPaymentVoid {
  id                  String            @id @default(uuid(7))
  commissionPaymentId String            @unique @map("commission_payment_id")
  reason              String
  byId                String            @map("by_id")
  at                  DateTime          @default(now())
  payment             CommissionPayment @relation(fields: [commissionPaymentId], references: [id])
  by                  User              @relation("CommissionPaymentVoidBy", fields: [byId], references: [id])

  @@index([at])
  @@map("commission_payment_voids")
}
```

En `CommissionEntry`, `eventId` pasa a `String?` y la relación a `Event?`. En `CommissionSourceType` se añaden los tres valores. En `User`, `defaultCommissionBps Int @default(1000)`.

`Event` necesita `@@unique([id, venueId])` ya existente para la FK compuesta. No crear otro unique.

- [ ] **Step 1: Write the failing test**

`tests/db/v6b-schema.test.ts` inserta, con SQL, un gasto y comprueba:

```ts
it('rechaza editar el importe de un gasto y borrar su anulación', async () => {
  await expect(
    prisma.$executeRaw`UPDATE expenses SET amount = 1 WHERE id = ${expenseId}`,
  ).rejects.toThrow(/I-03/)
  await expect(
    prisma.$executeRaw`DELETE FROM expense_voids WHERE expense_id = ${expenseId}`,
  ).rejects.toThrow(/I-10/)
})

it('rechaza un gasto de evento con otro salón y un devengo sin evento', async () => {
  await expect(
    prisma.$executeRaw`INSERT INTO expenses (id, amount, category, method, spent_at, concept, by_id, venue_id, event_id)
      VALUES (${crypto.randomUUID()}, 100, 'RENT', 'CASH', now(), 'x', 'u-owner', ${otherVenueId}, ${eventId})`,
  ).rejects.toThrow()
  await expect(
    prisma.$executeRaw`INSERT INTO commission_entries (id, beneficiary_user_id, rate_bps, kind, amount, base_amount, source_type, source_id)
      VALUES (${crypto.randomUUID()}, 'u-seller', 1000, 'ACCRUAL', 0, 0, 'PAYMENT', ${crypto.randomUUID()})`,
  ).rejects.toThrow(/event_id/)
})
```

El arreglo del test crea antes, por Prisma, el evento, el gasto `POSTED` y su `ExpenseVoid`, y un `PAYOUT` con `eventId: null` y `sourceType: 'COMMISSION_PAYMENT'` que sí se inserta.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- v6b-schema`
Expected: FAIL porque las tablas no existen.

- [ ] **Step 3: Write minimal implementation**

```bash
pnpm prisma migrate dev --create-only --name v6b_cash_expenses_commissions
```

Al final de esa `migration.sql`, añadir (no reemplazar el `CREATE TABLE` de Prisma):

```sql
ALTER TABLE expenses ADD CONSTRAINT expenses_amount_positive CHECK (amount > 0);
ALTER TABLE expenses ADD CONSTRAINT expenses_event_has_venue CHECK (event_id IS NULL OR venue_id IS NOT NULL);
ALTER TABLE commission_payments ADD CONSTRAINT commission_payments_amount_positive CHECK (amount > 0);
ALTER TABLE commission_entries ADD CONSTRAINT commission_entries_event_required CHECK (
  (event_id IS NULL) = (source_type::text IN ('COMMISSION_PAYMENT', 'COMMISSION_PAYMENT_VOID'))
);
ALTER TABLE "user" ALTER COLUMN default_commission_bps SET DEFAULT 1000;

CREATE INDEX expenses_spent_at_idx ON expenses (spent_at);
CREATE INDEX payment_reversals_at_idx ON payment_reversals (at);
CREATE INDEX refunds_refunded_at_idx ON refunds (refunded_at);
CREATE INDEX refund_voids_at_idx ON refund_voids (at);
CREATE INDEX payments_paid_at_idx ON payments (paid_at);
```

Los índices que Prisma ya haya creado no se duplican: si `migrate dev` ya emitió `expenses_spent_at_idx`, no lo repitas. Los triggers copian el estilo de `payments_guard` de `20261023183000_v6a_payment_review`: `expenses` y `commission_payments` rechazan con `RAISE EXCEPTION 'I-03: …' USING ERRCODE = 'P0001'` cualquier cambio que no sea `POSTED → VOIDED` en `status`, y el `DELETE`. `expense_voids` y `commission_payment_voids` rechazan `UPDATE` y `DELETE` con `'I-10:'`.

La vista. Las comparaciones de enum nuevo van como `::text` (PostgreSQL no deja usar el valor recién agregado en la misma transacción):

```sql
CREATE VIEW cash_movements AS
SELECT 'PAYMENT'::text AS source, p.id AS source_id, 1 AS sign, p.amount AS amount,
       p.amount AS signed_amount, p.paid_at AS effective_at, p.recorded_at AS recorded_at,
       p.method::text AS method, e.venue_id, p.event_id, p.registered_by_id AS by_id,
       NULL::text AS category, NULL::text AS concept, NULL::text AS beneficiary_name,
       p.status::text AS fact_status
FROM payments p JOIN events e ON e.id = p.event_id
WHERE p.status::text IN ('POSTED', 'REVERSED')
UNION ALL
SELECT 'PAYMENT_REVERSAL', r.id, -1, p.amount, -p.amount, r.at, r.at, p.method::text,
       e.venue_id, p.event_id, r.by_id, NULL, NULL, NULL, 'POSTED'
FROM payment_reversals r
JOIN payments p ON p.id = r.payment_id
JOIN events e ON e.id = p.event_id
UNION ALL
SELECT 'REFUND', f.id, -1, f.amount, -f.amount, f.refunded_at, f.recorded_at, f.method::text,
       e.venue_id, f.event_id, f.by_id, NULL, NULL, NULL, f.status::text
FROM refunds f JOIN events e ON e.id = f.event_id
WHERE f.status::text IN ('POSTED', 'VOIDED')
UNION ALL
SELECT 'REFUND_VOID', v.id, 1, f.amount, f.amount, v.at, v.at, f.method::text,
       e.venue_id, f.event_id, v.by_id, NULL, NULL, NULL, 'POSTED'
FROM refund_voids v
JOIN refunds f ON f.id = v.refund_id
JOIN events e ON e.id = f.event_id
UNION ALL
SELECT 'EXPENSE', x.id, -1, x.amount, -x.amount, x.spent_at, x.recorded_at, x.method::text,
       x.venue_id, x.event_id, x.by_id, x.category::text, x.concept, NULL, x.status::text
FROM expenses x
WHERE x.status::text IN ('POSTED', 'VOIDED')
UNION ALL
SELECT 'EXPENSE_VOID', v.id, 1, x.amount, x.amount, v.at, v.at, x.method::text,
       x.venue_id, x.event_id, v.by_id, x.category::text, x.concept, NULL, 'POSTED'
FROM expense_voids v JOIN expenses x ON x.id = v.expense_id
UNION ALL
SELECT 'COMMISSION_PAYMENT', c.id, -1, c.amount, -c.amount, c.paid_at, c.recorded_at, c.method::text,
       NULL, NULL, c.by_id, NULL, NULL, u.name, c.status::text
FROM commission_payments c JOIN "user" u ON u.id = c.beneficiary_user_id
WHERE c.status::text IN ('POSTED', 'VOIDED')
UNION ALL
SELECT 'COMMISSION_PAYMENT_VOID', v.id, 1, c.amount, c.amount, v.at, v.at, c.method::text,
       NULL, NULL, v.by_id, NULL, NULL, u.name, 'POSTED'
FROM commission_payment_voids v
JOIN commission_payments c ON c.id = v.commission_payment_id
JOIN "user" u ON u.id = c.beneficiary_user_id;
```

`PENDING_REVIEW` y `REJECTED` no entran: el `WHERE` de pagos solo lista `POSTED` y `REVERSED`.

No declarar la vista en `schema.prisma`. Al terminar:

```bash
pnpm prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma
```

Si la única diferencia es `DROP VIEW cash_movements`, se anota en el informe de la tarea y la puerta la acepta. Cualquier otra diferencia se corrige en esta tarea. No activar la función preliminar `views` de Prisma.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- v6b-schema && pnpm typecheck`
Expected: PASS. `typecheck` en verde (las relaciones nuevas compilan).

- [ ] **Step 5: Commit**

```bash
git add prisma/schema.prisma prisma/migrations tests/db/v6b-schema.test.ts
git commit -m "feat(caja): gastos, pagos de comisión y vista de movimientos"
```

---

### Task 3: Permiso de caja

**Files:**
- Modify: `src/lib/authz.ts`
- Test: `tests/unit/authz.test.ts` (el archivo que ya cubre la matriz; si el nombre difiere, el que importa `can` de `@/lib/authz`)

**Interfaces:**
- Produces: acción `'cash.read'` en `Action`, dentro de `ADMIN_PLUS` (P y A la tienen; V no).

- [ ] **Step 1: Write the failing test**

```ts
it('la caja la ven el propietario y el administrador, no el vendedor', () => {
  expect(can(owner, 'cash.read')).toBe(true)
  expect(can(adminOf('v1'), 'cash.read')).toBe(true)
  expect(can(sellerOf('v1'), 'cash.read')).toBe(false)
})
```

Usa los `Ctx` que ese archivo ya construye. Si no exporta helpers, arma `{ actor: { kind: 'user', id: 'u', role, name: 'n' }, venueIds }` ahí mismo.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- authz`
Expected: FAIL, `'cash.read'` no está en `Action`.

- [ ] **Step 3: Write minimal implementation**

Añade `'cash.read'` al union `Action` y al array `ADMIN_PLUS`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- authz && pnpm typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/authz.ts tests/unit/authz.test.ts
git commit -m "feat(caja): permiso cash.read"
```

---

### Task 4: Registrar y anular un gasto sin evento

**Files:**
- Create: `src/modules/expenses/schemas.ts`, `src/modules/expenses/service.ts`
- Test: `tests/db/expenses-service.test.ts`

**Interfaces:**
- Consumes: `resolveEffectiveDate` (`src/modules/payments/domain/movements.ts`), `authorize`, `inScope`, `assertModule` (`src/modules/appearance/service.ts`), `parseEnabledModules`.
- Produces:
  - `registerExpenseSchema` con `idempotencyKey`, `amount` string, `category` enum de Task 1, `method` `CASH|TRANSFER|OTHER`, `spentOn` fecha opcional, `concept` 1–160, `supplierName` opcional ≤120, `note` opcional ≤500, `venueId` opcional, `eventId` ausente en esta tarea.
  - `expensesService.register(tx, input: { amount: Cents; category; method; spentAt: Date; venueId: string | null; eventId: null; concept: string; supplierName: string | null; note: string | null; byId: string }): Promise<{ expenseId: string }>`
  - `expensesService.void(tx, input: { expenseId: string; reason: string; byId: string }): Promise<{ voidId: string }>`
  - `export async function registerExpense(ctx, raw): Promise<{ expenseId: string }>` en `src/usecases/register-expense.ts` para el caso sin `eventId`. El caso con `eventId` es la Task 5; esta función rechaza `eventId` con `ValidationError('El gasto de un evento se registra desde el evento', 'eventId')`.

- [ ] **Step 1: Write the failing test**

```ts
it('el administrador registra un gasto de su salón y no uno general', async () => {
  const venue = await seedVenue()
  const created = await registerExpense(adminOf(venue.id), {
    idempotencyKey: 'k1',
    amount: '850',
    category: 'MAINTENANCE',
    method: 'CASH',
    concept: 'Reparación del aire acondicionado',
    supplierName: 'Clima Norte',
    venueId: venue.id,
  })
  const row = await prisma.expense.findUniqueOrThrow({ where: { id: created.expenseId } })
  expect(row.amount).toBe(85_000n)
  expect(row.venueId).toBe(venue.id)
  await expect(
    registerExpense(adminOf(venue.id), {
      idempotencyKey: 'k2',
      amount: '100',
      category: 'ADVERTISING',
      method: 'TRANSFER',
      concept: 'Anuncios',
    }),
  ).rejects.toThrow(/alcance|permiso/)
})

it('el propietario registra un gasto general y la misma clave no lo duplica', async () => {
  const input = {
    idempotencyKey: 'g1',
    amount: '1200',
    category: 'ADVERTISING' as const,
    method: 'TRANSFER' as const,
    concept: 'Anuncios del mes',
  }
  const a = await registerExpense(owner, input)
  const b = await registerExpense(owner, input)
  expect(b.expenseId).toBe(a.expenseId)
  expect(await prisma.expense.count()).toBe(1)
})
```

`resetScheduling()` al inicio de cada test. Fecha futura `'2099-01-01'` en `spentOn` lanza `PAID_AT_INVALID`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- expenses-service`
Expected: FAIL, módulo ausente.

- [ ] **Step 3: Write minimal implementation**

Sin `eventId`: si no hay `venueId`, `authorize(ctx, 'expense.general')` y `assertModule(..., 'expenses')`. Si hay `venueId`, `authorize(ctx, 'expense.venue', venueId)`. `spentAt = resolveEffectiveDate({ role, date: spentOn ?? null, timeZone: company.timeZone, now: new Date() })`. `withTx` → `withIdempotency` scope `expense.register`, request `{ amount, category, method, spentOn, venueId: venueId ?? null, eventId: null, concept, supplierName, note }`. Auditoría `action: 'expense.void'` no; `action: 'expense.register'`, `entity: 'Expense'`.

`void` de esta tarea vive en `voidExpense(ctx, expenseId, raw)` en `src/usecases/void-expense.ts`: carga el gasto; si `eventId` no es nulo, esta función no lo anula (lo hará la Task 5) y lanza `ValidationError`. Si `venueId` es nulo, `expense.general`; si no, `expense.venue` con ese salón. Pasa a `VOIDED`, crea `ExpenseVoid`, scope `expense.void`. Ya `VOIDED` → `ConflictError('STATE_CHANGED', 'Este gasto ya fue anulado')`.

Concepto vacío: el schema Zod `z.string().trim().min(1, 'Escribe el concepto')`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- expenses-service && pnpm typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/expenses src/usecases/register-expense.ts src/usecases/void-expense.ts tests/db/expenses-service.test.ts
git commit -m "feat(gastos): registrar y anular gastos de salón y generales"
```

---

### Task 5: Gasto de evento

**Files:**
- Modify: `src/usecases/register-expense.ts`, `src/usecases/void-expense.ts`, `src/modules/expenses/schemas.ts`
- Test: `tests/db/register-expense-event.test.ts`

**Interfaces:**
- Consumes: `lockEventInScope`, `expensesService.register` (amplía `eventId: string | null`).
- Produces: `registerExpense(ctx, raw)` acepta `eventId`. Si viene, ignora el `venueId` del cliente y usa el del evento bloqueado. Estados permitidos: `HOLD`, `CONFIRMED`, `COMPLETED`, `CANCELLED`, `EXPIRED`. Si no, `AppError('EXPENSE_NOT_ALLOWED_IN_STATE', 'Este evento no admite gastos en su estado actual', 409)`.

- [ ] **Step 1: Write the failing test**

```ts
it('toma el salón del evento y rechaza un borrador', async () => {
  const venue = await seedVenue()
  const held = await seedHeldEvent(venue.id, { holdExpiresAt: new Date('2030-04-01T00:00:00Z') })
  await prisma.event.update({ where: { id: held.id }, data: { status: 'CONFIRMED' } })
  const created = await registerExpense(adminOf(venue.id), {
    idempotencyKey: 'e1',
    amount: '2500',
    category: 'EVENT_SUPPLIERS',
    method: 'CASH',
    concept: 'DJ de la boda',
    eventId: held.id,
    venueId: 'salon-falso',
  })
  const row = await prisma.expense.findUniqueOrThrow({ where: { id: created.expenseId } })
  expect(row.venueId).toBe(venue.id)
  expect(row.eventId).toBe(held.id)

  const draft = await seedEvent(venue.id, { status: 'DRAFT' })
  await expect(
    registerExpense(adminOf(venue.id), {
      idempotencyKey: 'e2',
      amount: '10',
      category: 'OTHER',
      method: 'CASH',
      concept: 'No',
      eventId: draft.id,
    }),
  ).rejects.toMatchObject({ code: 'EXPENSE_NOT_ALLOWED_IN_STATE' })
})

it('un administrador de otro salón no registra el gasto aunque mande el venueId', async () => {
  const venue = await seedVenue()
  const other = await seedVenue({ name: 'Otro' })
  const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
  await expect(
    registerExpense(adminOf(other.id), {
      idempotencyKey: 'e3',
      amount: '10',
      category: 'RENT',
      method: 'CASH',
      concept: 'Renta',
      eventId: event.id,
      venueId: other.id,
    }),
  ).rejects.toMatchObject({ code: 'FORBIDDEN' })
})
```

`seedHeldEvent` deja el evento en `HOLD` y luego el test lo pasa a `CONFIRMED` porque un `HOLD` de ese helper no cambia la ocupación al confirmar por SQL: para este test basta el estado. Si el trigger de ocupación no permite el `UPDATE` directo a `CONFIRMED` sin ocupación coherente, usa el estado `HOLD` (también admitido) y borra la línea del `update`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- register-expense-event`
Expected: FAIL, `eventId` rechazado por la Task 4.

- [ ] **Step 3: Write minimal implementation**

Con `eventId`: `authorize(ctx, 'expense.venue')` antes de la transacción (el salón se revalida dentro). `withTx`: `lockEventInScope` → estado → `assertModule` → `withIdempotency` scope `expense.register`. La zona de `resolveEffectiveDate` es `event.timeZone`. `expensesService.register` escribe `venueId` del evento bloqueado.

`voidExpense` con evento: mismo candado, mismos permisos que registrar (`expense.venue` sobre el salón del gasto). Sin evento, sigue el camino de la Task 4.

Módulo apagado: `assertModule` lanza `ForbiddenError('Módulo apagado')` y no inserta. Añade ese caso al test: `settings.enabledModules` con `expenses: false` (lee el JSON que ya guarda `parseEnabledModules` y escribe el objeto con `expenses: false` y el resto en `true`).

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- register-expense-event expenses-service`
Expected: PASS. El test de la Task 4 sigue verde.

- [ ] **Step 5: Commit**

```bash
git add src/usecases/register-expense.ts src/usecases/void-expense.ts src/modules/expenses tests/db/register-expense-event.test.ts
git commit -m "feat(gastos): gasto de evento bajo el candado"
```

---

### Task 6: Ajuste manual de comisión

**Files:**
- Create: `src/usecases/adjust-commission.ts`, `src/modules/commissions/schemas.ts`
- Modify: `src/modules/commissions/service.ts` (`insert` ya acepta el draft; no hace falta otro escritor)
- Test: `tests/db/adjust-commission.test.ts`

**Interfaces:**
- Consumes: `manualAdj` de Task 1, `lockEventInScope`, `commissionsService.insert`.
- Produces: `adjustCommission(ctx, eventId: string, raw: { idempotencyKey: string; beneficiaryUserId: string; amount: string; reason: string }): Promise<{ entryId: string }>`

`amount` es texto con signo (`"-100"` → `-10000` centavos). `parseMoney` hoy rechaza el signo negativo: en el schema, acepta un prefijo `-` y pasa el resto a `parseMoney`, luego niega. Cero sigue prohibido (`manualAdj`).

Beneficiario válido: `event.sellerId` o un `commission_entries.beneficiaryUserId` de ese evento. Si no, `ValidationError('Elige a alguien que ya comisiona en este evento', 'beneficiaryUserId')`. `rateBps` del asiento = `event.commissionRateBps`. `baseAmount` 0. Permitido en cualquier estado, incluido `DRAFT`.

- [ ] **Step 1: Write the failing test**

```ts
it('resta comisión sin consumir base y exige motivo', async () => {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
  await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
  const result = await adjustCommission(adminOf(venue.id), event.id, {
    idempotencyKey: 'a1',
    beneficiaryUserId: 'u-seller',
    amount: '-100',
    reason: 'Descuento posterior al cobro',
  })
  const entry = await prisma.commissionEntry.findUniqueOrThrow({ where: { id: result.entryId } })
  expect(entry.kind).toBe('MANUAL_ADJ')
  expect(entry.amount).toBe(-10_000n)
  expect(entry.baseAmount).toBe(0n)
  expect(entry.sourceType).toBe('MANUAL')
  await expect(
    adjustCommission(adminOf(venue.id), event.id, {
      idempotencyKey: 'a2',
      beneficiaryUserId: 'u-owner',
      amount: '-1',
      reason: 'No comisiona aquí',
    }),
  ).rejects.toThrow(/comisiona/)
})
```

El `id` devuelto: `insert` hoy no lo retorna. Cambia `insert` para que devuelva `{ id: string }` (`create` + `select: { id: true }`). Los llamadores actuales ignoran el retorno; no rompas su firma más allá de añadir el retorno.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- adjust-commission`
Expected: FAIL, función ausente.

- [ ] **Step 3: Write minimal implementation**

`authorize(ctx, 'commission.manage')`. `withTx` → `lockEventInScope` → `assertModule(..., 'commissions')` → validar beneficiario → `withIdempotency` scope `commission.adjust`, request `{ eventId, beneficiaryUserId, amount, reason }`. `sourceType: 'MANUAL'`, `sourceId: crypto.randomUUID()` guardado también en la respuesta. Auditoría `action: 'commission.adjust'`, `entity: 'Event'`, `reason`.

Módulo apagado → `ForbiddenError('Módulo apagado')`. Añádelo al test.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- adjust-commission && pnpm test -- commission-entries`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/usecases/adjust-commission.ts src/modules/commissions tests/db/adjust-commission.test.ts
git commit -m "feat(comisiones): ajuste manual con motivo"
```

---

### Task 7: Pagar y anular la comisión

**Files:**
- Create: `src/usecases/pay-commission.ts`, `src/usecases/void-commission-payment.ts`, `src/modules/commissions/lock.ts`
- Test: `tests/db/pay-commission.test.ts`, `tests/db/ca12-commissions.test.ts`

**Interfaces:**
- Consumes: `payoutEntry`, `inverseOf` (el inverso de un `PAYOUT` es `kind: 'REVERSAL'`, mismo beneficiario, `amount` y `baseAmount` negados). `sourceType` del inverso: `COMMISSION_PAYMENT_VOID`. `sourceId` del `PAYOUT`: el id del `CommissionPayment`. `sourceId` del inverso: el id del void.
- Produces:
  - `lockBeneficiary(tx, userId: string): Promise<void>` — `SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`. Si no hay fila, `NotFoundError('Usuario')`.
  - `payCommission(ctx, raw: { idempotencyKey; beneficiaryUserId; amount; method; paidOn?; note? }): Promise<{ paymentId: string; balance: string }>`
  - `voidCommissionPayment(ctx, paymentId: string, raw: { idempotencyKey; reason }): Promise<{ voidId: string }>`
  - `commissionsService.balance(tx, beneficiaryUserId): Promise<Cents>` — `SUM(amount)`.

- [ ] **Step 1: Write the failing test**

Cubre el tramo final de CA-12 sin rehacer los abonos del escenario largo: inserta un `ACCRUAL` de `amount 24000n`, `baseAmount 300000n`, `sourceType PAYMENT`, con evento (el `CHECK` lo exige).

```ts
it('paga una parte, rechaza el exceso y la misma clave no duplica', async () => {
  await seedAccrual(24_000n)
  const paid = await payCommission(owner, {
    idempotencyKey: 'p1',
    beneficiaryUserId: 'u-seller',
    amount: '200',
    method: 'CASH',
  })
  expect(paid.balance).toBe('4000')
  const again = await payCommission(owner, {
    idempotencyKey: 'p1',
    beneficiaryUserId: 'u-seller',
    amount: '200',
    method: 'CASH',
  })
  expect(again.paymentId).toBe(paid.paymentId)
  await expect(
    payCommission(owner, {
      idempotencyKey: 'p2',
      beneficiaryUserId: 'u-seller',
      amount: '50',
      method: 'CASH',
    }),
  ).resolves.toMatchObject({ balance: '0' })
  await expect(
    payCommission(owner, {
      idempotencyKey: 'p3',
      beneficiaryUserId: 'u-seller',
      amount: '1',
      method: 'CASH',
    }),
  ).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' })
})

it('anular el pago devuelve el saldo y deja el pago', async () => {
  await seedAccrual(24_000n)
  const paid = await payCommission(owner, {
    idempotencyKey: 'p4',
    beneficiaryUserId: 'u-seller',
    amount: '240',
    method: 'CASH',
  })
  await voidCommissionPayment(owner, paid.paymentId, {
    idempotencyKey: 'v1',
    reason: 'Se pagó a otra persona',
  })
  expect(await commissionsService.balance(prisma as unknown as Tx, 'u-seller')).toBe(24_000n)
  const row = await prisma.commissionPayment.findUniqueOrThrow({ where: { id: paid.paymentId } })
  expect(row.status).toBe('VOIDED')
})
```

`balance` en el servicio exige `Tx`. En el test usa `withTx(tx => commissionsService.balance(tx, 'u-seller'))` en lugar del cast. `adminOf` que llama `payCommission` recibe `FORBIDDEN`.

En `tests/db/ca12-commissions.test.ts`, al final del caso (después del `expect` de `overBase`), continúa el escenario del spec. Guarda el tercer abono en una variable (`const p3 = await pay(event.id, '3000.00')`, hoy se descarta). Luego:

```ts
const paid = await payCommission(owner, {
  idempotencyKey: 'ca12-pay',
  beneficiaryUserId: 's2',
  amount: '240.00',
  method: 'CASH',
})
expect(paid.balance).toBe('0')
const replay = await payCommission(owner, {
  idempotencyKey: 'ca12-pay',
  beneficiaryUserId: 's2',
  amount: '240.00',
  method: 'CASH',
})
expect(replay.paymentId).toBe(paid.paymentId)
await expect(
  payCommission(owner, {
    idempotencyKey: 'ca12-zero',
    beneficiaryUserId: 's2',
    amount: '1.00',
    method: 'CASH',
  }),
).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' })
await reversePayment(owner, p3.paymentId, { idempotencyKey: k(), reason: 'Anula el tercero' })
const after = await prisma.commissionEntry.aggregate({
  where: { beneficiaryUserId: 's2' },
  _sum: { amount: true },
})
expect(after._sum.amount).toBe(-24_000n)
expect(await prisma.commissionPayment.count({ where: { beneficiaryUserId: 's2' } })).toBe(1)
```

Cambia el título del `describe` a `CA-12 completo`. El `balance` local de las primeras aserciones no incluye el `PAYOUT` (no tiene `eventId`); no lo mezcles con esa suma.

CA-16 g, en el mismo archivo, con `tests/helpers/sync.ts` si ya existe el patrón de dos conexiones (el de `tests/db/register-payment.test.ts`): dos `payCommission` por el saldo total. Uno commitea; el otro `INSUFFICIENT_BALANCE`. Si el helper de barrera se llama distinto, usa el mismo archivo que ese test importa. No inventes un `Promise.all` sin barrera.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- pay-commission`
Expected: FAIL, funciones ausentes.

- [ ] **Step 3: Write minimal implementation**

`authorize(ctx, 'commission.pay')` en pagar y en anular. `assertModule(..., 'commissions')`. Orden dentro de `withTx`: `lockBeneficiary` → `withIdempotency` scope `commission.pay` → `balance` → si `amount > balance` o `amount <= 0`, `ConflictError('INSUFFICIENT_BALANCE', 'El importe pasa del saldo por pagar')` → crea `CommissionPayment` → `insert` del `PAYOUT` con `eventId: null`. `paidAt` por `resolveEffectiveDate` con `Company.timeZone`. La respuesta `balance` es el saldo **después** del pago, como cadena de centavos.

Anular: scope `commission.payment.void`. Si `status !== 'POSTED'`, `STATE_CHANGED` con mensaje `Este pago de comisión ya fue anulado`. `inverseOf(payoutEntry(...))` pero el `kind` que `inverseOf` copia es `PAYOUT`; el asiento inverso debe guardarse como `kind: 'REVERSAL'` (cámbialo al insertar). `eventId: null`, `sourceType: 'COMMISSION_PAYMENT_VOID'`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- pay-commission && pnpm typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/usecases/pay-commission.ts src/usecases/void-commission-payment.ts src/modules/commissions tests/db/pay-commission.test.ts tests/db/ca12-commissions.test.ts
git commit -m "feat(comisiones): pagar al vendedor y anular ese pago"
```

---

### Task 8: Lectura de la caja

**Files:**
- Create: `src/modules/reports/queries.ts`
- Test: `tests/db/cash-movements-query.test.ts`

**Interfaces:**
- Consumes: la vista de Task 2, `cash.read`, `movementSign` no se recalcula: la vista ya trae `sign` y `signed_amount`.
- Produces:

```ts
export type CashMovement = {
  source: CashSource
  sourceId: string
  signedAmount: Cents
  effectiveAt: Date
  recordedAt: Date
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  venueId: string | null
  eventId: string | null
  byId: string
  category: ExpenseCategory | null
  concept: string | null
  beneficiaryName: string | null
  factStatus: string
}

export const reportsQueries = {
  movements(ctx, range: { from: Date; to: Date; method?: 'CASH' | 'TRANSFER' | 'OTHER'; source?: CashSource }): Promise<CashMovement[]>
  daily(ctx, day: { from: Date; to: Date }): Promise<CashMovement[]>
  monthTotals(ctx, range: { from: Date; to: Date }): Promise<ReturnType<typeof monthTotals>>
}
```

`from` inclusivo, `to` exclusivo. `authorize(ctx, 'cash.read')` primero. SQL:

```sql
SELECT source, source_id, signed_amount, effective_at, recorded_at, method,
       venue_id, event_id, by_id, category, concept, beneficiary_name, fact_status
FROM cash_movements
WHERE effective_at >= ${from} AND effective_at < ${to}
  AND (${method}::text IS NULL OR method = ${method})
  AND (${source}::text IS NULL OR source = ${source})
  AND (${allVenues}::boolean OR venue_id = ANY(${venueIds}::text[]))
ORDER BY effective_at ASC, source_id ASC
```

`allVenues` es `ctx.venueIds === 'ALL'`. Un administrador no pasa el booleano: `venue_id = ANY(...)` excluye los nulos. No añadas un `OR venue_id IS NULL` para el administrador.

- [ ] **Step 1: Write the failing test**

Con `resetScheduling`, un evento `CONFIRMED`, un `Payment` `POSTED` de 200000 en efectivo con `paidAt` 15 oct 2026 19:00Z (mediodía Tijuana), un `Payment` `PENDING_REVIEW` que no debe salir, un gasto general del propietario y un `CommissionPayment` creado con `payCommission` tras un devengo.

```ts
it('octubre no cambia cuando la anulación cae en noviembre', async () => {
  const oct = await reportsQueries.monthTotals(owner, { from: octStart, to: novStart })
  await reverseTheOctoberPayment()
  const octAfter = await reportsQueries.monthTotals(owner, { from: octStart, to: novStart })
  expect(octAfter.net).toBe(oct.net)
  const nov = await reportsQueries.movements(owner, { from: novStart, to: decStart })
  expect(nov.some((m) => m.source === 'PAYMENT_REVERSAL')).toBe(true)
})

it('el administrador no ve el gasto general ni el pago de comisión', async () => {
  const rows = await reportsQueries.movements(adminOf(venue.id), { from: octStart, to: novStart })
  expect(rows.every((r) => r.venueId === venue.id)).toBe(true)
  expect(rows.some((r) => r.source === 'COMMISSION_PAYMENT' || r.venueId === null)).toBe(false)
})

it('un abono en revisión no es movimiento', async () => {
  const rows = await reportsQueries.movements(owner, { from: octStart, to: novStart })
  expect(rows.filter((r) => r.source === 'PAYMENT')).toHaveLength(1)
})
```

Los límites `octStart` salen de `startOfLocalDay('2026-10-01', 'America/Tijuana')` y `addLocalDays`. El vendedor que llama `movements` recibe `FORBIDDEN`.

CA-13: un solo `PAYMENT` por el abono registrado; `daily` de ese día suma `signedAmount` igual al importe.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- cash-movements-query`
Expected: FAIL, `reportsQueries` ausente.

- [ ] **Step 3: Write minimal implementation**

Mapea `signed_amount` (bigint) a `signedAmount`. `monthTotals` de la consulta llama al `monthTotals` puro de Task 1. `daily` es `movements` sin filtro de método ni origen.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- cash-movements-query`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/reports/queries.ts tests/db/cash-movements-query.test.ts
git commit -m "feat(caja): consulta de movimientos con alcance"
```

---

### Task 9: Diez por ciento al dar de alta

**Files:**
- Modify: `src/modules/auth-access/schemas.ts` (el `.default(0)` de `defaultCommissionBps` pasa a `.default(1000)`), `src/app/(app)/(v0)/configuracion/equipo/actions.ts` (deja de mandar `0`; manda el valor del formulario o el default), el formulario de alta y de edición de usuario en esa carpeta
- Test: `tests/db/default-commission.test.ts`

**Interfaces:**
- Produces: un usuario creado sin porcentaje queda con `defaultCommissionBps === 1000`. `updateUserCommission(ctx, userId, bps: number)` solo con `user.manage`, `bps` entero 0–10000, audita `before`/`after`. No toca `events.commissionRateBps`.

- [ ] **Step 1: Write the failing test**

```ts
it('un usuario nuevo nace al 10 % y editarlo no cambia el evento ya asignado', async () => {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id)
  await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 0 } })
  await updateUserCommission(owner, 'u-seller', 800)
  const user = await prisma.user.findUniqueOrThrow({ where: { id: 'u-seller' } })
  const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
  expect(user.defaultCommissionBps).toBe(800)
  expect(after.commissionRateBps).toBe(0)
  await expect(updateUserCommission(owner, 'u-seller', 10_001)).rejects.toThrow()
  await expect(updateUserCommission(adminOf(venue.id), 'u-seller', 500)).rejects.toMatchObject({
    code: 'FORBIDDEN',
  })
})
```

Y un alta por el servicio que ya crea usuarios (`auth-access`), sin mandar `defaultCommissionBps`, espera 1000. Busca la función de alta en `src/modules/auth-access/service.ts` y llámala como los tests de `tests/db/auth-access.test.ts`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- default-commission`
Expected: FAIL, el alta sigue en 0 o no existe `updateUserCommission`.

- [ ] **Step 3: Write minimal implementation**

En el formulario de Equipo, campo «% de comisión por defecto»: `input` numérico, `min` 0, `max` 100, paso 1, valor inicial 10 en el alta y el porcentaje actual en la edición (`bps / 100`). La acción convierte el entero de puntos porcentuales a bps (`8` → `800`) y rechaza decimales. No recalcules asientos.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- default-commission auth-access && pnpm typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/auth-access src/app/(app)/(v0)/configuracion/equipo tests/db/default-commission.test.ts
git commit -m "feat(equipo): comisión por defecto del 10 %"
```

---

**Pausa 1.** El coordinador revisa Tasks 1–9 (esquema, vista, servicios, consultas) antes de despachar pantallas. No se abre la Task 10 en la misma ronda. Criterio para seguir: `pnpm test`, `pnpm test:db -- v6b-schema expenses-service register-expense-event adjust-commission pay-commission cash-movements-query default-commission` y `pnpm typecheck` en verde, y el informe de `migrate diff` de la Task 2.

---

### Task 10: Cobros, pestaña Movimientos

**Files:**
- Create: `src/app/(app)/cobros/movements.tsx`, `src/app/(app)/cobros/month.ts`
- Modify: `src/app/(app)/cobros/page.tsx` (hoy solo «Por revisar»)
- Test: `tests/unit/cash-month.test.ts`

**Interfaces:**
- Consumes: `reportsQueries.movements` y `monthTotals`. `movementLabel`.
- Produces: `export function monthRange(mes: string | undefined, timeZone: string, now: Date): { from: Date; to: Date; label: string; prev: string; next: string }`. `mes` es `YYYY-MM`. Si falta o es inválido, el mes de `now` en `timeZone`. `label` es «octubre 2026» en español. `prev`/`next` son `YYYY-MM`.

La página lee `searchParams.mes` y `searchParams.tab` (`movimientos` | `dia` | `revisar`, default `movimientos`). Tres `Tabs` (`src/components/ui/tabs.tsx`): «Movimientos», «Por día», «Por revisar». El conteo de «Por revisar» es el que la página ya calcula para la cola; el rótulo es `Por revisar (${n})`.

`movements.tsx` es Server Component. Arriba, tres cifras con `formatMoney`: Entradas, Salidas, Neto, y debajo una línea por método («Efectivo», «Transferencia», «Depósito u otro») con su neto. La lista se agrupa por `effectiveAt` convertido con `instantToLocal`. Cada fila muestra `movementLabel`, el concepto o el nombre del cliente (consulta el evento solo para las filas con `eventId`; un `findMany` de esos ids, no una consulta por fila), el método y el importe con `+` o `−` escrito además de `formatMoney`. Si el día local de `recordedAt` no es el de `effectiveAt`, la fila dice `Capturado el ${fecha}`.

Vacío: «Sin movimientos en octubre.» con el mes en el texto. El vendedor no llega: `authorize` en la query lanza y la página responde con la pantalla de permiso que ya usa una acción prohibida (`forbidden.tsx` o el `error` de la app). No captures el `ForbiddenError` para mostrar ceros.

- [ ] **Step 1: Write the failing test**

```ts
it('un mes inválido cae en el mes actual de Tijuana', () => {
  const now = new Date('2026-10-24T19:00:00Z')
  const range = monthRange('no', 'America/Tijuana', now)
  expect(range.label).toBe('octubre 2026')
  expect(range.prev).toBe('2026-09')
  expect(range.next).toBe('2026-11')
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- cash-month`
Expected: FAIL.

- [ ] **Step 3: Write minimal implementation**

`monthRange` usa `instantToLocal` y `startOfLocalDay` / `addLocalDays`. La página conserva el componente actual de la cola cuando `tab === 'revisar'`. Flechas: enlaces a `?mes=${prev}&tab=movimientos`. El selector de salón del shell ya manda `?salon=`; consérvalo al cambiar de mes (lee cómo `/calendario` conserva `salon` y copia ese helper, no uno nuevo).

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- cash-month && pnpm typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/(app)/cobros tests/unit/cash-month.test.ts
git commit -m "feat(cobros): pestaña de movimientos del mes"
```

---

### Task 11: Por día y registrar gasto

**Files:**
- Create: `src/app/(app)/cobros/day-panel.tsx`, `src/app/(app)/cobros/expense-sheet.tsx`, `src/app/(app)/cobros/expense-actions.ts`
- Modify: `src/app/(app)/cobros/page.tsx`
- Test: `tests/unit/cash-day.test.ts`

**Interfaces:**
- Consumes: `reportsQueries.daily`, `registerExpense`, `voidExpense`.
- Produces: `export function dayBounds(dia: string | undefined, timeZone: string, now: Date): { from: Date; to: Date; label: string }`. `dia` es `YYYY-MM-DD`. Inválido → hoy en la zona.

`day-panel.tsx`: tabla de tres filas (Efectivo, Transferencia, Depósito u otro) y columnas Entró, Salió, Neto, armada con `monthTotals` sobre los movimientos del día. Bajo la tabla, el neto en efectivo con el texto «En efectivo debería haber {formatMoney}». Sin movimientos: «Sin movimientos este día.» y no se pinta la tabla.

`expense-sheet.tsx` (`'use client'`): botón «Registrar gasto» abre `Sheet` con título «Registrar gasto». Campos: Importe, Categoría (select con las ocho etiquetas), Método, Fecha (opcional; hint «Si la dejas vacía, cuenta hoy.»), Concepto, Proveedor, Nota, Destino (select de salones del alcance; el Propietario tiene además la opción `value=""` con texto «General»). El Administrador no ve «General»: la página no se la pasa. Al guardar llama la server action, que delega en `registerExpense`. Botón «Guardar gasto»; mientras `useSubmit` (el hook que ya usa el abono) dice «Guardando…» y queda disabled. Error del servidor en `FormAlert`.

La action vive en `expense-actions.ts` con `requireCtx()`.

Ocultar botón y filtro de tipo «Gastos» cuando `enabledModules.expenses` es falso. Los movimientos de gasto ya registrados se siguen listando.

- [ ] **Step 1: Write the failing test**

```ts
it('un día inválido es hoy en Tijuana', () => {
  const now = new Date('2026-10-24T19:00:00Z')
  expect(dayBounds(undefined, 'America/Tijuana', now).label).toBe('24 oct 2026')
})
```

El formato de `label` es el que ya usa `format` de fecha local del proyecto en documentos (`src/lib/time` o el formateador de la UI de pagos). Si ese formateador produce «24 de octubre de 2026», usa ese texto en el expect y en la pantalla. No inventes un segundo formateador: importa el de pagos.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- cash-day`
Expected: FAIL.

- [ ] **Step 3: Write minimal implementation**

Como en las interfaces. El filtro por tipo de la pestaña Movimientos (Todos, Abonos, Devoluciones, Gastos, Comisiones) es un `<select>` que traduce a `source` o a un grupo: Abonos = `PAYMENT` y `PAYMENT_REVERSAL`, Devoluciones = `REFUND` y `REFUND_VOID`, Gastos = `EXPENSE` y `EXPENSE_VOID`, Comisiones = `COMMISSION_PAYMENT` y `COMMISSION_PAYMENT_VOID`. Filtra en memoria sobre el resultado de `movements` del mes (ya acotado). Así no hace falta otro parámetro SQL.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- cash-day && pnpm typecheck && pnpm lint`
Expected: PASS, lint sin errores nuevos.

- [ ] **Step 5: Commit**

```bash
git add src/app/(app)/cobros tests/unit/cash-day.test.ts
git commit -m "feat(cobros): reporte del día y alta de gasto"
```

---

### Task 12: Anular desde Cobros reutilizando Pagos

**Files:**
- Modify: los formularios de anular abono y devolver que ya viven bajo `src/app/(app)/eventos/` (búsca `reversePayment` / `registerRefund` en las actions de la pestaña Pagos)
- Create: `src/app/(app)/cobros/movement-detail.tsx`
- Test: no nuevo de BD. La action sigue siendo la de pagos; esta tarea solo cambia dónde se abre.

**Interfaces:**
- Consumes: las actions existentes de anular y devolver. No copies su lógica.
- Produces: al tocar una fila de abono se abre el detalle (quién, cuándo se capturó, enlace «Ver evento» a `/eventos/${eventId}`). Si el usuario tiene `payment.reverse` y el pago está `POSTED`, se montan los mismos componentes de anular y devolver, pasándoles `eventId` y `paymentId`. Una fila de gasto `POSTED` muestra «Anular gasto» con motivo, action `voidExpense`.

- [ ] **Step 1: Write the failing test**

No hay prueba unitaria nueva. El paso de verificación es de tipos: extrae las props del formulario de anular a un tipo exportado `ReversePaymentFormProps` con `{ eventId: string; paymentId: string }` y haz que Cobros lo importe. Si el formulario hoy asume estar dentro de la pestaña, quita esa asunción sin cambiar los textos de los botones.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm typecheck`
Expected: FAIL hasta que las props estén exportadas y Cobros compile. Si ya compila porque el formulario era reutilizable, no fuerces un fallo: anótalo en el informe y sigue.

- [ ] **Step 3: Write minimal implementation**

`movement-detail.tsx` es client si el formulario lo es. El detalle muestra `Capturado el` con la fecha de `recordedAt` siempre, y la fecha efectiva aparte.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm typecheck && pnpm lint && pnpm test -- payments`
Expected: PASS. Los tests de pagos existentes no cambian de comportamiento.

- [ ] **Step 5: Commit**

```bash
git add src/app/(app)/cobros src/app/(app)/eventos
git commit -m "feat(cobros): anular abono, devolver y anular gasto desde el movimiento"
```

---

### Task 13: Gastos y ajuste en el evento

**Files:**
- Modify: la pestaña Pagos y la pestaña Acciones del detalle (`src/app/(app)/eventos/[id]/`)
- Test: `tests/unit/expense-visibility.test.ts`

**Interfaces:**
- Consumes: `registerExpense`, `adjustCommission`.
- Produces: `export function canRegisterEventExpense(status: EventStatus): boolean` en `src/modules/expenses/domain.ts` — true solo para `HOLD | CONFIRMED | COMPLETED | CANCELLED | EXPIRED`.

Sección «Gastos del evento» en Pagos, solo si `can(ctx, 'expense.venue')` y el módulo `expenses` está encendido y `canRegisterEventExpense`. Lista los gastos del evento (`prisma.expense.findMany({ where: { eventId } })`) con importe, categoría, concepto y estado. Botón «Registrar gasto» abre el mismo `Sheet` de la Task 11 pero con `eventId` fijo y sin selector de destino. En borrador o cotizado, la sección se ve con el texto «Los gastos se registran cuando la fecha está apartada.» y sin botón.

«Ajustar comisión» en Acciones, solo P/A con `commission.manage` y módulo `commissions` encendido. Campos: beneficiario (select: vendedor actual más los `beneficiaryUserId` distintos de los asientos del evento, con su nombre), importe (texto, admite `-`), motivo. Action → `adjustCommission`.

El vendedor no recibe la sección ni el botón. No lo ocultes solo con CSS: no renderices el servidor.

- [ ] **Step 1: Write the failing test**

```ts
it('un borrador no admite gasto y un confirmado sí', () => {
  expect(canRegisterEventExpense('DRAFT')).toBe(false)
  expect(canRegisterEventExpense('QUOTED')).toBe(false)
  expect(canRegisterEventExpense('CONFIRMED')).toBe(true)
  expect(canRegisterEventExpense('CANCELLED')).toBe(true)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- expense-visibility`
Expected: FAIL.

- [ ] **Step 3: Write minimal implementation**

Como en las interfaces. Reutiliza `expense-sheet.tsx`: añade la prop opcional `eventId?: string`. Si viene, la action llama `registerExpense` y no muestra Destino.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- expense-visibility && pnpm typecheck && pnpm lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/expenses/domain.ts src/app/(app)/eventos src/app/(app)/cobros/expense-sheet.tsx tests/unit/expense-visibility.test.ts
git commit -m "feat(eventos): gastos del evento y ajuste de comisión"
```

---

**Pausa 2.** El coordinador revisa Cobros y el detalle del evento (Tasks 10–13) antes de Comisiones. Revisión renderizada de Cobros todavía no es la puerta; es un vistazo del coordinador de que las pestañas y el alta de gasto compilan y los tests de esta pausa están verdes.

---

### Task 14: Pantalla Comisiones

**Files:**
- Create: `src/modules/commissions/queries.ts` (amplía el archivo, que ya tiene `forEvent`), `src/app/(app)/comisiones/page.tsx`, `src/app/(app)/comisiones/pay-sheet.tsx`, `src/app/(app)/comisiones/actions.ts`
- Modify: `src/components/shell/more-items.ts` (o el archivo que arma «Más»; búsca el arreglo de enlaces de Citas y Mensajes)
- Test: `tests/db/commission-queries.test.ts`

**Interfaces:**
- Consumes: `commissionsService.balance`, `payCommission`, `voidCommissionPayment`.
- Produces:
  - `commissionsQueries.balances(ctx): Promise<{ userId: string; name: string; balance: Cents }[]>` — solo si `can(ctx, 'commission.pay')`. Todos los usuarios no archivados con al menos un asiento, saldo = suma.
  - `commissionsQueries.generated(ctx, range): Promise<{ userId: string; name: string; amount: Cents }[]>` — para el administrador: suma de `amount` de asientos con `eventId` cuyo evento está en `scopeFilter(ctx)`, `createdAt` en el rango, `kind !== 'PAYOUT'`. No incluye pagos.
  - `commissionsQueries.own(ctx): Promise<{ balance: Cents; entries: ...; payments: ... }>` — `authorize(ctx, 'commission.read.own')` y filtra `beneficiaryUserId = ctx.actor.id`.
  - `commissionsQueries.entriesForBeneficiary(ctx, userId, venueIds)` — P ve todos; A solo eventos de su alcance.

La página:
- Módulo apagado o sin permiso de ver: `notFound()`, no una tabla vacía. El vendedor entra por `commission.read.own`.
- P: título «Comisiones». Lista de vendedores con saldo en `formatMoney`. El detalle (`?vendedor=`) muestra asientos agrupados por evento con la etiqueta Devengo, Anulación, Ajuste por devolución, Ajuste manual, Pago, Anulación de pago (`kind` + `sourceType`). Pagos con botón «Anular» (motivo en `Sheet`). Botón «Pagar» abre `pay-sheet` con el saldo como importe inicial en pesos (`formatMoney` sin símbolo, o el texto decimal que `parseMoney` acepta).
- A: título «Comisiones». No muestra la palabra «Saldo». Muestra «Generado en octubre» por vendedor. Sin «Pagar» ni «Anular».
- V: título «Mis comisiones». Su saldo, sus asientos, sus pagos. Sin botones de escribir. Vacío: «Aún no tienes comisiones.»

«Más»: enlace «Comisiones» a `/comisiones` si el módulo está encendido. P y A y V lo ven. Si el módulo está apagado, no está en el menú.

- [ ] **Step 1: Write the failing test**

```ts
it('el administrador no recibe el saldo global', async () => {
  const venue = await seedVenue()
  const other = await seedVenue({ name: 'Otro' })
  await prisma.userVenueAssignment.create({ data: { userId: 'u-admin', venueId: venue.id } })
  await insertEntry(venue.id, 10_000n)
  await insertEntry(other.id, 99_000n)
  const rows = await commissionsQueries.generated(adminOf(venue.id), range)
  expect(rows).toEqual([{ userId: 'u-seller', name: 'Vendedora', amount: 10_000n }])
  await expect(commissionsQueries.balances(adminOf(venue.id))).rejects.toMatchObject({
    code: 'FORBIDDEN',
  })
})
```

`insertEntry` crea el evento en ese salón y un `ACCRUAL`. `own` del vendedor suma los dos salones (su saldo cruza).

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- commission-queries`
Expected: FAIL.

- [ ] **Step 3: Write minimal implementation**

Como en las interfaces. Las actions de la página solo llaman `payCommission` y `voidCommissionPayment`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- commission-queries && pnpm typecheck && pnpm lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/commissions/queries.ts src/app/(app)/comisiones src/components/shell tests/db/commission-queries.test.ts
git commit -m "feat(comisiones): pantalla por rol"
```

---

### Task 15: Inicio y navegación de Cobros

**Files:**
- Modify: `src/app/(app)/(v0)/inicio/home-kpis.ts`, el componente que pinta las cifras, `home-pending.tsx` solo si hace falta un ítem más (el tipo `HomePending` ya sirve), `src/components/shell/nav.ts`
- Test: `tests/unit/home-kpis.test.ts` (créalo si el build de KPIs no tiene test; si lo tiene, amplíalo)

**Interfaces:**
- Consumes: `reportsQueries.monthTotals`, `collectedInPeriod`, `commissionsQueries` cuenta de eventos con `isOverBase`, `notificationsQueries` o un `count` de `OutboundMessage` con `status: 'UNCERTAIN'` en el alcance que esa query ya aplica.
- Produces: `buildHomeKpis` acepta opcionales `collectedLabel?: string` y `netLabel?: string`. Si vienen, añade tarjetas `{ id: 'cobros-periodo', label: 'Cobros del mes', value: collectedLabel, href: '/cobros?tab=movimientos' }` y `{ id: 'flujo-neto', label: 'Flujo neto del mes', value: netLabel, href: '/cobros?tab=movimientos' }`. Añade `'flujo-neto'` a `HomeKpiId`. Si no vienen, la función sigue devolviendo solo «Eventos del mes» (el vendedor).

Pendientes nuevos, solo P/A, junto a los de V6a:
- `{ id: 'comision-sobre-base', title: 'Eventos con comisión sobre la base (${n})', detail: 'El contratado bajó de lo ya comisionado.', href: '/comisiones', tone: 'warning' }` si `n > 0`.
- `{ id: 'mensajes-inciertos', title: 'Mensajes inciertos (${n})', detail: 'No se sabe si el WhatsApp llegó.', href: '/mensajes?estado=inciertos', tone: 'warning' }` si `n > 0`.

`navItems`: `cobros: can(ctx, 'cash.read')` donde hoy se decide el flag. El vendedor sigue con Cobros apagado.

- [ ] **Step 1: Write the failing test**

```ts
it('suma las cifras solo cuando se le pasan', () => {
  const only = buildHomeKpis({ monthEvents: 2, monthHref: '/calendario' })
  expect(only.map((k) => k.id)).toEqual(['eventos-mes'])
  const full = buildHomeKpis({
    monthEvents: 2,
    monthHref: '/calendario',
    collectedLabel: '$2,000.00',
    netLabel: '$1,500.00',
  })
  expect(full.map((k) => k.label)).toContain('Cobros del mes')
  expect(full.map((k) => k.label)).toContain('Flujo neto del mes')
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- home-kpis`
Expected: FAIL.

- [ ] **Step 3: Write minimal implementation**

La página de Inicio, si `can(ctx, 'cash.read')`, pide `monthTotals` del mes en curso (zona de la empresa) y pasa los dos `formatMoney`. El conteo de comisión sobre la base: eventos del alcance cuya suma de `baseAmount` es mayor que la suma de líneas vivas. Reutiliza `isOverBase`. No listes los eventos en Inicio; solo el número.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- home-kpis nav && pnpm typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/(app)/(v0)/inicio src/components/shell/nav.ts tests/unit/home-kpis.test.ts
git commit -m "feat(inicio): cobros del mes, flujo neto y pendientes"
```

---

### Task 16: Recorrido en navegador

**Files:**
- Create: `tests/e2e/v6b-caja-comisiones.spec.ts`
- Modify: `tests/e2e/helpers.ts` solo si falta un login de administrador o propietario ya usado por `v6a-comprobantes.spec.ts`. Reutiliza esos logins.

**Interfaces:**
- Consumes: las pantallas de Tasks 10–15.

- [ ] **Step 1: Write the failing test**

Tres flujos, en 390 y en 1280 (el `test.describe` que el spec de V6a ya usa para los dos viewports; copia esa envoltura):

1. Administrador registra un gasto de salón de `850` categoría Mantenimiento concepto `Reparación del aire acondicionado`, lo ve en Movimientos como «Gasto · Mantenimiento» y en Por día en la fila Efectivo, y lo anula con motivo `Importe equivocado`. Espera el texto «Anulación de gasto».
2. Propietario paga `200` de comisión a la vendedora de prueba (prepara un devengo por el servicio, no por la UI, en el `beforeAll` del spec o con la acción de servidor de prueba que los e2e de pagos ya usan para dejar un evento confirmado) y luego anula ese pago. Espera «Anulación de pago de comisión».
3. Vendedor abre `/comisiones` y ve «Mis comisiones». Abre `/cobros` y no ve «Movimientos». El menú no tiene Cobros habilitado: el enlace no es accionable o no está.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:e2e tests/e2e/v6b-caja-comisiones.spec.ts`
Expected: FAIL en el primer paso que la UI aún no cubra. Si las tasks anteriores ya lo cubren, el fail será de datos (no hay comisión que pagar): el `before` debe dejar el devengo.

- [ ] **Step 3: Write minimal implementation**

Solo arregla lo que el e2e muestre roto (texto, selector, orden). No añadas flujos que el alcance no pide.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:e2e tests/e2e/v6b-caja-comisiones.spec.ts`
Expected: PASS en los dos viewports.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/v6b-caja-comisiones.spec.ts tests/e2e/helpers.ts
git commit -m "test(caja): recorrido de gasto, pago de comisión y vendedor"
```

---

### Task 17: Documentación de la entrega

**Files:**
- Modify: `docs/funciones/caja-gastos-cobros.md`, `docs/funciones/comisiones.md`, `docs/funciones/acceso-y-equipo.md`, `docs/funciones/panel-y-reportes.md`, `docs/manual/propietario.md`, `docs/manual/administrador.md`, `docs/manual/vendedor.md`, `docs/qa/casos/caja-gastos-cobros.md`, `docs/qa/casos/comisiones.md`, `docs/qa/README.md`, `docs/tecnica/datos.md`, `docs/tecnica/modulos.md`, `docs/glosario.md`, `docs/producto/modulos.md`, `docs/producto/casos-de-uso.md`
- Test: `pnpm docs:check`

**Interfaces:**
- Consumes: el comportamiento ya implementado. La cabecera de cada página de catálogo, manual y caso lleva `> Estado: … · Revisado: <fecha de hoy> contra \`<git rev-parse --short HEAD>\``.

Reglas que pasan de Planeado a Disponible, con el texto del alcance (no dejes «Puede cambiar» en las que ya se implementaron):

- Caja: CAJ-RN-01 a CAJ-RN-06 y CAJ-RN-12 a CAJ-RN-14. CAJ-RN-14 dice que, apagado el módulo, el gasto ya registrado sigue en la caja.
- Comisiones: COM-RN-11 a COM-RN-15. COM-RN-13 incluye la anulación del pago. COM-RN-15 dice que el alta nace al 10 %.
- Panel: REP-RN-04 suma los pendientes «Eventos con comisión sobre la base» y «Mensajes inciertos». Las tarjetas «Cobros del mes» y «Flujo neto del mes» se describen en una regla nueva REP-RN-12 Disponible (V6b), no reescribas REP-RN-02 que sigue siendo el resto del panel de V7.

En los casos QA, quita «No ejecutar todavía» y pon `Estado: Disponible (V6b)`. `Automatizado` de QA-CAJ-01, QA-CAJ-06 y QA-COM-03 apunta a `tests/e2e/v6b-caja-comisiones.spec.ts` donde el e2e los cubra; el resto `parcial` o `no` según corresponda. Ajusta el texto de botones al que quedó en la UI si difiere del caso. El índice `docs/qa/README.md` cambia esas dos filas a Disponible y suma el conteo.

Glosario, una línea cada uno: Movimiento (una fila de la caja, con signo y fecha efectiva), Fecha efectiva, Fecha de captura, Saldo de comisión.

`docs/tecnica/datos.md` nombra las cuatro tablas y la vista, y dice que la vista no está en `schema.prisma`. `docs/tecnica/modulos.md` añade `expenses` y `reports`.

`docs/producto/modulos.md`: Caja pasa a Disponible en parte (revisión desde V6a; movimientos, día y gastos desde V6b). Comisiones pasa a Disponible. `casos-de-uso.md` cambia la etiqueta de «En el plan» a «Disponible».

- [ ] **Step 1: Write the failing test**

No hay test nuevo. `pnpm docs:check` es la prueba. Antes de editar, correlo para ver la línea base (debe estar verde). Después de editar, una cabecera sin hash o una regla citada que no existe lo pone rojo: ese es el fallo que se corrige en el paso 3, no hace falta romperlo a propósito.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm docs:check`
Expected: verde antes de tocar. Si al cambiar etiquetas citas `QA-CAJ-01` desde el manual, el id tiene que existir.

- [ ] **Step 3: Write minimal implementation**

Los cambios de la lista. No copies fórmulas del spec al catálogo.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm docs:check`
Expected: `docs:check OK`.

- [ ] **Step 5: Commit**

```bash
git add docs
git commit -m "docs(v6b): caja, gastos y comisiones disponibles"
```

`git add docs` no incluye `ventas/` ni `-`.

---

### Task 18: Puerta

**Files:**
- Ninguno de producto, salvo el arreglo mínimo si algo de la lista falla.
- Modify: `docs/superpowers/plans/2026-10-12-cita-agil-master-plan.md` solo la celda de V6b, de «plan TDD pendiente» a «plan ejecutado en rama» con el hash, cuando el coordinador cierre. El ejecutor de esta tarea no toca `docs/status.md`.

- [ ] **Step 1: Write the failing test**

No hay test nuevo.

- [ ] **Step 2: Run the gate**

```bash
pnpm check:versions && pnpm typecheck && pnpm lint && pnpm test && pnpm test:db && pnpm build && pnpm test:e2e && pnpm prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma && pnpm docs:check
```

`migrate diff`: vacío, o únicamente `DROP VIEW "cash_movements"` (anotado en Task 2). Cualquier otra sentencia es fallo.

- [ ] **Step 3: Write minimal implementation**

Solo el arreglo del fallo. No amplíes alcance.

- [ ] **Step 4: Run test to verify it passes**

La misma cadena, en verde.

- [ ] **Step 5: Commit**

```bash
git add -u
git commit -m "test(v6b): puerta de caja, gastos y comisiones"
```

Si no hubo cambios, no crees un commit vacío.

Revisión renderizada (no la sustituye el e2e): como P, A y V, a 390 y 1280, claro y oscuro, en Cobros, Comisiones, gastos del evento e Inicio: carga, error, vacío y texto largo. Sin esa evidencia el coordinador no marca la pantalla como verificada.

---

## Cobertura del alcance

| Decisión del alcance | Tarea |
|---|---|
| 1 Una entrega, dos pausas | Encabezado, Pausas 1 y 2 |
| 2–4 Vista y salón de cada fila | Task 2, Task 8 |
| 5 Quién ve la caja | Task 3, Task 8, Task 15 |
| 6 Categorías fijas | Task 1, Task 4 |
| 7 Gasto de evento | Task 5, Task 13 |
| 8 Fecha efectiva | Tasks 4, 5 y 7, vía `resolveEffectiveDate` |
| 9 Anular pago de comisión | Task 7 |
| 10 PAYOUT sin evento | Task 2, Task 7 |
| 11 Ajuste manual | Task 6, Task 13 |
| 12 Pago por saldo | Task 7, Task 14 |
| 13 Administrador sin saldo global | Task 14 |
| 14 Diez por ciento | Task 9 |
| 15 Módulos apagados | Tasks 5, 6, 11, 13, 14 |
| 16 Inicio | Task 15 |
| 17 Idempotencia | Tasks 4–7 |
| 19 Fuera (CSV, cierre, comprobante de gasto, tasa del evento) | No hay tarea |
