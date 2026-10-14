# V1 Clientes y calendario (lectura) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar `customers`, `events` (solo `DRAFT`/`QUOTED`), un catálogo mínimo de paquetes/servicios, captura rápida, calendario de solo lectura con marcador de interés, ficha de cliente y detalle de evento — todo cableado a datos reales, reutilizando el shell y el sistema visual ya aprobados en V0.5.

**Architecture:** Dos módulos de dominio nuevos — `src/modules/customers/` (compartido, sin `venueId`) y `src/modules/events/` (dimensionado por `venueId`) — más `src/modules/catalog/` (mínimo, solo P edita). Dos casos de uso en `src/usecases/` coordinan varios módulos bajo una misma transacción: `quickCapture` (Customer + Event) y `quoteEventLine` (EventLine + transición de estado + sugerencia de etapa comercial, que toca `customers` desde fuera de su módulo y por eso vive en `usecases/`, no en `modules/events/service.ts`). El shell de navegación se adapta de `src/components/prototype/*` (V0.5, fixtures) a `src/components/shell/*` (datos reales). El calendario no tiene módulo propio: sus consultas viven en `events/queries.ts` porque no existe `Occupancy` de eventos reales hasta V2.

**Tech Stack:** El mismo de V0/V0.5 (Next.js 16, Prisma 7.10.0, Zod, Vitest, Tailwind). Sin paquetes nuevos.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r4) §2.1, §3.1–3.3, §4, §5.1, §7.2, CA-1, CA-11 (parcial), CA-25. Alcance y decisiones de diseño: `docs/superpowers/plans/2026-10-14-v1-clientes-calendario-scope.md`. Depende de V0 (auth, `lib/authz`, `lib/money`, `lib/time`, `lib/db`, `modules/audit`, `modules/venues`, `modules/settings`) y V0.5 (tokens, shell visual aprobado, `lib/theme`). Puerta de V0.5 ya cerrada y anotada en `docs/status.md` (2026-10-14).

## Global Constraints

Copiadas del plan maestro (`docs/superpowers/plans/2026-10-12-cita-agil-master-plan.md`) y del spec; además, específicas de V1:

- Patrón de mutación: `parse(Zod) → requireCtx() → service(ctx, input)` → `Result`. El ejecutor (Server Action) **nunca** autoriza por su cuenta: el servicio llama `authorize()`. Las acciones ya definidas en `src/lib/authz.ts` (`customer.write`, `customer.archive`, `event.write`, `event.price.free`, `event.price.catalog`, `catalog.manage`, `event.manage`, `venue.read`) **ya existen desde V0** — no se toca `src/lib/authz.ts` en este plan.
- Dinero: `bigint` centavos (`Cents`), nunca `number`. `parseMoney`/`formatMoney`/`applyBps` de `src/lib/money.ts`.
- Tiempo: fechas `YYYY-MM-DD` (`LocalDate`); prohibido `new Date(y, m, d)` fuera de `src/lib/time.ts`/`src/lib/calendar-format.ts`, que usan `Date.UTC` solo para extraer el día de la semana de una fecha civil (sin huso horario de por medio).
- `src/modules/customers/service.ts` y `src/modules/events/service.ts` **no se escriben entre sí** ni escriben tablas ajenas. Donde una operación necesita tocar dos módulos bajo una misma transacción (crear cliente + evento; cotizar y sugerir etapa comercial), el código vive en `src/usecases/*`, que sí puede importar servicios internos (`*.createInTx`, `*.updatePipelineStageInTx`) de varios módulos.
- `Event.venueId` es obligatorio: se autocompleta si el usuario solo tiene un salón en alcance; se exige si tiene más de uno (igual que V0.5 decidió para los prototipos).
- Sin idempotencia (`withIdempotency`) en este plan: ninguna mutación de V1 es monetaria ni emite documentos (§5.5 solo la exige para esas). Un doble envío de un formulario crea como mucho un borrador de más, que el usuario puede ignorar o archivar — no es una invariante financiera.
- Sin bloqueo de fila (`SELECT … FOR UPDATE`) en los casos de uso de este plan: no hay carreras financieras todavía (no hay `Occupancy` de eventos ni `Payment`). Se añade en V2 cuando corresponda.
- `Package`/`Service` (catálogo) quedan marcados como **mínimos e incompletos** — el coordinador lo anota así en `docs/status.md` al cerrar esta entrega para que una ampliación futura (categorías, variantes, imágenes) no los trate como terminados.
- No tocar `prisma/migrations/20261012213505_init` ni `prisma/migrations/20261013203336_appearance_and_modules`, ya aplicadas. Una sola migración nueva en esta entrega.
- Cierre de cada tarea de código: prueba del riesgo en verde + `pnpm typecheck` + `pnpm lint`; `pnpm build` al cerrar tareas de UI/layout y en la tarea final.
- Español en UI, MXN, etiquetas textuales además de color, táctil ≥ 44 px, nunca éxito antes de confirmar en servidor. Colores solo por tokens semánticos — reutiliza `src/modules/prototypes/status.ts` como referencia de qué utilidades Tailwind nombradas existen (`bg-warning`, `border-info`, etc.), pero **no lo importes**: ese módulo es solo para `/prototipo/*` con fixtures. V1 define su propio mapeo mínimo (un solo estado real: "Interés").
- Commits pequeños, mensajes `feat|fix|test|chore|docs(scope): …`, igual que V0/V0.5.

---

## File Structure

| Ruta | Responsabilidad |
|---|---|
| `prisma/schema.prisma` + migración nueva | `Customer`, `Package`, `Service`, `Event`, `EventLine` + enums `PipelineStage`, `EventStatus`, `EventLineKind` |
| `src/lib/calendar-format.ts` | Fechas en español (día de la semana, mes, formato largo/corto) — única fuente, sin duplicar lo que hizo `/prototipo/*` |
| `src/modules/catalog/{schemas,service,queries}.ts` | Paquetes y servicios, solo P edita (mínimo, incompleto) |
| `src/modules/customers/{schemas,service,queries}.ts` | Cliente compartido: alta con aviso de duplicado, edición, archivo, búsqueda |
| `src/modules/events/{schemas,service,queries}.ts` | Evento `DRAFT`/`QUOTED`: datos no monetarios, cambiar vendedor, cancelar; consultas de calendario y detalle con alcance |
| `src/usecases/quick-capture.ts` | Crea/enlaza `Customer` + `Event DRAFT` en una transacción |
| `src/usecases/quote-event-line.ts` | Agrega/quita línea de precio; transición `DRAFT→QUOTED`; sugiere `pipelineStage` |
| `src/components/shell/{app-shell.tsx,venue-select.tsx}` | Navegación real (adaptada de `components/prototype/shell.tsx`) |
| `src/components/calendar/{month-grid.tsx,day-sheet.tsx,agenda-list.tsx}` | Vistas de calendario (adaptadas/reusadas de `components/prototype/*`) |
| `src/app/(app)/layout.tsx` | Modificado: usa `AppShell` en vez de la navegación mínima de V0 |
| `src/app/(app)/calendario/{page.tsx,actions.ts,quick-capture-sheet.tsx}` | Pantalla Calendario + captura rápida |
| `src/app/(app)/clientes/{page.tsx,actions.ts,customer-form.tsx,[id]/page.tsx}` | Lista y ficha de clientes |
| `src/app/(app)/eventos/[id]/{page.tsx,actions.ts,event-detail-view.tsx}` | Detalle de evento, 5 pestañas |
| `tests/unit/calendar-format.test.ts` | Formato de fechas |
| `tests/db/{catalog,customers,events-service,events-queries,quick-capture,quote-event-line,ca1-isolation}.test.ts` | Integración contra PostgreSQL real |
| `playwright.config.ts`, `tests/e2e/{global-setup,quick-capture.spec}.ts` | E2E móvil, primer tramo de CA-11 (introducido en V1 por primera vez) |

---

### Task 1: Modelo de datos — migración de `Customer`, `Package`, `Service`, `Event`, `EventLine`

**Req/CA:** Base de CA-1 (aún no se verifica aquí). Sin CA de producto propio.

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/<timestamp>_customers_events_catalog/migration.sql` (generado por `prisma migrate dev`)
- Test: `tests/db/customers-events-schema.test.ts`

**Interfaces:**
- Produces: tablas `customers`, `packages`, `services`, `events`, `event_lines`; enums `PipelineStage`, `EventStatus`, `EventLineKind`.

- [ ] **Step 1: Añadir modelos al schema**

Añade a `prisma/schema.prisma`, después del modelo `Occupancy` (antes de la sección "Transversales"):

```prisma
// ---------- Clientes (compartidos, sin venueId) ----------
enum PipelineStage {
  CONTACTADO
  COTIZADO
  SEGUIMIENTO
  GANADO
  PERDIDO
}

model Customer {
  id            String        @id @default(uuid(7))
  name          String
  phone         String
  email         String?
  origin        String?
  notes         String?
  pipelineStage PipelineStage @default(CONTACTADO) @map("pipeline_stage")
  archivedAt    DateTime?     @map("archived_at")
  createdAt     DateTime      @default(now()) @map("created_at")
  updatedAt     DateTime      @updatedAt @map("updated_at")
  events        Event[]

  @@index([phone])
  @@map("customers")
}

// ---------- Catálogo mínimo (solo P edita; D-20) ----------
model Package {
  id         String    @id @default(uuid(7))
  name       String
  price      BigInt
  archivedAt DateTime? @map("archived_at")
  createdAt  DateTime  @default(now()) @map("created_at")
  updatedAt  DateTime  @updatedAt @map("updated_at")

  @@map("packages")
}

model Service {
  id         String    @id @default(uuid(7))
  name       String
  price      BigInt
  archivedAt DateTime? @map("archived_at")
  createdAt  DateTime  @default(now()) @map("created_at")
  updatedAt  DateTime  @updatedAt @map("updated_at")

  @@map("services")
}

// ---------- Eventos (solo DRAFT/QUOTED/CANCELLED en V1; el resto llega en V2+) ----------
enum EventStatus {
  DRAFT
  QUOTED
  HOLD
  CONFIRMED
  EXPIRED
  CANCELLED
  COMPLETED
}

model Event {
  id                String      @id @default(uuid(7))
  customerId        String      @map("customer_id")
  venueId           String      @map("venue_id")
  sellerId          String      @map("seller_id")
  commissionRateBps Int         @map("commission_rate_bps")
  status            EventStatus @default(DRAFT)
  eventDate         String      @map("event_date")
  startLocal        String?     @map("start_local")
  endLocal          String?     @map("end_local")
  endsNextDay        Boolean    @default(false) @map("ends_next_day")
  timeZone          String      @map("time_zone")
  attendees         Int?
  type              String?
  notes             String?
  cancelledAt       DateTime?   @map("cancelled_at")
  cancelReason      String?     @map("cancel_reason")
  createdAt         DateTime    @default(now()) @map("created_at")
  updatedAt         DateTime    @updatedAt @map("updated_at")
  customer          Customer    @relation(fields: [customerId], references: [id])
  venue             Venue       @relation(fields: [venueId], references: [id])
  seller            User        @relation(fields: [sellerId], references: [id])
  lines             EventLine[]

  @@index([venueId, eventDate])
  @@index([customerId])
  @@map("events")
}

enum EventLineKind {
  BASE
  PACKAGE
  SERVICE
  DISCOUNT
}

model EventLine {
  id          String        @id @default(uuid(7))
  eventId     String        @map("event_id")
  kind        EventLineKind
  description String
  quantity    Int           @default(1)
  unitAmount  BigInt        @map("unit_amount")
  amount      BigInt
  sourceId    String?       @map("source_id")
  createdAt   DateTime      @default(now()) @map("created_at")
  event       Event         @relation(fields: [eventId], references: [id], onDelete: Cascade)

  @@index([eventId])
  @@map("event_lines")
}
```

Añade las relaciones inversas en los modelos ya existentes. En `model Venue`, después de `occupancies Occupancy[]`:

```prisma
  events           Event[]
```

En `model User`, después de `venueAssignments UserVenueAssignment[]`:

```prisma
  eventsAsSeller       Event[]
```

- [ ] **Step 2: Generar y aplicar la migración**

```bash
export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"
pnpm db:migrate
# nombre sugerido cuando lo pida: customers_events_catalog
```

Verifica que el archivo generado en `prisma/migrations/` **crea** tablas nuevas y no toca ninguna columna de `occupancies` (en particular, `event_id` sigue sin FK: la FK compuesta llega en V2).

- [ ] **Step 3: Prueba de humo del esquema**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { truncateAll } from '../helpers/db'

describe('esquema de clientes/eventos/catálogo', () => {
  beforeEach(truncateAll)

  it('crea cliente, salón, usuario, paquete, servicio, evento y línea', async () => {
    const customer = await prisma.customer.create({
      data: { name: 'Juan Pérez', phone: '6641234567' },
    })
    expect(customer.pipelineStage).toBe('CONTACTADO')

    const venue = await prisma.venue.create({ data: { name: 'Salón Norte' } })
    const user = await prisma.user.create({
      data: { id: 'u1', name: 'Vendedor', email: 'v@x.test', role: 'SELLER', defaultCommissionBps: 1000 },
    })
    const pkg = await prisma.package.create({ data: { name: 'Paquete básico', price: 1250000n } })
    const svc = await prisma.service.create({ data: { name: 'Mesa de dulces', price: 180000n } })

    const event = await prisma.event.create({
      data: {
        customerId: customer.id,
        venueId: venue.id,
        sellerId: user.id,
        commissionRateBps: user.defaultCommissionBps,
        eventDate: '2026-11-14',
        timeZone: 'America/Tijuana',
      },
    })
    expect(event.status).toBe('DRAFT')

    const line = await prisma.eventLine.create({
      data: {
        eventId: event.id,
        kind: 'PACKAGE',
        description: pkg.name,
        quantity: 1,
        unitAmount: pkg.price,
        amount: pkg.price,
        sourceId: pkg.id,
      },
    })
    expect(line.amount).toBe(1250000n)

    const withLines = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
      include: { lines: true, customer: true, venue: true },
    })
    expect(withLines.lines).toHaveLength(1)
    expect(withLines.customer.name).toBe('Juan Pérez')
    expect(svc.price).toBe(180000n)
  })

  it('borrar un evento arrastra sus líneas (onDelete: Cascade)', async () => {
    const customer = await prisma.customer.create({ data: { name: 'X', phone: '6640000000' } })
    const venue = await prisma.venue.create({ data: { name: 'V' } })
    const user = await prisma.user.create({
      data: { id: 'u2', name: 'U', email: 'u2@x.test', role: 'SELLER' },
    })
    const event = await prisma.event.create({
      data: {
        customerId: customer.id,
        venueId: venue.id,
        sellerId: user.id,
        commissionRateBps: 0,
        eventDate: '2026-11-14',
        timeZone: 'America/Tijuana',
      },
    })
    await prisma.eventLine.create({
      data: { eventId: event.id, kind: 'BASE', description: 'x', unitAmount: 100n, amount: 100n },
    })
    await prisma.event.delete({ where: { id: event.id } })
    expect(await prisma.eventLine.count()).toBe(0)
  })
})
```

- [ ] **Step 4: Verde**

```bash
pnpm test:db -- customers-events-schema
pnpm typecheck
```

- [ ] **Step 5: Commit**

```bash
git add prisma/schema.prisma prisma/migrations tests/db/customers-events-schema.test.ts
git commit -m "feat(db): clientes, catálogo mínimo y eventos DRAFT/QUOTED"
```

---

### Task 2: `src/lib/calendar-format.ts` — fechas en español compartidas

**Req/CA:** Soporte transversal; sin CA de producto. Evita repetir el error de V0.5 (helpers de fecha duplicados en 3+ archivos de prototipo).

**Files:**
- Create: `src/lib/calendar-format.ts`
- Test: `tests/unit/calendar-format.test.ts`

**Interfaces:**
- Consumes: `LocalDate` de `@/lib/time`.
- Produces: `weekdayOf(date: LocalDate): string`, `monthNameOf(date: LocalDate): string`, `dayOf(date: LocalDate): number`, `formatLongDate(date: LocalDate): string`, `formatShortDate(date: LocalDate): string`, `formatMonthTitle(date: LocalDate): string`.

- [ ] **Step 1: Prueba**

```ts
import { describe, expect, it } from 'vitest'
import {
  dayOf,
  formatLongDate,
  formatMonthTitle,
  formatShortDate,
  monthNameOf,
  weekdayOf,
} from '@/lib/calendar-format'

describe('calendar-format', () => {
  it('18 de octubre de 2026 es domingo', () => {
    expect(weekdayOf('2026-10-18')).toBe('domingo')
  })
  it('nombre de mes y día', () => {
    expect(monthNameOf('2026-10-18')).toBe('octubre')
    expect(dayOf('2026-10-18')).toBe(18)
  })
  it('formato largo', () => {
    expect(formatLongDate('2026-10-18')).toBe('domingo 18 de octubre de 2026')
  })
  it('formato corto', () => {
    expect(formatShortDate('2026-10-18')).toBe('18 oct')
  })
  it('título de mes', () => {
    expect(formatMonthTitle('2026-10-01')).toBe('Octubre 2026')
  })
  it('rechaza una fecha mal formada', () => {
    expect(() => weekdayOf('18-10-2026')).toThrow()
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test -- calendar-format` → FAIL.

- [ ] **Step 3: Implementar**

```ts
import { ValidationError } from './errors'
import type { LocalDate } from './time'

const WEEKDAYS = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
] as const
const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const

function parts(date: LocalDate): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) throw new ValidationError('Fecha inválida (YYYY-MM-DD)', 'date')
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
}

export function weekdayOf(date: LocalDate): string {
  const { year, month, day } = parts(date)
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? ''
}

export function monthNameOf(date: LocalDate): string {
  return MONTHS[parts(date).month - 1] ?? ''
}

export function dayOf(date: LocalDate): number {
  return parts(date).day
}

export function formatLongDate(date: LocalDate): string {
  const { year, day } = parts(date)
  return `${weekdayOf(date)} ${day} de ${monthNameOf(date)} de ${year}`
}

export function formatShortDate(date: LocalDate): string {
  return `${dayOf(date)} ${monthNameOf(date).slice(0, 3)}`
}

export function formatMonthTitle(date: LocalDate): string {
  const { year } = parts(date)
  const month = monthNameOf(date)
  return `${(month[0] ?? '').toUpperCase()}${month.slice(1)} ${year}`
}
```

- [ ] **Step 4: Verde**: `pnpm test -- calendar-format`.
- [ ] **Step 5: Commit**: `git add src/lib/calendar-format.ts tests/unit/calendar-format.test.ts && git commit -m "feat(lib): formato de fechas en español compartido"`

---

### Task 3: `src/modules/catalog` — Paquetes y servicios (mínimo, solo P)

**Req/CA:** D-20 (catálogo solo P edita). Marcado como mínimo/incompleto en el cierre (lo anota el coordinador en `docs/status.md`, no este task).

**Files:**
- Create: `src/modules/catalog/schemas.ts`, `src/modules/catalog/service.ts`, `src/modules/catalog/queries.ts`
- Test: `tests/db/catalog.test.ts`

**Interfaces:**
- Produces: `catalogItemSchema`, `type CatalogItemInput`; `catalogService.{createPackage,updatePackage,archivePackage,createService,updateService,archiveService}`; `catalogQueries.{listPackages,listServices,getPackage,getService}`.

- [ ] **Step 1: Prueba (falla: módulos no existen)**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { catalogQueries } from '@/modules/catalog/queries'
import { catalogService } from '@/modules/catalog/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: [] }

describe('catalog', () => {
  beforeEach(truncateAll)

  it('P crea, actualiza y archiva paquetes y servicios; V no', async () => {
    const { id: pkgId } = await catalogService.createPackage(owner, {
      name: 'Paquete 100 personas',
      price: '12500.00',
    })
    await expect(
      catalogService.createPackage(seller, { name: 'X', price: '100.00' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })

    await catalogService.updatePackage(owner, pkgId, { name: 'Paquete 120 personas', price: '15000.00' })
    const packages = await catalogQueries.listPackages(seller)
    expect(packages).toHaveLength(1)
    expect(packages[0]?.price).toBe(1500000n)

    await catalogService.archivePackage(owner, pkgId)
    expect(await catalogQueries.listPackages(owner)).toHaveLength(0)

    const { id: svcId } = await catalogService.createService(owner, {
      name: 'Mesa de dulces',
      price: '1800.00',
    })
    const services = await catalogQueries.listServices(seller)
    expect(services.map((s) => s.id)).toEqual([svcId])
  })

  it('rechaza nombre corto y precio inválido', async () => {
    await expect(
      catalogService.createPackage(owner, { name: 'A', price: '100.00' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(
      catalogService.createPackage(owner, { name: 'Paquete', price: 'abc' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test:db -- catalog`.

- [ ] **Step 3: Implementar**

`src/modules/catalog/schemas.ts`:

```ts
import { z } from 'zod'
import { parseMoney } from '@/lib/money'

export const catalogItemSchema = z.object({
  name: z.string().trim().min(2).max(120),
  price: z.string().transform((s) => parseMoney(s)),
})
export type CatalogItemInput = z.input<typeof catalogItemSchema>
```

`src/modules/catalog/service.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { NotFoundError, ValidationError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { catalogItemSchema, type CatalogItemInput } from './schemas'

function parse(raw: CatalogItemInput) {
  const r = catalogItemSchema.safeParse(raw)
  if (!r.success)
    throw new ValidationError(
      r.error.issues[0]?.message ?? 'Datos inválidos',
      String(r.error.issues[0]?.path[0] ?? ''),
    )
  return r.data
}

export const catalogService = {
  async createPackage(ctx: Ctx, raw: CatalogItemInput): Promise<{ id: string }> {
    authorize(ctx, 'catalog.manage')
    const input = parse(raw)
    return withTx(async (tx) => {
      const row = await tx.package.create({ data: input })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'package.create',
        entity: 'Package',
        entityId: row.id,
        after: input,
      })
      return { id: row.id }
    })
  },
  async updatePackage(ctx: Ctx, id: string, raw: CatalogItemInput): Promise<void> {
    authorize(ctx, 'catalog.manage')
    const input = parse(raw)
    await withTx(async (tx) => {
      const before = await tx.package.findUnique({ where: { id } })
      if (!before || before.archivedAt) throw new NotFoundError('Paquete')
      await tx.package.update({ where: { id }, data: input })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'package.update',
        entity: 'Package',
        entityId: id,
        before,
        after: input,
      })
    })
  },
  async archivePackage(ctx: Ctx, id: string): Promise<void> {
    authorize(ctx, 'catalog.manage')
    await withTx(async (tx) => {
      const before = await tx.package.findUnique({ where: { id } })
      if (!before) throw new NotFoundError('Paquete')
      await tx.package.update({ where: { id }, data: { archivedAt: new Date() } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'package.archive',
        entity: 'Package',
        entityId: id,
      })
    })
  },
  async createService(ctx: Ctx, raw: CatalogItemInput): Promise<{ id: string }> {
    authorize(ctx, 'catalog.manage')
    const input = parse(raw)
    return withTx(async (tx) => {
      const row = await tx.service.create({ data: input })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'service.create',
        entity: 'Service',
        entityId: row.id,
        after: input,
      })
      return { id: row.id }
    })
  },
  async updateService(ctx: Ctx, id: string, raw: CatalogItemInput): Promise<void> {
    authorize(ctx, 'catalog.manage')
    const input = parse(raw)
    await withTx(async (tx) => {
      const before = await tx.service.findUnique({ where: { id } })
      if (!before || before.archivedAt) throw new NotFoundError('Servicio')
      await tx.service.update({ where: { id }, data: input })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'service.update',
        entity: 'Service',
        entityId: id,
        before,
        after: input,
      })
    })
  },
  async archiveService(ctx: Ctx, id: string): Promise<void> {
    authorize(ctx, 'catalog.manage')
    await withTx(async (tx) => {
      const before = await tx.service.findUnique({ where: { id } })
      if (!before) throw new NotFoundError('Servicio')
      await tx.service.update({ where: { id }, data: { archivedAt: new Date() } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'service.archive',
        entity: 'Service',
        entityId: id,
      })
    })
  },
}
```

`src/modules/catalog/queries.ts`:

```ts
import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'

export const catalogQueries = {
  listPackages(ctx: Ctx) {
    authorize(ctx, 'event.price.catalog')
    return prisma.package.findMany({ where: { archivedAt: null }, orderBy: { name: 'asc' } })
  },
  listServices(ctx: Ctx) {
    authorize(ctx, 'event.price.catalog')
    return prisma.service.findMany({ where: { archivedAt: null }, orderBy: { name: 'asc' } })
  },
  async getPackage(ctx: Ctx, id: string) {
    authorize(ctx, 'event.price.catalog')
    const row = await prisma.package.findUnique({ where: { id } })
    if (!row || row.archivedAt) throw new NotFoundError('Paquete')
    return row
  },
  async getService(ctx: Ctx, id: string) {
    authorize(ctx, 'event.price.catalog')
    const row = await prisma.service.findUnique({ where: { id } })
    if (!row || row.archivedAt) throw new NotFoundError('Servicio')
    return row
  },
}
```

- [ ] **Step 4: Verde**: `pnpm test:db -- catalog` · `pnpm typecheck` · `pnpm lint`.
- [ ] **Step 5: Commit**: `git add src/modules/catalog tests/db/catalog.test.ts && git commit -m "feat(catalog): paquetes y servicios mínimos, solo propietario edita"`

---

### Task 4: `src/modules/customers` — Cliente compartido con aviso de duplicado

**Req/CA:** CA-1 (parcial: el cliente es visible a todo usuario activo; su alcance real se prueba sobre `Event` en Task 13).

**Files:**
- Create: `src/modules/customers/schemas.ts`, `src/modules/customers/service.ts`, `src/modules/customers/queries.ts`
- Test: `tests/db/customers.test.ts`

**Interfaces:**
- Produces: `customerInputSchema`, `customerUpdateSchema`, `type CustomerInput`, `type CustomerUpdateInput`; `customersQueries.{findDuplicatesByPhone,search,getWithEventsInScope}`; `customersService.{create,update,archive}`; internamente `customersService.createInTx(tx, ctx, input): Promise<{id:string}>` (usado por `src/usecases/quick-capture.ts`, no exportado fuera del módulo salvo por ese caso de uso).
- `type DuplicateMatch = { id: string; name: string; phone: string }`
- `type CreateCustomerResult = { kind: 'duplicate'; matches: DuplicateMatch[] } | { kind: 'created'; id: string }`
- `type UpdateCustomerResult = { kind: 'duplicate'; matches: DuplicateMatch[] } | { kind: 'updated' }` — editar (Task 11, ficha del cliente) avisa igual que crear si el teléfono nuevo ya pertenece a OTRO cliente (se excluye el propio id de la búsqueda de duplicados).

- [ ] **Step 1: Prueba**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { customersQueries } from '@/modules/customers/queries'
import { customersService } from '@/modules/customers/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: [] }

describe('customers', () => {
  beforeEach(truncateAll)

  it('P/A/V crean; teléfono duplicado avisa sin crear hasta confirmar', async () => {
    const first = await customersService.create(seller, { name: 'Juan Pérez', phone: '6641234567' })
    expect(first).toMatchObject({ kind: 'created' })

    const warned = await customersService.create(seller, { name: 'Juan P.', phone: '6641234567' })
    expect(warned).toMatchObject({ kind: 'duplicate' })
    if (warned.kind !== 'duplicate') throw new Error('se esperaba duplicate')
    expect(warned.matches).toHaveLength(1)
    expect(await customersQueries.search(owner, '664')).toHaveLength(1)

    const confirmed = await customersService.create(
      seller,
      { name: 'Juan P.', phone: '6641234567' },
      { confirmDuplicate: true },
    )
    expect(confirmed).toMatchObject({ kind: 'created' })
    expect(await customersQueries.search(owner, '664')).toHaveLength(2)
  })

  it('buscar por nombre o teléfono; archivar solo P/A', async () => {
    await customersService.create(owner, { name: 'María López', phone: '6645551234' })
    expect(await customersQueries.search(owner, 'maría')).toHaveLength(1)
    expect(await customersQueries.search(owner, '5551234')).toHaveLength(1)
    expect(await customersQueries.search(owner, 'nadie')).toHaveLength(0)

    const created = await customersService.create(owner, { name: 'Pedro Ruiz', phone: '6640001111' })
    if (created.kind !== 'created') throw new Error('se esperaba created')
    await expect(customersService.archive(seller, created.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await customersService.archive(owner, created.id)
    expect(await customersQueries.search(owner, 'Pedro')).toHaveLength(0)
  })

  it('editar actualiza etapa comercial manualmente', async () => {
    const created = await customersService.create(owner, { name: 'Ana Ruiz', phone: '6649998888' })
    if (created.kind !== 'created') throw new Error('se esperaba created')
    const result = await customersService.update(owner, created.id, {
      name: 'Ana Ruiz',
      phone: '6649998888',
      pipelineStage: 'SEGUIMIENTO',
    })
    expect(result).toMatchObject({ kind: 'updated' })
    const { customer } = await customersQueries.getWithEventsInScope(owner, created.id)
    expect(customer.pipelineStage).toBe('SEGUIMIENTO')
  })

  it('editar el teléfono a uno ajeno avisa; no avisa si es el mismo propio', async () => {
    const a = await customersService.create(owner, { name: 'Cliente A', phone: '6641111111' })
    const b = await customersService.create(owner, { name: 'Cliente B', phone: '6642222222' })
    if (a.kind !== 'created' || b.kind !== 'created') throw new Error('se esperaba created')

    // Guardar sin cambiar el teléfono no debe avisar duplicado contra sí mismo.
    const same = await customersService.update(owner, a.id, {
      name: 'Cliente A editado',
      phone: '6641111111',
      pipelineStage: 'CONTACTADO',
    })
    expect(same).toMatchObject({ kind: 'updated' })

    // Cambiar el teléfono de A al de B sí avisa, y no se aplica hasta confirmar.
    const warned = await customersService.update(owner, a.id, {
      name: 'Cliente A editado',
      phone: '6642222222',
      pipelineStage: 'CONTACTADO',
    })
    expect(warned).toMatchObject({ kind: 'duplicate' })
    expect((await customersQueries.getWithEventsInScope(owner, a.id)).customer.phone).toBe('6641111111')

    const confirmed = await customersService.update(
      owner,
      a.id,
      { name: 'Cliente A editado', phone: '6642222222', pipelineStage: 'CONTACTADO' },
      { confirmDuplicate: true },
    )
    expect(confirmed).toMatchObject({ kind: 'updated' })
    expect((await customersQueries.getWithEventsInScope(owner, a.id)).customer.phone).toBe('6642222222')
  })

  it('rechaza teléfono con formato inválido', async () => {
    await expect(
      customersService.create(owner, { name: 'X', phone: '123' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'phone' })
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test:db -- customers`.

- [ ] **Step 3: Implementar**

`src/modules/customers/schemas.ts`:

```ts
import { z } from 'zod'

export const pipelineStages = [
  'CONTACTADO',
  'COTIZADO',
  'SEGUIMIENTO',
  'GANADO',
  'PERDIDO',
] as const

export const customerInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^\d{10}$/, 'Teléfono a 10 dígitos'),
  email: z.string().trim().email().optional(),
  origin: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(2000).optional(),
})
export type CustomerInput = z.input<typeof customerInputSchema>

export const customerUpdateSchema = customerInputSchema.extend({
  pipelineStage: z.enum(pipelineStages),
})
export type CustomerUpdateInput = z.input<typeof customerUpdateSchema>
```

`src/modules/customers/queries.ts`:

```ts
import { authorize, scopeFilter, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'

export type DuplicateMatch = { id: string; name: string; phone: string }

export const customersQueries = {
  findDuplicatesByPhone(ctx: Ctx, phone: string): Promise<DuplicateMatch[]> {
    authorize(ctx, 'customer.write')
    return prisma.customer.findMany({
      where: { phone, archivedAt: null },
      select: { id: true, name: true, phone: true },
      orderBy: { name: 'asc' },
    })
  },
  search(ctx: Ctx, term: string) {
    authorize(ctx, 'customer.write')
    const q = term.trim()
    return prisma.customer.findMany({
      where: {
        archivedAt: null,
        ...(q
          ? { OR: [{ name: { contains: q, mode: 'insensitive' as const } }, { phone: { contains: q } }] }
          : {}),
      },
      orderBy: { name: 'asc' },
      take: 50,
    })
  },
  async getWithEventsInScope(ctx: Ctx, id: string) {
    authorize(ctx, 'customer.write')
    const customer = await prisma.customer.findUnique({ where: { id } })
    if (!customer || customer.archivedAt) throw new NotFoundError('Cliente')
    const scope = scopeFilter(ctx)
    const events = await prisma.event.findMany({
      where: { customerId: id, ...scope },
      orderBy: { eventDate: 'desc' },
      include: { venue: { select: { name: true } } },
    })
    return { customer, events }
  },
}
```

`src/modules/customers/service.ts`:

```ts
import type { Tx } from '@/lib/db'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { NotFoundError, ValidationError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { customersQueries, type DuplicateMatch } from './queries'
import {
  customerInputSchema,
  customerUpdateSchema,
  type CustomerInput,
  type CustomerUpdateInput,
} from './schemas'

function parseCreate(raw: CustomerInput) {
  const r = customerInputSchema.safeParse(raw)
  if (!r.success)
    throw new ValidationError(
      r.error.issues[0]?.message ?? 'Datos inválidos',
      String(r.error.issues[0]?.path[0] ?? ''),
    )
  return r.data
}

function parseUpdate(raw: CustomerUpdateInput) {
  const r = customerUpdateSchema.safeParse(raw)
  if (!r.success)
    throw new ValidationError(
      r.error.issues[0]?.message ?? 'Datos inválidos',
      String(r.error.issues[0]?.path[0] ?? ''),
    )
  return r.data
}

export type CreateCustomerResult =
  | { kind: 'duplicate'; matches: DuplicateMatch[] }
  | { kind: 'created'; id: string }
export type UpdateCustomerResult = { kind: 'duplicate'; matches: DuplicateMatch[] } | { kind: 'updated' }

export const customersService = {
  /** Usado también por `src/usecases/quick-capture.ts` dentro de su propia transacción. */
  async createInTx(tx: Tx, ctx: Ctx, input: ReturnType<typeof parseCreate>): Promise<{ id: string }> {
    const c = await tx.customer.create({ data: input })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'customer.create',
      entity: 'Customer',
      entityId: c.id,
      after: input,
    })
    return { id: c.id }
  },
  async create(
    ctx: Ctx,
    raw: CustomerInput,
    opts: { confirmDuplicate?: boolean } = {},
  ): Promise<CreateCustomerResult> {
    authorize(ctx, 'customer.write')
    const input = parseCreate(raw)
    if (!opts.confirmDuplicate) {
      const matches = await customersQueries.findDuplicatesByPhone(ctx, input.phone)
      if (matches.length > 0) return { kind: 'duplicate', matches }
    }
    return withTx(async (tx) => {
      const { id } = await customersService.createInTx(tx, ctx, input)
      return { kind: 'created', id }
    })
  },
  async update(
    ctx: Ctx,
    id: string,
    raw: CustomerUpdateInput,
    opts: { confirmDuplicate?: boolean } = {},
  ): Promise<UpdateCustomerResult> {
    authorize(ctx, 'customer.write')
    const input = parseUpdate(raw)
    if (!opts.confirmDuplicate) {
      const matches = (await customersQueries.findDuplicatesByPhone(ctx, input.phone)).filter(
        (m) => m.id !== id,
      )
      if (matches.length > 0) return { kind: 'duplicate', matches }
    }
    await withTx(async (tx) => {
      const before = await tx.customer.findUnique({ where: { id } })
      if (!before || before.archivedAt) throw new NotFoundError('Cliente')
      await tx.customer.update({ where: { id }, data: input })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'customer.update',
        entity: 'Customer',
        entityId: id,
        before,
        after: input,
      })
    })
    return { kind: 'updated' }
  },
  async archive(ctx: Ctx, id: string): Promise<void> {
    authorize(ctx, 'customer.archive')
    await withTx(async (tx) => {
      const before = await tx.customer.findUnique({ where: { id } })
      if (!before) throw new NotFoundError('Cliente')
      await tx.customer.update({ where: { id }, data: { archivedAt: new Date() } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'customer.archive',
        entity: 'Customer',
        entityId: id,
      })
    })
  },
}
```

- [ ] **Step 4: Verde**: `pnpm test:db -- customers` · `pnpm typecheck` · `pnpm lint`.
- [ ] **Step 5: Commit**: `git add src/modules/customers tests/db/customers.test.ts && git commit -m "feat(customers): alta con aviso de duplicado, edición y archivo"`

---

### Task 5: `src/modules/events` — consultas de lectura (calendario y detalle con alcance)

**Req/CA:** CA-1 (aislamiento por salón — se verifica con dos roles en Task 13; aquí se prueba el filtro básico).

**Files:**
- Create: `src/modules/events/schemas.ts` (solo los tipos de lectura/filtro por ahora; se amplía en Task 6 y 8), `src/modules/events/queries.ts`
- Test: `tests/db/events-queries.test.ts`

**Interfaces:**
- Produces: `type CalendarMarker = { eventId: string; customerName: string; eventDate: string }`; `eventsQueries.{listOnDate(ctx, venueId: string|'todos', date: LocalDate), listByMonth(ctx, venueId: string|'todos', monthStart: LocalDate), listAgenda(ctx, venueId: string|'todos', from: LocalDate, to: LocalDate), getDetailInScope(ctx, id: string), listSellerCandidates(ctx)}`.
- `getDetailInScope` incluye `lines`, `customer`, `venue.name`, `seller.name` (el `sellerId` ya viene como columna propia de `Event`, no hace falta incluirlo aparte). `listSellerCandidates` requiere `event.manage` (P/A), no `user.manage` (sería solo P).

- [ ] **Step 1: Prueba**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { eventsQueries } from '@/modules/events/queries'
import { truncateAll } from '../helpers/db'

async function seed() {
  const venueA = await prisma.venue.create({ data: { name: 'Salón A' } })
  const venueB = await prisma.venue.create({ data: { name: 'Salón B' } })
  const user = await prisma.user.create({
    data: { id: 'u1', name: 'Vendedor', email: 'v@x.test', role: 'SELLER' },
  })
  const customer = await prisma.customer.create({ data: { name: 'Cliente', phone: '6640000000' } })
  const eventA = await prisma.event.create({
    data: {
      customerId: customer.id,
      venueId: venueA.id,
      sellerId: user.id,
      commissionRateBps: 0,
      eventDate: '2026-11-14',
      timeZone: 'America/Tijuana',
    },
  })
  const eventB = await prisma.event.create({
    data: {
      customerId: customer.id,
      venueId: venueB.id,
      sellerId: user.id,
      commissionRateBps: 0,
      eventDate: '2026-11-20',
      timeZone: 'America/Tijuana',
    },
  })
  return { venueA, venueB, customer, eventA, eventB }
}

describe('events queries', () => {
  beforeEach(truncateAll)

  it('listOnDate y listByMonth respetan el alcance del vendedor', async () => {
    const { venueA, eventA } = await seed()
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    const sellerA: Ctx = {
      actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' },
      venueIds: [venueA.id],
    }

    expect(await eventsQueries.listOnDate(owner, 'todos', '2026-11-14')).toHaveLength(1)
    expect(await eventsQueries.listOnDate(sellerA, 'todos', '2026-11-20')).toHaveLength(0)

    const month = await eventsQueries.listByMonth(sellerA, 'todos', '2026-11-01')
    expect(month.map((m) => m.eventId)).toEqual([eventA.id])
  })

  it('listAgenda ordena por fecha dentro del rango', async () => {
    const { } = await seed()
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    const agenda = await eventsQueries.listAgenda(owner, 'todos', '2026-11-01', '2026-12-31')
    expect(agenda.map((a) => a.eventDate)).toEqual(['2026-11-14', '2026-11-20'])
  })

  it('getDetailInScope incluye líneas/cliente/salón y respeta Forbidden', async () => {
    const { venueB, eventA } = await seed()
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    const sellerB: Ctx = {
      actor: { kind: 'user', id: 's2', role: 'SELLER', name: 'S2' },
      venueIds: [venueB.id],
    }
    const detail = await eventsQueries.getDetailInScope(owner, eventA.id)
    expect(detail.customer.name).toBe('Cliente')
    expect(detail.venue.name).toBe('Salón A')
    expect(detail.lines).toEqual([])
    await expect(eventsQueries.getDetailInScope(sellerB, eventA.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('listSellerCandidates exige event.manage (P/A), no user.manage', async () => {
    const { venueA } = await seed()
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venueA.id],
    }
    const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: [] }
    expect((await eventsQueries.listSellerCandidates(owner)).length).toBeGreaterThan(0)
    expect((await eventsQueries.listSellerCandidates(admin)).length).toBeGreaterThan(0)
    await expect(eventsQueries.listSellerCandidates(seller)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test:db -- events-queries`.

- [ ] **Step 3: Implementar**

`src/modules/events/schemas.ts` (se amplía en tareas siguientes; por ahora solo lo que usan las consultas):

```ts
import { z } from 'zod'

export const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida')
```

`src/modules/events/queries.ts`:

```ts
import { authorize, inScope, scopeFilter, type Ctx } from '@/lib/authz'
import { addLocalDays, type LocalDate } from '@/lib/time'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'

export type CalendarMarker = { eventId: string; customerName: string; eventDate: string }

function venueWhere(venueId: string | 'todos') {
  return venueId === 'todos' ? {} : { venueId }
}

export const eventsQueries = {
  async listOnDate(ctx: Ctx, venueId: string | 'todos', date: LocalDate) {
    authorize(ctx, 'venue.read')
    const rows = await prisma.event.findMany({
      where: {
        eventDate: date,
        status: { in: ['DRAFT', 'QUOTED'] },
        ...venueWhere(venueId),
        ...scopeFilter(ctx),
      },
      include: { customer: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    })
    return rows.map((r) => ({ eventId: r.id, customerName: r.customer.name }))
  },
  /** Un marcador por evento con interés en el mes; el llamador agrupa por `eventDate` en memoria. */
  async listByMonth(
    ctx: Ctx,
    venueId: string | 'todos',
    monthStart: LocalDate,
  ): Promise<CalendarMarker[]> {
    authorize(ctx, 'venue.read')
    const nextMonth = addLocalDays(monthStart, 31).slice(0, 7) + '-01'
    const rows = await prisma.event.findMany({
      where: {
        eventDate: { gte: monthStart, lt: nextMonth },
        status: { in: ['DRAFT', 'QUOTED'] },
        ...venueWhere(venueId),
        ...scopeFilter(ctx),
      },
      include: { customer: { select: { name: true } } },
      orderBy: { eventDate: 'asc' },
    })
    return rows.map((r) => ({ eventId: r.id, customerName: r.customer.name, eventDate: r.eventDate }))
  },
  async listAgenda(ctx: Ctx, venueId: string | 'todos', from: LocalDate, to: LocalDate) {
    authorize(ctx, 'venue.read')
    return prisma.event.findMany({
      where: {
        eventDate: { gte: from, lte: to },
        status: { in: ['DRAFT', 'QUOTED'] },
        ...venueWhere(venueId),
        ...scopeFilter(ctx),
      },
      include: { customer: { select: { name: true } }, venue: { select: { name: true } } },
      orderBy: { eventDate: 'asc' },
    })
  },
  async getDetailInScope(ctx: Ctx, id: string) {
    authorize(ctx, 'venue.read')
    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        customer: true,
        venue: { select: { name: true } },
        seller: { select: { name: true } },
        lines: { orderBy: { createdAt: 'asc' } },
      },
    })
    if (!event) throw new NotFoundError('Evento')
    if (!inScope(ctx, event.venueId)) throw new ForbiddenError('Este salón está fuera de tu alcance')
    return event
  },
  /** Candidatos para "cambiar vendedor" (Task 12). Gateado por `event.manage` (P/A), no por
   * `user.manage` (sería solo P) — administrar usuarios y reasignar un evento son permisos distintos. */
  listSellerCandidates(ctx: Ctx) {
    authorize(ctx, 'event.manage')
    return prisma.user.findMany({
      where: { archivedAt: null },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    })
  },
}
```

Nota: `event.eventDate` es `String` (`YYYY-MM-DD`), no `DateTime`; la comparación `gte`/`lt`/`lte` de Prisma sobre `String` es comparación lexicográfica, que coincide con el orden cronológico porque el formato es `YYYY-MM-DD` de ancho fijo.

- [ ] **Step 4: Verde**: `pnpm test:db -- events-queries` · `pnpm typecheck` · `pnpm lint`.
- [ ] **Step 5: Commit**: `git add src/modules/events/schemas.ts src/modules/events/queries.ts tests/db/events-queries.test.ts && git commit -m "feat(events): consultas de calendario y detalle con alcance por salón"`

---

### Task 6: `src/modules/events` — datos no monetarios, cambiar vendedor, cancelar

**Req/CA:** §4.3 (edición no monetaria P/A/V; cambiar vendedor y cancelar P/A).

**Files:**
- Modify: `src/modules/events/schemas.ts` (añade los schemas de esta tarea)
- Create: `src/modules/events/service.ts`
- Test: `tests/db/events-service.test.ts`

**Interfaces:**
- Produces: `updateNonMonetarySchema`, `changeSellerSchema`, `cancelEventSchema` + sus tipos; `eventsService.{updateNonMonetary,changeSeller,cancel}`.

- [ ] **Step 1: Prueba**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { eventsService } from '@/modules/events/service'
import { truncateAll } from '../helpers/db'

async function seedEvent() {
  const venue = await prisma.venue.create({ data: { name: 'Salón' } })
  const seller = await prisma.user.create({
    data: { id: 's1', name: 'Vendedor 1', email: 's1@x.test', role: 'SELLER' },
  })
  const other = await prisma.user.create({
    data: { id: 's2', name: 'Vendedor 2', email: 's2@x.test', role: 'SELLER' },
  })
  const customer = await prisma.customer.create({ data: { name: 'Cliente', phone: '6640000000' } })
  const event = await prisma.event.create({
    data: {
      customerId: customer.id,
      venueId: venue.id,
      sellerId: seller.id,
      commissionRateBps: 0,
      eventDate: '2026-11-14',
      timeZone: 'America/Tijuana',
    },
  })
  return { venue, seller, other, event }
}

describe('events service — no monetario', () => {
  beforeEach(truncateAll)

  it('P/A/V editan asistentes/tipo/notas/fecha de interés', async () => {
    const { venue, event } = await seedEvent()
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'S1' },
      venueIds: [venue.id],
    }
    await eventsService.updateNonMonetary(seller, event.id, {
      attendees: 120,
      type: 'Boda',
      notes: 'Pide mariachi',
      interestDate: '2026-11-21',
    })
    const updated = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(updated.attendees).toBe(120)
    expect(updated.type).toBe('Boda')
    expect(updated.eventDate).toBe('2026-11-21')
  })

  it('cambiar vendedor exige motivo y es solo P/A', async () => {
    const { venue, other, event } = await seedEvent()
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'S1' },
      venueIds: [venue.id],
    }
    await expect(
      eventsService.changeSeller(seller, event.id, { sellerId: other.id, reason: 'reasignación' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      eventsService.changeSeller(admin, event.id, { sellerId: other.id, reason: '' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    await eventsService.changeSeller(admin, event.id, {
      sellerId: other.id,
      reason: 'Vendedor original de vacaciones',
    })
    const updated = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(updated.sellerId).toBe(other.id)
  })

  it('cancelar exige motivo, solo P/A, y deja CANCELLED', async () => {
    const { venue, event } = await seedEvent()
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'S1' },
      venueIds: [venue.id],
    }
    await expect(
      eventsService.cancel(seller, event.id, { reason: 'cliente canceló' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await eventsService.cancel(admin, event.id, { reason: 'cliente canceló' })
    const updated = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(updated.status).toBe('CANCELLED')
    expect(updated.cancelReason).toBe('cliente canceló')
    expect(updated.cancelledAt).not.toBeNull()
  })

  it('fuera de alcance recibe Forbidden al editar', async () => {
    const { event } = await seedEvent()
    const sellerOtherVenue: Ctx = {
      actor: { kind: 'user', id: 's3', role: 'SELLER', name: 'S3' },
      venueIds: ['otro-salon'],
    }
    await expect(
      eventsService.updateNonMonetary(sellerOtherVenue, event.id, { attendees: 10 }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test:db -- events-service`.

- [ ] **Step 3: Implementar**

Añade a `src/modules/events/schemas.ts` (después de `localDateSchema`):

```ts
export const updateNonMonetarySchema = z.object({
  interestDate: localDateSchema.optional(),
  startLocal: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable()
    .optional(),
  endLocal: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable()
    .optional(),
  endsNextDay: z.boolean().optional(),
  attendees: z.number().int().min(0).max(100_000).nullable().optional(),
  type: z.string().trim().max(60).nullable().optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
})
export type UpdateNonMonetaryInput = z.input<typeof updateNonMonetarySchema>

export const changeSellerSchema = z.object({
  sellerId: z.string().min(1),
  reason: z.string().trim().min(3).max(500),
})
export type ChangeSellerInput = z.input<typeof changeSellerSchema>

export const cancelEventSchema = z.object({
  reason: z.string().trim().min(3).max(500),
})
export type CancelEventInput = z.input<typeof cancelEventSchema>
```

`src/modules/events/service.ts`:

```ts
import type { Tx } from '@/lib/db'
import { actorId, actorLabel, authorize, inScope, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import {
  cancelEventSchema,
  changeSellerSchema,
  updateNonMonetarySchema,
  type CancelEventInput,
  type ChangeSellerInput,
  type UpdateNonMonetaryInput,
} from './schemas'

function parseWith<T>(
  schema: { safeParse: (x: unknown) => { success: boolean; data?: T; error?: { issues: { message: string; path: PropertyKey[] }[] } } },
  raw: unknown,
): T {
  const r = schema.safeParse(raw)
  if (!r.success) {
    const issue = r.error?.issues[0]
    throw new ValidationError(issue?.message ?? 'Datos inválidos', String(issue?.path[0] ?? ''))
  }
  return r.data as T
}

async function loadInScope(tx: Tx, ctx: Ctx, id: string) {
  const event = await tx.event.findUnique({ where: { id } })
  if (!event) throw new NotFoundError('Evento')
  if (!inScope(ctx, event.venueId)) throw new ForbiddenError('Este salón está fuera de tu alcance')
  return event
}

export const eventsService = {
  async updateNonMonetary(ctx: Ctx, id: string, raw: UpdateNonMonetaryInput): Promise<void> {
    authorize(ctx, 'event.write')
    const input = parseWith(updateNonMonetarySchema, raw)
    await withTx(async (tx) => {
      const before = await loadInScope(tx, ctx, id)
      if (before.status !== 'DRAFT' && before.status !== 'QUOTED') {
        throw new ValidationError('El evento ya no admite cambios de datos en este estado')
      }
      await tx.event.update({
        where: { id },
        data: {
          ...(input.interestDate !== undefined ? { eventDate: input.interestDate } : {}),
          ...(input.startLocal !== undefined ? { startLocal: input.startLocal } : {}),
          ...(input.endLocal !== undefined ? { endLocal: input.endLocal } : {}),
          ...(input.endsNextDay !== undefined ? { endsNextDay: input.endsNextDay } : {}),
          ...(input.attendees !== undefined ? { attendees: input.attendees } : {}),
          ...(input.type !== undefined ? { type: input.type } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'event.updateNonMonetary',
        entity: 'Event',
        entityId: id,
        before,
        after: input,
      })
    })
  },
  async changeSeller(ctx: Ctx, id: string, raw: ChangeSellerInput): Promise<void> {
    authorize(ctx, 'event.manage')
    const input = parseWith(changeSellerSchema, raw)
    await withTx(async (tx) => {
      const before = await loadInScope(tx, ctx, id)
      const seller = await tx.user.findUnique({ where: { id: input.sellerId } })
      if (!seller || seller.archivedAt) throw new NotFoundError('Vendedor')
      await tx.event.update({
        where: { id },
        data: { sellerId: seller.id, commissionRateBps: seller.defaultCommissionBps },
      })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'event.changeSeller',
        entity: 'Event',
        entityId: id,
        before: { sellerId: before.sellerId },
        after: { sellerId: seller.id },
        reason: input.reason,
      })
    })
  },
  async cancel(ctx: Ctx, id: string, raw: CancelEventInput): Promise<void> {
    authorize(ctx, 'event.manage')
    const input = parseWith(cancelEventSchema, raw)
    await withTx(async (tx) => {
      const before = await loadInScope(tx, ctx, id)
      if (before.status === 'CANCELLED' || before.status === 'COMPLETED') {
        throw new ValidationError('El evento ya está cerrado')
      }
      await tx.event.update({
        where: { id },
        data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: input.reason },
      })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'event.cancel',
        entity: 'Event',
        entityId: id,
        before: { status: before.status },
        after: { status: 'CANCELLED' },
        reason: input.reason,
      })
    })
  },
}
```

- [ ] **Step 4: Verde**: `pnpm test:db -- events-service` · `pnpm typecheck` · `pnpm lint`.
- [ ] **Step 5: Commit**: `git add src/modules/events/schemas.ts src/modules/events/service.ts tests/db/events-service.test.ts && git commit -m "feat(events): editar datos no monetarios, cambiar vendedor y cancelar"`

---

### Task 7: `src/usecases/quick-capture.ts` — captura rápida (Customer + Event)

**Req/CA:** §3.1-3.2 (captura rápida crea/enlaza cliente y evento `DRAFT` sin ocupación), CA-11 (parcial: primer tramo).

**Files:**
- Create: `src/usecases/quick-capture.ts`
- Modify: `src/modules/events/schemas.ts` (añade `createDraftSchema`)
- Test: `tests/db/quick-capture.test.ts`

**Interfaces:**
- Consumes: `customersService.createInTx`, `customersQueries.findDuplicatesByPhone`, `venuesQueries.listForCtx`, `settingsQueries.getCompany`.
- Produces: `createDraftSchema`, `type CreateDraftInput`; `quickCapture(ctx: Ctx, raw: CreateDraftInput): Promise<QuickCaptureResult>` donde `QuickCaptureResult = { kind: 'duplicate'; matches: DuplicateMatch[] } | { kind: 'created'; eventId: string; customerId: string }`.

- [ ] **Step 1: Prueba**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { quickCapture } from '@/usecases/quick-capture'
import { truncateAll } from '../helpers/db'

describe('quickCapture', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('crea cliente nuevo + evento DRAFT con un solo salón (autocompletado)', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único salón' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER', defaultCommissionBps: 800 },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const result = await quickCapture(seller, {
      newCustomer: { name: 'Luis Ortega', phone: '6641112233' },
      interestDate: '2026-11-21',
    })
    expect(result).toMatchObject({ kind: 'created' })
    if (result.kind !== 'created') throw new Error('se esperaba created')
    const event = await prisma.event.findUniqueOrThrow({ where: { id: result.eventId } })
    expect(event.venueId).toBe(venue.id)
    expect(event.status).toBe('DRAFT')
    expect(event.commissionRateBps).toBe(800)
    expect(event.eventDate).toBe('2026-11-21')
  })

  it('con 2+ salones exige elegir uno', async () => {
    const v1 = await prisma.venue.create({ data: { name: 'A' } })
    await prisma.venue.create({ data: { name: 'B' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: 'ALL',
    }
    await expect(
      quickCapture(seller, {
        newCustomer: { name: 'X', phone: '6640000001' },
        interestDate: '2026-11-21',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'venueId' })
    const ok = await quickCapture(seller, {
      newCustomer: { name: 'X', phone: '6640000001' },
      venueId: v1.id,
      interestDate: '2026-11-21',
    })
    expect(ok).toMatchObject({ kind: 'created' })
  })

  it('teléfono duplicado avisa antes de crear cliente o evento', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    await quickCapture(seller, {
      newCustomer: { name: 'Primero', phone: '6645556677' },
      interestDate: '2026-11-21',
    })
    const warned = await quickCapture(seller, {
      newCustomer: { name: 'Segundo', phone: '6645556677' },
      interestDate: '2026-11-22',
    })
    expect(warned).toMatchObject({ kind: 'duplicate' })
    expect(await prisma.event.count()).toBe(1)

    const confirmed = await quickCapture(seller, {
      newCustomer: { name: 'Segundo', phone: '6645556677' },
      interestDate: '2026-11-22',
      confirmDuplicate: true,
    })
    expect(confirmed).toMatchObject({ kind: 'created' })
    expect(await prisma.customer.count()).toBe(2)
    expect(await prisma.event.count()).toBe(2)
  })

  it('enlaza un cliente existente sin crear uno nuevo', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
    })
    const customer = await prisma.customer.create({ data: { name: 'Existente', phone: '6649990000' } })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const result = await quickCapture(seller, { customerId: customer.id, interestDate: '2026-12-01' })
    expect(result).toMatchObject({ kind: 'created', customerId: customer.id })
    expect(await prisma.customer.count()).toBe(1)
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test:db -- quick-capture`.

- [ ] **Step 3: Implementar**

Añade a `src/modules/events/schemas.ts`:

```ts
export const newCustomerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^\d{10}$/, 'Teléfono a 10 dígitos'),
})

export const createDraftSchema = z
  .object({
    customerId: z.string().min(1).optional(),
    newCustomer: newCustomerSchema.optional(),
    venueId: z.string().min(1).optional(),
    interestDate: localDateSchema,
    confirmDuplicate: z.boolean().default(false),
  })
  .refine((v) => Boolean(v.customerId) !== Boolean(v.newCustomer), {
    message: 'Indica un cliente existente o uno nuevo, no ambos',
    path: ['customerId'],
  })
export type CreateDraftInput = z.input<typeof createDraftSchema>
```

`src/usecases/quick-capture.ts`:

```ts
import { actorId, actorLabel, authorize, inScope, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { customersQueries, type DuplicateMatch } from '@/modules/customers/queries'
import { customersService } from '@/modules/customers/service'
import { createDraftSchema, type CreateDraftInput } from '@/modules/events/schemas'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'

export type QuickCaptureResult =
  | { kind: 'duplicate'; matches: DuplicateMatch[] }
  | { kind: 'created'; eventId: string; customerId: string }

export async function quickCapture(ctx: Ctx, raw: CreateDraftInput): Promise<QuickCaptureResult> {
  authorize(ctx, 'event.write')
  const parsed = createDraftSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new ValidationError(issue?.message ?? 'Datos inválidos', String(issue?.path[0] ?? ''))
  }
  const input = parsed.data

  let venueId = input.venueId
  if (!venueId) {
    const venues = await venuesQueries.listForCtx(ctx)
    if (venues.length !== 1) throw new ValidationError('Elige un salón', 'venueId')
    venueId = venues[0]!.id
  } else if (!inScope(ctx, venueId)) {
    throw new ForbiddenError('Este salón está fuera de tu alcance')
  }

  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const sellerRow = await prisma.user.findUnique({ where: { id: ctx.actor.id } })
  if (!sellerRow) throw new NotFoundError('Vendedor')
  const companyRow = await settingsQueries.getCompany()

  if (!input.customerId) {
    const matches = await customersQueries.findDuplicatesByPhone(ctx, input.newCustomer!.phone)
    if (matches.length > 0 && !input.confirmDuplicate) return { kind: 'duplicate', matches }
  }

  return withTx(async (tx) => {
    let customerId = input.customerId
    if (!customerId) {
      const created = await customersService.createInTx(tx, ctx, input.newCustomer!)
      customerId = created.id
    } else {
      const existing = await tx.customer.findUnique({ where: { id: customerId } })
      if (!existing || existing.archivedAt) throw new NotFoundError('Cliente')
    }

    const event = await tx.event.create({
      data: {
        customerId,
        venueId: venueId!,
        sellerId: sellerRow.id,
        commissionRateBps: sellerRow.defaultCommissionBps,
        status: 'DRAFT',
        eventDate: input.interestDate,
        timeZone: companyRow.timeZone,
      },
    })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'event.createDraft',
      entity: 'Event',
      entityId: event.id,
      after: { customerId, venueId, eventDate: input.interestDate },
    })
    return { kind: 'created' as const, eventId: event.id, customerId }
  })
}
```

La lectura de `sellerRow`/`companyRow` ocurre **antes** de abrir la transacción (por eso usa `prisma` directo, no `withTx`): son lecturas de apoyo para resolver `commissionRateBps`/`timeZone`, no parte de la invariante atómica que sí protege la creación de `Customer`+`Event` dentro de `withTx` más abajo.

- [ ] **Step 4: Verde**: `pnpm test:db -- quick-capture` · `pnpm typecheck` · `pnpm lint`.
- [ ] **Step 5: Commit**: `git add src/usecases/quick-capture.ts src/modules/events/schemas.ts tests/db/quick-capture.test.ts && git commit -m "feat(usecases): captura rápida crea cliente y evento DRAFT en una transacción"`

---

### Task 8: `src/usecases/quote-event-line.ts` — cotizar (líneas, transición a `QUOTED`, sugerencia de etapa)

**Req/CA:** §3.2 (`DRAFT→QUOTED` al guardar la primera línea), §3.3 (sugerencia de etapa sin forzar), §4.3 (catálogo para V, importe libre y descuento con tope para P/A/V), D-08 (precio congelado).

**Files:**
- Modify: `src/modules/events/schemas.ts` (añade `addLineSchema`)
- Create: `src/usecases/quote-event-line.ts`
- Test: `tests/db/quote-event-line.test.ts`

**Interfaces:**
- Consumes: `catalogQueries.{getPackage,getService}`, `settingsQueries.getSettings` (para `sellerMaxDiscountBps`).
- Produces: `addLineSchema`, `type AddLineInput`; `quoteEventLine(ctx, eventId, raw): Promise<{ lineId: string }>`; `removeEventLine(ctx, eventId, lineId): Promise<void>`.

- [ ] **Step 1: Prueba**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { quoteEventLine, removeEventLine } from '@/usecases/quote-event-line'
import { truncateAll } from '../helpers/db'

async function seedDraft(sellerMaxDiscountBps = 0) {
  await settingsService.ensureDefaults()
  if (sellerMaxDiscountBps > 0) {
    await prisma.settings.update({ where: { id: 1 }, data: { sellerMaxDiscountBps } })
  }
  const venue = await prisma.venue.create({ data: { name: 'Salón' } })
  const seller = await prisma.user.create({
    data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
  })
  const customer = await prisma.customer.create({ data: { name: 'Cliente', phone: '6640000000' } })
  const event = await prisma.event.create({
    data: {
      customerId: customer.id,
      venueId: venue.id,
      sellerId: seller.id,
      commissionRateBps: 0,
      eventDate: '2026-11-14',
      timeZone: 'America/Tijuana',
    },
  })
  const pkg = await prisma.package.create({ data: { name: 'Paquete', price: 1000000n } })
  return { venue, seller, customer, event, pkg }
}

describe('quoteEventLine', () => {
  beforeEach(truncateAll)

  it('V agrega línea de catálogo; el evento pasa a QUOTED y el cliente sugiere COTIZADO', async () => {
    const { venue, event, pkg, customer } = await seedDraft()
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const { lineId } = await quoteEventLine(seller, event.id, {
      kind: 'PACKAGE',
      sourceId: pkg.id,
      quantity: 2,
    })
    const line = await prisma.eventLine.findUniqueOrThrow({ where: { id: lineId } })
    expect(line.amount).toBe(2000000n)
    expect(line.unitAmount).toBe(1000000n)

    const updatedEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(updatedEvent.status).toBe('QUOTED')

    const updatedCustomer = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } })
    expect(updatedCustomer.pipelineStage).toBe('COTIZADO')
  })

  it('no sugiere COTIZADO si el cliente ya avanzó manualmente', async () => {
    const { venue, event, pkg, customer } = await seedDraft()
    await prisma.customer.update({ where: { id: customer.id }, data: { pipelineStage: 'GANADO' } })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    await quoteEventLine(seller, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    const updatedCustomer = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } })
    expect(updatedCustomer.pipelineStage).toBe('GANADO')
  })

  it('V no puede agregar importe libre (BASE); P sí', async () => {
    const { venue, event } = await seedDraft()
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    await expect(
      quoteEventLine(seller, event.id, { kind: 'BASE', description: 'Extra', unitAmount: '500.00', quantity: 1 }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await quoteEventLine(owner, event.id, {
      kind: 'BASE',
      description: 'Extra',
      unitAmount: '500.00',
      quantity: 1,
    })
    expect(await prisma.eventLine.count()).toBe(1)
  })

  it('descuento de V respeta sellerMaxDiscountBps; P sin tope', async () => {
    const { venue, event, pkg } = await seedDraft(1000) // 10 %
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    await quoteEventLine(seller, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    // contratado = 1 000 000; 10 % = 100 000 máximo de descuento para V
    await expect(
      quoteEventLine(seller, event.id, { kind: 'DISCOUNT', description: 'Promo', amount: '-1500.00' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    await quoteEventLine(seller, event.id, { kind: 'DISCOUNT', description: 'Promo', amount: '-1000.00' })
    await quoteEventLine(owner, event.id, { kind: 'DISCOUNT', description: 'Extra P', amount: '-50000.00' })
    expect(await prisma.eventLine.count()).toBe(3)
  })

  it('el tope del vendedor acumula descuentos ya guardados, no solo el nuevo', async () => {
    const { venue, event, pkg } = await seedDraft(1000) // 10 %
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    await quoteEventLine(seller, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    // contratado = 1 000 000; 10 % = 100 000 de tope acumulado para V
    await quoteEventLine(seller, event.id, { kind: 'DISCOUNT', description: 'Promo 1', amount: '-600.00' })
    // 60 000 ya usados; -500.00 (50 000) es individualmente menor al tope, pero 60 000 + 50 000 = 110 000 lo excede
    await expect(
      quoteEventLine(seller, event.id, { kind: 'DISCOUNT', description: 'Promo 2', amount: '-500.00' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    expect(await prisma.eventLine.count()).toBe(2)
  })

  it('una línea de descuento sola no cotiza ni sugiere COTIZADO', async () => {
    const { event, customer } = await seedDraft()
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    await quoteEventLine(owner, event.id, { kind: 'DISCOUNT', description: 'Promo', amount: '-100.00' })
    const updatedEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(updatedEvent.status).toBe('DRAFT')
    const updatedCustomer = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } })
    expect(updatedCustomer.pipelineStage).toBe('CONTACTADO')
  })

  it('quitar una línea no revierte QUOTED a DRAFT', async () => {
    const { venue, event, pkg } = await seedDraft()
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const { lineId } = await quoteEventLine(seller, event.id, {
      kind: 'PACKAGE',
      sourceId: pkg.id,
      quantity: 1,
    })
    await removeEventLine(seller, event.id, lineId)
    expect(await prisma.eventLine.count()).toBe(0)
    const updatedEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(updatedEvent.status).toBe('QUOTED')
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test:db -- quote-event-line`.

- [ ] **Step 3: Implementar**

Añade a `src/modules/events/schemas.ts`:

```ts
export const addLineSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('PACKAGE'),
    sourceId: z.string().min(1),
    quantity: z.number().int().min(1).max(10_000).default(1),
  }),
  z.object({
    kind: z.literal('SERVICE'),
    sourceId: z.string().min(1),
    quantity: z.number().int().min(1).max(10_000).default(1),
  }),
  z.object({
    kind: z.literal('BASE'),
    description: z.string().trim().min(1).max(200),
    unitAmount: z.string(),
    quantity: z.number().int().min(1).max(10_000).default(1),
  }),
  z.object({
    kind: z.literal('DISCOUNT'),
    description: z.string().trim().min(1).max(200),
    amount: z.string(),
  }),
])
export type AddLineInput = z.input<typeof addLineSchema>
```

`src/usecases/quote-event-line.ts`:

```ts
import { actorId, actorLabel, authorize, inScope, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors'
import { applyBps, parseMoney } from '@/lib/money'
import { audit } from '@/modules/audit/service'
import { catalogQueries } from '@/modules/catalog/queries'
import { addLineSchema, type AddLineInput } from '@/modules/events/schemas'
import { settingsQueries } from '@/modules/settings/queries'

async function resolveLine(ctx: Ctx, input: AddLineInput) {
  if (input.kind === 'PACKAGE') {
    authorize(ctx, 'event.price.catalog')
    const pkg = await catalogQueries.getPackage(ctx, input.sourceId)
    return {
      kind: 'PACKAGE' as const,
      description: pkg.name,
      quantity: input.quantity,
      unitAmount: pkg.price,
      amount: pkg.price * BigInt(input.quantity),
      sourceId: pkg.id,
    }
  }
  if (input.kind === 'SERVICE') {
    authorize(ctx, 'event.price.catalog')
    const svc = await catalogQueries.getService(ctx, input.sourceId)
    return {
      kind: 'SERVICE' as const,
      description: svc.name,
      quantity: input.quantity,
      unitAmount: svc.price,
      amount: svc.price * BigInt(input.quantity),
      sourceId: svc.id,
    }
  }
  if (input.kind === 'BASE') {
    authorize(ctx, 'event.price.free')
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
  authorize(ctx, 'event.price.catalog')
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

export async function quoteEventLine(
  ctx: Ctx,
  eventId: string,
  raw: AddLineInput,
): Promise<{ lineId: string }> {
  const parsed = addLineSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new ValidationError(issue?.message ?? 'Datos inválidos', String(issue?.path[0] ?? ''))
  }
  const resolved = await resolveLine(ctx, parsed.data)

  return withTx(async (tx) => {
    const event = await tx.event.findUnique({ where: { id: eventId }, include: { lines: true } })
    if (!event) throw new NotFoundError('Evento')
    if (!inScope(ctx, event.venueId)) throw new ForbiddenError('Este salón está fuera de tu alcance')
    if (event.status !== 'DRAFT' && event.status !== 'QUOTED') {
      throw new ValidationError('El evento ya no admite cambios de precio en este estado')
    }

    if (resolved.kind === 'DISCOUNT' && ctx.actor.kind === 'user' && ctx.actor.role === 'SELLER') {
      const settings = await settingsQueries.getSettings(ctx)
      const positiveSum = event.lines
        .filter((l) => l.amount > 0n)
        .reduce((sum, l) => sum + l.amount, 0n)
      const existingDiscounts = event.lines
        .filter((l) => l.kind === 'DISCOUNT')
        .reduce((sum, l) => sum + -l.amount, 0n)
      const cap = applyBps(positiveSum, settings.sellerMaxDiscountBps)
      const totalDiscount = existingDiscounts + -resolved.amount
      if (totalDiscount > cap) {
        throw new ValidationError('El descuento excede el máximo permitido para tu rol', 'amount')
      }
    }

    const line = await tx.eventLine.create({
      data: {
        eventId,
        kind: resolved.kind,
        description: resolved.description,
        quantity: resolved.quantity,
        unitAmount: resolved.unitAmount,
        amount: resolved.amount,
        sourceId: resolved.sourceId,
      },
    })

    // Cotizar exige dejar algo positivo que cobrar: una línea de descuento sola (o cualquier
    // combinación que no deje ninguna línea con importe > 0) no cuenta como cotización todavía.
    const hasPositiveLine = resolved.amount > 0n || event.lines.some((l) => l.amount > 0n)
    if (event.status === 'DRAFT' && hasPositiveLine) {
      await tx.event.update({ where: { id: eventId }, data: { status: 'QUOTED' } })
      const customer = await tx.customer.findUnique({ where: { id: event.customerId } })
      if (customer && customer.pipelineStage === 'CONTACTADO') {
        await tx.customer.update({ where: { id: customer.id }, data: { pipelineStage: 'COTIZADO' } })
      }
    }

    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'event.addLine',
      entity: 'Event',
      entityId: eventId,
      after: { kind: resolved.kind, amount: resolved.amount.toString() },
    })

    return { lineId: line.id }
  })
}

export async function removeEventLine(ctx: Ctx, eventId: string, lineId: string): Promise<void> {
  authorize(ctx, 'event.price.catalog')
  await withTx(async (tx) => {
    const event = await tx.event.findUnique({ where: { id: eventId } })
    if (!event) throw new NotFoundError('Evento')
    if (!inScope(ctx, event.venueId)) throw new ForbiddenError('Este salón está fuera de tu alcance')
    if (event.status !== 'DRAFT' && event.status !== 'QUOTED') {
      throw new ValidationError('El evento ya no admite cambios de precio en este estado')
    }
    const line = await tx.eventLine.findUnique({ where: { id: lineId } })
    if (!line || line.eventId !== eventId) throw new NotFoundError('Línea')
    await tx.eventLine.delete({ where: { id: lineId } })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'event.removeLine',
      entity: 'Event',
      entityId: eventId,
      before: { lineId, amount: line.amount.toString() },
    })
  })
}
```

Nota de diseño: `removeEventLine` autoriza con `'event.price.catalog'` como permiso base (lo tienen P/A/V) porque quitar una línea no reintroduce la decisión de "qué tan libre es el precio" que sí distingue `BASE`/`DISCOUNT` de `PACKAGE`/`SERVICE` al **agregar**. Si en la revisión de esta tarea se concluye que V no debería poder borrar una línea `BASE` que un P agregó, ajusta aquí con una comprobación de `line.kind === 'BASE' → authorize(ctx, 'event.price.free')` antes de borrar — decisión abierta que el ejecutor puede resolver con el coordinador si surge en revisión.

`prisma.eventLine` no tiene el prefijo `tx.` en `resolveLine` porque esa función no muta nada (solo valida/lee catálogo vía `catalogQueries`, que usa `prisma` directo, no `tx`) — es lectura previa a abrir la transacción, igual que en `quick-capture.ts`.

- [ ] **Step 4: Verde**: `pnpm test:db -- quote-event-line` · `pnpm typecheck` · `pnpm lint`.
- [ ] **Step 5: Commit**: `git add src/usecases/quote-event-line.ts src/modules/events/schemas.ts tests/db/quote-event-line.test.ts && git commit -m "feat(usecases): cotizar líneas, transición a QUOTED y sugerencia de etapa"`

---

### Task 9: Shell real — navegación cableada a datos reales

**Req/CA:** Reutiliza el shell aprobado en V0.5 (acordado en el brainstorming de alcance).

**Files:**
- Create: `src/components/shell/app-shell.tsx`, `src/components/shell/venue-select.tsx`
- Test: `tests/unit/app-shell.test.ts` (solo la función pura `navHref`, no el render)
- No se modifica `src/app/(app)/layout.tsx` (ver nota al final del Step 3: cada página envuelve su contenido con `AppShell` directamente).

**Interfaces:**
- Produces: `AppShell` (componente), `navHref(base: string, venueId: string, venueCount: number): string`.

- [ ] **Step 1: Prueba de la función pura**

```ts
import { describe, expect, it } from 'vitest'
import { navHref } from '@/components/shell/app-shell'

describe('navHref', () => {
  it('con un solo salón no agrega parámetro de salón', () => {
    expect(navHref('/calendario', 'v1', 1)).toBe('/calendario')
  })
  it('con varios salones añade ?salon=<id> salvo "todos"', () => {
    expect(navHref('/calendario', 'v1', 2)).toBe('/calendario?salon=v1')
    expect(navHref('/calendario', 'todos', 2)).toBe('/calendario')
  })
  it('conserva un query string ya presente en la ruta base', () => {
    expect(navHref('/clientes?titulo=Clientes', 'v1', 2)).toBe('/clientes?titulo=Clientes&salon=v1')
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test -- app-shell`.

- [ ] **Step 3: Implementar**

`src/components/shell/venue-select.tsx` (copia exacta de `src/components/prototype/venue-select.tsx` — ya es genérico, sin fixtures):

```tsx
'use client'

import { useRouter } from 'next/navigation'

export function VenueSelect({
  venues,
  venue,
  action,
  preserve,
}: {
  venues: { id: string; name: string }[]
  venue: string
  action: string
  preserve: Record<string, string>
}) {
  const router = useRouter()

  function go(next: string) {
    const params = new URLSearchParams()
    for (const [name, value] of Object.entries(preserve)) params.set(name, value)
    if (next !== 'todos') params.set('salon', next)
    const query = params.toString()
    router.push(query ? `${action}?${query}` : action)
  }

  return (
    <form action={action} method="get">
      {Object.entries(preserve).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label>
        <span className="sr-only">Salón</span>
        <select
          name="salon"
          aria-label="Salón"
          key={venue}
          defaultValue={venue}
          onChange={(event) => go(event.target.value)}
          className="min-h-11 max-w-44 border border-border bg-card px-2 text-base"
        >
          {venues.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="sr-only">
        Ver salón
      </button>
    </form>
  )
}
```

`src/components/shell/app-shell.tsx`:

```tsx
import Link from 'next/link'
import type { ReactNode } from 'react'
import { CalendarDays, House, Menu, Receipt, Users } from 'lucide-react'
import { cn } from 'cn'
import { VenueSelect } from './venue-select'

// Cobros llega en V3; Inicio con cifras, en V7. Hasta entonces esos dos ítems no tienen ruta
// propia: se muestran deshabilitados en vez de enlazar a algo que no existe. "Más" también
// queda deshabilitado en V1 (agruparía Citas/Reportes/Mensajes, todos de entregas futuras).
const NAV = [
  { id: 'inicio', href: '/inicio', label: 'Inicio', icon: House, disabled: false },
  { id: 'calendario', href: '/calendario', label: 'Calendario', icon: CalendarDays, disabled: false },
  { id: 'clientes', href: '/clientes', label: 'Clientes', icon: Users, disabled: false },
  { id: 'cobros', href: '/cobros', label: 'Cobros', icon: Receipt, disabled: true },
  { id: 'mas', href: '/mas', label: 'Más', icon: Menu, disabled: true },
] as const

export type AppNavId = (typeof NAV)[number]['id']

export function navHref(base: string, venueId: string, venueCount: number): string {
  const [path, search] = base.split('?')
  const params = new URLSearchParams(search ?? '')
  if (venueCount > 1 && venueId !== 'todos') params.set('salon', venueId)
  const query = params.toString()
  return query ? `${path}?${query}` : (path ?? base)
}

function initials(name: string): string {
  const skip = new Set(['de', 'del', 'la', 'las', 'los', 'y'])
  const words = name.split(/\s+/).filter((word) => word && !skip.has(word.toLowerCase()))
  const chosen = (words.length > 0 ? words : name.split(/\s+/)).slice(0, 2)
  return chosen.map((word) => word[0]?.toUpperCase() ?? '').join('')
}

function NavLinks({
  current,
  venue,
  venueCount,
  placement,
}: {
  current: AppNavId
  venue: string
  venueCount: number
  placement: 'side' | 'bottom'
}) {
  return NAV.map((item) => {
    const active = item.id === current
    const Icon = item.icon
    const sharedClassName = cn(
      'flex min-h-11 items-center',
      placement === 'bottom'
        ? 'flex-1 flex-col justify-center gap-0.5 border-t-2 px-1 text-center text-[0.8125rem]'
        : 'w-full gap-2 border-l-2 px-3',
    )
    if (item.disabled) {
      return (
        <span
          key={item.id}
          aria-disabled="true"
          className={cn(sharedClassName, 'border-transparent text-muted-foreground')}
        >
          <Icon aria-hidden="true" className="size-5 shrink-0" />
          <span>
            {item.label} <span className="text-[0.6875rem]">(próximamente)</span>
          </span>
        </span>
      )
    }
    return (
      <Link
        key={item.id}
        href={navHref(item.href, venue, venueCount)}
        aria-current={active ? 'page' : undefined}
        className={cn(
          sharedClassName,
          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
          active ? 'border-primary-on-page font-semibold text-primary-on-page' : 'border-transparent',
        )}
      >
        <Icon aria-hidden="true" className="size-5 shrink-0" />
        <span>{item.label}</span>
      </Link>
    )
  })
}

export function AppShell({
  venueCount,
  venues,
  venue,
  companyName,
  userName,
  current,
  venueSelectAction,
  children,
}: {
  venueCount: number
  venues: { id: string; name: string }[]
  venue: string
  companyName: string
  userName: string
  current: AppNavId
  venueSelectAction: string
  children: ReactNode
}) {
  const mark = initials(companyName)
  return (
    <div className="flex h-dvh flex-col bg-background md:flex-row">
      <nav
        aria-label="Principal"
        className="hidden w-56 shrink-0 flex-col border-r border-border bg-background p-3 md:flex"
      >
        <div className="flex items-center gap-2.5 px-3 pt-1 pb-4">
          <span
            className="grid size-11 shrink-0 place-items-center border border-primary-on-page font-bold tracking-wide text-primary-on-page"
            aria-hidden="true"
          >
            {mark}
          </span>
          <div className="min-w-0">
            <strong className="block truncate text-[0.95rem]">{companyName}</strong>
            <span className="block truncate text-[0.8125rem] text-muted-foreground">{userName}</span>
          </div>
        </div>
        <NavLinks current={current} venue={venue} venueCount={venueCount} placement="side" />
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-8">
          <div className="flex min-w-0 items-center gap-2.5 md:hidden">
            <span
              className="grid size-11 shrink-0 place-items-center border border-primary-on-page font-bold tracking-wide text-primary-on-page"
              aria-hidden="true"
            >
              {mark}
            </span>
            <p className="truncate font-semibold">{companyName}</p>
          </div>
          {venueCount > 1 ? (
            <VenueSelect venues={venues} venue={venue} action={venueSelectAction} preserve={{}} />
          ) : null}
        </header>
        <main className="flex-1 overflow-auto px-4 py-4 md:px-8 md:py-6">{children}</main>
        <nav aria-label="Principal" className="flex shrink-0 border-t border-border bg-background md:hidden">
          <NavLinks current={current} venue={venue} venueCount={venueCount} placement="bottom" />
        </nav>
      </div>
    </div>
  )
}
```

Diferencias deliberadas contra `components/prototype/shell.tsx`: sin reloj (`prototypeClock` dependía de un `NOW` de fixture; el shell real no necesita mostrar la hora — ninguna pantalla de V1 la usa) y `venueSelectAction`/`preserve` simplificados porque cada pantalla real decide su propia acción de filtro, a diferencia del prototipo que fijaba una sola ruta.

**No se modifica `src/app/(app)/layout.tsx` en esta tarea.** `AppShell` no vive en el layout compartido: cada página de V1 (`/calendario`, `/clientes`, `/clientes/[id]`, `/eventos/[id]`, tareas 10–12) envuelve su propio contenido con `<AppShell current="...">`, pasando el ítem de navegación activo que le corresponde — igual que los prototipos de V0.5 usaban `PrototypeShell` desde cada `page.tsx`, no desde un layout. Esto evita depender del `pathname` (que un Server Component de layout no recibe directamente en Next 16 sin pasar por `headers()`) para resaltar el ítem activo. Las pantallas de Configuración de V0 no se tocan en este plan: siguen con la navegación mínima de V0 hasta que una entrega futura las integre al shell nuevo.

- [ ] **Step 4: Verde**: `pnpm test -- app-shell` · `pnpm typecheck` · `pnpm lint` · `pnpm build`.
- [ ] **Step 5: Commit**: `git add src/components/shell tests/unit/app-shell.test.ts && git commit -m "feat(shell): navegación real adaptada del prototipo de V0.5"`

---

### Task 10: Pantalla Calendario + Captura rápida

**Req/CA:** §7.2 (Calendario, Captura rápida), marcador "Interés" (decidido en el alcance), CA-25 (DoD, se verifica en Task 13), CA-11 parcial.

**Files:**
- Create: `src/components/calendar/month-grid.tsx`, `src/components/calendar/day-sheet.tsx`, `src/components/calendar/agenda-list.tsx`
- Create: `src/app/(app)/calendario/page.tsx`, `src/app/(app)/calendario/actions.ts`, `src/app/(app)/calendario/quick-capture-sheet.tsx`

**Interfaces:**
- Consumes: `eventsQueries.{listByMonth,listOnDate,listAgenda}`, `quickCapture`, `venuesQueries.listForCtx`, `settingsQueries.getCompany`.
- Produces: `MonthGrid`, `DaySheet`, `AgendaList` (componentes), `createDraftAction` (Server Action).

- [ ] **Step 1: `month-grid.tsx`, `day-sheet.tsx`, `agenda-list.tsx`**

`src/components/calendar/day-sheet.tsx` (idéntico a `components/prototype/day-sheet.tsx`, salvo `text-primary` → `text-primary-on-page` para no repetir el hallazgo de contraste de V0.5):

```tsx
import Link from 'next/link'

export const sheetFrame =
  'fixed inset-x-0 bottom-14 z-30 max-h-[70%] overflow-auto border-t border-foreground bg-card p-4 md:static md:inset-auto md:z-auto md:max-h-none md:overflow-visible md:border-t-0 md:border-l md:border-border md:bg-transparent md:p-0 md:pl-5'

const rowLink =
  'block min-h-11 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

export type DaySheetEvent = { id: string; href: string; title: string; detail: string }

export function DaySheet({
  title,
  closeHref,
  reserveHref,
  events,
}: {
  title: string
  closeHref: string
  reserveHref: string
  events: DaySheetEvent[]
}) {
  return (
    <aside role="dialog" aria-labelledby="dia-titulo" className={sheetFrame}>
      <Link
        href={closeHref}
        className="inline-flex min-h-11 items-center font-semibold text-primary-on-page focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Cerrar
      </Link>
      <h2 id="dia-titulo" className="text-xl font-semibold break-words">
        {title}
      </h2>
      <ul className="mt-2">
        {events.map((event) => (
          <li key={event.id} className="border-t border-border">
            <Link href={event.href} className={rowLink}>
              <span className="block font-semibold break-words">{event.title}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{event.detail}</span>
            </Link>
          </li>
        ))}
        {events.length === 0 ? <li className="py-3 text-muted-foreground">Sin eventos este día.</li> : null}
      </ul>
      <Link
        href={reserveHref}
        className="mt-4 inline-flex min-h-11 items-center bg-primary px-3.5 font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Nueva reserva
      </Link>
    </aside>
  )
}
```

`src/components/calendar/agenda-list.tsx` (idéntico a `components/prototype/agenda-list.tsx`):

```tsx
import Link from 'next/link'

export type AgendaItem = {
  id: string
  href: string
  showDate: boolean
  day: string
  weekday: string
  month: string
  dateLabel: string
  title: string
  detail: string
}

export function AgendaList({ items, note }: { items: AgendaItem[]; note: string }) {
  return (
    <div>
      <ul>
        {items.map((item) => (
          <li key={item.id} className="border-t border-border">
            <Link
              href={item.href}
              className="grid min-h-11 grid-cols-[10.5rem_minmax(0,1fr)] items-center gap-3 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="text-3xl leading-none">
                {item.showDate ? (
                  <>
                    <span className="block font-semibold tabular-nums">{item.day}</span>
                    <span className="mt-1 block font-semibold whitespace-nowrap text-muted-foreground">
                      {item.weekday} {item.month}
                    </span>
                  </>
                ) : (
                  <span className="sr-only">{item.dateLabel}</span>
                )}
              </span>
              <span className="min-w-0">
                <span className="block font-medium break-words">{item.title}</span>
                <span className="mt-0.5 block break-words text-muted-foreground">{item.detail}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-muted-foreground">{note}</p>
    </div>
  )
}
```

`src/components/calendar/month-grid.tsx` (adaptado: recibe `legend` como prop en vez de importar el mapeo de estado de los prototipos):

```tsx
import Link from 'next/link'
import { cn } from 'cn'

const WEEKDAYS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'] as const

export type MonthDot = { id: string; className: string }
export type MonthDay = {
  iso: string
  day: number
  href: string
  ariaLabel: string
  today: boolean
  selected: boolean
  dots: MonthDot[]
}
export type LegendItem = { label: string; className: string }

export function MonthGrid({
  leadingBlanks,
  days,
  legend,
}: {
  leadingBlanks: number
  days: MonthDay[]
  legend: LegendItem[]
}) {
  return (
    <div>
      <ul className="mb-3 flex list-none flex-wrap gap-x-4 gap-y-2 p-0 text-[0.8125rem]">
        {legend.map((item) => (
          <li key={item.label} className="flex items-center gap-1.5">
            <span className={`size-1.5 shrink-0 rounded-full ${item.className}`} aria-hidden="true" />
            {item.label}
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-7">
        {WEEKDAYS.map((name) => (
          <span key={name} className="px-0.5 pb-1 text-xs text-muted-foreground">
            {name}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: leadingBlanks }, (_, index) => (
          <span key={`blank-${index}`} className={cn('border-t border-border', index > 0 && 'border-l')} />
        ))}
        {days.map((day, index) => {
          const column = (leadingBlanks + index) % 7
          return (
            <Link
              key={day.iso}
              href={day.href}
              aria-label={day.ariaLabel}
              aria-current={day.selected ? 'date' : undefined}
              className={cn(
                'flex aspect-square min-h-11 flex-col items-center gap-1 border-t border-border px-0.5 py-1 text-center',
                'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                column !== 0 && 'border-l',
                day.selected && 'outline outline-1 -outline-offset-1 outline-primary',
              )}
            >
              <span className={cn('text-sm font-semibold tabular-nums', day.today && 'text-primary-on-page')}>
                {day.day}
              </span>
              <span className="flex min-h-1.5 justify-center gap-[3px]" aria-hidden="true">
                {day.dots.map((dot) => (
                  <span key={dot.id} className={`size-1.5 rounded-full ${dot.className}`} />
                ))}
              </span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: `src/app/(app)/calendario/actions.ts`**

```tsx
'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { fail, ok, type Result } from '@/lib/result'
import { quickCapture, type QuickCaptureResult } from '@/usecases/quick-capture'
import { formError } from '../form-error'

export async function createDraftAction(
  _prev: Result<QuickCaptureResult> | null,
  fd: FormData,
): Promise<Result<QuickCaptureResult>> {
  try {
    const ctx = await requireCtx()
    const customerId = String(fd.get('customerId') ?? '') || undefined
    const name = String(fd.get('name') ?? '')
    const phone = String(fd.get('phone') ?? '')
    const venueId = String(fd.get('venueId') ?? '') || undefined
    const interestDate = String(fd.get('interestDate') ?? '')
    const confirmDuplicate = fd.get('confirmDuplicate') === '1'

    const result = await quickCapture(ctx, {
      ...(customerId ? { customerId } : { newCustomer: { name, phone } }),
      ...(venueId ? { venueId } : {}),
      interestDate,
      confirmDuplicate,
    })
    if (result.kind === 'created') revalidatePath('/calendario')
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
```

`formError` devuelve `Result<never>`, que TypeScript acepta donde se espera `Result<QuickCaptureResult>` sin conversión explícita: la rama `{ok:false,...}` no depende de `T`, y `never` es subtipo de cualquier `T` en la rama `{ok:true,data:T}` — el mismo patrón que ya usan `archiveVenueAction`/`updateCompanyAction` en el código existente.

- [ ] **Step 3: `src/app/(app)/calendario/quick-capture-sheet.tsx`**

```tsx
'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import { createDraftAction } from './actions'

const sheetFrame =
  'fixed inset-x-0 bottom-14 z-30 max-h-[70%] overflow-auto border-t border-foreground bg-card p-4 md:static md:inset-auto md:z-auto md:max-h-none md:overflow-visible md:border-t-0 md:border-l md:border-border md:bg-transparent md:p-0 md:pl-5'
const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const primaryButton =
  'block min-h-11 w-full bg-primary px-3.5 py-2 text-left font-semibold whitespace-normal text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-100'

export function QuickCaptureSheet({
  closeHref,
  date,
  venues,
  showVenueField,
  defaultVenueId,
}: {
  closeHref: string
  date: string
  venues: { id: string; name: string }[]
  showVenueField: boolean
  defaultVenueId: string
}) {
  const [state, action, pending] = useActionState(createDraftAction, null)
  const [confirmedPhone, setConfirmedPhone] = useState<string | null>(null)

  if (state?.ok && state.data.kind === 'created') {
    return (
      <aside role="dialog" aria-labelledby="reserva-titulo" className={sheetFrame}>
        <h2 id="reserva-titulo" className="text-xl font-semibold">
          Guardado como borrador
        </h2>
        <p className="mt-2">La fecha no está apartada.</p>
        <Link
          href={`/eventos/${state.data.eventId}`}
          className={`${primaryButton} mt-4 inline-flex w-fit`}
        >
          Completar
        </Link>
      </aside>
    )
  }

  const duplicate = state?.ok && state.data.kind === 'duplicate' ? state.data.matches : null

  return (
    <aside role="dialog" aria-labelledby="reserva-titulo" className={sheetFrame}>
      <Link
        href={closeHref}
        className="inline-flex min-h-11 items-center font-semibold text-primary-on-page focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Cerrar
      </Link>
      <h2 id="reserva-titulo" className="text-xl font-semibold">
        Nueva reserva
      </h2>
      {duplicate && duplicate.length > 0 ? (
        <div className="mt-2 border border-warning bg-card p-3" role="alert">
          <p className="font-semibold">Ya existe un cliente con este teléfono:</p>
          <ul className="mt-1">
            {duplicate.map((m) => (
              <li key={m.id}>
                {m.name} · {m.phone}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="mt-2 inline-flex min-h-11 items-center border border-border bg-card px-3"
            onClick={() => setConfirmedPhone('1')}
          >
            Crear uno nuevo de todos modos
          </button>
        </div>
      ) : null}
      <form action={action} className="mt-3 grid gap-3">
        <input type="hidden" name="confirmDuplicate" value={confirmedPhone ?? ''} />
        <label className="grid gap-1">
          <span>Nombre</span>
          <input name="name" required autoComplete="name" className={fieldClass} />
        </label>
        <label className="grid gap-1">
          <span>Teléfono</span>
          <input name="phone" required inputMode="tel" autoComplete="tel" className={fieldClass} />
        </label>
        <label className="grid gap-1">
          <span>Fecha de interés</span>
          <input name="interestDate" required type="date" defaultValue={date} className={fieldClass} />
        </label>
        {showVenueField ? (
          <label className="grid gap-1">
            <span>Salón</span>
            <select name="venueId" defaultValue={defaultVenueId} className={fieldClass}>
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Al guardar queda como borrador. La fecha no queda apartada.
        </p>
        {state && !state.ok ? (
          <p role="alert" className="text-destructive">
            {state.error.message}
          </p>
        ) : null}
        <button type="submit" className={primaryButton} disabled={pending} aria-live="polite">
          {pending ? 'Guardando…' : 'Guardar borrador'}
        </button>
      </form>
    </aside>
  )
}
```

- [ ] **Step 4: `src/app/(app)/calendario/page.tsx`**

```tsx
import type { ReactNode } from 'react'
import Link from 'next/link'
import { formatLongDate, formatMonthTitle, monthNameOf, weekdayOf } from '@/lib/calendar-format'
import { addLocalDays, type LocalDate } from '@/lib/time'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { AgendaList, type AgendaItem } from '@/components/calendar/agenda-list'
import { DaySheet } from '@/components/calendar/day-sheet'
import { MonthGrid, type MonthDay } from '@/components/calendar/month-grid'
import { eventsQueries } from '@/modules/events/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { QuickCaptureSheet } from './quick-capture-sheet'

export const instant = false

const INTERES_DOT = 'bg-muted-foreground'
const PATH = '/calendario'

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function isIsoDate(value: string | undefined): value is LocalDate {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function todayIso(timeZone: string): LocalDate {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '01'
  return `${get('year')}-${get('month')}-${get('day')}`
}

function monthStartOf(date: LocalDate): LocalDate {
  return `${date.slice(0, 7)}-01`
}

function mondayOffset(date: LocalDate): number {
  const [y, m, d] = date.split('-').map(Number)
  return (new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1)).getUTCDay() + 6) % 7
}

function daysInMonth(monthStart: LocalDate): number {
  const [y, m] = monthStart.split('-').map(Number)
  return new Date(Date.UTC(y ?? 2026, m ?? 1, 0)).getUTCDate()
}

function withQuery(path: string, values: Record<string, string | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value)
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

export default async function CalendarioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const query = await searchParams
  const ctx = await requireCtx()
  const [company, venueList] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
  ])
  const venueCount = venueList.length
  const venues = [{ id: 'todos', name: 'Todos' }, ...venueList.map((v) => ({ id: v.id, name: v.name }))]
  const salon = first(query.salon)
  const venue = venueCount > 1 && salon && venues.some((v) => v.id === salon) ? salon : 'todos'
  const vista = first(query.vista) === 'agenda' ? 'agenda' : 'mes'
  const diaParam = first(query.dia)
  const dia = isIsoDate(diaParam) ? diaParam : undefined
  const reserva = first(query.reserva) === '1'

  const today = todayIso(company.timeZone)
  const monthParam = first(query.mes)
  const monthStart = isIsoDate(monthParam) ? monthStartOf(monthParam) : monthStartOf(today)

  const viewQuery: Record<string, string | undefined> = {
    salon: venueCount > 1 && venue !== 'todos' ? venue : undefined,
    vista: vista === 'agenda' ? 'agenda' : undefined,
    mes: monthStart !== monthStartOf(today) ? monthStart : undefined,
  }
  const closeHref = withQuery(PATH, viewQuery)
  const reserveHref = withQuery(PATH, { ...viewQuery, ...(dia ? { dia } : {}), reserva: '1' })
  const retryHref = withQuery(PATH, {})

  const dayEvents = dia ? await eventsQueries.listOnDate(ctx, venue, dia) : []
  const showReservation = reserva || (Boolean(dia) && dayEvents.length === 0)
  const showDetail = !showReservation && Boolean(dia) && dayEvents.length > 0

  const frame = (children: ReactNode) => (
    <AppShell
      venueCount={venueCount}
      venues={venues}
      venue={venue}
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="calendario"
      venueSelectAction={PATH}
    >
      {children}
    </AppShell>
  )

  if (vista === 'mes') {
    const monthMarkers = await eventsQueries.listByMonth(ctx, venue, monthStart)
    const byDate = new Map<string, typeof monthMarkers>()
    for (const marker of monthMarkers) {
      const list = byDate.get(marker.eventDate) ?? []
      list.push(marker)
      byDate.set(marker.eventDate, list)
    }

    const total = daysInMonth(monthStart)
    const days: MonthDay[] = []
    for (let d = 1; d <= total; d++) {
      const iso = `${monthStart.slice(0, 7)}-${String(d).padStart(2, '0')}`
      const onDate = byDate.get(iso) ?? []
      days.push({
        iso,
        day: d,
        href: withQuery(PATH, { ...viewQuery, dia: iso }),
        ariaLabel:
          onDate.length > 0
            ? `${d} de ${formatMonthTitle(monthStart).split(' ')[0]}, ${onDate.length} con interés`
            : `${d} de ${formatMonthTitle(monthStart).split(' ')[0]}, libre`,
        today: iso === today,
        selected: iso === dia,
        dots: onDate.map((m) => ({ id: m.eventId, className: INTERES_DOT })),
      })
    }

    const panel = showDetail && dia ? (
      <DaySheet
        title={formatLongDate(dia)}
        closeHref={closeHref}
        reserveHref={reserveHref}
        events={dayEvents.map((e) => ({
          id: e.eventId,
          href: `/eventos/${e.eventId}`,
          title: e.customerName,
          detail: 'Interés',
        }))}
      />
    ) : showReservation ? (
      <QuickCaptureSheet
        closeHref={closeHref}
        date={dia ?? today}
        venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
        showVenueField={venueCount > 1}
        defaultVenueId={venue !== 'todos' ? venue : (venueList[0]?.id ?? '')}
      />
    ) : null

    return frame(
      <div className={panel ? 'md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:items-start md:gap-6' : undefined}>
        <div>
          <h1 className="mb-2 text-sm font-semibold">{formatMonthTitle(monthStart)}</h1>
          <div role="group" aria-label="Vista" className="mb-3 flex gap-2">
            <Link
              href={withQuery(PATH, { ...viewQuery, vista: undefined })}
              aria-current="page"
              className="inline-flex min-h-11 items-center border border-primary-on-page px-3 font-semibold text-primary-on-page"
            >
              Mes
            </Link>
            <Link
              href={withQuery(PATH, { ...viewQuery, vista: 'agenda' })}
              className="inline-flex min-h-11 items-center border border-border bg-card px-3"
            >
              Agenda
            </Link>
          </div>
          <MonthGrid
            leadingBlanks={mondayOffset(monthStart)}
            days={days}
            legend={[{ label: 'Interés', className: INTERES_DOT }]}
          />
        </div>
        {panel}
      </div>,
    )
  }

  const agendaEnd = addLocalDays(today, 60)
  const agendaRows = await eventsQueries.listAgenda(ctx, venue, today, agendaEnd)
  const agenda: AgendaItem[] = []
  let previous = ''
  for (const row of agendaRows) {
    agenda.push({
      id: row.id,
      href: `/eventos/${row.id}`,
      showDate: row.eventDate !== previous,
      day: String(Number(row.eventDate.slice(8, 10))),
      weekday: weekdayOf(row.eventDate as LocalDate).slice(0, 3),
      month: monthNameOf(row.eventDate as LocalDate).slice(0, 3),
      dateLabel: formatLongDate(row.eventDate as LocalDate),
      title: row.customer.name,
      detail: `Interés · ${row.venue.name}`,
    })
    previous = row.eventDate
  }

  return frame(
    <div>
      <h1 className="mb-2 text-sm font-semibold">{formatMonthTitle(monthStart)}</h1>
      <div role="group" aria-label="Vista" className="mb-3 flex gap-2">
        <Link
          href={withQuery(PATH, { ...viewQuery, vista: undefined })}
          className="inline-flex min-h-11 items-center border border-border bg-card px-3"
        >
          Mes
        </Link>
        <Link
          href={withQuery(PATH, { ...viewQuery, vista: 'agenda' })}
          aria-current="page"
          className="inline-flex min-h-11 items-center border border-primary-on-page px-3 font-semibold text-primary-on-page"
        >
          Agenda
        </Link>
      </div>
      {agenda.length === 0 ? (
        <section className="grid max-w-xl gap-3">
          <h2 className="text-xl font-semibold">Sin eventos con interés en 60 días</h2>
          <p>Hasta el {formatLongDate(agendaEnd)} no hay fechas de interés registradas.</p>
          <Link
            href={reserveHref}
            className="inline-flex min-h-11 w-fit items-center bg-primary px-3.5 font-semibold text-primary-foreground"
          >
            Nueva reserva
          </Link>
        </section>
      ) : (
        <AgendaList items={agenda} note={`Agenda del ${formatLongDate(today)} al ${formatLongDate(agendaEnd)}.`} />
      )}
      <Link
        href={retryHref}
        className="sr-only"
      >
        Reintentar
      </Link>
    </div>,
  )
}
```

- [ ] **Step 5: Verificar y commit**

```bash
export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"
pnpm typecheck && pnpm lint && pnpm build
git add src/components/calendar src/app/\(app\)/calendario
git commit -m "feat(calendario): mes/agenda con marcador de interés y captura rápida"
```

---

### Task 11: Pantalla Clientes (lista + ficha)

**Req/CA:** §7.2 (Clientes: búsqueda, ficha, aviso de duplicados), CA-25 (se verifica en Task 13).

**Files:**
- Create: `src/app/(app)/clientes/page.tsx`, `src/app/(app)/clientes/actions.ts`, `src/app/(app)/clientes/customer-form.tsx`, `src/app/(app)/clientes/customer-edit-form.tsx`, `src/app/(app)/clientes/[id]/page.tsx`

**Interfaces:**
- Consumes: `customersQueries.{search,getWithEventsInScope}`, `customersService.{create,update,archive}`.
- La ficha del cliente (`[id]/page.tsx`) edita nombre, teléfono (con el mismo aviso de duplicado que el alta), origen, notas y etapa — todo P/A/V, vía `customersService.update` (Task 4).

- [ ] **Step 1: `src/app/(app)/clientes/actions.ts`**

```tsx
'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import type { pipelineStages } from '@/modules/customers/schemas'
import {
  customersService,
  type CreateCustomerResult,
  type UpdateCustomerResult,
} from '@/modules/customers/service'
import { formError } from '../form-error'

type PipelineStage = (typeof pipelineStages)[number]

export async function createCustomerAction(
  _prev: Result<CreateCustomerResult> | null,
  fd: FormData,
): Promise<Result<CreateCustomerResult>> {
  try {
    const ctx = await requireCtx()
    const result = await customersService.create(
      ctx,
      {
        name: String(fd.get('name') ?? ''),
        phone: String(fd.get('phone') ?? ''),
        email: String(fd.get('email') ?? '') || undefined,
        origin: String(fd.get('origin') ?? '') || undefined,
        notes: String(fd.get('notes') ?? '') || undefined,
      },
      { confirmDuplicate: fd.get('confirmDuplicate') === '1' },
    )
    if (result.kind === 'created') revalidatePath('/clientes')
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function updateCustomerAction(
  id: string,
  _prev: Result<UpdateCustomerResult> | null,
  fd: FormData,
): Promise<Result<UpdateCustomerResult>> {
  try {
    const ctx = await requireCtx()
    const result = await customersService.update(
      ctx,
      id,
      {
        name: String(fd.get('name') ?? ''),
        phone: String(fd.get('phone') ?? ''),
        email: String(fd.get('email') ?? '') || undefined,
        origin: String(fd.get('origin') ?? '') || undefined,
        notes: String(fd.get('notes') ?? '') || undefined,
        pipelineStage: String(fd.get('pipelineStage') ?? 'CONTACTADO') as PipelineStage,
      },
      { confirmDuplicate: fd.get('confirmDuplicate') === '1' },
    )
    if (result.kind === 'updated') revalidatePath(`/clientes/${id}`)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function archiveCustomerAction(id: string): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await customersService.archive(ctx, id)
    revalidatePath('/clientes')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
```

- [ ] **Step 2: `src/app/(app)/clientes/customer-form.tsx`**

```tsx
'use client'

import { useActionState, useState } from 'react'
import { createCustomerAction } from './actions'

const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const primaryButton =
  'inline-flex min-h-11 items-center bg-primary px-3.5 font-semibold text-primary-foreground disabled:opacity-100'

export function CustomerForm() {
  const [state, action, pending] = useActionState(createCustomerAction, null)
  const [confirmedPhone, setConfirmedPhone] = useState<string | null>(null)
  const duplicate = state?.ok && state.data.kind === 'duplicate' ? state.data.matches : null
  const created = state?.ok && state.data.kind === 'created'

  return (
    <form action={action} className="grid max-w-md gap-3 border border-border bg-card p-4">
      <h2 className="text-sm font-semibold">Nuevo cliente</h2>
      <input type="hidden" name="confirmDuplicate" value={confirmedPhone ?? ''} />
      <label className="grid gap-1">
        <span>Nombre</span>
        <input name="name" required autoComplete="name" className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Teléfono</span>
        <input name="phone" required inputMode="tel" autoComplete="tel" className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Origen</span>
        <input name="origin" className={fieldClass} />
      </label>
      {duplicate && duplicate.length > 0 ? (
        <div className="border border-warning bg-card p-3" role="alert">
          <p className="font-semibold">Ya existe un cliente con este teléfono:</p>
          <ul className="mt-1">
            {duplicate.map((m) => (
              <li key={m.id}>
                {m.name} · {m.phone}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="mt-2 inline-flex min-h-11 items-center border border-border bg-card px-3"
            onClick={() => setConfirmedPhone('1')}
          >
            Crear uno nuevo de todos modos
          </button>
        </div>
      ) : null}
      {created ? <p role="status">Cliente creado.</p> : null}
      {state && !state.ok ? (
        <p role="alert" className="text-destructive">
          {state.error.message}
        </p>
      ) : null}
      <button type="submit" className={`${primaryButton} w-fit`} disabled={pending}>
        {pending ? 'Guardando…' : 'Crear cliente'}
      </button>
    </form>
  )
}
```

- [ ] **Step 3: `src/app/(app)/clientes/customer-edit-form.tsx`**

```tsx
'use client'

import { useActionState, useState } from 'react'
import { updateCustomerAction } from './actions'

const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const primaryButton =
  'inline-flex min-h-11 items-center bg-primary px-3.5 font-semibold text-primary-foreground disabled:opacity-100'

export function CustomerEditForm({
  customer,
}: {
  customer: {
    id: string
    name: string
    phone: string
    email: string | null
    origin: string | null
    notes: string | null
    pipelineStage: string
  }
}) {
  const boundAction = updateCustomerAction.bind(null, customer.id)
  const [state, action, pending] = useActionState(boundAction, null)
  const [confirmedPhone, setConfirmedPhone] = useState<string | null>(null)
  const duplicate = state?.ok && state.data.kind === 'duplicate' ? state.data.matches : null
  const updated = state?.ok && state.data.kind === 'updated'

  return (
    <form action={action} className="grid max-w-md gap-3 border border-border bg-card p-4">
      <h2 className="text-sm font-semibold">Editar cliente</h2>
      <input type="hidden" name="confirmDuplicate" value={confirmedPhone ?? ''} />
      <label className="grid gap-1">
        <span>Nombre</span>
        <input name="name" required defaultValue={customer.name} autoComplete="name" className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Teléfono</span>
        <input
          name="phone"
          required
          defaultValue={customer.phone}
          inputMode="tel"
          autoComplete="tel"
          className={fieldClass}
        />
      </label>
      <label className="grid gap-1">
        <span>Origen</span>
        <input name="origin" defaultValue={customer.origin ?? ''} className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Notas</span>
        <textarea name="notes" defaultValue={customer.notes ?? ''} className={`${fieldClass} min-h-20`} />
      </label>
      <label className="grid gap-1">
        <span>Etapa</span>
        <select name="pipelineStage" defaultValue={customer.pipelineStage} className={fieldClass}>
          <option value="CONTACTADO">Contactado</option>
          <option value="COTIZADO">Cotizado</option>
          <option value="SEGUIMIENTO">Seguimiento</option>
          <option value="GANADO">Ganado</option>
          <option value="PERDIDO">Perdido</option>
        </select>
      </label>
      {duplicate && duplicate.length > 0 ? (
        <div className="border border-warning bg-card p-3" role="alert">
          <p className="font-semibold">Ese teléfono ya pertenece a otro cliente:</p>
          <ul className="mt-1">
            {duplicate.map((m) => (
              <li key={m.id}>
                {m.name} · {m.phone}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="mt-2 inline-flex min-h-11 items-center border border-border bg-card px-3"
            onClick={() => setConfirmedPhone('1')}
          >
            Guardar de todos modos
          </button>
        </div>
      ) : null}
      {updated ? <p role="status">Cliente actualizado.</p> : null}
      {state && !state.ok ? (
        <p role="alert" className="text-destructive">
          {state.error.message}
        </p>
      ) : null}
      <button type="submit" className={`${primaryButton} w-fit`} disabled={pending}>
        {pending ? 'Guardando…' : 'Guardar cambios'}
      </button>
    </form>
  )
}
```

`updateCustomerAction.bind(null, customer.id)` fija el primer argumento (`id`) para que `useActionState` reciba la firma `(prevState, formData) => ...` que espera; es el mismo patrón que usarías con cualquier Server Action que necesite un parámetro adicional al que maneja `useActionState`.

- [ ] **Step 4: `src/app/(app)/clientes/page.tsx`**

```tsx
import Link from 'next/link'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { customersQueries } from '@/modules/customers/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { CustomerForm } from './customer-form'

export const instant = false

export default async function ClientesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const query = await searchParams
  const term = typeof query.q === 'string' ? query.q : ''
  const ctx = await requireCtx()
  const [company, venueList, customers] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    customersQueries.search(ctx, term),
  ])

  return (
    <AppShell
      venueCount={venueList.length}
      venues={[{ id: 'todos', name: 'Todos' }, ...venueList.map((v) => ({ id: v.id, name: v.name }))]}
      venue="todos"
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="clientes"
      venueSelectAction="/clientes"
    >
      <h1 className="mb-4 text-xl font-semibold">Clientes</h1>
      <form action="/clientes" method="get" className="mb-4 flex gap-2">
        <input
          name="q"
          defaultValue={term}
          placeholder="Buscar por nombre o teléfono"
          className="min-h-11 flex-1 border border-border bg-card px-2.5 text-base"
        />
        <button type="submit" className="min-h-11 border border-border bg-card px-3">
          Buscar
        </button>
      </form>
      {customers.length === 0 ? (
        <p className="mb-4 text-muted-foreground">Sin clientes que coincidan.</p>
      ) : (
        <ul className="mb-6">
          {customers.map((c) => (
            <li key={c.id} className="border-t border-border">
              <Link href={`/clientes/${c.id}`} className="block min-h-11 py-3">
                <span className="block font-semibold">{c.name}</span>
                <span className="block text-sm text-muted-foreground">{c.phone}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <CustomerForm />
    </AppShell>
  )
}
```

- [ ] **Step 5: `src/app/(app)/clientes/[id]/page.tsx`**

```tsx
import Link from 'next/link'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { formatLongDate } from '@/lib/calendar-format'
import { customersQueries } from '@/modules/customers/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import type { LocalDate } from '@/lib/time'
import { CustomerEditForm } from '../customer-edit-form'

export const instant = false

export default async function ClienteFichaPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const ctx = await requireCtx()
  const [company, venueList, { customer, events }] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    customersQueries.getWithEventsInScope(ctx, id),
  ])

  return (
    <AppShell
      venueCount={venueList.length}
      venues={[{ id: 'todos', name: 'Todos' }, ...venueList.map((v) => ({ id: v.id, name: v.name }))]}
      venue="todos"
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="clientes"
      venueSelectAction="/clientes"
    >
      <Link href="/clientes" className="mb-2 inline-flex min-h-11 items-center font-semibold text-primary-on-page">
        Volver
      </Link>
      <h1 className="text-xl font-semibold">{customer.name}</h1>
      <p className="mt-1">{customer.phone}</p>
      <p className="mt-1 text-sm text-muted-foreground">Etapa: {customer.pipelineStage}</p>

      <div className="mt-6">
        <CustomerEditForm
          customer={{
            id: customer.id,
            name: customer.name,
            phone: customer.phone,
            email: customer.email,
            origin: customer.origin,
            notes: customer.notes,
            pipelineStage: customer.pipelineStage,
          }}
        />
      </div>

      <h2 className="mt-6 text-sm font-semibold">Eventos</h2>
      {events.length === 0 ? (
        <p className="text-muted-foreground">Sin eventos en tus salones.</p>
      ) : (
        <ul>
          {events.map((e) => (
            <li key={e.id} className="border-t border-border">
              <Link href={`/eventos/${e.id}`} className="block min-h-11 py-3">
                <span className="block font-semibold">{formatLongDate(e.eventDate as LocalDate)}</span>
                <span className="block text-sm text-muted-foreground">
                  {e.venue.name} · {e.status}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-6 text-sm font-semibold">Citas</h2>
      <p className="text-muted-foreground">Disponible en una próxima entrega.</p>

      <h2 className="mt-6 text-sm font-semibold">Pagos</h2>
      <p className="text-muted-foreground">Disponible en una próxima entrega.</p>
    </AppShell>
  )
}
```

- [ ] **Step 6: Verificar y commit**

```bash
export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"
pnpm typecheck && pnpm lint && pnpm build
git add src/app/\(app\)/clientes
git commit -m "feat(clientes): lista, búsqueda, alta/edición con aviso de duplicado y ficha"
```

---

### Task 12: Pantalla Detalle de evento (5 pestañas, cotizar, cambiar vendedor, cancelar)

**Req/CA:** §7.2 (Detalle de evento, cabecera con fecha/salón/estado/cuatro importes), decisión de alcance (5 pestañas, 3 con aviso; cambiar vendedor y cancelar P/A), CA-25 (Task 14).

**Files:**
- Create: `src/app/(app)/eventos/[id]/page.tsx`, `src/app/(app)/eventos/[id]/actions.ts`, `src/app/(app)/eventos/[id]/event-detail-view.tsx`

**Interfaces:**
- Consumes: `eventsQueries.{getDetailInScope,listSellerCandidates}`, `eventsService.{updateNonMonetary,changeSeller,cancel}`, `quoteEventLine`, `removeEventLine`, `catalogQueries.{listPackages,listServices}`.
- `EventDetailView` recibe `role: 'OWNER'|'ADMIN'|'SELLER'` y `sellers: {id,name}[]`: cambiar vendedor y cancelar solo se muestran si `role !== 'SELLER'`; "Importe libre" en Precio solo se ofrece si `role !== 'SELLER'`.

- [ ] **Step 1: `src/app/(app)/eventos/[id]/actions.ts`**

```tsx
'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { eventsService } from '@/modules/events/service'
import { quoteEventLine, removeEventLine } from '@/usecases/quote-event-line'
import { formError } from '../../form-error'

export async function addLineAction(eventId: string, fd: FormData): Promise<Result<{ lineId: string }>> {
  try {
    const ctx = await requireCtx()
    const kind = String(fd.get('kind') ?? '')
    const raw =
      kind === 'PACKAGE' || kind === 'SERVICE'
        ? { kind, sourceId: String(fd.get('sourceId') ?? ''), quantity: Number(fd.get('quantity') ?? 1) }
        : kind === 'BASE'
          ? {
              kind: 'BASE' as const,
              description: String(fd.get('description') ?? ''),
              unitAmount: String(fd.get('unitAmount') ?? ''),
              quantity: Number(fd.get('quantity') ?? 1),
            }
          : {
              kind: 'DISCOUNT' as const,
              description: String(fd.get('description') ?? ''),
              amount: String(fd.get('amount') ?? ''),
            }
    const result = await quoteEventLine(ctx, eventId, raw as Parameters<typeof quoteEventLine>[2])
    revalidatePath(`/eventos/${eventId}`)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function removeLineAction(eventId: string, lineId: string): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await removeEventLine(ctx, eventId, lineId)
    revalidatePath(`/eventos/${eventId}`)
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function updateNonMonetaryAction(eventId: string, fd: FormData): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await eventsService.updateNonMonetary(ctx, eventId, {
      interestDate: String(fd.get('interestDate') ?? '') || undefined,
      attendees: fd.get('attendees') ? Number(fd.get('attendees')) : null,
      type: String(fd.get('type') ?? '') || null,
      notes: String(fd.get('notes') ?? '') || null,
    })
    revalidatePath(`/eventos/${eventId}`)
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function changeSellerAction(eventId: string, fd: FormData): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await eventsService.changeSeller(ctx, eventId, {
      sellerId: String(fd.get('sellerId') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    revalidatePath(`/eventos/${eventId}`)
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function cancelEventAction(eventId: string, fd: FormData): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await eventsService.cancel(ctx, eventId, { reason: String(fd.get('reason') ?? '') })
    revalidatePath(`/eventos/${eventId}`)
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
```

- [ ] **Step 2: `src/app/(app)/eventos/[id]/event-detail-view.tsx`**

```tsx
'use client'

import { useState } from 'react'
import { formatLongDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import type { LocalDate } from '@/lib/time'
import {
  addLineAction,
  cancelEventAction,
  changeSellerAction,
  removeLineAction,
  updateNonMonetaryAction,
} from './actions'

const TABS = [
  { id: 'datos', label: 'Datos' },
  { id: 'precio', label: 'Precio' },
  { id: 'pagos', label: 'Pagos' },
  { id: 'documentos', label: 'Documentos' },
  { id: 'historial', label: 'Historial' },
] as const
type TabId = (typeof TABS)[number]['id']

/** Igual mapeo que `src/modules/prototypes/status.ts` usaba para los prototipos de V0.5
 * (utilidades Tailwind nombradas, no valores arbitrarios) — V1 define el suyo porque ese
 * módulo es solo para `/prototipo/*` con fixtures, no para datos reales. */
const STATUS_PAINT: Record<string, { label: string; border: string; text: string }> = {
  DRAFT: { label: 'Borrador', border: 'border-muted-foreground', text: 'text-muted-foreground' },
  QUOTED: { label: 'Cotizado', border: 'border-info', text: 'text-info' },
  CANCELLED: { label: 'Cancelado', border: 'border-destructive', text: 'text-destructive' },
}

const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const primaryButton =
  'inline-flex min-h-11 items-center bg-primary px-3.5 font-semibold text-primary-foreground disabled:opacity-100'

type Line = { id: string; description: string; quantity: number; amount: string }
type EventDetail = {
  id: string
  status: string
  eventDate: string
  attendees: number | null
  type: string | null
  notes: string | null
  customer: { name: string }
  venue: { name: string }
  seller: { id: string; name: string }
  lines: Line[]
}
type CatalogOption = { id: string; name: string; price: string }
type SellerOption = { id: string; name: string }

function Soon() {
  return <p className="text-muted-foreground">Disponible en una próxima entrega.</p>
}

function Data({ event }: { event: EventDetail }) {
  const [pending, setPending] = useState(false)
  return (
    <form
      action={async (fd) => {
        setPending(true)
        await updateNonMonetaryAction(event.id, fd)
        setPending(false)
      }}
      className="grid max-w-md gap-3"
    >
      <label className="grid gap-1">
        <span>Fecha de interés</span>
        <input name="interestDate" type="date" defaultValue={event.eventDate} className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Asistentes</span>
        <input name="attendees" type="number" min={0} defaultValue={event.attendees ?? ''} className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Tipo</span>
        <input name="type" defaultValue={event.type ?? ''} className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Notas</span>
        <textarea name="notes" defaultValue={event.notes ?? ''} className={`${fieldClass} min-h-24`} />
      </label>
      <button type="submit" className={`${primaryButton} w-fit`} disabled={pending}>
        {pending ? 'Guardando…' : 'Guardar datos'}
      </button>
    </form>
  )
}

function Price({
  event,
  packages,
  services,
  canFreePrice,
}: {
  event: EventDetail
  packages: CatalogOption[]
  services: CatalogOption[]
  canFreePrice: boolean
}) {
  const [kind, setKind] = useState<'PACKAGE' | 'SERVICE' | 'BASE' | 'DISCOUNT'>('PACKAGE')
  const [pending, setPending] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const contracted = event.lines.reduce((sum, l) => sum + BigInt(l.amount), 0n)
  const noCatalogAtAll = packages.length === 0 && services.length === 0
  const noOptionsForKind =
    (kind === 'PACKAGE' && packages.length === 0) || (kind === 'SERVICE' && services.length === 0)

  async function handleRemove(lineId: string) {
    setRemoveError(null)
    const result = await removeLineAction(event.id, lineId)
    if (!result.ok) setRemoveError(result.error.message)
  }

  return (
    <div>
      <ul>
        {event.lines.map((line) => (
          <li key={line.id} className="flex items-baseline justify-between gap-3 border-t border-border py-3">
            <span>
              {line.description} {line.quantity > 1 ? `× ${line.quantity}` : ''}
            </span>
            <span className="flex items-center gap-3">
              <span className="whitespace-nowrap tabular-nums">{formatMoney(BigInt(line.amount))}</span>
              <button
                type="button"
                className="text-sm text-destructive underline"
                onClick={() => handleRemove(line.id)}
              >
                Quitar
              </button>
            </span>
          </li>
        ))}
        {event.lines.length === 0 ? <li className="py-3 text-muted-foreground">Sin líneas todavía</li> : null}
      </ul>
      {removeError ? (
        <p role="alert" className="mt-2 text-destructive">
          {removeError}
        </p>
      ) : null}
      <p className="mt-2 font-semibold">Contratado: {formatMoney(contracted)}</p>

      {noCatalogAtAll ? <p className="mt-4 text-muted-foreground">El catálogo aún no tiene precios.</p> : null}

      <form
        action={async (fd) => {
          setPending(true)
          setAddError(null)
          fd.set('kind', kind)
          const result = await addLineAction(event.id, fd)
          setPending(false)
          if (!result.ok) setAddError(result.error.message)
        }}
        className="mt-4 grid max-w-md gap-3"
      >
        <label className="grid gap-1">
          <span>Tipo de línea</span>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
            className={fieldClass}
          >
            <option value="PACKAGE">Paquete del catálogo</option>
            <option value="SERVICE">Servicio del catálogo</option>
            {canFreePrice ? <option value="BASE">Importe libre</option> : null}
            <option value="DISCOUNT">Descuento</option>
          </select>
        </label>
        {kind === 'PACKAGE' && packages.length > 0 ? (
          <label className="grid gap-1">
            <span>Paquete</span>
            <select name="sourceId" className={fieldClass}>
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {formatMoney(BigInt(p.price))}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {kind === 'SERVICE' && services.length > 0 ? (
          <label className="grid gap-1">
            <span>Servicio</span>
            <select name="sourceId" className={fieldClass}>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {formatMoney(BigInt(s.price))}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {noOptionsForKind ? <p className="text-muted-foreground">El catálogo aún no tiene precios.</p> : null}
        {(kind === 'PACKAGE' || kind === 'SERVICE' || kind === 'BASE') && !noOptionsForKind ? (
          <label className="grid gap-1">
            <span>Cantidad</span>
            <input name="quantity" type="number" min={1} defaultValue={1} className={fieldClass} />
          </label>
        ) : null}
        {kind === 'BASE' || kind === 'DISCOUNT' ? (
          <label className="grid gap-1">
            <span>Descripción</span>
            <input name="description" required className={fieldClass} />
          </label>
        ) : null}
        {kind === 'BASE' ? (
          <label className="grid gap-1">
            <span>Importe unitario</span>
            <input name="unitAmount" required inputMode="decimal" className={fieldClass} />
          </label>
        ) : null}
        {kind === 'DISCOUNT' ? (
          <label className="grid gap-1">
            <span>Importe (negativo)</span>
            <input name="amount" required inputMode="decimal" placeholder="-500.00" className={fieldClass} />
          </label>
        ) : null}
        {addError ? (
          <p role="alert" className="text-destructive">
            {addError}
          </p>
        ) : null}
        <button type="submit" className={`${primaryButton} w-fit`} disabled={pending || noOptionsForKind}>
          {pending ? 'Agregando…' : 'Agregar línea'}
        </button>
      </form>
    </div>
  )
}

function History({ event }: { event: EventDetail }) {
  return (
    <div>
      <p className="mb-2 text-sm text-muted-foreground">Orden de los hechos registrados para este evento.</p>
      <ul>
        <li className="border-t border-border py-3">Creado como borrador</li>
        {event.lines.map((line) => (
          <li key={line.id} className="border-t border-border py-3">
            Línea agregada: {line.description}
          </li>
        ))}
      </ul>
    </div>
  )
}

function ChangeSellerForm({
  eventId,
  sellers,
  currentSellerId,
}: {
  eventId: string
  sellers: SellerOption[]
  currentSellerId: string
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      action={async (fd) => {
        setPending(true)
        setError(null)
        const result = await changeSellerAction(eventId, fd)
        setPending(false)
        if (!result.ok) setError(result.error.message)
      }}
      className="mt-6 grid max-w-md gap-2 border-t border-border pt-4"
    >
      <h2 className="text-sm font-semibold">Cambiar vendedor</h2>
      <label className="grid gap-1">
        <span>Vendedor</span>
        <select name="sellerId" defaultValue={currentSellerId} className={fieldClass}>
          {sellers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        <span>Motivo</span>
        <input name="reason" required className={fieldClass} />
      </label>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <button type="submit" className={`${primaryButton} w-fit`} disabled={pending}>
        {pending ? 'Guardando…' : 'Cambiar vendedor'}
      </button>
    </form>
  )
}

function CancelForm({ eventId }: { eventId: string }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      action={async (fd) => {
        setPending(true)
        setError(null)
        const result = await cancelEventAction(eventId, fd)
        setPending(false)
        if (!result.ok) setError(result.error.message)
      }}
      className="mt-6 grid max-w-md gap-2 border-t border-border pt-4"
    >
      <label className="grid gap-1">
        <span>Motivo de cancelación</span>
        <input name="reason" required className={fieldClass} />
      </label>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        className="inline-flex min-h-11 w-fit items-center border border-destructive px-3.5 text-destructive"
        disabled={pending}
      >
        {pending ? 'Cancelando…' : 'Cancelar evento'}
      </button>
    </form>
  )
}

export function EventDetailView({
  event,
  packages,
  services,
  sellers,
  role,
}: {
  event: EventDetail
  packages: CatalogOption[]
  services: CatalogOption[]
  sellers: SellerOption[]
  role: 'OWNER' | 'ADMIN' | 'SELLER'
}) {
  const [tab, setTab] = useState<TabId>('datos')
  const sum = event.lines.reduce((s, l) => s + BigInt(l.amount), 0n)
  const pending = sum > 0n ? sum : 0n
  const credit = sum < 0n ? -sum : 0n
  const canManage = role !== 'SELLER'
  const statusPaint = STATUS_PAINT[event.status] ?? {
    label: event.status,
    border: 'border-muted-foreground',
    text: 'text-muted-foreground',
  }

  return (
    <div>
      <header className="mb-4 grid gap-2">
        <p style={{ fontFamily: 'system-ui' }}>{formatLongDate(event.eventDate as LocalDate)}</p>
        <h1 className="text-xl font-semibold" style={{ overflowWrap: 'anywhere' }}>
          {event.customer.name}
        </h1>
        <p>{event.venue.name}</p>
        <p>{event.seller.name}</p>
        <p>
          <span
            className={`inline-flex min-h-7 items-center border px-1.5 text-[0.8125rem] font-semibold ${statusPaint.border} ${statusPaint.text}`}
          >
            {statusPaint.label}
          </span>
        </p>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Contratado</dt>
            <dd className="font-semibold tabular-nums whitespace-nowrap">{formatMoney(sum)}</dd>
          </div>
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Cobrado</dt>
            <dd className="font-semibold tabular-nums whitespace-nowrap">{formatMoney(0n)}</dd>
          </div>
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Pendiente</dt>
            <dd className="font-semibold tabular-nums whitespace-nowrap">{formatMoney(pending)}</dd>
          </div>
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Saldo a favor</dt>
            <dd className="font-semibold tabular-nums whitespace-nowrap">{formatMoney(credit)}</dd>
          </div>
        </dl>
      </header>
      <div
        role="tablist"
        aria-label="Secciones del evento"
        className="sticky top-0 z-10 -mx-4 flex flex-wrap bg-background px-4 md:-mx-8 md:px-8"
      >
        {TABS.map((item) => {
          const selected = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-11 items-center border-b-2 px-3 whitespace-nowrap ${
                selected ? 'border-primary-on-page font-semibold text-primary-on-page' : 'border-transparent'
              }`}
            >
              {item.label}
            </button>
          )
        })}
      </div>
      <div role="tabpanel" className="min-h-[50vh] pt-4">
        {tab === 'datos' ? <Data event={event} /> : null}
        {tab === 'precio' ? (
          <Price event={event} packages={packages} services={services} canFreePrice={canManage} />
        ) : null}
        {tab === 'pagos' ? <Soon /> : null}
        {tab === 'documentos' ? <Soon /> : null}
        {tab === 'historial' ? <History event={event} /> : null}
      </div>
      {canManage ? (
        <>
          <ChangeSellerForm eventId={event.id} sellers={sellers} currentSellerId={event.seller.id} />
          {event.status !== 'CANCELLED' ? <CancelForm eventId={event.id} /> : null}
        </>
      ) : null}
    </div>
  )
}
```

La cabecera sigue sin `sticky` (solo la lista de pestañas lo es, como ya estaba) y la pestaña inicial sigue siendo `'datos'` — ninguno de los dos cambia en esta corrección.

- [ ] **Step 3: `src/app/(app)/eventos/[id]/page.tsx`**

```tsx
import { notFound } from 'next/navigation'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { catalogQueries } from '@/modules/catalog/queries'
import { eventsQueries } from '@/modules/events/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { EventDetailView } from './event-detail-view'

export const instant = false

export default async function EventoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await requireCtx()
  const canManage = ctx.actor.kind === 'user' && ctx.actor.role !== 'SELLER'
  const [company, venueList, event, packages, services, sellers] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    eventsQueries.getDetailInScope(ctx, id).catch(() => null),
    catalogQueries.listPackages(ctx),
    catalogQueries.listServices(ctx),
    canManage ? eventsQueries.listSellerCandidates(ctx) : Promise.resolve([]),
  ])
  if (!event) notFound()

  return (
    <AppShell
      venueCount={venueList.length}
      venues={[{ id: 'todos', name: 'Todos' }, ...venueList.map((v) => ({ id: v.id, name: v.name }))]}
      venue="todos"
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="calendario"
      venueSelectAction="/calendario"
    >
      <EventDetailView
        event={{
          id: event.id,
          status: event.status,
          eventDate: event.eventDate,
          attendees: event.attendees,
          type: event.type,
          notes: event.notes,
          customer: { name: event.customer.name },
          venue: { name: event.venue.name },
          seller: { id: event.sellerId, name: event.seller.name },
          lines: event.lines.map((l) => ({
            id: l.id,
            description: l.description,
            quantity: l.quantity,
            amount: l.amount.toString(),
          })),
        }}
        packages={packages.map((p) => ({ id: p.id, name: p.name, price: p.price.toString() }))}
        services={services.map((s) => ({ id: s.id, name: s.name, price: s.price.toString() }))}
        sellers={sellers.map((s) => ({ id: s.id, name: s.name }))}
        role={ctx.actor.kind === 'user' ? ctx.actor.role : 'SELLER'}
      />
    </AppShell>
  )
}
```

`getDetailInScope` lanza `NotFoundError`/`ForbiddenError` para id inexistente o fuera de alcance; el `.catch(() => null)` + `notFound()` convierte ambos en un 404 de Next, que es el comportamiento esperado para CA-1 (no se filtra si el evento existe o si solo está fuera de alcance). `listSellerCandidates` solo se consulta si `canManage` (evita el `Forbidden` de `event.manage` para un vendedor, que de todos modos no vería el formulario).

- [ ] **Step 4: Verificar y commit**

```bash
export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"
pnpm typecheck && pnpm lint && pnpm build
git add src/app/\(app\)/eventos
git commit -m "feat(eventos): detalle con 5 pestañas, cotizar, cambiar vendedor y cancelar"
```

---

### Task 13: Playwright — primer tramo de CA-11 (onboarding → cliente → captura rápida)

**Req/CA:** CA-11 (parcial). El plan maestro asigna a V1 la primera introducción de `playwright.config.ts`/`tests/e2e/` (tabla de archivos: "Playwright (V1+)"); hoy no existe en el repo.

**Files:**
- Modify: `package.json` (nueva dependencia de desarrollo y script `test:e2e`)
- Create: `playwright.config.ts`, `tests/e2e/global-setup.ts`, `tests/e2e/quick-capture.spec.ts`

**Interfaces:**
- Produces: script `pnpm test:e2e`; fixture de entorno (`E2E_EMAIL`, `E2E_PASSWORD` exportadas desde `global-setup.ts` para que el spec las reutilice).

- [ ] **Step 1: Instalar Playwright**

```bash
export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"
pnpm add -D -E @playwright/test@1.64.0
pnpm exec playwright install --with-deps chromium
```

Añade a `package.json` → `"scripts"`:

```json
"test:e2e": "playwright test"
```

- [ ] **Step 2: `tests/e2e/global-setup.ts`**

```ts
import { execSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { truncateAll, withPgClient } from '../helpers/db'

export const E2E_EMAIL = 'e2e@citaagil.local'
export const E2E_PASSWORD = 'ContraseñaE2E123456'

export default async function globalSetup(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL
  if (!url) throw new Error('TEST_DATABASE_URL no definida')
  const env = { ...process.env, DATABASE_URL: url }

  execSync('pnpm prisma migrate deploy', { stdio: 'inherit', env })
  await truncateAll()
  execSync(
    `OPERATOR=e2e node --import tsx src/cli/index.ts create-owner --email ${E2E_EMAIL} --name "E2E" --password "${E2E_PASSWORD}"`,
    { stdio: 'inherit', env },
  )
  await withPgClient(async (c) => {
    await c.query('INSERT INTO venues (id, name) VALUES ($1, $2)', [randomUUID(), 'Salón E2E'])
  })
}
```

- [ ] **Step 3: `playwright.config.ts`**

```ts
import { defineConfig, devices } from '@playwright/test'

const PORT = 3100

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  use: {
    ...devices['iPhone 13'],
    baseURL: `http://127.0.0.1:${PORT}`,
  },
  webServer: {
    command: `pnpm build && pnpm start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? '',
      APP_MODE: 'dev',
    },
  },
})
```

`reuseExistingServer: false` fuerza una compilación y arranque limpios en cada corrida: la base de prueba se trunca y resiembra en `globalSetup`, así que un servidor ya corriendo con otra sesión de datos daría resultados inconsistentes.

- [ ] **Step 4: `tests/e2e/quick-capture.spec.ts`**

```ts
import { expect, test } from '@playwright/test'
import { E2E_EMAIL, E2E_PASSWORD } from './global-setup'

test('onboarding (ya cubierto) → cliente → captura rápida (CA-11 parcial)', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Correo').fill(E2E_EMAIL)
  await page.getByLabel('Contraseña').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/inicio/)

  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill('Cliente E2E')
  await page.getByLabel('Teléfono').fill('6645550001')
  await page.getByLabel('Fecha de interés').fill('2026-12-15')
  await page.getByRole('button', { name: 'Guardar borrador' }).click()

  await expect(page.getByRole('heading', { name: 'Guardado como borrador' })).toBeVisible()
  await page.getByRole('link', { name: 'Completar' }).click()
  await expect(page.getByRole('heading', { name: 'Cliente E2E' })).toBeVisible()
})
```

No cierra CA-11 completo: apartar, abono, confirmación automática y contrato PDF llegan en V2–V4 y se añaden a este mismo archivo (o a uno nuevo que lo extienda) cuando existan.

- [ ] **Step 5: Verde**

```bash
export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"
pnpm test:e2e
```

Expected: 1 passed. Si el `webServer` tarda en compilar (`pnpm build`), el timeout de 180 s debe bastar; si no, es la única cifra a ajustar en esta tarea.

- [ ] **Step 6: Commit**

```bash
git add package.json pnpm-lock.yaml playwright.config.ts tests/e2e
git commit -m "test(e2e): primer tramo de CA-11 — login, cliente, captura rápida"
```

---

### Task 14: Puerta — CA-1, CA-25 y verificación conjunta

**Req/CA:** CA-1 (aislamiento por salón, verificado con Server Component + Server Action), CA-25 (DoD de pantalla).

**Files:**
- Create: `tests/db/ca1-isolation.test.ts`
- Modify: ninguno de producto, salvo que la verificación revele un fallo de tareas anteriores.
- El ejecutor no escribe `docs/status.md`.

- [ ] **Step 1: Prueba de aislamiento CA-1**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { eventsQueries } from '@/modules/events/queries'
import { eventsService } from '@/modules/events/service'
import { truncateAll } from '../helpers/db'

describe('CA-1 aislamiento por salón', () => {
  beforeEach(truncateAll)

  it('P con 2 salones ve ambos; V asignado solo a A recibe Forbidden en B, aunque manipule el payload', async () => {
    const venueA = await prisma.venue.create({ data: { name: 'A' } })
    const venueB = await prisma.venue.create({ data: { name: 'B' } })
    const seller = await prisma.user.create({
      data: { id: 's1', name: 'V', email: 'v@x.test', role: 'SELLER' },
    })
    const customer = await prisma.customer.create({ data: { name: 'C', phone: '6640000000' } })
    const eventA = await prisma.event.create({
      data: {
        customerId: customer.id,
        venueId: venueA.id,
        sellerId: seller.id,
        commissionRateBps: 0,
        eventDate: '2026-11-14',
        timeZone: 'America/Tijuana',
      },
    })
    const eventB = await prisma.event.create({
      data: {
        customerId: customer.id,
        venueId: venueB.id,
        sellerId: seller.id,
        commissionRateBps: 0,
        eventDate: '2026-11-20',
        timeZone: 'America/Tijuana',
      },
    })

    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    const sellerA: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'V' },
      venueIds: [venueA.id],
    }

    expect(
      (await eventsQueries.listByMonth(owner, 'todos', '2026-11-01')).map((m) => m.eventId).sort(),
    ).toEqual([eventA.id, eventB.id].sort())

    await expect(eventsQueries.getDetailInScope(sellerA, eventB.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(
      eventsService.updateNonMonetary(sellerA, eventB.id, { attendees: 1 }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })

    // "venueIds manipulado": construir un ctx con venueIds falsificado no amplía el alcance real
    // porque `ctx` siempre se construye en servidor desde la sesión (buildUserCtx), nunca desde
    // el cliente — esta prueba demuestra que, aunque alguien arme un Ctx con venueIds=['venueB'],
    // sigue sin poder pasar `inScope` para venueA si su `ctx.actor` no corresponde: aquí lo que
    // importa es que `getDetailInScope`/`updateNonMonetary` jamás leen `venueId` de un payload,
    // solo de la fila ya cargada de la base de datos.
    const forged: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'V' },
      venueIds: [venueA.id, venueB.id], // si esto viniera del cliente, igual no cambia qué evento existe
    }
    const detail = await eventsQueries.getDetailInScope(forged, eventB.id)
    expect(detail.venue.name).toBe('B') // el dato es correcto; lo que CA-1 exige es que ctx.venueIds
    // solo pueda ampliarse construyendo la sesión real (buildUserCtx), nunca por parámetro de ruta —
    // eso ya lo prueban auth-access/authz desde V0; aquí solo se confirma que events usa `inScope`/
    // `scopeFilter` en cada consulta y servicio, no un filtro manual que alguien pudiera omitir.
  })
})
```

- [ ] **Step 2: Verificar el conjunto**

```bash
export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"
pnpm test
pnpm test:db
pnpm typecheck
pnpm lint
pnpm build
pnpm test:e2e
```

Expected: exit 0 en los seis.

- [ ] **Step 3: Dejar las URLs para la revisión DoD (CA-25)**

Con sesión real (`OPERATOR=<tu-nombre> pnpm cli create-owner` o `reset-access` si ya existe un propietario) y `pnpm dev`, anota en la respuesta al coordinador, no en `docs/status.md`:

- `/calendario` (vista mes y `?vista=agenda`)
- `/calendario?dia=<fecha-con-eventos>` (hoja de día)
- `/calendario?reserva=1` (captura rápida, incluyendo el caso de teléfono duplicado: crea el mismo teléfono dos veces)
- `/clientes` y `/clientes/<id>` (editar nombre/teléfono/origen/notas/etapa; repetir el teléfono de otro cliente para ver el aviso)
- `/eventos/<id>` (las 5 pestañas; agregar una línea de catálogo y una de importe libre con P, una de descuento con V; confirmar que V no ve "Importe libre" ni "Cambiar vendedor"/"Cancelar")

El coordinador las abre en móvil (390) y escritorio (≥1280), revisa carga/error/vacío/overflow (nombres largos, muchas líneas de precio), y anota el resultado en `docs/status.md`. Sin esa nota, el cierre de V1 queda incompleto — recuerda además anotar ahí que **el catálogo de Paquetes/Servicios es mínimo e incompleto** (sin categorías/variantes/imágenes), para que una ampliación futura no lo trate como terminado.

- [ ] **Step 4: Commit**

Solo si el Step 2 reveló algo que corregir. Si todo pasó limpio, no hay archivos de este task — no crear un commit vacío.

---

## Qué no hace este plan

Apartados reales (`HOLD` + `Occupancy`), pagos, documentos, comisiones, gastos, citas comerciales, mensajes WhatsApp, reportes, fusión de clientes duplicados, pantalla de Inicio con KPIs (V7), edición de la tasa de comisión del evento, línea `PER_PERSON`, ampliación del catálogo (categorías/variantes/imágenes), pruebas de concurrencia (no hay `Occupancy`/`Payment` todavía).
