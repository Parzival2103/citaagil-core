# Cobros: resultado del mes por fecha de evento — plan de implementación

> **Para agentes ejecutores:** SUB-HABILIDAD REQUERIDA: usa `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para ejecutar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`).

**Meta:** que Cobros → Movimientos e Inicio muestren lo que generaron los eventos del mes (cobrado, gastos, comisión generada y resultado) y los abonos de eventos de otros meses aparte y sin sumar, sin tocar la caja real.

**Arquitectura:** un segundo lente de lectura por fecha de evento sobre las mismas filas de `cash_movements`, en el módulo `reports` (`domain/lens.ts` puro y `lens.ts` con las consultas). Inicio, Cobros y Reportes llaman a la misma función, así una cifra tiene una sola fuente. La vista `cash_movements`, «Por día» y el CSV de movimientos no cambian. Sin migración.

**Tecnología:** Next.js 16 (App Router, Server Components), TypeScript, Prisma 7.10.0 con SQL tipado (`$queryRaw`), Vitest (`unit` y `db`), Playwright.

**Diseño:** `docs/superpowers/specs/2026-11-24-cobros-resultado-del-mes-design.md` (léelo completo antes de empezar). **Cubre el hallazgo H-0030** (orden y 5 recientes).

## Restricciones globales

Todas las tareas las cumplen sin repetirlas.

- Una instalación = una empresa; sin `tenant_id` ni feature flags comerciales (`AGENTS.md`).
- Dinero: `bigint` en centavos, cadena en JSON y en props de cliente; prohibido `number` para importes salvo formateo. Tiempo: solo `src/lib/time`.
- `ctx` solo desde la sesión en servidor; alcance de salones por `ctx.venueIds`, nunca del cliente (CA-1). `src/modules/<m>` no importa el `service.ts` de otro módulo.
- UI en español, táctil ≥ 44 px, etiqueta además de color, tokens semánticos (sin hex de marca), nunca éxito antes de confirmar en servidor (D-25).
- Prisma 7.10.0 exacto. **Sin migración** en este plan. No se edita `prisma/`.
- El ejecutor **no** edita `docs/superpowers/specs/2026-10-12-*`, `docs/decisions.md`, `docs/status.md`, el plan maestro ni `AGENTS.md` (Task 0 es del coordinador). No abre PR, no hace merge y no crea etiquetas.
- Rama: `cursor/cobros-resultado-del-mes`, creada desde `main` actualizado. Un commit al final de cada tarea, con mensajes `feat|fix|test|chore|docs(scope): …` y sin secretos.
- Plan: Starter no tiene Cobros; Plus ve solo «Cobrado de eventos del mes»; Max suma gastos, comisión y resultado (D-24).
- Entorno: `export PATH="$HOME/.local/node/bin:$PWD/node_modules/.bin:$PATH"` (pnpm no está en el PATH). Las pruebas de base de datos y los E2E usan su propio PostgreSQL (ver `docs/agent/playbook.md` → «Verificar»); **nunca** uses el contenedor `citaagil-postgres-1` (puerto 5433).
- Comandos de una prueba: `pnpm exec vitest run --project unit <archivo>` y `pnpm exec vitest run --project db <archivo>`.

## Estructura de archivos

| Archivo | Acción | Responsabilidad |
|---|---|---|
| `src/modules/reports/domain/lens.ts` | crear | Tipos y cálculo puro: `LENS_EVENT_STATUSES`, `lensTotals`, `buildMonthLens`, `hasLensActivity` |
| `src/modules/reports/lens.ts` | crear | Consultas: `lensQueries.month(ctx, range)` (filas, cobrado, gastos, comisión) |
| `src/modules/reports/queries.ts` | modificar | Exportar `localDay`, `mapRow`, `MovementRow`; `operatingResults` usa el conjunto de estados del lente |
| `src/app/(app)/cobros/lens-list.ts` | crear | Orden «recientes primero», los 5 más recientes y agrupación por día |
| `src/app/(app)/cobros/movement-card.tsx` | crear | `MovementCard`, `MovementRowView`, `formatSignedAmount` (extraídos de `movements-view.tsx`) |
| `src/app/(app)/cobros/month-summary.tsx` | crear | Resumen del mes de eventos |
| `src/app/(app)/cobros/month-list.tsx` | crear | `MonthList` (5 recientes, «Ver todos», días plegados) y `OtherMonths` |
| `src/app/(app)/cobros/movements-view.tsx` | modificar | Modo `month` además del modo `day` actual |
| `src/app/(app)/cobros/movements-filter.tsx` | modificar | Quitar la opción «Comisiones» en modo mes |
| `src/app/(app)/cobros/movements.tsx` | modificar | Usar `lensQueries`, `MonthSummary` y el modo `month` |
| `src/app/(app)/(v0)/inicio/home-kpis.ts` y `page.tsx` | modificar | Tarjetas «Cobrado de eventos del mes» y «Resultado del mes» |
| `src/app/(app)/reportes/report-blocks.tsx` y `page.tsx` | modificar | «Flujo de caja» y pie «Resultado del mes» en el bloque operativo |
| `tests/unit/reports-lens.test.ts`, `tests/unit/cobros-lens-list.test.ts` | crear | Cálculo y lista |
| `tests/db/reports-lens.test.ts` | crear | Consultas contra PostgreSQL |
| `tests/unit/home-kpis.test.ts`, `tests/e2e/v6b-caja-comisiones.spec.ts`, `tests/e2e/v7-reportes.spec.ts` | modificar | Textos y flujos que cambian |
| `tests/e2e/cobros-resultado-del-mes.spec.ts` | crear | Recorrido nuevo a 390 y 1280 |
| `docs/funciones`, `docs/manual`, `docs/qa`, `docs/tecnica`, `docs/producto`, `docs/glosario.md`, `CHANGELOG.md` | modificar | Task 8 |

---

### Task 0 (coordinador): parche del spec r27 y D-33

Lo hace el coordinador con la aprobación del usuario ya dada en el chat del diseño; el ejecutor no lo toca. Debe estar hecho antes de la Task 8.

**Files:**
- Modify: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (línea 3 de estado, fila `r27`, §7.2 Inicio y Cobros, §8.5, R-08, CA-8, CA-13)
- Modify: `docs/decisions.md` (fila D-33)

- [ ] **Step 1: fila de revisión.** Después de la fila `r26` de la tabla de revisiones, agrega:

```markdown
| r27 | 2026-11-24 | Resultado del mes por fecha de evento, aprobado por el usuario el 2026-11-24 con `docs/superpowers/specs/2026-11-24-cobros-resultado-del-mes-design.md`. Precisa §7.2 (Inicio, Cobros), §8.5 (segundo lente por fecha de evento), R-08, CA-8 y CA-13 y agrega D-33: «Movimientos» de Cobros y las tarjetas de Inicio dejan de mostrar la caja y muestran lo cobrado de los eventos del mes, sus gastos y la comisión generada; los abonos de eventos de otros meses van aparte, sin sumar. La caja (D-18, `cash_movements`, «Por día» y el CSV de movimientos) no cambia. «Movimientos» muestra los 5 más recientes del mes. Sin migración. |
```

Y en la línea 3 (`Estado:`) reemplaza el resumen que empieza con `r26 —` por `r27 — el resultado del mes se calcula por fecha de evento y la caja sigue por fecha efectiva (D-33)`, conservando el resto del estilo de esa línea.

- [ ] **Step 2: decisión.** En `docs/decisions.md`, después de la fila D-32 y con sus mismas columnas, agrega:

```markdown
| D-33 | Resultado del mes por fecha de evento: Cobros → Movimientos e Inicio muestran lo cobrado de los eventos del mes (abonos aceptados menos devoluciones, de cualquier fecha), los gastos de esos eventos y los gastos sin evento del mes, y la comisión generada; los abonos cobrados en el mes de eventos de otros meses van aparte, sin sumar. La caja sigue por fecha efectiva (D-18). | Un anticipo de un evento futuro es liquidez, no lo que el salón generó ese mes (en vns, entre el 24 % y el 63 % de lo cobrado cada mes). | §7.2, §8.5 |
```

- [ ] **Step 3: §7.2.** En el punto «**Inicio:**» cambia «P/A desde V6b: cobros del mes y flujo neto del mes» por «P/A desde V6b (r27): «Cobrado de eventos del mes» y, en Max, «Resultado del mes», ambos por fecha de evento». En el punto «**Cobros (P/A; el Vendedor no entra):**» reemplaza la frase que empieza en ««Movimientos» lista el periodo por fecha efectiva» y termina antes de ««Por revisar»» por:

```markdown
«Movimientos» muestra el mes de los eventos (r27): resumen con «Resultado del mes» (Max) o «Cobrado de eventos del mes» (Plus); los 5 movimientos más recientes del mes, del más nuevo al más viejo, y el resto agrupado por día con «Ver todos»; y un bloque plegado «Dinero de otros meses (liquidez)» que no suma. Lleva signo escrito y filtro por tipo y por método; anular o devolver un abono usa los mismos formularios de la pestaña Pagos, y un gasto se anula con motivo. «Por día» sigue siendo la caja por fecha efectiva y separa efectivo, transferencia y depósito.
```

- [ ] **Step 4: §8.5.** Al final del párrafo de §8.5 (antes de la línea `---`), agrega:

```markdown
*Resultado del mes (r27, D-33)*: un segundo lente por fecha de evento sobre las mismas tablas, sin migración y sin cambiar `cash_movements`. Eventos con `eventDate` en el mes y estado `HOLD`, `CONFIRMED`, `COMPLETED` o `CANCELLED`. *Cobrado de eventos del mes*: Σ de las filas de caja de esos eventos que son abono, anulación, devolución o anulación de devolución, de cualquier fecha. *Gastos del mes*: gastos y anulaciones de esos eventos, más gastos y anulaciones sin evento con `spentAt` en el mes. *Comisión generada*: Σ de los asientos de comisión del evento que no son pago. *Resultado del mes* = cobrado − gastos − comisión generada. *Dinero de otros meses*: filas de abono, anulación y devolución con fecha efectiva en el mes de eventos con `eventDate` fuera del mes; no entra en el resultado. Plus ve solo el cobrado; Max, todo (D-24). Inicio, Cobros y Reportes leen la misma función.
```

- [ ] **Step 5: trazabilidad y criterios.** En la fila R-08 de §9.1 deja «Reportes por fecha de evento vs. fecha efectiva; caja estable entre periodos; el resultado del mes por fecha de evento da la misma cifra en Inicio, Cobros y Reportes». Al final de **CA-8** agrega: «Resultado del mes (r27): con un evento de noviembre pagado en octubre y en noviembre, un evento de diciembre pagado en noviembre, un cancelado con anticipo retenido, un gasto de evento y uno sin evento, el «cobrado de eventos del mes» de noviembre suma los cobros del evento de noviembre y del cancelado, el anticipo de diciembre queda en «dinero de otros meses» sin sumar, y «resultado del mes» = cobrado − gastos − comisión generada; Inicio, Cobros y Reportes dan la misma cifra.» Al final de **CA-13** agrega: «El resultado del mes no crea ingresos: lee las mismas filas de `cash_movements`.»

- [ ] **Step 6: verificar.** Run: `node scripts/docs/check.mjs`. Expected: `docs:check OK`.

---

### Task 1: dominio puro del lente

**Files:**
- Create: `src/modules/reports/domain/lens.ts`
- Test: `tests/unit/reports-lens.test.ts`

**Interfaces:**
- Consumes: `operatingResult` de `@/modules/reports/domain/sales`; `CashSource` de `@/modules/reports/domain/cash`; `Cents` de `@/lib/money`.
- Produces: `LENS_EVENT_STATUSES`, `COLLECTION_SOURCE_LIST`, `EXPENSE_SOURCE_LIST`, `LensBucket`, `LensTotals`, `MonthLens`, `lensTotals(rows)`, `buildMonthLens({ totals, commission, withCosts })`, `hasLensActivity(row)`.

- [ ] **Step 1: escribe la prueba que falla.** Crea `tests/unit/reports-lens.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import type { CashSource } from '@/modules/reports/domain/cash'
import {
  buildMonthLens,
  hasLensActivity,
  lensTotals,
  type LensBucket,
} from '@/modules/reports/domain/lens'

const row = (source: CashSource, signedAmount: bigint, bucket: LensBucket) => ({
  source,
  signedAmount,
  bucket,
})

describe('lensTotals', () => {
  it('suma el cobrado de los eventos del mes: abonos, anulaciones y devoluciones', () => {
    const totals = lensTotals([
      row('PAYMENT', 100_000n, 'EVENT'),
      row('PAYMENT_REVERSAL', -20_000n, 'EVENT'),
      row('REFUND', -10_000n, 'EVENT'),
      row('REFUND_VOID', 5_000n, 'EVENT'),
    ])
    expect(totals.collected).toBe(75_000n)
  })

  it('separa gastos de evento, gastos sin evento y dinero de otros meses', () => {
    const totals = lensTotals([
      row('EXPENSE', -30_000n, 'EVENT'),
      row('EXPENSE_VOID', 5_000n, 'EVENT'),
      row('EXPENSE', -40_000n, 'LOOSE'),
      row('PAYMENT', 90_000n, 'OTHER'),
      row('REFUND', -10_000n, 'OTHER'),
    ])
    expect(totals.eventExpenses).toBe(25_000n)
    expect(totals.looseExpenses).toBe(40_000n)
    expect(totals.otherMonths).toBe(80_000n)
    expect(totals.collected).toBe(0n)
  })

  it('ignora los pagos de comisión: viven solo en la caja', () => {
    const totals = lensTotals([row('COMMISSION_PAYMENT', -20_000n, 'LOOSE')])
    expect(totals).toEqual({
      collected: 0n,
      eventExpenses: 0n,
      looseExpenses: 0n,
      otherMonths: 0n,
    })
  })
})

describe('buildMonthLens', () => {
  const totals = {
    collected: 70_000n,
    eventExpenses: 25_000n,
    looseExpenses: 40_000n,
    otherMonths: 80_000n,
  }

  it('Max: resultado = cobrado − gastos − comisión generada', () => {
    const lens = buildMonthLens({ totals, commission: 2_000n, withCosts: true })
    expect(lens.result).toBe(3_000n)
    expect(lens.costs).toEqual({
      eventExpenses: 25_000n,
      looseExpenses: 40_000n,
      commission: 2_000n,
    })
    expect(lens.otherMonths).toBe(80_000n)
  })

  it('Plus: solo el cobrado; sin gastos ni resultado', () => {
    const lens = buildMonthLens({ totals, commission: 2_000n, withCosts: false })
    expect(lens.collected).toBe(70_000n)
    expect(lens.costs).toBeNull()
    expect(lens.result).toBeNull()
  })
})

describe('hasLensActivity', () => {
  it('un evento sin dinero, gastos ni comisión no cuenta', () => {
    expect(hasLensActivity({ collected: 0n, expenses: 0n, commission: 0n })).toBe(false)
    expect(hasLensActivity({ collected: 1n, expenses: 0n, commission: 0n })).toBe(true)
    expect(hasLensActivity({ collected: 0n, expenses: 1n, commission: 0n })).toBe(true)
    expect(hasLensActivity({ collected: 0n, expenses: 0n, commission: 1n })).toBe(true)
  })
})
```

- [ ] **Step 2: corre la prueba y confirma que falla.** Run: `pnpm exec vitest run --project unit tests/unit/reports-lens.test.ts`. Expected: FAIL («Cannot find module '@/modules/reports/domain/lens'»).

- [ ] **Step 3: implementa el dominio.** Crea `src/modules/reports/domain/lens.ts`:

```ts
import type { Cents } from '@/lib/money'
import type { CashSource } from '@/modules/reports/domain/cash'
import { operatingResult } from '@/modules/reports/domain/sales'

/** Eventos que llevan o pueden llevar dinero (borrador y cotizado no): D-33. */
export const LENS_EVENT_STATUSES = ['HOLD', 'CONFIRMED', 'COMPLETED', 'CANCELLED'] as const

export const COLLECTION_SOURCE_LIST: readonly CashSource[] = [
  'PAYMENT',
  'PAYMENT_REVERSAL',
  'REFUND',
  'REFUND_VOID',
]

export const EXPENSE_SOURCE_LIST: readonly CashSource[] = ['EXPENSE', 'EXPENSE_VOID']

/**
 * EVENT: dinero o gasto de un evento con fecha en el mes (de cualquier fecha efectiva).
 * LOOSE: gasto sin evento con fecha de gasto en el mes.
 * OTHER: cobro hecho en el mes de un evento con fecha fuera del mes (liquidez, no suma).
 */
export type LensBucket = 'EVENT' | 'LOOSE' | 'OTHER'

export type LensTotals = {
  collected: Cents
  eventExpenses: Cents
  looseExpenses: Cents
  otherMonths: Cents
}

export type MonthLens = {
  /** Cobrado de eventos del mes: abonos aceptados menos devoluciones, de cualquier fecha. */
  collected: Cents
  /** `null` cuando el plan no incluye gastos y comisiones (Plus). */
  costs: { eventExpenses: Cents; looseExpenses: Cents; commission: Cents } | null
  /** `null` cuando `costs` es `null`. */
  result: Cents | null
  /** Dinero de otros meses (liquidez): no entra en el resultado. */
  otherMonths: Cents
}

export function lensTotals(
  rows: readonly { source: CashSource; signedAmount: Cents; bucket: LensBucket }[],
): LensTotals {
  let collected = 0n
  let eventExpenses = 0n
  let looseExpenses = 0n
  let otherMonths = 0n
  for (const row of rows) {
    const money = COLLECTION_SOURCE_LIST.includes(row.source)
    const expense = EXPENSE_SOURCE_LIST.includes(row.source)
    if (row.bucket === 'EVENT' && money) collected += row.signedAmount
    else if (row.bucket === 'EVENT' && expense) eventExpenses -= row.signedAmount
    else if (row.bucket === 'LOOSE' && expense) looseExpenses -= row.signedAmount
    else if (row.bucket === 'OTHER' && money) otherMonths += row.signedAmount
  }
  return { collected, eventExpenses, looseExpenses, otherMonths }
}

export function buildMonthLens(input: {
  totals: LensTotals
  commission: Cents
  withCosts: boolean
}): MonthLens {
  const { totals } = input
  if (!input.withCosts) {
    return {
      collected: totals.collected,
      costs: null,
      result: null,
      otherMonths: totals.otherMonths,
    }
  }
  const costs = {
    eventExpenses: totals.eventExpenses,
    looseExpenses: totals.looseExpenses,
    commission: input.commission,
  }
  return {
    collected: totals.collected,
    costs,
    result: operatingResult({
      collected: totals.collected,
      expenses: costs.eventExpenses + costs.looseExpenses,
      commission: costs.commission,
    }),
    otherMonths: totals.otherMonths,
  }
}

/** Un evento sin dinero, gastos ni comisión no aparece en el resultado operativo. */
export function hasLensActivity(row: {
  collected: Cents
  expenses: Cents
  commission: Cents
}): boolean {
  return row.collected !== 0n || row.expenses !== 0n || row.commission !== 0n
}
```

- [ ] **Step 4: corre la prueba y confirma que pasa.** Run: `pnpm exec vitest run --project unit tests/unit/reports-lens.test.ts`. Expected: PASS (7 pruebas).

- [ ] **Step 5: tipos y commit.** Run: `pnpm typecheck`. Expected: exit 0. Luego:

```bash
git add src/modules/reports/domain/lens.ts tests/unit/reports-lens.test.ts
git commit -m "feat(reportes): dominio del resultado del mes por fecha de evento"
```

---

### Task 2: consultas del lente

**Files:**
- Modify: `src/modules/reports/queries.ts` (solo agregar `export` a `MovementRow`, `mapRow` y `localDay`)
- Create: `src/modules/reports/lens.ts`
- Test: `tests/db/reports-lens.test.ts`

**Interfaces:**
- Consumes (Task 1): `buildMonthLens`, `lensTotals`, `LENS_EVENT_STATUSES`, `COLLECTION_SOURCE_LIST`, `EXPENSE_SOURCE_LIST`, `LensBucket`, `MonthLens`.
- Produces: `LensMovement = CashMovement & { eventDate: LocalDate | null; bucket: LensBucket }`, `LensRange = { from: Date; to: Date; venueId?: string }`, `lensQueries.month(ctx, range): Promise<{ lens: MonthLens; rows: LensMovement[] }>`.

- [ ] **Step 1: escribe la prueba de base de datos que falla.** Crea `tests/db/reports-lens.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import { addLocalDays, startOfLocalDay } from '@/lib/time'
import { lensQueries } from '@/modules/reports/lens'
import { reportsQueries } from '@/modules/reports/queries'
import { registerExpense } from '@/usecases/register-expense'
import { registerPayment } from '@/usecases/register-payment'
import {
  TZ,
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

// Mismo mecanismo que `catalog-public.test.ts`: el plan activo se cambia sin reimportar `env`.
const active = { name: 'max' as PlanName }
vi.mock('@/lib/plan', async () => {
  const actual = await vi.importActual<typeof import('@/lib/plan')>('@/lib/plan')
  return {
    ...actual,
    currentPlan: () =>
      actual.resolvePlan(
        active.name === 'starter'
          ? { PLAN: 'starter', MAX_VENUES: 1, MAX_USERS: 3 }
          : active.name === 'plus'
            ? { PLAN: 'plus', MAX_VENUES: 3, MAX_USERS: 8 }
            : { PLAN: 'max', MAX_VENUES: 5, MAX_USERS: 20 },
      ),
  }
})

const k = () => randomUUID()
const novStart = startOfLocalDay('2026-11-01', TZ)
const decStart = startOfLocalDay(addLocalDays('2026-11-01', 30), TZ)
const janStart = startOfLocalDay('2027-01-01', TZ)
const nov = { from: novStart, to: decStart }

/** Línea base: sin ella `registerPayment` rechaza el abono por exceder el saldo. */
async function contract(eventId: string, cents: bigint) {
  await prisma.eventLine.create({
    data: {
      eventId,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: cents,
      amount: cents,
    },
  })
}

async function seedScenario() {
  const venue = await seedVenue()

  // A: evento de noviembre con un anticipo en octubre y un abono en noviembre.
  const a = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-11-20' })
  await contract(a.id, 500_000n)
  await registerPayment(owner, a.id, {
    idempotencyKey: k(),
    amount: '2000.00',
    method: 'CASH',
    paidOn: '2026-10-15',
  })
  await registerPayment(owner, a.id, {
    idempotencyKey: k(),
    amount: '500.00',
    method: 'CASH',
    paidOn: '2026-11-05',
  })

  // B: evento de diciembre con un anticipo cobrado en noviembre (liquidez).
  const b = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-12-10' })
  await contract(b.id, 300_000n)
  await registerPayment(owner, b.id, {
    idempotencyKey: k(),
    amount: '1000.00',
    method: 'CASH',
    paidOn: '2026-11-12',
  })

  // C: evento de noviembre cancelado con el anticipo retenido.
  const c = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-11-25' })
  await contract(c.id, 200_000n)
  await registerPayment(owner, c.id, {
    idempotencyKey: k(),
    amount: '600.00',
    method: 'CASH',
    paidOn: '2026-11-01',
  })
  await prisma.event.update({ where: { id: c.id }, data: { status: 'CANCELLED' } })

  // D: apartado de noviembre sin dinero.
  await seedEvent(venue.id, { status: 'HOLD', eventDate: '2026-11-08' })

  // Gasto del evento A pagado en octubre: cuenta en noviembre (el mes del evento).
  await registerExpense(owner, {
    idempotencyKey: k(),
    amount: '300',
    category: 'EVENT_SUPPLIERS',
    method: 'CASH',
    concept: 'Proveedor del evento',
    eventId: a.id,
    spentOn: '2026-10-20',
  })
  // Gasto general de noviembre y otro de octubre (este no cuenta).
  await registerExpense(owner, {
    idempotencyKey: k(),
    amount: '100',
    category: 'UTILITIES',
    method: 'CASH',
    concept: 'Luz de noviembre',
    spentOn: '2026-11-10',
  })
  await registerExpense(owner, {
    idempotencyKey: k(),
    amount: '50',
    category: 'UTILITIES',
    method: 'CASH',
    concept: 'Luz de octubre',
    spentOn: '2026-10-28',
  })
  // Comisión generada por A.
  await prisma.commissionEntry.create({
    data: {
      eventId: a.id,
      beneficiaryUserId: 'u-seller',
      rateBps: 1000,
      kind: 'ACCRUAL',
      amount: 20_000n,
      baseAmount: 250_000n,
      sourceType: 'PAYMENT',
      sourceId: k(),
    },
  })
  return { venue, a, b, c }
}

describe('lensQueries.month (resultado del mes por fecha de evento)', { concurrent: false }, () => {
  beforeEach(async () => {
    active.name = 'max'
    await resetScheduling()
  })

  it('noviembre: cobrado de sus eventos, gastos del mes, comisión y resultado', async () => {
    await seedScenario()
    const { lens } = await lensQueries.month(owner, nov)
    // A: 2000 (octubre) + 500; C: 600 retenido. B es de diciembre.
    expect(lens.collected).toBe(310_000n)
    expect(lens.costs).toEqual({
      eventExpenses: 30_000n,
      looseExpenses: 10_000n,
      commission: 20_000n,
    })
    expect(lens.result).toBe(250_000n)
    // El anticipo de B cobrado en noviembre es liquidez y no suma.
    expect(lens.otherMonths).toBe(100_000n)
  })

  it('diciembre: el anticipo de B pasa a ser lo cobrado de sus eventos', async () => {
    await seedScenario()
    const dec = { from: decStart, to: janStart }
    const { lens } = await lensQueries.month(owner, dec)
    expect(lens.collected).toBe(100_000n)
    expect(lens.otherMonths).toBe(0n)
  })

  it('la lista clasifica cada fila, trae la fecha del evento y va de lo más nuevo a lo más viejo', async () => {
    const { a } = await seedScenario()
    const { rows } = await lensQueries.month(owner, nov)
    const byBucket = (bucket: string) => rows.filter((r) => r.bucket === bucket)
    expect(byBucket('EVENT')).toHaveLength(4) // 2 abonos de A, 1 de C y el gasto del evento A
    expect(byBucket('LOOSE')).toHaveLength(1)
    expect(byBucket('OTHER')).toHaveLength(1)
    const paymentA = rows.find(
      (r) => r.source === 'PAYMENT' && r.eventId === a.id && r.signedAmount === 50_000n,
    )
    expect(paymentA?.eventDate).toBe('2026-11-20')
    const times = rows.map((r) => r.effectiveAt.getTime())
    expect(times).toEqual([...times].sort((x, y) => y - x))
    // Los pagos de comisión nunca entran a esta lista.
    expect(rows.some((r) => r.source === 'COMMISSION_PAYMENT')).toBe(false)
  })

  it('el resultado coincide con el resultado operativo menos los gastos sin evento', async () => {
    await seedScenario()
    const { lens } = await lensQueries.month(owner, nov)
    const operating = await reportsQueries.operatingResults(owner, nov)
    const sum = operating.reduce((total, row) => total + row.result, 0n)
    expect(lens.result).toBe(sum - (lens.costs?.looseExpenses ?? 0n))
  })

  it('Plus: solo el cobrado; sin gastos ni filas de gasto', async () => {
    await seedScenario()
    active.name = 'plus'
    const { lens, rows } = await lensQueries.month(owner, nov)
    expect(lens.collected).toBe(310_000n)
    expect(lens.costs).toBeNull()
    expect(lens.result).toBeNull()
    expect(rows.some((r) => r.source === 'EXPENSE' || r.source === 'EXPENSE_VOID')).toBe(false)
  })

  it('el Administrador solo ve sus salones y no ve gastos generales; el Vendedor no entra', async () => {
    const { venue } = await seedScenario()
    const other = await seedVenue({ name: 'Salón Norte' })

    const own = await lensQueries.month(adminOf(venue.id), nov)
    expect(own.lens.collected).toBe(310_000n)
    expect(own.lens.costs?.looseExpenses).toBe(0n)

    const none = await lensQueries.month(adminOf(other.id), nov)
    expect(none.lens.collected).toBe(0n)
    expect(none.rows).toEqual([])

    const selected = await lensQueries.month(owner, { ...nov, venueId: other.id })
    expect(selected.lens.collected).toBe(0n)

    await expect(lensQueries.month(sellerOf(venue.id), nov)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('Starter no tiene Cobros', async () => {
    active.name = 'starter'
    await expect(lensQueries.month(owner, nov)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
```

- [ ] **Step 2: corre la prueba y confirma que falla.** Run: `pnpm exec vitest run --project db tests/db/reports-lens.test.ts`. Expected: FAIL («Cannot find module '@/modules/reports/lens'»).

- [ ] **Step 3: exporta los ayudantes de `queries.ts`.** En `src/modules/reports/queries.ts` cambia exactamente tres declaraciones, sin tocar nada más:
  - `type MovementRow = {` → `export type MovementRow = {`
  - `function mapRow(r: MovementRow): CashMovement {` → `export function mapRow(r: MovementRow): CashMovement {`
  - `function localDay(instant: Date): Prisma.Sql {` → `export function localDay(instant: Date): Prisma.Sql {`

- [ ] **Step 4: implementa las consultas.** Crea `src/modules/reports/lens.ts`:

```ts
import { authorize, type Ctx } from '@/lib/authz'
import { Prisma, prisma } from '@/lib/db'
import type { Cents } from '@/lib/money'
import { areaOn, assertArea, currentPlan } from '@/lib/plan'
import type { LocalDate } from '@/lib/time'
import {
  buildMonthLens,
  COLLECTION_SOURCE_LIST,
  EXPENSE_SOURCE_LIST,
  LENS_EVENT_STATUSES,
  lensTotals,
  type LensBucket,
  type MonthLens,
} from '@/modules/reports/domain/lens'
import { localDay, mapRow, type CashMovement, type MovementRow } from '@/modules/reports/queries'

export type LensMovement = CashMovement & { eventDate: LocalDate | null; bucket: LensBucket }
export type LensRange = { from: Date; to: Date; venueId?: string }

type LensRow = MovementRow & { event_date: string | null; bucket: string }

/** Alcance de salones con la columna calificada (la consulta une `events`, que también tiene `venue_id`). */
function scopeSql(
  ctx: Ctx,
  column: 'cm.venue_id' | 'e.venue_id',
  venueId: string | undefined,
): Prisma.Sql {
  const col = Prisma.raw(column)
  if (venueId !== undefined && ctx.venueIds !== 'ALL' && !ctx.venueIds.includes(venueId)) {
    return Prisma.sql`AND false`
  }
  const parts: Prisma.Sql[] = []
  if (ctx.venueIds !== 'ALL') {
    parts.push(
      ctx.venueIds.length === 0
        ? Prisma.sql`AND false`
        : Prisma.sql`AND ${col} = ANY(ARRAY[${Prisma.join(ctx.venueIds)}]::text[])`,
    )
  }
  if (venueId !== undefined) parts.push(Prisma.sql`AND ${col} = ${venueId}`)
  return parts.length === 0 ? Prisma.empty : Prisma.join(parts, ' ')
}

async function fetchRows(ctx: Ctx, range: LensRange, withCosts: boolean): Promise<LensMovement[]> {
  const statuses = Prisma.join([...LENS_EVENT_STATUSES])
  const moneySources = Prisma.join([...COLLECTION_SOURCE_LIST])
  const eventSources = Prisma.join(
    withCosts ? [...COLLECTION_SOURCE_LIST, ...EXPENSE_SOURCE_LIST] : [...COLLECTION_SOURCE_LIST],
  )
  const looseBranch = withCosts
    ? Prisma.sql`OR (bucket = 'LOOSE' AND source IN (${Prisma.join([...EXPENSE_SOURCE_LIST])})
         AND effective_at >= ${range.from} AND effective_at < ${range.to})`
    : Prisma.empty
  const rows = await prisma.$queryRaw<LensRow[]>`
    WITH m AS (
      SELECT cm.source, cm.source_id, cm.signed_amount, cm.effective_at, cm.recorded_at, cm.method,
             cm.venue_id, cm.event_id, cm.by_id, cm.category, cm.concept, cm.beneficiary_name,
             cm.fact_status, e.event_date,
             CASE
               WHEN cm.event_id IS NOT NULL AND e.status::text IN (${statuses})
                    AND e.event_date >= ${localDay(range.from)}
                    AND e.event_date < ${localDay(range.to)}
                 THEN 'EVENT'
               WHEN cm.event_id IS NULL THEN 'LOOSE'
               ELSE 'OTHER'
             END AS bucket
      FROM cash_movements cm
      LEFT JOIN events e ON e.id = cm.event_id
      WHERE true ${scopeSql(ctx, 'cm.venue_id', range.venueId)}
    )
    SELECT source, source_id, signed_amount, effective_at, recorded_at, method, venue_id, event_id,
           by_id, category, concept, beneficiary_name, fact_status, event_date, bucket
    FROM m
    WHERE (bucket = 'EVENT' AND source IN (${eventSources}))
       ${looseBranch}
       OR (bucket = 'OTHER' AND source IN (${moneySources})
           AND effective_at >= ${range.from} AND effective_at < ${range.to})
    ORDER BY effective_at DESC, recorded_at DESC, source_id DESC`
  return rows.map((r) => ({
    ...mapRow(r),
    eventDate: (r.event_date ?? null) as LocalDate | null,
    bucket: r.bucket as LensBucket,
  }))
}

async function fetchCommission(ctx: Ctx, range: LensRange): Promise<Cents> {
  const [row] = await prisma.$queryRaw<{ commission: bigint }[]>`
    SELECT COALESCE(SUM(ce.amount), 0)::bigint AS commission
    FROM commission_entries ce
    JOIN events e ON e.id = ce.event_id
    WHERE ce.kind::text <> 'PAYOUT'
      AND e.status::text IN (${Prisma.join([...LENS_EVENT_STATUSES])})
      AND e.event_date >= ${localDay(range.from)}
      AND e.event_date < ${localDay(range.to)}
      ${scopeSql(ctx, 'e.venue_id', range.venueId)}`
  return row?.commission ?? 0n
}

export const lensQueries = {
  /**
   * Resultado del mes por fecha de evento (D-33). `rows` son las filas del mes de eventos y las del
   * dinero de otros meses, de la más reciente a la más antigua. Gastos y comisión solo en Max.
   */
  async month(ctx: Ctx, range: LensRange): Promise<{ lens: MonthLens; rows: LensMovement[] }> {
    assertArea(currentPlan().name, 'cobros')
    authorize(ctx, 'cash.read')
    const withCosts = areaOn(currentPlan().name, 'expenses')
    const [rows, commission] = await Promise.all([
      fetchRows(ctx, range, withCosts),
      withCosts ? fetchCommission(ctx, range) : Promise.resolve(0n),
    ])
    return { lens: buildMonthLens({ totals: lensTotals(rows), commission, withCosts }), rows }
  },
}
```

- [ ] **Step 5: corre la prueba y confirma que pasa.** Run: `pnpm exec vitest run --project db tests/db/reports-lens.test.ts`. Expected: PASS (7 pruebas). Si falla `registerPayment` o `registerExpense` por una regla de negocio (saldo, estado del evento), ajusta el dato de la prueba, no la consulta; una diferencia en los totales o en la clasificación de filas es un defecto de la consulta.

- [ ] **Step 6: tipos, lint y commit.** Run: `pnpm typecheck && pnpm lint`. Expected: exit 0 y 0 errores. Luego:

```bash
git add src/modules/reports/queries.ts src/modules/reports/lens.ts tests/db/reports-lens.test.ts
git commit -m "feat(reportes): consultas del resultado del mes por fecha de evento"
```

---

### Task 3: Reportes usa el mismo conjunto de eventos

**Files:**
- Modify: `src/modules/reports/queries.ts` (`operatingResults`)
- Modify: `src/app/(app)/reportes/report-blocks.tsx` (`FlowBlock`, `OperatingBlock`)
- Modify: `src/app/(app)/reportes/page.tsx`
- Modify: `tests/db/reports-sales.test.ts`, `tests/e2e/v7-reportes.spec.ts`

**Interfaces:**
- Consumes (Task 1 y 2): `LENS_EVENT_STATUSES`, `hasLensActivity`, `MonthLens`, `lensQueries.month`.
- Produces: `OperatingBlock` con la prop `lens: MonthLens`.

- [ ] **Step 1: prueba que falla.** Agrega a `tests/db/reports-sales.test.ts`, dentro del `describe` existente y después de la primera prueba:

```ts
  it('el resultado operativo incluye un cancelado con anticipo retenido y omite un evento sin movimiento', async () => {
    const venue = await seedVenue()
    const kept = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-11-12' })
    await prisma.eventLine.create({
      data: {
        eventId: kept.id,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: 1_000_000n,
        amount: 1_000_000n,
      },
    })
    await registerPayment(owner, kept.id, {
      idempotencyKey: k(),
      amount: '700.00',
      method: 'CASH',
      paidOn: '2026-11-02',
    })
    await prisma.event.update({ where: { id: kept.id }, data: { status: 'CANCELLED' } })
    await seedEvent(venue.id, { status: 'HOLD', eventDate: '2026-11-14' })

    const rows = await reportsQueries.operatingResults(owner, { from: novStart, to: decStart })
    expect(rows.map((r) => r.eventId)).toEqual([kept.id])
    expect(rows[0]?.collected).toBe(70_000n)
  })
```

Run: `pnpm exec vitest run --project db tests/db/reports-sales.test.ts`. Expected: FAIL (el cancelado no aparece: hoy solo entran `CONFIRMED` y `COMPLETED`).

- [ ] **Step 2: ensancha `operatingResults`.** En `src/modules/reports/queries.ts`:
  1. Agrega al bloque de imports: `import { hasLensActivity, LENS_EVENT_STATUSES } from '@/modules/reports/domain/lens'`.
  2. Debajo de `confirmedInRange`, agrega:

```ts
/** Mismo conjunto de eventos que el resultado del mes (D-33): apartados, confirmados, realizados y cancelados. */
function lensEventsInRange(ctx: Ctx, range: SalesRange): Prisma.Sql {
  return Prisma.sql`
    e.status::text IN (${Prisma.join([...LENS_EVENT_STATUSES])})
    AND e.event_date >= ${localDay(range.from)}
    AND e.event_date < ${localDay(range.to)}
    ${venueClause(ctx)}
    ${selectedVenueClause(ctx, range.venueId)}`
}
```
  3. En `fetchOperatingResults` cambia `WHERE ${confirmedInRange(ctx, range)}` por `WHERE ${lensEventsInRange(ctx, range)}`. `contractedSales` y `pendingCollection` **no** cambian.
  4. En ese mismo `fetchOperatingResults`, deja el `return rows.map((r) => ({ … }))` como está y agrégale al final `.filter((row) => hasLensActivity(row))`, para que un evento sin dinero, gastos ni comisión no aparezca.

- [ ] **Step 3: corre la prueba.** Run: `pnpm exec vitest run --project db tests/db/reports-sales.test.ts tests/db/reports-lens.test.ts`. Expected: PASS.

- [ ] **Step 4: renombra «Flujo del periodo» a «Flujo de caja».** En `src/app/(app)/reportes/report-blocks.tsx` cambia `title="Flujo del periodo"` por `title="Flujo de caja"` (línea ~301) y `caption="Flujo del periodo por método"` por `caption="Flujo de caja por método"` (línea ~339). En `tests/e2e/v7-reportes.spec.ts` cambia `'Flujo del periodo'` por `'Flujo de caja'` en la lista de encabezados. El CSV y su `slug` (`flujo`) no cambian. Busca otros usos con `grep -rn "Flujo del periodo" src tests` y deja solo los de `docs/`.

- [ ] **Step 5: pie «Resultado del mes» en el bloque operativo.** En `src/app/(app)/reportes/page.tsx` importa `lensQueries` de `@/modules/reports/lens` y agrega a la lista del `Promise.all` (después de `reportsQueries.operatingResults(ctx, queryRange)`) `lensQueries.month(ctx, queryRange)`; recibe el resultado como `lensMonth` y pasa `lens={lensMonth.lens}` a `<OperatingBlock …>`. Ajusta el desestructurado de `Promise.all` para que el orden coincida (el nuevo valor va justo después de `operating`).

  En `report-blocks.tsx` agrega `import type { MonthLens } from '@/modules/reports/domain/lens'`, la prop `lens: MonthLens` a `OperatingBlock` (en la desestructura y en el tipo) y, antes de su `return`, estas líneas:

```tsx
  const minus = (cents: bigint) => (cents === 0n ? formatMoney(0n) : `−${formatMoney(cents)}`)
  const footer =
    lens.costs !== null && (rows.length > 0 || lens.costs.looseExpenses !== 0n) ? (
      <dl className="grid gap-1 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted-foreground">Gastos sin evento del mes</dt>
          <dd className="font-medium tabular-nums">{minus(lens.costs.looseExpenses)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="font-semibold">Resultado del mes</dt>
          <dd className="font-semibold tabular-nums">{formatMoney(lens.result ?? 0n)}</dd>
        </div>
      </dl>
    ) : null
```

  Dentro de `<ReportBlock id="resultado-operativo" …>` envuelve el ternario actual como primer hijo y agrega `{footer}` como segundo hijo (`<ReportBlock …>{rows.length === 0 ? (…) : (…)}{footer}</ReportBlock>`).

- [ ] **Step 6: verificación.** Run: `pnpm typecheck && pnpm lint && pnpm exec vitest run --project unit tests/unit/reportes-page.test.ts tests/unit/reports-domain.test.ts && pnpm exec vitest run --project db tests/db/reports-sales.test.ts tests/db/reports-export.test.ts`. Expected: todo en verde. Si `reports-export.test.ts` falla porque el conjunto de eventos del resultado operativo ahora es más amplio, ajusta su dato de prueba (no la consulta) solo si el evento nuevo que aparece es un `HOLD` o `CANCELLED` con dinero que esa prueba sembró a propósito.

- [ ] **Step 7: commit.**

```bash
git add src/modules/reports/queries.ts "src/app/(app)/reportes" tests/db/reports-sales.test.ts tests/e2e/v7-reportes.spec.ts
git commit -m "feat(reportes): resultado operativo con el conjunto del resultado del mes y flujo de caja"
```

---

### Task 4: ayudantes de lista de Movimientos

**Files:**
- Create: `src/app/(app)/cobros/lens-list.ts`
- Test: `tests/unit/cobros-lens-list.test.ts`

**Interfaces:**
- Produces: `RECENT_COUNT = 5`, `sortRecentFirst(rows)`, `splitRecent(rows, count?)`, `groupByDay(rows, timeZone)`, `DayGroup<T>`; todas sobre filas con `effectiveAt`, `recordedAt` (ISO), `sourceId` y `signedAmount` (cadena de centavos).

- [ ] **Step 1: prueba que falla.** Crea `tests/unit/cobros-lens-list.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { groupByDay, RECENT_COUNT, sortRecentFirst, splitRecent } from '@/app/(app)/cobros/lens-list'

const row = (id: string, effectiveAt: string, recordedAt: string, signedAmount = '100') => ({
  sourceId: id,
  effectiveAt,
  recordedAt,
  signedAmount,
})

describe('sortRecentFirst', () => {
  it('ordena por fecha efectiva descendente y desempata por captura descendente', () => {
    const sorted = sortRecentFirst([
      row('a', '2026-11-10T20:00:00.000Z', '2026-11-10T21:00:00.000Z'),
      row('b', '2026-11-12T20:00:00.000Z', '2026-11-12T09:00:00.000Z'),
      row('c', '2026-11-12T20:00:00.000Z', '2026-11-12T18:00:00.000Z'),
    ])
    expect(sorted.map((r) => r.sourceId)).toEqual(['c', 'b', 'a'])
  })

  it('no modifica el arreglo recibido', () => {
    const input = [row('a', '2026-11-01T20:00:00.000Z', '2026-11-01T20:00:00.000Z')]
    sortRecentFirst(input)
    expect(input).toHaveLength(1)
  })
})

describe('splitRecent', () => {
  it('toma los 5 más recientes y deja el resto en orden', () => {
    const rows = Array.from({ length: 8 }, (_, i) =>
      row(`r${i}`, `2026-11-${String(i + 1).padStart(2, '0')}T20:00:00.000Z`, '2026-11-01T00:00:00.000Z'),
    )
    const { recent, rest } = splitRecent(rows)
    expect(RECENT_COUNT).toBe(5)
    expect(recent.map((r) => r.sourceId)).toEqual(['r7', 'r6', 'r5', 'r4', 'r3'])
    expect(rest.map((r) => r.sourceId)).toEqual(['r2', 'r1', 'r0'])
  })

  it('con menos de 5 no deja resto', () => {
    const { recent, rest } = splitRecent([row('a', '2026-11-01T20:00:00.000Z', '2026-11-01T20:00:00.000Z')])
    expect(recent).toHaveLength(1)
    expect(rest).toEqual([])
  })
})

describe('groupByDay', () => {
  it('agrupa por día local, del más nuevo al más viejo, con su neto', () => {
    // América/Tijuana va 8 h detrás de UTC en noviembre: 08:00Z es 00:00 del 20.
    const rows = [
      row('x', '2026-11-21T05:00:00.000Z', '2026-11-21T05:00:00.000Z', '-4000'),
      row('y', '2026-11-20T08:00:00.000Z', '2026-11-20T08:00:00.000Z', '10000'),
      row('z', '2026-11-19T12:00:00.000Z', '2026-11-19T12:00:00.000Z', '500'),
    ]
    const groups = groupByDay(rows, 'America/Tijuana')
    expect(groups.map((g) => g.day)).toEqual(['2026-11-20', '2026-11-19'])
    expect(groups[0]?.rows.map((r) => r.sourceId)).toEqual(['x', 'y'])
    expect(groups[0]?.net).toBe(6000n)
    expect(groups[1]?.net).toBe(500n)
  })
})
```

Run: `pnpm exec vitest run --project unit tests/unit/cobros-lens-list.test.ts`. Expected: FAIL (módulo inexistente).

- [ ] **Step 2: implementa.** Crea `src/app/(app)/cobros/lens-list.ts`:

```ts
import { instantToLocal, type LocalDate } from '@/lib/time'

/** Cuántos movimientos se ven sin abrir «Ver todos» (H-0030). */
export const RECENT_COUNT = 5

type ListRow = {
  effectiveAt: string
  recordedAt: string
  sourceId: string
  signedAmount: string
}

/** Fecha efectiva descendente; empate por fecha de captura descendente y luego por id. */
export function sortRecentFirst<T extends ListRow>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    if (a.effectiveAt !== b.effectiveAt) return a.effectiveAt < b.effectiveAt ? 1 : -1
    if (a.recordedAt !== b.recordedAt) return a.recordedAt < b.recordedAt ? 1 : -1
    if (a.sourceId === b.sourceId) return 0
    return a.sourceId < b.sourceId ? 1 : -1
  })
}

export function splitRecent<T extends ListRow>(
  rows: readonly T[],
  count: number = RECENT_COUNT,
): { recent: T[]; rest: T[] } {
  const sorted = sortRecentFirst(rows)
  return { recent: sorted.slice(0, count), rest: sorted.slice(count) }
}

export type DayGroup<T> = { day: LocalDate; rows: T[]; net: bigint }

/** Agrupa filas ya ordenadas (recientes primero) por día local; el `Map` conserva ese orden. */
export function groupByDay<T extends ListRow>(rows: readonly T[], timeZone: string): DayGroup<T>[] {
  const groups = new Map<LocalDate, DayGroup<T>>()
  for (const row of rows) {
    const day = instantToLocal(new Date(row.effectiveAt), timeZone).date
    const group = groups.get(day) ?? { day, rows: [], net: 0n }
    group.rows.push(row)
    group.net += BigInt(row.signedAmount)
    groups.set(day, group)
  }
  return [...groups.values()]
}
```

- [ ] **Step 3: corre la prueba.** Run: `pnpm exec vitest run --project unit tests/unit/cobros-lens-list.test.ts`. Expected: PASS (5 pruebas).

- [ ] **Step 4: commit.**

```bash
git add "src/app/(app)/cobros/lens-list.ts" tests/unit/cobros-lens-list.test.ts
git commit -m "feat(cobros): ayudantes para los 5 movimientos recientes y la agrupación por día"
```

---

### Task 5: Cobros → Movimientos con el resultado del mes

**Files:**
- Create: `src/app/(app)/cobros/movement-card.tsx`, `month-summary.tsx`, `month-list.tsx`
- Modify: `src/app/(app)/cobros/movements-view.tsx`, `movements-filter.tsx`, `movements.tsx`
- Modify: `docs/` no (Task 8)

**Interfaces:**
- Consumes: `lensQueries.month` y `MonthLens` (Tasks 1–2); `splitRecent`, `groupByDay` (Task 4).
- Produces: `MovementRowView` con `eventDate: string | null` y `bucket: 'EVENT' | 'LOOSE' | 'OTHER' | null`; `MovementsView` con las props nuevas `mode: 'day' | 'month'` (por omisión `'day'`), `otherMonthsTotal?: string` y `emptyAction?: { href: string; label: string }`; `MonthSummary({ title, lens })`.

Esta tarea es de pantalla. Cierra con revisión renderizada (Task 7 paso 4); aquí se verifica con tipos, lint y las pruebas existentes.

- [ ] **Step 1: extrae `MovementCard` sin cambiar nada.** Crea `src/app/(app)/cobros/movement-card.tsx` moviendo desde `movements-view.tsx`: el tipo `MovementRowView`, `formatSignedAmount` (exportada) y el componente `MovementCard` (exportado), con sus imports (`ArrowDownLeft`, `ArrowUpRight`, `formatLongDate`, `formatMoney`, `instantToLocal`, `LocalDate`, `movementLabel`, `PAYMENT_METHOD_LABEL` y los tipos `CashSource`, `ExpenseCategory`). Empieza el archivo con `'use client'`. En `movements-view.tsx` borra esas piezas y agrega `import { MovementCard, formatSignedAmount, type MovementRowView } from './movement-card'` y `export type { MovementRowView } from './movement-card'` para que los demás importadores no cambien. Run: `pnpm typecheck`. Expected: exit 0 (refactor sin cambio de comportamiento).

- [ ] **Step 2: amplía el tipo y la tarjeta.** En `movement-card.tsx`:
  1. Agrega a `MovementRowView`:

```ts
  /** Fecha del evento del movimiento (solo en el modo mes); `null` si no tiene evento. */
  eventDate: string | null
  /** Clasificación del lente (solo en el modo mes); `null` en «Por día». */
  bucket: 'EVENT' | 'LOOSE' | 'OTHER' | null
```
  2. En `MovementCard`, justo después del bloque que muestra `PAYMENT_METHOD_LABEL[row.method]`, agrega:

```tsx
          {row.eventDate ? (
            <span className="block text-xs text-muted-foreground">
              Evento del {formatLongDate(row.eventDate as LocalDate)}
            </span>
          ) : null}
```

- [ ] **Step 3: `movementViews` acepta filas del lente.** En `src/app/(app)/cobros/movements.tsx` cambia la firma a `rows: (CashMovement & { eventDate?: string | null; bucket?: 'EVENT' | 'LOOSE' | 'OTHER' })[]` y, en el objeto devuelto por `rows.map`, agrega `eventDate: row.eventDate ?? null, bucket: row.bucket ?? null`. `day-panel.tsx` no cambia (sus filas no traen esos campos y salen en `null`).

- [ ] **Step 4: resumen del mes.** Crea `src/app/(app)/cobros/month-summary.tsx`:

```tsx
import { formatMoney } from '@/lib/money'
import type { MonthLens } from '@/modules/reports/domain/lens'

function minus(cents: bigint): string {
  return cents === 0n ? formatMoney(0n) : `−${formatMoney(cents)}`
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex items-baseline justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </li>
  )
}

/** Resumen del mes de eventos (D-33). Plus ve solo lo cobrado; Max suma gastos, comisión y resultado. */
export function MonthSummary({ title, lens }: { title: string; lens: MonthLens }) {
  const headline =
    lens.result !== null
      ? { label: 'Resultado del mes', value: lens.result }
      : { label: 'Cobrado de eventos del mes', value: lens.collected }
  return (
    <section className="grid min-w-0 gap-4 rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/10">
      <div>
        <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{headline.label}</p>
        <p className="text-3xl font-semibold tracking-tight tabular-nums">
          {formatMoney(headline.value)}
        </p>
      </div>
      {lens.costs ? (
        <ul className="grid gap-2 text-sm">
          <Line label="Cobrado de eventos del mes" value={formatMoney(lens.collected)} />
          <Line
            label="Gastos del mes"
            value={minus(lens.costs.eventExpenses + lens.costs.looseExpenses)}
          />
          <Line label="Comisión generada" value={minus(lens.costs.commission)} />
        </ul>
      ) : null}
      <p className="text-sm text-muted-foreground">
        Cuenta por fecha del evento; la caja real está en Por día.
      </p>
    </section>
  )
}
```

- [ ] **Step 5: lista del mes y bloque de otros meses.** Crea `src/app/(app)/cobros/month-list.tsx`:

```tsx
'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from 'cn'
import { formatLongDate } from '@/lib/calendar-format'
import { groupByDay, splitRecent } from './lens-list'
import { MovementCard, formatSignedAmount, type MovementRowView } from './movement-card'

type CardProps = {
  timeZone: string
  customerByEvent: Record<string, string>
  onSelect: (row: MovementRowView) => void
}

function Cards({ rows, ...card }: CardProps & { rows: MovementRowView[] }) {
  return (
    <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
      {rows.map((row) => (
        <MovementCard key={`${row.source}-${row.sourceId}`} row={row} {...card} />
      ))}
    </ul>
  )
}

/** Los 5 movimientos más recientes del mes y, tras «Ver todos», el resto por día plegado (H-0030). */
export function MonthList({ rows, ...card }: CardProps & { rows: MovementRowView[] }) {
  const [open, setOpen] = useState(false)
  const { recent, rest } = splitRecent(rows)
  const groups = groupByDay(rest, card.timeZone)
  return (
    <div className="grid min-w-0 gap-2">
      <Cards rows={recent} {...card} />
      {rest.length > 0 ? (
        <>
          {open ? (
            <div className="grid min-w-0 gap-2">
              {groups.map((group) => (
                <details
                  key={group.day}
                  className="min-w-0 rounded-card bg-card shadow-sm ring-1 ring-foreground/10"
                >
                  <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm font-semibold">
                    <span className="min-w-0 capitalize">
                      {formatLongDate(group.day)} · {group.rows.length}{' '}
                      {group.rows.length === 1 ? 'movimiento' : 'movimientos'}
                    </span>
                    <span
                      className={cn(
                        'shrink-0 tabular-nums',
                        group.net >= 0n ? 'text-success' : 'text-[var(--danger)]',
                      )}
                    >
                      {formatSignedAmount(group.net)}
                    </span>
                  </summary>
                  <div className="p-2">
                    <Cards rows={group.rows} {...card} />
                  </div>
                </details>
              ))}
            </div>
          ) : null}
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((current) => !current)}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold text-primary-on-page"
          >
            {open ? 'Ver menos' : `Ver todos (${rows.length})`}
            <ChevronDown
              aria-hidden="true"
              className={cn(
                'size-4 transition-transform duration-300 ease-[var(--motion-ease)] motion-reduce:transition-none',
                open && 'rotate-180',
              )}
            />
          </button>
        </>
      ) : null}
    </div>
  )
}

/** Cobros del mes de eventos de otros meses: liquidez, no entra en el resultado (D-33). */
export function OtherMonths({
  rows,
  total,
  ...card
}: CardProps & { rows: MovementRowView[]; total: string }) {
  if (rows.length === 0) return null
  return (
    <details className="min-w-0 rounded-card bg-card shadow-sm ring-1 ring-foreground/10">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm font-semibold">
        <span className="min-w-0">Dinero de otros meses (liquidez)</span>
        <span className="shrink-0 tabular-nums">{formatSignedAmount(BigInt(total))}</span>
      </summary>
      <p className="px-3 pb-2 text-sm text-muted-foreground">No entra en el resultado.</p>
      <div className="p-2">
        <Cards rows={rows} {...card} />
      </div>
    </details>
  )
}
```

- [ ] **Step 6: el filtro sin «Comisiones» en modo mes.** En `movements-filter.tsx`, agrega a `MovementsTypeFilter` la prop `showCommissions?: boolean` (por omisión `true`) y renderiza `<option value="commissions">Comisiones</option>` solo cuando sea verdadera.

- [ ] **Step 7: `MovementsView` con modo mes.** En `movements-view.tsx`:
  1. Importa `Link from 'next/link'`, `MonthList, OtherMonths from './month-list'`.
  2. Agrega a las props `mode?: 'day' | 'month'` (por omisión `'day'`), `otherMonthsTotal?: string` (por omisión `'0'`) y `emptyAction?: { href: string; label: string }`.
  3. Pasa `showCommissions={mode === 'day'}` a `MovementsTypeFilter`.
  4. En el bloque de `rows.length === 0`, cuando haya `emptyAction`, imprime `Sin movimientos en {monthName}. ` seguido de `<Link href={emptyAction.href} className="font-semibold text-primary-on-page">{emptyAction.label}</Link>`.
  5. Donde hoy se pinta la lista por días (`days.map(...)`), envuelve: si `mode === 'month'` pinta

```tsx
        <div className="grid min-w-0 gap-4">
          {monthRows.length === 0 ? (
            <p className="text-muted-foreground">Sin movimientos con estos filtros en {monthName}.</p>
          ) : (
            <MonthList
              rows={monthRows}
              timeZone={timeZone}
              customerByEvent={customerByEvent}
              onSelect={setSelected}
            />
          )}
          <OtherMonths
            rows={otherRows}
            total={otherMonthsTotal}
            timeZone={timeZone}
            customerByEvent={customerByEvent}
            onSelect={setSelected}
          />
        </div>
```

  y en otro caso deja el bloque `days.map(...)` exactamente como está (modo «Por día»). Define antes `const monthRows = filtered.filter((row) => row.bucket !== 'OTHER')` y `const otherRows = filtered.filter((row) => row.bucket === 'OTHER')`. El estado `openDays` y `DayMovements` siguen sirviendo al modo `day`.

- [ ] **Step 8: `CobrosMovements` usa el lente.** En `movements.tsx`: importa `lensQueries` de `@/modules/reports/lens`, `MonthSummary` de `./month-summary` y quita los imports que queden sin uso (`monthTotals`, `reportsQueries`, `CashSummary`; `CashSummary` sigue en `day-panel.tsx`). Reemplaza la lectura y el JSX por:

```tsx
  const now = new Date()
  const range = monthRange(mes, timeZone, now)
  const { lens, rows } = await lensQueries.month(
    ctx,
    salon ? { from: range.from, to: range.to, venueId: salon } : { from: range.from, to: range.to },
  )
  const rowViews = await movementViews(ctx, rows)
  const monthName = range.label.replace(/\s+\d{4}$/, '')
  const prevParams = new URLSearchParams({ tab: 'movimientos', mes: range.prev })
  if (salon) prevParams.set('salon', salon)
```

  y en el JSX, `<MonthSummary title={`Resumen de ${monthName}`} lens={lens} />` en lugar de `CashSummary`, y a `MovementsView` agrega `mode="month"`, `otherMonthsTotal={lens.otherMonths.toString()}` y `emptyAction={{ href: `${PATH}?${prevParams.toString()}`, label: 'Ver mes anterior' }}`.

- [ ] **Step 9: verificación.** Run: `pnpm typecheck && pnpm lint && pnpm exec vitest run --project unit tests/unit/cash-movements.test.ts tests/unit/cash-month.test.ts tests/unit/cash-day.test.ts tests/unit/cobros-lens-list.test.ts`. Expected: todo en verde y sin avisos nuevos de lint (variables sin uso).

- [ ] **Step 10: commit.**

```bash
git add "src/app/(app)/cobros"
git commit -m "feat(cobros): Movimientos muestra el resultado del mes, los 5 más recientes y el dinero de otros meses"
```

---

### Task 6: Inicio con las medidas nuevas

**Files:**
- Modify: `src/app/(app)/(v0)/inicio/home-kpis.ts`, `src/app/(app)/(v0)/inicio/page.tsx`
- Test: `tests/unit/home-kpis.test.ts`

**Interfaces:**
- Consumes: `lensQueries.month` (Task 2).
- Produces: tarjetas `cobros-periodo` con la etiqueta «Cobrado de eventos del mes» y `flujo-neto` con «Resultado del mes». Los ids no cambian (`home-sections.tsx` los usa para el ícono).

- [ ] **Step 1: prueba que falla.** En `tests/unit/home-kpis.test.ts`, dentro de «suma las cifras solo cuando se le pasan», cambia las dos expectativas por:

```ts
    expect(full.map((k) => k.label)).toContain('Cobrado de eventos del mes')
    expect(full.map((k) => k.label)).toContain('Resultado del mes')
    expect(full.map((k) => k.label)).not.toContain('Cobros del mes')
    expect(full.map((k) => k.label)).not.toContain('Flujo neto del mes')
```

Run: `pnpm exec vitest run --project unit tests/unit/home-kpis.test.ts`. Expected: FAIL.

- [ ] **Step 2: etiquetas.** En `home-kpis.ts` cambia `label: 'Cobros del mes'` por `label: 'Cobrado de eventos del mes'` y `label: 'Flujo neto del mes'` por `label: 'Resultado del mes'`. Cambia el comentario del tipo (`'cobros-periodo' // V6` y `'flujo-neto' // V6b`) a `// D-33: cobrado de eventos del mes` y `// D-33: resultado del mes (Max)`.

- [ ] **Step 3: cifras desde el lente.** En `src/app/(app)/(v0)/inicio/page.tsx`, dentro de `HomeKpisSection`, reemplaza el bloque `if (can(ctx, 'cash.read') && (cobros || reports)) { … }` por:

```tsx
  if (can(ctx, 'cash.read') && cobros) {
    const mes = monthStart.slice(0, 7)
    const range = monthRange(mes, company.timeZone, new Date())
    const { lens } = await lensQueries.month(
      ctx,
      venue !== 'todos' && venues.length > 1
        ? { from: range.from, to: range.to, venueId: venue }
        : { from: range.from, to: range.to },
    )
    collectedLabel = formatMoney(lens.collected)
    if (lens.result !== null) netLabel = formatMoney(lens.result)
  }
```

  Importa `lensQueries` de `@/modules/reports/lens` y quita de los imports `collectedInPeriod`, `monthTotals` y `reportsQueries` solo si ya no se usan (`reportsQueries` sigue usándose para `pendingCollection`). `collectedInPeriod` queda sin usos en `src/`: déjala en `domain/cash.ts` si `tests/unit/` la importa; si no, borra la función y su prueba.

- [ ] **Step 4: corre las pruebas.** Run: `pnpm typecheck && pnpm lint && pnpm exec vitest run --project unit tests/unit/home-kpis.test.ts && pnpm exec vitest run --project db tests/db/home-pending.test.ts`. Expected: PASS.

- [ ] **Step 5: commit.**

```bash
git add "src/app/(app)/(v0)/inicio" tests/unit src/modules/reports/domain/cash.ts
git commit -m "feat(inicio): tarjetas de cobrado de eventos del mes y resultado del mes"
```

---

### Task 7: E2E, recorrido nuevo y revisión renderizada

**Files:**
- Modify: `tests/e2e/v6b-caja-comisiones.spec.ts`
- Create: `tests/e2e/cobros-resultado-del-mes.spec.ts`

**Interfaces:**
- Consumes: pantallas de las Tasks 3, 5 y 6.

- [ ] **Step 1: arregla el E2E de caja.** En `tests/e2e/v6b-caja-comisiones.spec.ts`:
  1. Reemplaza `expandAllMovements` por la versión del modo mes (el botón ahora es «Ver todos (N)» y los días vienen plegados):

```ts
/**
 * Movimientos muestra los 5 más recientes del mes y, tras «Ver todos (N)», el resto por día plegado:
 * se despliega todo, como haría una persona que busca un movimiento.
 */
async function expandAllMovements(page: Page) {
  const all = page.getByRole('button', { name: /^Ver todos \(\d+\)$/ })
  if ((await all.count()) > 0) await all.first().click()
  const days = page.locator('details > summary')
  const total = await days.count()
  for (let i = 0; i < total; i++) {
    const day = days.nth(i)
    if (!(await day.evaluate((el) => (el.parentElement as HTMLDetailsElement).open))) {
      await day.click()
    }
  }
  await page.waitForFunction(() => document.getAnimations().length === 0)
}
```
  2. En `ownerCommissionFlow`, el pago de comisión ya no sale en «Movimientos»: reemplaza las líneas `await page.goto('/cobros')`, `await openCobrosSection(page, 'Movimientos')`, `await expandAllMovements(page)` y `await expect(page.getByText('Anulación de pago de comisión').first()).toBeVisible()` por:

```ts
  await page.goto('/cobros?tab=dia')
  await expect(cobrosSection(page, 'Por día')).toHaveAttribute('aria-current', 'true')
  await expect(page.getByText('Anulación de pago de comisión').first()).toBeVisible()
```
  3. En `adminExpenseFlow`, el gasto es de salón sin evento y cae en el mes actual: los `expect` que buscan `Gasto · Mantenimiento`, el concepto y `Anulación de gasto` siguen valiendo. No cambies nada más.

- [ ] **Step 2: recorrido nuevo.** Crea `tests/e2e/cobros-resultado-del-mes.spec.ts`:

```ts
import { expect, test } from './helpers'

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1280, height: 900 },
] as const

async function expectNoHorizontalOverflow(
  page: import('@playwright/test').Page,
  where: string,
) {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main')
    return {
      doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      main: main ? main.scrollWidth - main.clientWidth : 0,
    }
  })
  expect(overflow.doc, `${where}: documento`).toBeLessThanOrEqual(0)
  expect(overflow.main, `${where}: main`).toBeLessThanOrEqual(0)
}

test('Cobros e Inicio muestran el resultado del mes por fecha de evento', async ({ page }) => {
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport)

    await page.goto('/cobros')
    await expect(page.getByText('Resultado del mes').first()).toBeVisible()
    await expect(
      page.getByText('Cuenta por fecha del evento; la caja real está en Por día.'),
    ).toBeVisible()
    // Se quitó el desglose por método y la opción «Comisiones» de Movimientos.
    await expect(page.getByLabel('Tipo').locator('option', { hasText: 'Comisiones' })).toHaveCount(0)
    await expectNoHorizontalOverflow(page, `Movimientos ${viewport.width}`)

    // «Por día» sigue siendo la caja real.
    await page.goto('/cobros?tab=dia')
    await expect(page.getByRole('heading', { name: 'Resumen del día' })).toBeVisible()
    await expectNoHorizontalOverflow(page, `Por día ${viewport.width}`)

    await page.goto('/inicio')
    await expect(page.getByText('Cobrado de eventos del mes').first()).toBeVisible()
    await expect(page.getByText('Resultado del mes').first()).toBeVisible()
    await expect(page.getByText('Flujo neto del mes')).toHaveCount(0)
    await expectNoHorizontalOverflow(page, `Inicio ${viewport.width}`)
  }
})
```

- [ ] **Step 3: corre los E2E.** Prepara el entorno como indica `docs/agent/playbook.md` → «Verificar» y corre `pnpm test:e2e tests/e2e/cobros-resultado-del-mes.spec.ts tests/e2e/v6b-caja-comisiones.spec.ts tests/e2e/v7-reportes.spec.ts`. Expected: PASS. (Recordatorio: hay una prueba E2E intermitente de «Guardado como borrador» ajena a este plan; si falla solo esa, repítela.)

- [ ] **Step 4: revisión renderizada (AGENTS.md: una pantalla de negocio no se declara verificada sin ella).** Con datos sembrados que incluyan un evento del mes con abonos y gasto, un anticipo de un evento de otro mes y más de 5 movimientos, revisa en el navegador a 390×844 y a 1280×800: (a) Movimientos: resumen, los 5 recientes de más nuevo a más viejo, «Ver todos (N)» con los días plegados y su neto, la fecha del evento en cada tarjeta y el bloque «Dinero de otros meses (liquidez)» plegado; (b) el vacío («Sin movimientos en … Ver mes anterior»); (c) Por día sin cambios; (d) Inicio con las dos tarjetas; (e) Plus: solo «Cobrado de eventos del mes» y sin filas de gasto (cambia `PLAN=plus` en el entorno de revisión); (f) tema claro y oscuro, sin scroll horizontal y objetivos de 44 px. Anota lo que viste y los hallazgos; arregla lo que sea del alcance de este plan.

- [ ] **Step 5: commit.**

```bash
git add tests/e2e
git commit -m "test(cobros): E2E del resultado del mes y ajustes del E2E de caja"
```

---

### Task 8: documentación y cierre

**Files:**
- Modify: `docs/funciones/caja-gastos-cobros.md`, `docs/funciones/panel-y-reportes.md`
- Modify: `docs/manual/propietario.md`, `docs/manual/administrador.md`, `docs/manual/vendedor.md`
- Modify: `docs/qa/casos/caja-gastos-cobros.md`, `docs/qa/casos/panel-y-reportes.md`, `docs/qa/casos/configuracion.md`, `docs/qa/permisos.md`
- Modify: `docs/tecnica/modulos.md`, `docs/producto/casos-de-uso.md`, `docs/glosario.md`, `CHANGELOG.md`

Requiere la Task 0 hecha por el coordinador (las reglas citan D-33 y r27).

- [ ] **Step 1: reglas de `docs/funciones/caja-gastos-cobros.md`.**
  1. Al final de **CAJ-RN-02** agrega: «Esa fecha manda en la caja («Por día», el flujo de caja de Reportes y el CSV de movimientos). «Movimientos» y las tarjetas de Inicio cuentan por la fecha del evento (CAJ-RN-19).»
  2. Reemplaza **CAJ-RN-13** por: «**CAJ-RN-13** Disponible (V6b; ampliada en r27). «Movimientos» muestra el mes de los eventos con las reglas CAJ-RN-19 a CAJ-RN-21 y «Por día» muestra la caja por fecha efectiva, con filtros por método y por tipo, y desde ahí el Propietario y el Administrador anulan o devuelven un abono y registran gastos de salón o generales. En «Por día», si un día tiene más de cinco movimientos, se ven cinco y el resto se abre con «Ver N más» en el mismo día. En «Movimientos», el mes se elige con las flechas «Mes anterior» y «Mes siguiente» y con un selector de mes. En «Por día», al salir de hoy la flecha del lado por el que te alejaste pasa a ser «Hoy». En el detalle de un abono de transferencia o depósito que ya se revisó, Cobros dice «Aceptado por …» con el nombre de quien lo revisó (un abono rechazado no es un movimiento de caja, CAJ-RN-08). Fuente: spec §7.2 (Cobros), D-27, D-33.»
  3. Agrega después de CAJ-RN-18 (con el estado y el estilo de las demás):
     - «**CAJ-RN-19** Disponible (r27). «Movimientos» y las tarjetas de Inicio cuentan por la **fecha del evento**. «Cobrado de eventos del mes» es lo cobrado (abonos aceptados menos devoluciones, de cualquier fecha) de los eventos Apartado, Confirmado, Realizado o Cancelado con fecha en el mes; un cancelado con anticipo retenido cuenta por lo retenido. En Max se suman «Gastos del mes» (los gastos de esos eventos, más los gastos sin evento con fecha de gasto en el mes), «Comisión generada» (la de esos eventos) y «Resultado del mes» (cobrado − gastos − comisión). Plus ve solo el cobrado. Un evento reprogramado a otro mes se lleva su cobro y sus gastos. Fuente: spec §8.5, D-33, CA-8.»
     - «**CAJ-RN-20** Disponible (r27). Los abonos cobrados en el mes de eventos de otros meses (por ejemplo, un anticipo de un evento futuro) se ven aparte, en un bloque plegado «Dinero de otros meses (liquidez)» con su total y la nota «No entra en el resultado»: son liquidez, no lo que generaron los eventos del mes. Siguen en la caja («Por día») y en el CSV de movimientos. Fuente: spec §8.5, D-33.»
     - «**CAJ-RN-21** Disponible (r27; hallazgo H-0030). «Movimientos» muestra los 5 movimientos más recientes del mes, del más nuevo al más viejo (empate por fecha de captura), y «Ver todos (N)» abre el resto agrupado por día, cada día plegado con su fecha, cantidad y neto. Cada abono y gasto de evento dice la fecha de su evento. La opción «Comisiones» del filtro de tipo sale de «Movimientos»: los pagos de comisión viven solo en «Por día». Sin movimientos, dice «Sin movimientos en {mes}.» y ofrece «Ver mes anterior». Fuente: spec §7.2 (Cobros), D-33.»
  4. En «Dónde se ve» cambia «Resumen con neto, entradas y salidas» por «En Movimientos, el resumen del mes de eventos; en Por día, neto, entradas y salidas de la caja».
  5. En «Referencias → Pruebas por regla» agrega: «CAJ-RN-19 a CAJ-RN-21: `tests/unit/reports-lens.test.ts`, `tests/unit/cobros-lens-list.test.ts`, `tests/db/reports-lens.test.ts`, `tests/e2e/cobros-resultado-del-mes.spec.ts`, `tests/e2e/v6b-caja-comisiones.spec.ts`.»

- [ ] **Step 2: reglas de `docs/funciones/panel-y-reportes.md`.**
  1. **REP-RN-02** y **REP-RN-13**: sustituye «Cobros del mes» por «Cobrado de eventos del mes» y «Flujo neto del mes» por «Resultado del mes» (las tres tarjetas del Propietario y el Administrador siguen con el mismo plan: Plus la primera; Max las tres).
  2. Reemplaza **REP-RN-12** por: «**REP-RN-12** Disponible (V6b; ampliada en r27). Inicio muestra al Propietario y al Administrador dos tarjetas del mes en curso, con el mismo alcance de salón que el selector del shell: «Cobrado de eventos del mes» (abonos aceptados menos devoluciones, de cualquier fecha, de los eventos con fecha en el mes) y «Resultado del mes» (eso menos los gastos de esos eventos, los gastos sin evento del mes y la comisión generada). Ambas leen la misma función que Cobros → Movimientos y Reportes (REP-RN-03). La caja por fecha de cobro está en Cobros → «Por día» y en el flujo de caja de Reportes. El Vendedor no las ve. En Max se ven las dos; en Plus, solo la primera; en Starter, ninguna (REP-RN-13). Fuente: spec §7.2 (Inicio), §8.5, D-24, D-33. Ver CAJ-RN-19.»
  3. En **REP-RN-03** agrega las definiciones: «cobrado de eventos del mes, «Lo cobrado de los eventos con fecha en el mes, de cualquier fecha de cobro.»; resultado del mes, «Lo cobrado de los eventos del mes, menos sus gastos, los gastos sin evento del mes y la comisión generada.»; y renombra «flujo del periodo» a «flujo de caja».
  4. En **REP-RN-05** agrega: «El cobrado de eventos del mes y el resultado del mes son por fecha de evento (D-33): un evento de noviembre con abonos en octubre cuenta sus abonos en noviembre, y un anticipo cobrado en noviembre de un evento de diciembre cuenta en diciembre.»
  5. En **REP-RN-06** cambia «flujo del periodo» por «flujo de caja» en el nombre del bloque (la definición de una línea no cambia).
  6. Agrega **REP-RN-14** Disponible (r27): «Debajo de los eventos, el bloque «Resultado operativo» muestra «Gastos sin evento del mes» y «Resultado del mes», que coincide con la tarjeta de Inicio y el resumen de Cobros. El bloque cuenta los eventos Apartado, Confirmado, Realizado y Cancelado con fecha en el mes que tengan dinero, gastos o comisión; «Venta contratada» sigue siendo solo de confirmados y realizados. Fuente: spec §8.5, D-33.»
  7. En «Dónde se ve» y «Qué resuelve» cambia «Cobros del mes» / «Flujo neto del mes» por los nombres nuevos.

- [ ] **Step 3: manuales, producto y QA.** Busca con `grep -rn "Cobros del mes\|Flujo neto del mes\|Flujo del periodo" docs/manual docs/qa docs/producto` y actualiza cada mención a los nombres nuevos, con una frase de qué cuenta cada cifra en los manuales del Propietario y el Administrador («lo cobrado de los eventos de ese mes, sin importar cuándo se pagó cada abono»). En `docs/qa/casos/caja-gastos-cobros.md` agrega, con el siguiente número libre de cada serie, estos casos: (a) «Movimientos muestra el resultado del mes» (Propietario, Max: resumen con cobrado, gastos, comisión y resultado; la nota de la fecha del evento); (b) «Un anticipo de un evento de otro mes no suma» (se ve en «Dinero de otros meses (liquidez)» y no cambia el resultado; sí está en «Por día»); (c) «Los 5 más recientes y Ver todos» (orden de más nuevo a más viejo, días plegados con su neto, fecha del evento en cada tarjeta); (d) «Plus» (solo «Cobrado de eventos del mes» y sin gastos); (e) «Los pagos de comisión solo en Por día». En `docs/qa/casos/panel-y-reportes.md`: «Inicio muestra las dos tarjetas nuevas» y «Reportes: flujo de caja y pie de resultado del mes coinciden con Inicio». En `docs/qa/permisos.md` revisa la fila de Cobros y la de Inicio y deja el texto vigente (sin cambiar quién ve qué).

- [ ] **Step 4: técnica, glosario y CHANGELOG.**
  1. `docs/tecnica/modulos.md`, sección del módulo `reports`: agrega `domain/lens.ts` (cálculo puro del resultado del mes) y `lens.ts` (`lensQueries.month`: filas y totales por fecha de evento; gastos y comisión solo con el área de gastos), y que Inicio, Cobros y Reportes la comparten.
  2. `docs/glosario.md`: entradas «Resultado del mes», «Cobrado de eventos del mes», «Dinero de otros meses (liquidez)» y «Flujo de caja», cada una con su definición de una línea (las de REP-RN-03).
  3. `CHANGELOG.md`, en la sección `## 1.3.0 — sin publicar`, «### Para el cliente», agrega el grupo **Cobros**:
     - «Cobros → Movimientos e Inicio ahora muestran lo que generaron los eventos del mes: lo cobrado de esos eventos, sus gastos y la comisión generada, con el resultado del mes (en el plan Max; en Plus, solo lo cobrado). Un anticipo de un evento de otro mes ya no infla el mes: se ve aparte, en «Dinero de otros meses (liquidez)». La caja real sigue en Cobros → Por día.»
     - «Movimientos muestra los 5 movimientos más recientes del mes, del más nuevo al más viejo, y «Ver todos» abre el resto agrupado por día. Cada abono y gasto dice la fecha de su evento.»
     - «En Reportes, «Flujo del periodo» se llama «Flujo de caja», y «Resultado operativo» incluye el «Resultado del mes».»
     Si existe `docs/versiones/1.3.0.md`, agrega las mismas tres viñetas en su sección de cambios para el cliente.

- [ ] **Step 5: compuerta completa.** Run, en este orden y todo con exit 0: `pnpm check:versions && pnpm typecheck && pnpm lint && pnpm format && pnpm test && pnpm test:db && pnpm build && pnpm docs:check`. Luego `pnpm test:e2e`. Expected: todo en verde (la E2E intermitente de «Guardado como borrador» puede repetirse una vez). Si `pnpm format` falla por archivos que tocaste, corre `pnpm exec prettier --write` solo sobre ellos y repite. Anota en el reporte final cada comando con su resultado.

- [ ] **Step 6: commit.**

```bash
git add docs CHANGELOG.md
git commit -m "docs(cobros): resultado del mes por fecha de evento"
```

---

## Cierre (lo hace el coordinador)

- Registra en `docs/status.md` el cierre con cambios reales, pruebas **ejecutadas** (comando y resultado), lo **implementado** frente a lo **verificado** (incluida la revisión renderizada de la Task 7) y pendientes.
- H-0030 queda cubierto: márcalo `descartado` en `.bandeja/` para que `/orquestar` no lo ejecute dos veces.
- Publicar (PR, merge, etiqueta) solo cuando el usuario lo pida.

## Autorrevisión del plan

- **Cobertura del diseño.** §3 medidas → Tasks 1–2; §4.1 Movimientos → Task 5; §4.2 Por día sin cambios → Task 5 (modo `day` intacto) y Task 7; §4.3 Inicio → Task 6; §4.4 Reportes → Task 3; §5 arquitectura, permisos y plan → Task 2 (`assertArea('cobros')`, `authorize('cash.read')`, `withCosts` por área de gastos) y Task 8; §6 casos límite → pruebas de Task 2; §7 pruebas → Tasks 1, 2, 4, 7; §9 spec y reglas → Tasks 0 y 8; H-0030 → Tasks 4 y 5.
- **Consistencia de nombres.** `LENS_EVENT_STATUSES`, `COLLECTION_SOURCE_LIST`, `EXPENSE_SOURCE_LIST`, `LensBucket`, `MonthLens`, `lensTotals`, `buildMonthLens`, `hasLensActivity`, `lensQueries.month`, `LensMovement`, `splitRecent`, `groupByDay`, `MonthSummary`, `MonthList`, `OtherMonths` se usan igual en todas las tareas.
- **Sin marcadores pendientes.** Cada paso lleva su código, comando o texto.
