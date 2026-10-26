# V7 Panel y reportes — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** El Propietario y el Administrador abren Reportes, eligen un mes y ven siete cifras que no se contradicen, cada una con su CSV, y Inicio muestra el pendiente a 7 y 30 días más tres pendientes nuevos.

**Architecture:** No hay tablas ni escrituras nuevas. Las fórmulas puras viven en `src/modules/reports/domain/`. Las lecturas, en `reportsQueries`, con `authorize(ctx, 'report.read')` y el mismo filtro de salón que la caja. La pantalla, la tarjeta de Inicio y `buildExport` llaman a esas funciones. La ruta `GET /api/exports/[report]` solo traduce la sesión y los query params.

**Tech Stack:** El de V0–V6b. Sin dependencias nuevas. Sin migración. Dinero en `bigint` centavos hasta el CSV. Tiempo solo por `src/lib/time`.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r8) y el alcance `docs/superpowers/specs/2026-10-26-v7-panel-reportes-design.md`. Si el plan y el alcance discrepan, manda el alcance. Si el alcance y el spec discrepan, manda el spec.

## Global Constraints

- Una sola entrega, una rama `v7-panel-reportes` creada desde `main` antes de la Task 1, una puerta al final. Una pausa del coordinador después de la Task 5, antes de pantallas. El ejecutor no la salta.
- `src/modules/reports` no importa `service.ts` de otro módulo. Puede leer cualquier tabla con el alcance de `ctx`.
- `authorize(ctx, 'report.read', venueId?)` en cada consulta nueva y en la descarga. `venueId` nulo solo pasa `inScope` si `venueIds === 'ALL'`. El `venueId` de la URL no amplía el alcance.
- La pantalla `/reportes` sin `report.read` hace `notFound()`, igual que Cobros. La descarga responde 403. Fechas inválidas responden 400 (`new AppError('VALIDATION', 'Indica un rango de fechas válido', 400)`). `ValidationError` queda en 422 y no se usa aquí.
- Importes de pantalla: `formatMoney`. Importes del CSV: `csvMoney` (coma decimal, sin miles). Prohibido `number` para dinero salvo ese formateo.
- Mes y «hoy» con `Company.timeZone` y `src/lib/time`. Prohibido `new Date(y, m, d)`.
- Español. Táctil ≥ 44 px. Tokens semánticos, sin hex de marca. El Vendedor no ve Reportes ni la tarjeta ni los pendientes nuevos.
- No hay migración. `git diff -- prisma` queda vacío.
- Commits `feat|fix|test|docs(scope): …` solo con los archivos de la tarea. No incluir `ventas/` ni el archivo `-`.
- Un subagente no reescribe `AGENTS.md`, `docs/status.md`, `docs/decisions.md`, el spec ni este plan.
- Las consultas no miran si gastos o comisiones están apagados: si no hay filas, la cifra es cero. Lo ya registrado sigue en la caja (V6b). La excepción es el pendiente de PDF: si el módulo de documentos está apagado, no se consulta.

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `src/modules/reports/domain/window.ts` | Ventanas de 7 y 30 fechas. |
| `src/modules/reports/domain/occupancy.ts` | Porcentaje y fila por modo de salón. |
| `src/modules/reports/domain/sales.ts` | Total contratado, agrupación por vendedor, resultado operativo. |
| `src/modules/reports/domain/copy.ts` | Definiciones de una línea y textos de vacío. |
| `src/modules/reports/domain/csv.ts` | Bytes del archivo, dinero del CSV, nombre y rango. |
| `src/modules/reports/queries.ts` | Lecturas nuevas junto a `movements`. |
| `src/modules/reports/export.ts` | `buildExport`: arma el archivo o lanza. |
| `src/app/api/exports/[report]/route.ts` | GET delgado. |
| `src/app/(app)/reportes/` | Pantalla. |
| `src/app/(app)/(v0)/inicio/` | Tarjeta y tres pendientes. |
| `src/components/shell/nav.ts` `more-items.ts` | «Más» y `?salon=`. |

---

### Task 1: Fórmulas puras y textos

**Files:**
- Create: `src/modules/reports/domain/window.ts`
- Create: `src/modules/reports/domain/occupancy.ts`
- Create: `src/modules/reports/domain/sales.ts`
- Create: `src/modules/reports/domain/copy.ts`
- Create: `src/modules/reports/domain/csv.ts`
- Test: `tests/unit/reports-domain.test.ts`

**Interfaces:**
- Consumes: `Cents` de `@/lib/money`, `LocalDate` y `addLocalDays` de `@/lib/time`, `AppError` de `@/lib/errors`, `startOfLocalDay` de `@/lib/time`.
- Produces:
  - `rollingWindow(today: LocalDate, days: 7 | 30): { from: LocalDate; to: LocalDate }` — inclusive. 7 fechas: hoy y `addLocalDays(today, 6)`. 30 fechas: hoy y `addLocalDays(today, 29)`.
  - `dateInWindow(date: LocalDate, window: { from: LocalDate; to: LocalDate }): boolean`
  - `occupancyPercent(sold: number, sellable: number): number | null` — `sellable === 0` devuelve `null`. Si no, `Math.round((sold / sellable) * 100)`.
  - `occupancyOf(input: { venueName: string; mode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'; soldDates: number; sellableDates: number }): { venueName: string; mode: string; soldDates: number | null; sellableDates: number | null; percent: number | null; note: string | null }` — en `SHIFTS` las cifras son `null` y `note` es `Este salón se renta por turnos y todavía no se aparta desde la app.` En los otros modos `note` es `null`, y si el porcentaje es `null` la pantalla dirá «Sin días vendibles».
  - `contractedTotal(events: readonly { contracted: Cents }[]): Cents`
  - `salesBySeller(events: readonly { sellerName: string | null; contracted: Cents }[]): { sellerName: string; events: number; contracted: Cents }[]` — `null` se llama `Sin vendedor`. Orden: `contracted` descendente, nombre ascendente.
  - `operatingResult(row: { collected: Cents; expenses: Cents; commission: Cents }): Cents` — `collected - expenses - commission`.
  - `REPORT_COPY` y `EMPTY_COPY` con los textos literales del alcance (definiciones de una línea y vacíos).
  - `csvMoney(cents: Cents): string` — `1250000n` → `12500,00`; `-30000n` → `-300,00`. Sin separador de miles.
  - `csvFile(headers: readonly string[], rows: readonly (readonly string[])[]): string` — empieza con `\uFEFF`, separador `;`, fin de línea `\r\n`.
  - `csvFilename(report: string, stamp: string): string` — `${report}-${stamp}.csv`.
  - `parseExportRange(from: string | undefined, to: string | undefined, timeZone: string): { from: Date; to: Date; mes: string }` — `from`/`to` son `YYYY-MM-DD`. El intervalo es `startOfLocalDay(from)` inclusive y `startOfLocalDay(addLocalDays(to, 1))` exclusive. `mes` es `from.slice(0, 7)`. Lanza `AppError` 400 si falta una fecha, no tiene forma de fecha, el mes o el día no existen, o `from > to`.

- [ ] **Step 1: Write the failing test**

`tests/unit/reports-domain.test.ts` cubre, con imports de los módulos de arriba:

```ts
import { describe, expect, it } from 'vitest'
import { csvFile, csvMoney, parseExportRange } from '@/modules/reports/domain/csv'
import { occupancyOf, occupancyPercent } from '@/modules/reports/domain/occupancy'
import { contractedTotal, operatingResult, salesBySeller } from '@/modules/reports/domain/sales'
import { dateInWindow, rollingWindow } from '@/modules/reports/domain/window'

describe('ventanas', () => {
  it('7 fechas caben en 30 y ambas incluyen hoy', () => {
    const week = rollingWindow('2026-10-26', 7)
    const month = rollingWindow('2026-10-26', 30)
    expect(week).toEqual({ from: '2026-10-26', to: '2026-11-01' })
    expect(month).toEqual({ from: '2026-10-26', to: '2026-11-24' })
    expect(dateInWindow(week.to, month)).toBe(true)
    expect(dateInWindow('2026-11-02', week)).toBe(false)
    expect(dateInWindow('2026-11-02', month)).toBe(true)
  })
})

describe('ocupación', () => {
  it('el medio sube y cero vendibles no tiene porcentaje', () => {
    expect(occupancyPercent(1, 8)).toBe(13)
    expect(occupancyPercent(8, 30)).toBe(27)
    expect(occupancyPercent(0, 0)).toBeNull()
  })

  it('por turnos no inventa un porcentaje', () => {
    expect(occupancyOf({ venueName: 'Norte', mode: 'SHIFTS', soldDates: 0, sellableDates: 31 })).toMatchObject({
      soldDates: null,
      sellableDates: null,
      percent: null,
      note: 'Este salón se renta por turnos y todavía no se aparta desde la app.',
    })
  })
})

describe('venta', () => {
  it('agrupa por el vendedor actual y separa al que no tiene', () => {
    const rows = salesBySeller([
      { sellerName: 'Ana', contracted: 100n },
      { sellerName: null, contracted: 50n },
      { sellerName: 'Ana', contracted: 20n },
    ])
    expect(rows).toEqual([
      { sellerName: 'Ana', events: 2, contracted: 120n },
      { sellerName: 'Sin vendedor', events: 1, contracted: 50n },
    ])
    expect(contractedTotal([{ contracted: 100n }, { contracted: 50n }])).toBe(150n)
  })

  it('el resultado puede ser negativo', () => {
    expect(operatingResult({ collected: 100n, expenses: 40n, commission: 80n })).toBe(-20n)
  })
})

describe('csv', () => {
  it('lleva marca, separador y coma decimal con signo', () => {
    const file = csvFile(['importe'], [[csvMoney(1_250_000n)], [csvMoney(-30_000n)]])
    expect(file.startsWith('\uFEFF')).toBe(true)
    expect(file).toContain('importe\r\n12500,00\r\n-300,00\r\n')
    expect(file).not.toContain('12.500')
  })

  it('rechaza un rango al revés', () => {
    expect(() => parseExportRange('2026-11-01', '2026-10-01', 'America/Tijuana')).toThrow(
      'Indica un rango de fechas válido',
    )
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- reports-domain`
Expected: FAIL porque los módulos no existen.

- [ ] **Step 3: Write minimal implementation**

Implementa las funciones de **Produces**. `REPORT_COPY` usa estas claves y estos textos, sin parafrasear:

```ts
export const REPORT_COPY = {
  flujo: 'Dinero que entró y salió en el mes, por la fecha de cada movimiento, en total y por método.',
  flujoNeto: 'Lo que entró menos lo que salió en el mes, con los mismos movimientos.',
  venta: 'Lo contratado de eventos confirmados o realizados cuya fecha cae en el mes.',
  vendedores: 'Esa misma venta, agrupada por el vendedor que el evento tiene ahora.',
  resultado: 'Lo cobrado del evento, menos sus gastos, menos la comisión generada.',
  ocupacion: 'Fechas con un evento confirmado o realizado, entre los días del mes que se podían vender.',
  pendiente: 'Lo que falta cobrar de apartados y confirmados desde hoy, a 7 y a 30 días.',
} as const

export const EMPTY_COPY = {
  venta: 'Sin eventos contratados en este mes',
  vendedores: 'Sin ventas de vendedores en este mes',
  resultado: 'Sin resultado operativo en este mes',
  pendiente: 'Sin eventos con saldo en los próximos 30 días',
  sinSalones: 'Sin salones asignados',
  sinDias: 'Sin días vendibles',
} as const
```

`parseExportRange` comprueba la forma con `/^\d{4}-\d{2}-\d{2}$/`, que el mes esté entre 1 y 12, y que el día exista en ese mes (un 31 de febrero cae fuera). Compara los strings `from` y `to` porque son ISO.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- reports-domain`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/reports/domain tests/unit/reports-domain.test.ts
git commit -m "test(reportes): fórmulas de ventana, ocupación, venta y CSV"
```

---

### Task 2: Venta contratada, vendedores y resultado operativo

**Files:**
- Modify: `src/modules/reports/queries.ts`
- Test: `tests/db/reports-sales.test.ts`

**Interfaces:**
- Consumes: `authorize`, `Sale` helpers de la Task 1 (`contractedTotal`, `salesBySeller`, `operatingResult`). Semilla `tests/helpers/scheduling-seed.ts` (`owner`, `adminOf`, `sellerOf`, `seedVenue`, `seedEvent`, `TZ`, `resetScheduling`). Pagos y gastos por los casos de uso ya existentes, como `tests/db/cash-movements-query.test.ts`.
- Produces:
  - `export type ContractedSale = { eventId: string; eventDate: LocalDate; venueName: string; customerName: string; sellerName: string | null; contracted: Cents }`
  - `reportsQueries.contractedSales(ctx, range: { from: Date; to: Date; venueId?: string }): Promise<ContractedSale[]>`
  - `export type OperatingRow = { eventId: string; eventDate: LocalDate; venueName: string; customerName: string; sellerName: string | null; collected: Cents; expenses: Cents; commission: Cents; result: Cents }`
  - `reportsQueries.operatingResults(ctx, range: { from: Date; to: Date; venueId?: string }): Promise<OperatingRow[]>`
  - Ambas ordenan por `eventDate` ascendente y luego por nombre de cliente. Llaman `authorize(ctx, 'report.read')`. Filtran estado `CONFIRMED` o `COMPLETED` y `eventDate` dentro del mes local (comparar el string `event_date`, que ya es fecha local, con el `from`/`to` convertidos a fecha local: `event_date >= $fromDate AND event_date < $toDate`). `contracted` = Σ `event_lines.amount` con `removed_at` nulo. `collected` = Σ pagos `POSTED` − Σ devoluciones `POSTED`. `expenses` = Σ `expenses.amount` con `event_id` de ese evento y `status = 'POSTED'`. `commission` = Σ `commission_entries.amount` con ese `event_id` y `kind <> 'PAYOUT'`. `result` = `operatingResult`. Un `venueId` usa el mismo criterio que `selectedVenueClause`: fuera de alcance, `authorize` lanza `ForbiddenError` antes de consultar; dentro, solo ese salón.

- [ ] **Step 1: Write the failing test**

`tests/db/reports-sales.test.ts`. Tras `resetScheduling` y un salón:

1. Evento `CONFIRMED` con `eventDate: '2026-11-20'`, línea de `1_500_000n`, vendedor el de la semilla, abono en efectivo `2000.00` con `paidOn: '2026-10-15'`.
2. Otro evento `HOLD` en noviembre con línea: no entra en la venta.
3. `reportsQueries.contractedSales(owner, { from: novStart, to: decStart })` devuelve solo el confirmado, `contracted === 1_500_000n`.
4. El mismo rango en octubre no lo incluye. `reportsQueries.movements` de octubre sí incluye el abono (CA-8).
5. `reversePayment` de ese abono. `movements` de octubre (`octStart` a `novStart`) sigue incluyendo el abono positivo y no incluye la anulación. La anulación cae en el día local de ahora: desde `startOfLocalDay(instantToLocal(new Date(), TZ).date, TZ)` hasta el día siguiente. Ese rango la contiene.
6. Cambia `sellerId` del evento a otro usuario del salón. La venta queda con el nombre nuevo. Inserta un `CommissionEntry` `ACCRUAL` del vendedor original (`beneficiaryUserId` del primero, `amount: 200_000n`, `eventId` del evento, `kind: 'ACCRUAL'`, `sourceType: 'PAYMENT'`, `sourceId` único, `rateBps: 1000`, `baseAmount: 1_500_000n`). `operatingResults` de noviembre trae `commission === 200_000n` y `collected` igual a lo que quedó cobrado. Un gasto general (`registerExpense` sin evento, concepto `Anuncios`) y un `payCommission` no cambian `expenses` ni `commission` de esa fila.
7. `sellerOf(venue.id)` llama `contractedSales` y recibe `ForbiddenError`.
8. `adminOf` de otro salón, con `venueId` del salón del evento, recibe `ForbiddenError`.

Reutiliza `k = () => randomUUID()` y los importes en texto de `registerPayment`, como el test de caja.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- reports-sales`
Expected: FAIL porque `contractedSales` no existe.

- [ ] **Step 3: Write minimal implementation**

Una consulta SQL por función, con `$queryRaw`, `venueClause` y `selectedVenueClause` ya definidos en el archivo. No importes `service.ts`. El nombre del vendedor sale de `"user"."name"` por `events.seller_id`; si es nulo, la columna llega `null` y el agrupado lo traduce la Task 1, no esta consulta. `operatingResults` calcula `result` en TypeScript con `operatingResult` después de leer los centavos.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- reports-sales`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/reports/queries.ts tests/db/reports-sales.test.ts
git commit -m "feat(reportes): venta contratada y resultado operativo"
```

---

### Task 3: Pendiente a 7 y 30 días

**Files:**
- Modify: `src/modules/reports/queries.ts`
- Test: `tests/db/reports-pending.test.ts`

**Interfaces:**
- Consumes: `rollingWindow`, `dateInWindow`, `authorize`. Indicadores de saldo ya existentes: no los reimplementes. El pendiente de cada evento es `max(contratado − cobrado, 0)` porque estos estados no están cancelados (`exigible = contratado`). `cobrado` = Σ pagos `POSTED` − Σ devoluciones `POSTED`. Un pago `PENDING_REVIEW` no entra en `cobrado`.
- Produces:
  - `export type PendingEvent = { eventId: string; eventDate: LocalDate; venueName: string; customerName: string; status: 'HOLD' | 'CONFIRMED'; pending: Cents; withinSeven: boolean }`
  - `reportsQueries.pendingCollection(ctx, input: { today: LocalDate; timeZone: string; venueId?: string }): Promise<{ seven: Cents; thirty: Cents; rows: PendingEvent[] }>`
  - `authorize(ctx, 'report.read', venueId)`. `rows` son los de la ventana de 30 con `pending > 0`, ordenados por `eventDate`. `withinSeven` es `dateInWindow(eventDate, rollingWindow(today, 7))`. `seven` y `thirty` suman `pending` de sus ventanas, incluidos los que deben cero (suman cero y no salen en `rows`). `COMPLETED`, `CANCELLED`, `EXPIRED`, `QUOTED` y `DRAFT` no entran. `today` lo pasa el llamador; esta función no llama `new Date()`.

- [ ] **Step 1: Write the failing test**

`tests/db/reports-pending.test.ts`, `today = '2026-10-26'`:

1. `CONFIRMED` el `2026-10-26` con contratado `100000` centavos y sin pagos: entra en las dos sumas y en `rows` con `withinSeven: true`.
2. `HOLD` el `2026-11-02` (día 8, fuera de los 7) con contratado `50000` y sin pagos: entra solo en `thirty` y `withinSeven: false`.
3. `CONFIRMED` el `2026-11-25` (fuera de los 30): no entra.
4. `QUOTED` el `2026-10-27` con línea: no entra.
5. `CONFIRMED` el `2026-10-27`, contratado `80000`, pago `POSTED` de `80000`: `pending` 0, no está en `rows`, las sumas no crecen.
6. El mismo evento con un pago adicional `PENDING_REVIEW` de `10000` no baja el pendiente del caso 1 ni crea saldo a favor que quite el caso 1. Mejor, un evento aparte el `2026-10-28`, contratado `90000`, un `PENDING_REVIEW` de `90000` y cobrado 0: `pending` sigue `90000`.
7. `seven <= thirty`.
8. Vendedor: `ForbiddenError`.

Crea el `PENDING_REVIEW` con `registerPayment` de transferencia y comprobante (`stageTestProof`), sin aceptarlo.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- reports-pending`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Filtra en SQL `status IN ('HOLD','CONFIRMED')` y `event_date` entre `rollingWindow(today, 30).from` y `.to` inclusive. Calcula centavos en la consulta y `withinSeven` en TypeScript. No guardes la suma.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- reports-pending`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/reports/queries.ts tests/db/reports-pending.test.ts
git commit -m "feat(reportes): pendiente a 7 y 30 días"
```

---

### Task 4: Ocupación

**Files:**
- Modify: `src/modules/reports/queries.ts`
- Test: `tests/db/reports-occupancy.test.ts`

**Interfaces:**
- Consumes: `occupancyOf`, `startOfLocalDay`, `addLocalDays`. Inserción de bloqueo como `tests/helpers/sync.ts` (`tstzrange`, `kind = 'ADMIN_BLOCK'`).
- Produces:
  - `reportsQueries.occupancy(ctx, input: { month: string; timeZone: string; venueId?: string }): Promise<ReturnType<typeof occupancyOf>[]>`
  - `month` es `YYYY-MM`. Una fila por salón en alcance (o el `venueId` si viene y está en alcance), ordenada por nombre. Días del mes: del 01 al último, en `timeZone`. Numerador: `event_date` distintas de ese mes con al menos un `CONFIRMED` o `COMPLETED` de ese salón. Un día sale del denominador solo si algún `ADMIN_BLOCK` cubre por completo `[startOfLocalDay(fecha), startOfLocalDay(día siguiente))`. Un bloqueo de unas horas no lo quita. `HOLD` no suma al numerador. `SHIFTS` no cuenta fechas: `occupancyOf` con el modo del salón y ceros, que anula las cifras.

- [ ] **Step 1: Write the failing test**

`tests/db/reports-occupancy.test.ts`, mes `2026-10`, zona `TZ` de la semilla (octubre tiene 31 días):

1. Salón `FULL_DAY` con un `CONFIRMED` el `2026-10-10` y un `HOLD` el `2026-10-11`. Vendidas = 1. Vendibles = 31. Porcentaje = `Math.round(100 / 31)`.
2. Inserta un `ADMIN_BLOCK` de ese salón que cubre el `2026-10-12` local entero (`startOfLocalDay` a `startOfLocalDay` del 13). Vendibles = 30. El confirmado sigue contando.
3. Otro bloqueo el `2026-10-13` de las 10:00 a las 12:00 locales (arma los instantes con `startOfLocalDay` más horas vía el helper de tiempo que ya use el repo, o `Date` de un ISO con offset de Tijuana en esa fecha: octubre 2026 en Tijuana es PDT, `-07:00`). Ese día sigue vendible.
4. Un segundo salón con `seedVenue({ name: 'Turnos', occupancyMode: 'SHIFTS' })`: la fila trae `percent: null` y la nota de turnos. No apartes en ese salón.
5. `venueId` del primer salón devuelve una sola fila. Vendedor: `ForbiddenError`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- reports-occupancy`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Salones: `venuesQueries.listForCtx(ctx)` (`src/modules/venues/queries.ts`), que ya aplica `venue.read` y deja fuera los archivados. Si vino `venueId`, quédate con ese después de `authorize(ctx, 'report.read', venueId)`. Para cada salón en `FULL_DAY` o `TIME_RANGE`, cuenta en SQL. Un día está bloqueado entero si existe un `ADMIN_BLOCK` con `period @> tstzrange(inicio, fin, '[)')` de ese día local. `seedVenue({ occupancyMode: 'SHIFTS', name: 'Turnos' })` crea el segundo salón.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- reports-occupancy`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/reports/queries.ts tests/db/reports-occupancy.test.ts
git commit -m "feat(reportes): ocupación por fechas"
```

---

### Task 5: Descarga CSV

**Files:**
- Create: `src/modules/reports/export.ts`
- Create: `src/app/api/exports/[report]/route.ts`
- Test: `tests/db/reports-export.test.ts`

**Interfaces:**
- Consumes: todo lo producido en las Tasks 1–4, más `reportsQueries.movements`, `monthTotals` y `movementLabel` de `domain/cash.ts`. `getCtx` de `@/lib/authz/server`. `isAppError`.
- Produces:
  - `export const EXPORT_SLUGS = ['flujo', 'flujo-neto', 'venta-contratada', 'ventas-por-vendedor', 'resultado-operativo', 'ocupacion', 'pendiente', 'movimientos'] as const`
  - `buildExport(ctx, slug: string, query: { from?: string; to?: string; venueId?: string; today: LocalDate; timeZone: string }): Promise<{ filename: string; body: string }>`
  - Slug desconocido: `NotFoundError('Reporte')`.
  - `pendiente` ignora `from` y `to`. Su archivo es `pendiente-${today}.csv`. Columnas: `fecha;salón;cliente;estado;pendiente;en 7 días`. Estado `Apartado` o `Confirmado`. `en 7 días` es `Sí` o `No`. Solo `rows`.
  - Los otros exigen `parseExportRange`. Nombre `{slug}-{mes}.csv`.
  - `flujo`: cuatro filas, métodos `Efectivo`, `Transferencia`, `Depósito u otro` y `Total`. Columnas `método;entradas;salidas;neto`. Usa `monthTotals` sobre `movements`.
  - `flujo-neto`: una fila `entradas;salidas;neto` con el total.
  - `venta-contratada`: `fecha;salón;cliente;vendedor;contratado`. Vendedor vacío se escribe `Sin vendedor`. Sin fila de total.
  - `ventas-por-vendedor`: `vendedor;eventos;contratado` vía `salesBySeller`.
  - `resultado-operativo`: `fecha;salón;cliente;vendedor;cobrado;gastos;comisión generada;resultado`.
  - `ocupacion`: `salón;modo;fechas vendidas;fechas vendibles;porcentaje`. Modo en español: `Día completo`, `Por horario`, `Por turnos`. Cifras vacías si son `null`. Porcentaje vacío si es `null`.
  - `movimientos`: `fecha efectiva;fecha de captura;tipo;método;importe;salón;detalle`, en el orden de `movements`. Fechas con `instantToLocal(..., timeZone).date`. Tipo = `movementLabel`. Método: `Efectivo`, `Transferencia`, `Depósito u otro`. Importe = `csvMoney(signedAmount)`. Salón nulo = `General`. `CashMovement` no trae cliente ni fecha de evento: en `buildExport`, una segunda lectura `findMany` de esos `eventId` arma el detalle `cliente · fecha`. Sin evento, el detalle es `concept` y, si tampoco hay, `beneficiaryName`.
  - Lista vacía: solo encabezado (y el BOM). `flujo` y `flujo-neto` siempre llevan sus filas, en cero si no hay movimientos.
  - `venueId` fuera de alcance: `ForbiddenError` desde `authorize` dentro de la consulta. No armes un CSV vacío.

La ruta:

```ts
export async function GET(request: Request, { params }: { params: Promise<{ report: string }> }) {
  const ctx = await getCtx()
  if (!ctx) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
  const url = new URL(request.url)
  try {
    const company = await settingsQueries.company()
    const today = instantToLocal(new Date(), company.timeZone).date
    const file = await buildExport(ctx, (await params).report, {
      from: url.searchParams.get('from') ?? undefined,
      to: url.searchParams.get('to') ?? undefined,
      venueId: url.searchParams.get('venueId') ?? undefined,
      today,
      timeZone: company.timeZone,
    })
    return new Response(file.body, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${file.filename}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    if (isAppError(error)) {
      return NextResponse.json({ error: error.code, message: error.message }, { status: error.status })
    }
    throw error
  }
}
```

La zona sale de `settingsQueries.getCompany()` (`timeZone`). No uses `getCompanyPrivate`: esa exige `settings.manage` y el Administrador no la tiene.

- [ ] **Step 1: Write the failing test**

`tests/db/reports-export.test.ts` con la semilla de la Task 2 (evento de noviembre, abono de octubre, gasto general):

1. `buildExport(owner, 'venta-contratada', { from: '2026-11-01', to: '2026-11-30', today: '2026-10-26', timeZone: TZ })` trae `venta-contratada-2026-11.csv`, el BOM, el contratado `15000,00` y no trae el abono de octubre.
2. `flujo` de `2026-10-01` a `2026-10-31` incluye el abono en Efectivo y el gasto general en su método. `flujo-neto` de ese mes tiene el mismo neto que la fila Total (léela del cuerpo).
3. `movimientos` de octubre trae `General` en el gasto y `fecha de captura`.
4. `pendiente` sin `from` ni `to` no lanza, y el nombre es `pendiente-2026-10-26.csv`.
5. `buildExport(sellerOf(venue.id), 'flujo', …)` lanza `ForbiddenError`. `buildExport(adminOf(otroSalon.id), 'flujo', { venueId: salonDelEvento, … })` lanza `ForbiddenError`. `buildExport(adminOf(venue.id), 'flujo', …)` del mes de octubre no contiene `General`: el gasto sin salón no entra en su alcance.
6. `from` posterior a `to` lanza el `AppError` de status 400.
7. Slug `no-existe` lanza `NotFoundError`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- reports-export`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

`buildExport` y la ruta. No dupliques las fórmulas: llama a las consultas.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- reports-export`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/reports/export.ts src/app/api/exports tests/db/reports-export.test.ts
git commit -m "feat(reportes): descarga CSV"
```

**Pausa.** El coordinador revisa las Tasks 1–5 antes de seguir. No empieces la Task 6 en el mismo turno.

---

### Task 6: Pantalla Reportes

**Files:**
- Create: `src/app/(app)/reportes/page.tsx`
- Create: `src/app/(app)/reportes/report-blocks.tsx`
- Modify: `src/components/shell/nav.ts` — agrega `'/reportes'` a `VENUE_FILTER_PATHS`
- Test: `tests/unit/reportes-page.test.ts`

**Interfaces:**
- Consumes: `REPORT_COPY`, `EMPTY_COPY`, `reportsQueries.*`, `monthRange` de `src/app/(app)/cobros/month.ts` (impórtalo; no lo copies), `resolveVenue`, `formatMoney`, `Page`, `PageHeader`, `EmptyState`, `Card`, `requireCtx`, `can`, `notFound`.
- Produces: la ruta `/reportes`. Query `mes` (`YYYY-MM`) y `salon`, igual que Cobros. Sin `report.read`, `notFound()`. Sin salones, `EmptyState` con `EMPTY_COPY.sinSalones` y ningún bloque. Con salones, siete bloques en este orden: flujo, flujo neto, venta contratada, ventas por vendedor, resultado operativo, ocupación, pendiente. Cada uno muestra su frase de `REPORT_COPY` y un enlace «Exportar CSV» a `/api/exports/{slug}?from=YYYY-MM-DD&to=YYYY-MM-DD` más `venueId` solo cuando el salón no es `todos`. El de flujo añade «Exportar movimientos» hacia `movimientos` con el mismo rango. El pendiente no manda `from` ni `to`. Anterior y siguiente son enlaces que conservan `salon` y cambian `mes`, con texto «Mes anterior» y «Mes siguiente» y área táctil de al menos 44 px.

Presentación:

- Flujo: tabla de cuatro filas (Efectivo, Transferencia, Depósito u otro, Total) con entradas, salidas y neto. En cero se ven las cuatro filas, no un vacío.
- Flujo neto: el neto de esa total, con `formatMoney`.
- Venta: la suma y «N eventos». Lista vacía: `EMPTY_COPY.venta`.
- Vendedores y resultado: la lista, o su `EMPTY_COPY`. El resultado muestra cobrado, gastos, comisión y resultado por evento, y la suma de resultados.
- Ocupación: una fila por salón. «8 de 30» y «27 %», o `EMPTY_COPY.sinDias` cuando `percent` es `null` y el modo no es turnos. En turnos, la `note`, sin porcentaje.
- Pendiente: «A 7 días» y «A 30 días». Si `rows` está vacío, `EMPTY_COPY.pendiente`. La frase dice que cuenta desde hoy.

`tests/unit/reportes-page.test.ts` no renderiza la página de servidor. Prueba un helper puro nuevo `reportHref(slug, range, venueId: string | 'todos'): string` en `src/app/(app)/reportes/links.ts`:

```ts
expect(reportHref('flujo', { from: '2026-10-01', to: '2026-10-31' }, 'todos')).toBe(
  '/api/exports/flujo?from=2026-10-01&to=2026-10-31',
)
expect(reportHref('pendiente', { from: '2026-10-01', to: '2026-10-31' }, 'v1')).toBe(
  '/api/exports/pendiente?venueId=v1',
)
```

Y que `VENUE_FILTER_PATHS` incluye `'/reportes'`.

- [ ] **Step 1: Write the failing test**

El archivo de arriba.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- reportes-page`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

La página es un Server Component con `export const instant = false`, igual que `src/app/(app)/cobros/page.tsx`. Los bloques son funciones en `report-blocks.tsx` que reciben datos ya cargados y no tocan la base.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- reportes-page && pnpm typecheck`
Expected: PASS y typecheck 0

- [ ] **Step 5: Commit**

```bash
git add src/app/\(app\)/reportes src/components/shell/nav.ts tests/unit/reportes-page.test.ts
git commit -m "feat(reportes): pantalla del mes"
```

---

### Task 7: Inicio y la pestaña Documentos

**Files:**
- Modify: `src/app/(app)/(v0)/inicio/home-kpis.ts`
- Modify: `src/app/(app)/(v0)/inicio/home-sections.tsx`
- Modify: `src/app/(app)/(v0)/inicio/page.tsx`
- Modify: `src/app/(app)/(v0)/inicio/pending.ts`
- Modify: `src/app/(app)/eventos/[id]/event-detail-view.tsx`
- Modify: `src/app/(app)/eventos/[id]/page.tsx`
- Test: `tests/unit/home-kpis.test.ts`
- Test: `tests/unit/home-pending.test.ts`
- Test: `tests/db/home-pending-v7.test.ts`

**Interfaces:**
- Consumes: `reportsQueries.pendingCollection`, `formatMoney`, `indicators` de `src/modules/payments/domain/balance.ts` (`apartadoVencidoConAbono`, `anticipoInsuficiente`), `DOCUMENT_TITLE`, `parseEnabledModules`.
- Produces:
  - `buildHomeKpis` acepta `pending?: { seven: string; thirty: string }`. Si viene, agrega una tarjeta `id: 'pendiente-7-30'`, `label: 'Pendiente a 7 y 30 días'`, `href: '/reportes'`, y `figures: [{ label: 'A 7 días', value: seven }, { label: 'A 30 días', value: thirty }]`. Amplía `HomeKpi` con `figures?: readonly { label: string; value: string }[]`. Cuando hay `figures`, la tarjeta las pinta en lugar del `value` único, y el `value` es `` `${seven} a 7 días, ${thirty} a 30 días` `` para el lector de pantalla (un solo texto, no un número suelto). En cero la tarjeta se incluye: el llamador pasa `'$0.00'` y `'$0.00'`.
  - `HomeKpis` muestra las dos líneas y el enlace «Ver».
  - `page.tsx` llama `pendingCollection` solo si `can(ctx, 'report.read')`, con el `today` de `loadHomeScope` y el salón ya resuelto (`undefined` si es `todos`). No calcula la ventana en la página.
  - `loadHomePending` añade, después de los cuatro pendientes actuales, y solo si hay filas:
    - una por evento con `apartadoVencidoConAbono`: título `Apartado vencido con abono`, detalle `cliente · fecha`, `href: /eventos/{id}`, `tone: 'danger'`.
    - una por evento con `anticipoInsuficiente`: título `Confirmado con anticipo insuficiente`, el mismo detalle, `href` al evento, `tone: 'warning'`.
    - una por `IssuedDocument` con `renderStatus: 'FAILED'` de un evento en alcance: título `No se pudo generar`, detalle `{DOCUMENT_TITLE[kind]} · cliente · fecha`, `href: /eventos/{id}?tab=documentos`, `tone: 'warning'`. Si el módulo `documents` está apagado, esta lista es vacía y no se consulta.
  - `event-detail-view.tsx` recibe `initialTab?: TabId`. `page.tsx` lee `searchParams.tab`. Si es `documentos` y esa pestaña está visible, ese es el estado inicial. Otro valor abre Datos.

- [ ] **Step 1: Write the failing test**

En `home-kpis.test.ts`, un caso: con `pending: { seven: '$1.00', thirty: '$2.00' }` la tarjeta existe, las dos etiquetas están, el `href` es `/reportes`, y sin `pending` la tarjeta no está. El caso viejo que espera solo `eventos-mes` sigue válido.

`tests/unit/home-pending.test.ts` prueba `describeHomePendings` exportada desde `pending.ts`. Recibe las tres listas ya resueltas (apartados con abono, confirmados con anticipo corto, documentos `FAILED`) y devuelve solo esos `HomePending`, en ese orden. Listas vacías devuelven `[]`. No reescribas los cuatro pendientes viejos: `loadHomePending` los arma como hoy y luego concatena `describeHomePendings(...)`.

`HomePendingPanel` ya regresa `null` cuando `items` está vacío. No lo cambies.

`tests/db/home-pending-v7.test.ts`: un `HOLD` vencido con cobrado > 0 aparece; un `CONFIRMED` con cobrado menor al anticipo aparece; un documento `FAILED` aparece con `?tab=documentos`; un documento `MISSING` no aparece; con el módulo apagado el `FAILED` no aparece. Usa la semilla de documentos que ya exista (`tests/helpers/documents-seed.ts`) o inserta el `IssuedDocument` con prisma si el helper no deja el estado en `FAILED`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- home-kpis home-pending && pnpm test:db -- home-pending-v7`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Respeta el orden: primero los pendientes que ya están, luego los tres nuevos. La sección sigue oculta si el arreglo final está vacío (`HomePendingPanel` ya lo hace: no lo cambies si ese es el caso; si hoy pinta un vacío, déjalo y no agregues filas en cero).

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- home-kpis home-pending && pnpm test:db -- home-pending-v7`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/\(app\)/\(v0\)/inicio src/app/\(app\)/eventos/\[id\]/event-detail-view.tsx src/app/\(app\)/eventos/\[id\]/page.tsx tests/unit/home-kpis.test.ts tests/unit/home-pending.test.ts tests/db/home-pending-v7.test.ts
git commit -m "feat(inicio): pendiente a 7 y 30 días y tres avisos"
```

---

### Task 8: Reportes en «Más»

**Files:**
- Modify: `src/components/shell/more-items.ts`
- Modify: `tests/unit/more-items.test.ts`

**Interfaces:**
- Consumes: `can(ctx, 'report.read')`.
- Produces: para un contexto con `report.read`, el ítem `{ href: '/reportes', label: 'Reportes', hint: 'Cifras del mes y archivos CSV' }` queda inmediatamente después de Citas. Sin el permiso, no está. No cambia Citas, Mensajes, Comisiones ni Configuración.

- [ ] **Step 1: Write the failing test**

El archivo ya existe y compara listas exactas. Cámbialas para que Reportes quede después de Citas en P y A, y no aparezca en V:

- P con notificaciones: `['Citas', 'Reportes', 'Mensajes', 'Configuración']`
- A con notificaciones: `['Citas', 'Reportes', 'Mensajes']`
- V: `['Citas']`
- P sin notificaciones: `['Citas', 'Reportes', 'Configuración']`
- A sin notificaciones: `['Citas', 'Reportes']`
- Con comisiones, Reportes sigue inmediatamente después de Citas y antes de Comisiones. V sigue en `['Citas', 'Comisiones']`.

Ese cambio deja el test en rojo hasta el Step 3.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- more-items`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Inserta el ítem condicional después del objeto de Citas.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- more-items`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/shell/more-items.ts tests/unit/more-items.test.ts
git commit -m "feat(nav): Reportes en Más"
```

---

### Task 9: Recorrido en navegador

**Files:**
- Create: `tests/e2e/v7-reportes.spec.ts`

**Interfaces:**
- Consumes: `login`, `loginAs`, `E2E_SELLER_EMAIL` de `tests/e2e/helpers.ts`. El viewport del proyecto Playwright.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, test } from '@playwright/test'
import { E2E_SELLER_EMAIL, loginAs } from './helpers'

test('el propietario ve los siete bloques y descarga el flujo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/reportes')
  await expect(page.getByRole('heading', { name: 'Reportes' })).toBeVisible()
  for (const name of [
    'Flujo del periodo',
    'Flujo neto del periodo',
    'Venta contratada',
    'Ventas por vendedor',
    'Resultado operativo',
    'Ocupación',
    'Pendiente a 7 y 30 días',
  ]) {
    await expect(page.getByRole('heading', { name })).toBeVisible()
  }
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Exportar CSV' }).first().click()
  expect((await download).suggestedFilename()).toMatch(/\.csv$/)
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(page.getByRole('heading', { name: 'Reportes' })).toBeVisible()
})

test('el vendedor no entra a Reportes', async ({ page }) => {
  await loginAs(page, E2E_SELLER_EMAIL)
  await page.goto('/reportes')
  await expect(page.getByRole('heading', { name: 'Reportes' })).toHaveCount(0)
  await page.goto('/inicio')
  await expect(page.getByText('Pendiente a 7 y 30 días')).toHaveCount(0)
})
```

No siembres un evento para este recorrido: los títulos se ven también en cero. Cada bloque es un `<h2>` con ese nombre. «Exportar CSV» es un enlace.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:e2e -- tests/e2e/v7-reportes.spec.ts`
Expected: FAIL si el encabezado no es accesible o el primer «Exportar CSV» no descarga.

- [ ] **Step 3: Write minimal implementation**

Ajusta títulos accesibles y el enlace si el test no los encuentra. No añadas datos de demostración.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:e2e -- tests/e2e/v7-reportes.spec.ts`
Expected: 2 passed.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/v7-reportes.spec.ts src/app/\(app\)/reportes
git commit -m "test(reportes): recorrido de propietario y vendedor"
```

---

### Task 10: Documentación de la entrega

**Files:**
- Modify: `docs/funciones/panel-y-reportes.md`
- Modify: `docs/manual/propietario.md`
- Modify: `docs/manual/administrador.md`
- Modify: `docs/manual/vendedor.md`
- Modify: `docs/qa/casos/panel-y-reportes.md`
- Modify: `docs/qa/permisos.md` si la matriz todavía dice que Reportes no tiene pantalla
- Modify: `docs/producto/casos-de-uso.md`
- Modify: `docs/producto/modulos.md` solo si describe el panel como futuro
- Modify: `docs/tecnica/modulos.md` (fila `reports`)
- Modify: `docs/tecnica/datos.md` — una frase: V7 no agrega tablas; los reportes leen las que ya existen y la vista `cash_movements`.

**Interfaces:**
- Consumes: el alcance, sección «Casos de uso (lenguaje llano)», y las definiciones de una línea. El catálogo cita el spec; no copia las fórmulas de centavos ni los nombres de tabla.

- [ ] **Step 1: Update the pages**

En `panel-y-reportes.md`, las reglas REP-RN-02, REP-RN-03 y REP-RN-05 a REP-RN-10 pasan a Disponible (V7) con el comportamiento de este plan. REP-RN-02 no promete «Ventas por vendedor» en Inicio: esa cifra está en Reportes. REP-RN-04 incluye los tres pendientes nuevos como Disponibles. REP-RN-11 sigue Planeado (V8). El encabezado de estado y la fecha de revisión se actualizan. Los manuales dicen, en una tarea por rol, cómo abrir Reportes, cambiar de mes y exportar; el del vendedor dice que no tiene esa pantalla. QA copia los diez casos de uso del alcance como casos comprobables, con el resultado observable, y enlaza la regla. Producto resume en lenguaje llano y enlaza el catálogo. Técnica añade las lecturas nuevas (`contractedSales`, `operatingResults`, `pendingCollection`, `occupancy`, `buildExport`) y la ruta. No marques el plan maestro como ejecutado: eso es del merge.

- [ ] **Step 2: Run the docs check**

Run: `pnpm docs:check`
Expected: OK

- [ ] **Step 3: Commit**

```bash
git add docs/funciones/panel-y-reportes.md docs/manual docs/qa docs/producto docs/tecnica
git commit -m "docs(reportes): panel y CSV disponibles"
```

---

### Task 11: Puerta

**Files:**
- Ninguno nuevo, salvo un arreglo que una de estas órdenes destape. Ese arreglo va en un commit `fix(reportes): …` antes de dar la puerta por verde.

- [ ] **Step 1: Run the gate**

```bash
pnpm check:versions
pnpm typecheck
pnpm lint
pnpm test
pnpm test:db
pnpm build
pnpm test:e2e
pnpm docs:check
git diff -- prisma
```

Expected: versiones OK; typecheck 0; lint 0 errores (warnings previos se pueden quedar); unit y db en verde, incluidos los archivos de esta entrega; build 0; e2e en verde, incluido `v7-reportes.spec.ts`; `docs:check` OK; `git diff -- prisma` vacío.

- [ ] **Step 2: Commit only if the gate required a fix**

Si no hubo arreglo, no hagas un commit vacío. El coordinador registra el cierre en `docs/status.md` después de revisar. El ejecutor no edita ese archivo.

---

## Cobertura del alcance

| Decisión del alcance | Tarea |
|---|---|
| 1 Una entrega, sin panel del Vendedor | Constraints, Tasks 6, 8, 9 |
| 2 Siete bloques y CSV | Tasks 5, 6 |
| 3 Salón de la cabecera y filas nulas | Tasks 2, 5, 6 |
| 4 Mes en pantalla, rango en el handler, pendiente desde hoy | Tasks 1, 3, 5, 6 |
| 5 y 6 Venta y vendedor actual | Tasks 1, 2, 5 |
| 7 Pendiente 7/30 | Tasks 1, 3, 7 |
| 8 Resultado operativo | Tasks 1, 2, 5 |
| 9 Ocupación | Tasks 1, 4, 5 |
| 10 Tarjeta de Inicio | Task 7 |
| 11 Tres pendientes y `?tab=documentos` | Task 7 |
| 12 Módulos apagados | Constraints, Task 7 |
| 13 Fuera de alcance | No hay tarea para panel del Vendedor, gráficas, cierre de caja, rango en la pantalla, promedio de ocupación, `MISSING` ni V6.5 |
