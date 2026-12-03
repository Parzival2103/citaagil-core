# Visibilidad del vendedor — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un vendedor solo ve y edita el detalle de los eventos y citas que tiene asignados; en el mismo salón, lo de un compañero le llega como fila de ocupación.

**Architecture:** `eventVisibility` y `appointmentVisibility` clasifican cada registro en `full`, `row` o `none` antes de salir del módulo. Las listas del calendario, de Inicio y de la ficha devuelven esa unión. `lockEventInScope` rechaza la mutación de un evento ajeno. La descarga de un PDF o comprobante ajeno responde como si no existiera. Sin migración.

**Tech Stack:** Next.js 16 (App Router, Server Components), TypeScript, Prisma 7.10.0, Vitest (`unit` y `db`).

**Diseño:** `docs/superpowers/specs/2026-12-02-visibilidad-vendedor-design.md` (léelo completo antes de empezar). Aprobado por el usuario el 2026-12-02.

## Global Constraints

Todas las tareas las cumplen sin repetirlas. Valores copiados del diseño y de `AGENTS.md`.

- Una instalación = una empresa. Sin `tenant_id`, sin `isDemo`, sin feature flags comerciales.
- `ctx` solo desde la sesión en servidor. `authorize(ctx, action, venueId?)` en cada vía. Nunca confiar en `venueIds` del cliente.
- `src/modules/<m>` no importa `service.ts` de otro módulo. `visibility.ts` solo usa `Ctx` y el registro ya leído.
- Dinero: `bigint` centavos. Esta entrega no calcula importes. Tiempo: solo `src/lib/time`. Prohibido `new Date(y, m, d)`.
- `Event.sellerId` es `String` obligatorio en Prisma. No hay rama para `sellerId` nulo.
- El actor `kind: 'system'` no se recorta: `eventVisibility` le devuelve `full` y `assertEventDetail` regresa sin lanzar.
- UI en español, táctil ≥ 44 px, tokens semánticos, nunca éxito antes de confirmar en servidor (D-25).
- Textos de error ya existentes, sin inventar otros: «No tienes permiso para esta acción», «Documento no encontrado», «Comprobante no encontrado», «Este salón está fuera de tu alcance».
- Prisma 7.10.0 exacto. **Sin migración.** No se edita `prisma/`.
- El ejecutor no edita el spec `2026-10-12-*`, `docs/decisions.md`, `docs/status.md`, el índice maestro ni `AGENTS.md`. Eso es la Task 0. No abre PR, no hace merge y no crea etiquetas.
- Rama: `cursor/visibilidad-vendedor`, desde `main` actualizado. Un commit al final de cada tarea. Mensajes `feat|fix|test|docs(scope): …`. Sin secretos.
- No entra: ficha del cliente como tal (el cliente sigue visible), Reportes, Cobros, Comisiones, Mensajes, la página pública, avisos al grupo.
- Comandos: `pnpm exec vitest run --project unit <archivo>` y `pnpm exec vitest run --project db <archivo>`. Las pruebas de base usan el PostgreSQL del proyecto de pruebas, nunca el contenedor `citaagil-postgres-1` (puerto 5433).

## Estructura de archivos

| Archivo | Acción | Responsabilidad |
|---|---|---|
| `src/modules/events/visibility.ts` | crear | `eventVisibility`, `assertEventDetail`, `scheduleTitle`, tipo `EventScheduleItem` |
| `src/modules/events/lock.ts` | modificar | El candado trae `sellerId` y llama `assertEventDetail` |
| `src/modules/events/queries.ts` | modificar | Listas y `getDetailInScope` devuelven la unión; `listHistory` niega la fila |
| `src/modules/scheduling/queries.ts` | modificar | La ocupación del calendario no lleva el cliente si es fila |
| `src/modules/scheduling/status-paint.ts` | modificar | `includeOnCalendar` para pintar vencido y cancelado solo en fila |
| `src/modules/appointments/access.ts` | modificar | `appointmentVisibility`; la lista ya no esconde las citas del compañero |
| `src/modules/appointments/queries.ts` | modificar | Presenta fila o detalle; `getForView` devuelve la unión |
| `src/modules/customers/queries.ts` | modificar | Los eventos de la ficha salen como `EventScheduleItem` |
| `src/modules/payments/queries.ts` | modificar | `forEvent` niega la fila; `listForCustomer` solo abonos con detalle completo |
| `src/modules/documents/queries.ts` | modificar | `forEvent` niega la fila |
| `src/usecases/document-access.ts` | modificar | Descarga y reintento ajenos: «Documento no encontrado» |
| `src/usecases/open-payment-proof.ts` | modificar | Comprobante ajeno: «Comprobante no encontrado» |
| `src/app/(app)/calendario/page.tsx` | modificar | Título = vendedor en la fila; vencido y cancelado ajenos se ven |
| `src/app/(app)/(v0)/inicio/home-sections.tsx` | modificar | Mismo título en próximas citas y próximos eventos |
| `src/app/(app)/eventos/[id]/event-row-view.tsx` | crear | Página de la fila, sin pestañas |
| `src/app/(app)/eventos/[id]/page.tsx` | modificar | Si es fila, no carga historial, precio, abonos ni documentos |
| `src/app/(app)/citas/[id]/page.tsx` | modificar | Igual para la cita ajena |
| `src/app/(app)/citas/appointment-list.tsx` | modificar | La fila no muestra el cliente |
| `src/app/(app)/clientes/[id]/page.tsx` | modificar | Meta con vendedor; «Registrar pago» solo hacia un evento propio |
| `tests/unit/event-visibility.test.ts` | crear | Clasificación de eventos |
| `tests/unit/appointment-visibility.test.ts` | crear | Clasificación de citas |
| `tests/unit/calendar-row.test.ts` | crear | Qué estado entra al calendario |
| `tests/db/event-visibility.test.ts` | crear | Listas, ficha, guardado, PDF y comprobante |
| `tests/db/events-queries.test.ts` | modificar | El compañero ya no recibe `customerName` |
| `tests/db/appointments-queries.test.ts` | modificar | El vendedor ve la cita del compañero como fila |
| `docs/funciones/eventos-y-cotizaciones.md`, `docs/funciones/citas.md`, `docs/qa/permisos.md` | modificar | Task 8, citando §4.2 r28 |

---

### Task 0 (coordinador): parche del spec r28 y D-34

Lo hace el coordinador. El ejecutor no lo toca. Debe estar hecho antes de la Task 8. El usuario ya aprobó el diseño el 2026-12-02.

**Files:**
- Modify: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (línea 3, fila `r28`, §4.2, §4.3)
- Modify: `docs/decisions.md` (fila D-34)
- Modify: `docs/superpowers/specs/2026-12-02-visibilidad-vendedor-design.md` (línea de estado)

- [ ] **Step 1: fila de revisión.** Después de la fila `r27`, agrega:

```markdown
| r28 | 2026-12-02 | Visibilidad del vendedor, aprobada por el usuario el 2026-12-02 con `docs/superpowers/specs/2026-12-02-visibilidad-vendedor-design.md`. Precisa §4.2 y §4.3: el detalle completo de un evento o una cita es del propietario, del administrador en sus salones y del vendedor asignado; otro vendedor del mismo salón ve una fila (salón, fecha, horario, estado y vendedor) sin cliente ni dinero. Agrega D-34. Sin migración. No agrega CA-xx. |
```

En la línea 3, antepone `r28 — el vendedor asignado es quien ve el detalle del evento y de la cita; el compañero del salón ve una fila (D-34); ` al resumen que hoy empieza con `r27 —`.

En el diseño, cambia `**Estado:** borrador para revisión del usuario` por `**Estado:** aprobado por el usuario el 2026-12-02`.

- [ ] **Step 2: decisión.** En `docs/decisions.md`, después de D-33:

```markdown
| D-34 | El detalle de un evento o una cita lo ven el propietario, el administrador del salón y el vendedor asignado. Otro vendedor del mismo salón solo ve la fila de ocupación (salón o cita, fecha, horario, estado y vendedor), en calendario, Inicio y ficha, sin cliente ni dinero, y no puede editarlo. | Que un compañero con el mismo salón abra, cotice o cobre un evento ajeno. | §4.2, §4.3 |
```

- [ ] **Step 3: §4.2.** Después de la viñeta de citas sin salón, agrega:

```markdown
- Eventos y citas (r28, D-34): el detalle completo lo ven P, A en el salón y el vendedor cuyo `sellerId` es el suyo. Otro vendedor del mismo salón recibe una fila: salón, fecha, horario, estado y nombre del vendedor; en la cita, fecha, hora, salón si hay, estado y vendedor. Esa fila no lleva cliente, tipo, notas, asistentes, precio, abonos ni documentos. Sale en el calendario, en Inicio y en la ficha del cliente. En calendario e Inicio, P, A y el vendedor asignado siguen sin ver vencido ni cancelado; el compañero sí los ve, dentro de las fechas que esa pantalla ya consulta. Abrir la dirección de un ajeno muestra la fila, sin pestañas ni acciones. Mutarlo responde «No tienes permiso para esta acción». Un PDF o recibo ajeno responde «Documento no encontrado»; un comprobante ajeno, «Comprobante no encontrado». Fuera del salón no se revela el registro.
```

- [ ] **Step 4: §4.3.** Después del párrafo que termina en «sin archivar», agrega:

```markdown
Desde r28 (D-34), cada ✔ del vendedor en eventos, precio, apartado, abono y documentos vale solo si `sellerId` es el suyo. Si el salón es suyo y el asignado es otro, ve la fila de §4.2 y no edita. P y A no cambian.
```

En la fila «Citas de otros vendedores; anular aviso de solapamiento (motivo)», la celda del vendedor pasa de `—` a `Fila de solo lectura (§4.2); no edita`.

---

### Task 1: Clasificación del evento

**Files:**
- Create: `src/modules/events/visibility.ts`
- Test: `tests/unit/event-visibility.test.ts`

**Interfaces:**
- Consumes: `Ctx` de `src/lib/authz.ts`, `ForbiddenError` de `src/lib/errors.ts`.
- Produces:
  - `export type DetailAccess = 'full' | 'row' | 'none'`
  - `export type EventScheduleItem = { visibility: 'full'; eventId: string; customerName: string; sellerName: string; venueName: string; eventDate: string; status: EventStatus; startLocal: string | null; endLocal: string | null; endsNextDay: boolean } | { visibility: 'row'; eventId: string; sellerName: string; venueName: string; eventDate: string; status: EventStatus; startLocal: string | null; endLocal: string | null; endsNextDay: boolean }`
  - `export function eventVisibility(ctx: Ctx, event: { venueId: string; sellerId: string }): DetailAccess`
  - `export function assertEventDetail(ctx: Ctx, event: { venueId: string; sellerId: string }): void`
  - `export function scheduleTitle(item: EventScheduleItem): string`

- [ ] **Step 1: Write the failing test**

Crea `tests/unit/event-visibility.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { ForbiddenError } from '@/lib/errors'
import type { Ctx } from '@/lib/authz'
import { assertEventDetail, eventVisibility, scheduleTitle } from '@/modules/events/visibility'

const event = { venueId: 'v1', sellerId: 'seller-a' }
const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const adminIn: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: ['v1'] }
const adminOut: Ctx = { actor: { kind: 'user', id: 'a2', role: 'ADMIN', name: 'A2' }, venueIds: ['v2'] }
const assigned: Ctx = {
  actor: { kind: 'user', id: 'seller-a', role: 'SELLER', name: 'Ana' },
  venueIds: ['v1'],
}
const peer: Ctx = {
  actor: { kind: 'user', id: 'seller-b', role: 'SELLER', name: 'Bea' },
  venueIds: ['v1'],
}
const otherVenue: Ctx = {
  actor: { kind: 'user', id: 'seller-b', role: 'SELLER', name: 'Bea' },
  venueIds: ['v2'],
}
const system: Ctx = { actor: { kind: 'system', name: 'worker' }, venueIds: 'ALL' }

describe('eventVisibility (D-34)', () => {
  it('completo para propietario, administrador del salón, vendedor asignado y sistema', () => {
    expect(eventVisibility(owner, event)).toBe('full')
    expect(eventVisibility(adminIn, event)).toBe('full')
    expect(eventVisibility(assigned, event)).toBe('full')
    expect(eventVisibility(system, event)).toBe('full')
  })

  it('fila para el compañero del mismo salón', () => {
    expect(eventVisibility(peer, event)).toBe('row')
  })

  it('nada fuera del salón', () => {
    expect(eventVisibility(adminOut, event)).toBe('none')
    expect(eventVisibility(otherVenue, event)).toBe('none')
  })

  it('assertEventDetail deja pasar al asignado y rechaza al compañero', () => {
    expect(() => assertEventDetail(assigned, event)).not.toThrow()
    expect(() => assertEventDetail(system, event)).not.toThrow()
    expect(() => assertEventDetail(peer, event)).toThrow(ForbiddenError)
    try {
      assertEventDetail(peer, event)
    } catch (error) {
      expect((error as Error).message).toBe('No tienes permiso para esta acción')
    }
  })

  it('el título de la fila es el vendedor y el del detalle es el cliente', () => {
    expect(
      scheduleTitle({
        visibility: 'row',
        eventId: 'e',
        sellerName: 'Ana',
        venueName: 'Salón',
        eventDate: '2026-12-02',
        status: 'HOLD',
        startLocal: null,
        endLocal: null,
        endsNextDay: false,
      }),
    ).toBe('Ana')
    expect(
      scheduleTitle({
        visibility: 'full',
        eventId: 'e',
        customerName: 'Cliente',
        sellerName: 'Ana',
        venueName: 'Salón',
        eventDate: '2026-12-02',
        status: 'HOLD',
        startLocal: null,
        endLocal: null,
        endsNextDay: false,
      }),
    ).toBe('Cliente')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run --project unit tests/unit/event-visibility.test.ts`

Expected: FAIL, no se encuentra `@/modules/events/visibility`.

- [ ] **Step 3: Write minimal implementation**

Crea `src/modules/events/visibility.ts`:

```ts
import type { EventStatus } from '@/generated/prisma/enums'
import { inScope, type Ctx } from '@/lib/authz'
import { ForbiddenError } from '@/lib/errors'

export type DetailAccess = 'full' | 'row' | 'none'

type ScheduleBase = {
  eventId: string
  sellerName: string
  venueName: string
  eventDate: string
  status: EventStatus
  startLocal: string | null
  endLocal: string | null
  endsNextDay: boolean
}

export type EventScheduleItem =
  | (ScheduleBase & { visibility: 'full'; customerName: string })
  | (ScheduleBase & { visibility: 'row' })

/** D-34. El sistema no se recorta. Fuera del salón es `none` aunque el rol sea propietario de otro alcance. */
export function eventVisibility(
  ctx: Ctx,
  event: { venueId: string; sellerId: string },
): DetailAccess {
  if (ctx.actor.kind === 'system') return 'full'
  if (!inScope(ctx, event.venueId)) return 'none'
  if (ctx.actor.role !== 'SELLER') return 'full'
  return ctx.actor.id === event.sellerId ? 'full' : 'row'
}

/** Después del alcance. El compañero recibe el texto genérico, no «fuera de tu alcance». */
export function assertEventDetail(ctx: Ctx, event: { venueId: string; sellerId: string }): void {
  if (ctx.actor.kind === 'system') return
  if (eventVisibility(ctx, event) !== 'full') throw new ForbiddenError()
}

export function scheduleTitle(item: EventScheduleItem): string {
  return item.visibility === 'full' ? item.customerName : item.sellerName
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run --project unit tests/unit/event-visibility.test.ts`

Expected: PASS, 5 pruebas.

- [ ] **Step 5: Commit**

```bash
git add src/modules/events/visibility.ts tests/unit/event-visibility.test.ts
git commit -m "test(eventos): clasificación de visibilidad del vendedor"
```

---

### Task 2: Listas del calendario y de Inicio

**Files:**
- Modify: `src/modules/events/queries.ts`
- Modify: `src/modules/scheduling/queries.ts` (`listEventOccupancies`)
- Modify: `src/modules/scheduling/status-paint.ts`
- Modify: `src/app/(app)/calendario/page.tsx`
- Modify: `src/app/(app)/(v0)/inicio/home-sections.tsx`
- Modify: `tests/db/events-queries.test.ts`
- Create: `tests/unit/calendar-row.test.ts`
- Test: `tests/db/event-visibility.test.ts` (solo las lecturas de lista; el resto de ese archivo llega en Tasks 4 a 6)

**Interfaces:**
- Consumes: `eventVisibility`, `scheduleTitle`, `EventScheduleItem` de Task 1.
- Produces: `eventsQueries.listOnDate`, `listByMonth` y `listAgenda` devuelven `EventScheduleItem[]`. `CalendarMarker` desaparece. `listEventOccupancies` devuelve `label` (cliente o vendedor) y `visibility`, y ya no expone el nombre del cliente en una fila. `includeOnCalendar(item: { visibility: 'full' | 'row'; status: EventStatus }): boolean`.

- [ ] **Step 1: Write the failing test**

Crea `tests/unit/calendar-row.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { includeOnCalendar } from '@/modules/scheduling/status-paint'

describe('includeOnCalendar (D-9)', () => {
  it('el detalle completo sigue sin pintar vencido ni cancelado', () => {
    expect(includeOnCalendar({ visibility: 'full', status: 'CANCELLED' })).toBe(false)
    expect(includeOnCalendar({ visibility: 'full', status: 'EXPIRED' })).toBe(false)
    expect(includeOnCalendar({ visibility: 'full', status: 'HOLD' })).toBe(true)
  })

  it('la fila pinta también vencido y cancelado', () => {
    expect(includeOnCalendar({ visibility: 'row', status: 'CANCELLED' })).toBe(true)
    expect(includeOnCalendar({ visibility: 'row', status: 'EXPIRED' })).toBe(true)
    expect(includeOnCalendar({ visibility: 'row', status: 'DRAFT' })).toBe(true)
  })
})
```

En `tests/db/event-visibility.test.ts`, crea el archivo con semilla de dos vendedores y esta prueba (el archivo crece en las tareas siguientes; no borres lo que ya esté):

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { eventsQueries } from '@/modules/events/queries'
import { truncateAll } from '../helpers/db'

async function seed() {
  const venue = await prisma.venue.create({ data: { name: 'Jardín' } })
  const ana = await prisma.user.create({
    data: { id: 'ana', name: 'Ana', email: 'ana@x.test', role: 'SELLER' },
  })
  const bea = await prisma.user.create({
    data: { id: 'bea', name: 'Bea', email: 'bea@x.test', role: 'SELLER' },
  })
  const customer = await prisma.customer.create({
    data: { name: 'Cliente Secreto', phone: '6641111111' },
  })
  const event = await prisma.event.create({
    data: {
      customerId: customer.id,
      venueId: venue.id,
      sellerId: ana.id,
      commissionRateBps: 0,
      eventDate: '2026-12-02',
      startLocal: '16:00',
      endLocal: '23:00',
      timeZone: 'America/Tijuana',
      status: 'HOLD',
      type: 'Boda',
      notes: 'Nota interna',
      attendees: 80,
    },
  })
  const peer: Ctx = {
    actor: { kind: 'user', id: bea.id, role: 'SELLER', name: 'Bea' },
    venueIds: [venue.id],
  }
  const assigned: Ctx = {
    actor: { kind: 'user', id: ana.id, role: 'SELLER', name: 'Ana' },
    venueIds: [venue.id],
  }
  return { venue, customer, event, peer, assigned }
}

describe('fila de ocupación en listas (D-34)', () => {
  beforeEach(truncateAll)

  it('el compañero recibe salón, fecha, horario, estado y vendedor, sin cliente', async () => {
    const { event, peer, assigned } = await seed()
    const rows = await eventsQueries.listOnDate(peer, 'todos', '2026-12-02')
    expect(rows).toEqual([
      {
        visibility: 'row',
        eventId: event.id,
        sellerName: 'Ana',
        venueName: 'Jardín',
        eventDate: '2026-12-02',
        status: 'HOLD',
        startLocal: '16:00',
        endLocal: '23:00',
        endsNextDay: false,
      },
    ])
    expect(JSON.stringify(rows)).not.toContain('Cliente Secreto')
    const own = await eventsQueries.listOnDate(assigned, 'todos', '2026-12-02')
    expect(own[0]).toMatchObject({ visibility: 'full', customerName: 'Cliente Secreto' })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run --project unit tests/unit/calendar-row.test.ts`

Expected: FAIL, `includeOnCalendar` no existe.

Run: `pnpm exec vitest run --project db tests/db/event-visibility.test.ts`

Expected: FAIL, la fila todavía trae `customerName` o no trae `visibility`.

- [ ] **Step 3: Write minimal implementation**

En `src/modules/scheduling/status-paint.ts`, después de `calendarKindOf`:

```ts
/** D-9: vencido y cancelado solo se pintan cuando el registro ya es fila de un compañero. */
export function includeOnCalendar(item: {
  visibility: 'full' | 'row'
  status: EventStatus
}): boolean {
  if (item.visibility === 'row') return true
  return calendarKindOf(item.status) !== null
}
```

En `src/modules/events/queries.ts`:

- Importa `eventVisibility` y `EventScheduleItem` desde `./visibility`.
- Borra el tipo `CalendarMarker`.
- Agrega este mapeo y úsalo en `listOnDate`, `listByMonth` y `listAgenda`. Las tres incluyen `seller: { select: { name: true } }` además de `customer` y `venue`.

```ts
const SCHEDULE_STATUSES = ['EXPIRED', 'CANCELLED'] as const satisfies readonly EventStatus[]

function calendarStatusWhere(ctx: Ctx) {
  const usual = { status: { in: [...CALENDAR_STATUSES] } }
  if (ctx.actor.kind !== 'user' || ctx.actor.role !== 'SELLER') return usual
  return {
    OR: [
      usual,
      {
        status: { in: [...SCHEDULE_STATUSES] },
        OR: [{ sellerId: { not: ctx.actor.id } }],
      },
    ],
  }
}

function presentSchedule(
  ctx: Ctx,
  row: {
    id: string
    venueId: string
    sellerId: string
    eventDate: string
    status: EventStatus
    startLocal: string | null
    endLocal: string | null
    endsNextDay: boolean
    customer: { name: string }
    venue: { name: string }
    seller: { name: string }
  },
): EventScheduleItem | null {
  const access = eventVisibility(ctx, row)
  if (access === 'none') return null
  const base = {
    eventId: row.id,
    sellerName: row.seller.name,
    venueName: row.venue.name,
    eventDate: row.eventDate,
    status: row.status,
    startLocal: row.startLocal,
    endLocal: row.endLocal,
    endsNextDay: row.endsNextDay,
  }
  if (access === 'row') return { visibility: 'row', ...base }
  return { visibility: 'full', ...base, customerName: row.customer.name }
}
```

Sustituye el `where.status` de las tres listas por `...calendarStatusWhere(ctx)` dentro del `AND` que ya arma `venueScopeAnd`. El `include` pasa a traer `customer`, `venue` y `seller` con `select: { name: true }`. El retorno es `(await findMany).flatMap((row) => { const item = presentSchedule(ctx, row); return item ? [item] : [] })`.

`listOnDate` ya no devuelve solo `{ eventId, customerName, status, venueName }`. Devuelve `EventScheduleItem`.

En `tests/db/events-queries.test.ts`, el caso «combinan selector de salón» espera un objeto con `customerName` para un vendedor `s3` que no es el `sellerId` `u1`. Cámbialo a `visibility: 'row'`, `sellerName: 'Vendedor'`, `eventDate: '2026-11-14'`, `startLocal: null`, `endLocal: null`, `endsNextDay: false`, sin `customerName`. El caso del propietario sigue esperando los estados `COMPLETED`, `CONFIRMED`, `DRAFT` y `HOLD`, ahora con `visibility: 'full'`.

En `listEventOccupancies` (`src/modules/scheduling/queries.ts`), el SQL selecciona también `e.seller_id` y `u.name AS seller_name` con `JOIN users u ON u.id = e.seller_id`. El tipo `EventOccupancyRow` queda:

```ts
export type EventOccupancyRow = {
  eventId: string
  status: EventStatus
  visibility: 'full' | 'row'
  label: string
  venueName: string
  eventDate: LocalDate
  dates: LocalDate[]
}
```

`label` es `seller_name` si `eventVisibility` es `row`, y `customer_name` si es `full`. No pongas `customer_name` en el objeto cuando es `row`.

En `src/app/(app)/calendario/page.tsx`:

- Importa `includeOnCalendar` y `scheduleTitle`.
- Donde arma la hoja del día, deja entrar el evento si `includeOnCalendar(e)` y usa `title: scheduleTitle(e)`. El detalle sigue `estado · salón`. Para un vencido o cancelado en fila, el estado es `EVENT_STATUS_PAINT[e.status].label` porque `calendarKindOf` devuelve `null`.
- En el mes, `list.push` usa `scheduleTitle(m)` solo si `includeOnCalendar(m)`.
- El resumen del día usa `occupancy.label` en vez de `occupancy.customerName`, y `scheduleTitle(marker)` en vez de `marker.customerName`.
- `loadCitas` se queda igual en esta tarea (las citas cambian en la Task 7).

En `UpcomingEventsSection` de `home-sections.tsx`, `rows` es `EventScheduleItem[]`. `key` y `href` usan `e.eventId`. `title` es `scheduleTitle(e)`. `date` es `e.eventDate`. `detail` es `e.venueName`. Si `calendarKindOf(e.status)` es `null`, `meta` es `EVENT_STATUS_PAINT[e.status].label`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run --project unit tests/unit/calendar-row.test.ts`

Expected: PASS.

Run: `pnpm exec vitest run --project db tests/db/event-visibility.test.ts tests/db/events-queries.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/events/queries.ts src/modules/scheduling/queries.ts src/modules/scheduling/status-paint.ts src/app/(app)/calendario/page.tsx "src/app/(app)/(v0)/inicio/home-sections.tsx" tests/unit/calendar-row.test.ts tests/db/event-visibility.test.ts tests/db/events-queries.test.ts
git commit -m "feat(eventos): la lista del compañero es una fila de ocupación"
```

---

### Task 3: Dirección del evento y lecturas de detalle

**Files:**
- Create: `src/app/(app)/eventos/[id]/event-row-view.tsx`
- Modify: `src/app/(app)/eventos/[id]/page.tsx`
- Modify: `src/modules/events/queries.ts` (`getDetailInScope`, `listHistory`)
- Modify: `src/modules/payments/queries.ts` (`forEvent`)
- Modify: `src/modules/documents/queries.ts` (`forEvent`)
- Test: `tests/db/event-visibility.test.ts`

**Interfaces:**
- Consumes: `eventVisibility`, `EventScheduleItem`.
- Produces: `getDetailInScope` devuelve `{ visibility: 'full'; event: EventoDePrisma } | (EventScheduleItem & { visibility: 'row' })`. `listHistory`, `paymentsQueries.forEvent` y `documentsQueries.forEvent` lanzan `ForbiddenError` con «No tienes permiso para esta acción» cuando el acceso es `row`.

- [ ] **Step 1: Write the failing test**

Agrega en `tests/db/event-visibility.test.ts`, dentro del mismo `describe`, usando la semilla de Task 2:

```ts
it('la dirección del compañero es la fila y el historial no sale', async () => {
  const { event, peer, assigned } = await seed()
  const row = await eventsQueries.getDetailInScope(peer, event.id)
  expect(row.visibility).toBe('row')
  if (row.visibility === 'row') expect(row.sellerName).toBe('Ana')
  expect(JSON.stringify(row)).not.toContain('Nota interna')
  await expect(eventsQueries.listHistory(peer, event.id)).rejects.toMatchObject({
    code: 'FORBIDDEN',
    message: 'No tienes permiso para esta acción',
  })
  const full = await eventsQueries.getDetailInScope(assigned, event.id)
  expect(full.visibility).toBe('full')
})

it('al cambiar el vendedor el detalle pasa al nuevo', async () => {
  const { venue, event, peer, assigned } = await seed()
  await prisma.user.create({
    data: { id: 'owner', name: 'Dueño', email: 'owner@x.test', role: 'OWNER' },
  })
  await prisma.userVenueAssignment.create({ data: { userId: 'bea', venueId: venue.id } })
  const owner: Ctx = {
    actor: { kind: 'user', id: 'owner', role: 'OWNER', name: 'Dueño' },
    venueIds: 'ALL',
  }
  const { eventsService } = await import('@/modules/events/service')
  await eventsService.changeSeller(owner, event.id, {
    sellerId: 'bea',
    reason: 'Pasa a Bea',
  })
  expect((await eventsQueries.getDetailInScope(peer, event.id)).visibility).toBe('full')
  expect((await eventsQueries.getDetailInScope(assigned, event.id)).visibility).toBe('row')
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run --project db tests/db/event-visibility.test.ts`

Expected: FAIL, `getDetailInScope` no tiene `visibility` o `listHistory` no rechaza.

- [ ] **Step 3: Write minimal implementation**

`getDetailInScope` incluye `seller: { select: { name: true } }`. Después de comprobar que el evento existe:

```ts
const access = eventVisibility(ctx, event)
if (access === 'none') throw new ForbiddenError('Este salón está fuera de tu alcance')
if (access === 'row') {
  return {
    visibility: 'row' as const,
    eventId: event.id,
    sellerName: event.seller.name,
    venueName: event.venue.name,
    eventDate: event.eventDate,
    status: event.status,
    startLocal: event.startLocal,
    endLocal: event.endLocal,
    endsNextDay: event.endsNextDay,
  }
}
return { visibility: 'full' as const, event }
```

Quita el `inScope` suelto: `eventVisibility` ya cubre el fuera de alcance.

`listHistory` selecciona `venueId` y `sellerId`. Si no hay evento, `NotFoundError('Evento')`. Si `eventVisibility` es `none`, `ForbiddenError('Este salón está fuera de tu alcance')`. Si es `row`, `ForbiddenError()`.

En `paymentsQueries.forEvent`, agrega `sellerId: true` al `select`. Después del `inScope`, si `eventVisibility(ctx, event) === 'row'` lanza `ForbiddenError()`.

En `documentsQueries.forEvent`, el `select` pasa a `{ venueId: true, sellerId: true }` y aplica las mismas dos ramas.

Crea `src/app/(app)/eventos/[id]/event-row-view.tsx`. Recibe el objeto `visibility: 'row'`. Muestra un enlace «Volver al calendario» (`/calendario`), el estado con `EVENT_STATUS_PAINT`, la fecha con `formatLongDate`, el horario si `startLocal` y `endLocal` existen (`16:00 a 23:00`, y «del día siguiente» si `endsNextDay`), el salón y el vendedor. No importes pestañas, formularios ni acciones. Usa `Page` y los tokens que ya usa el detalle (`text-muted-foreground`, `font-medium`). Botones y enlaces con `min-h-11`.

En `page.tsx`, después de `if (!event) notFound()`:

```tsx
if (event.visibility === 'row') {
  return (
    <Page>
      <EventRowView row={event} />
    </Page>
  )
}
const detail = event.event
```

El resto de la página, que hoy lee `event.id` y `event.status`, pasa a leer `detail`. No llames `listHistory`, `forEvent` de pagos ni documentos en la rama `row`: el `return` de arriba ya lo impide.

Los tests de `getDetailInScope` que leen `detail.venue` ahora leen `detail.event.venue` cuando `visibility` es `full`. Actualiza `tests/db/events-queries.test.ts` en el `expect(detail.venue)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run --project db tests/db/event-visibility.test.ts tests/db/events-queries.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/events/queries.ts src/modules/payments/queries.ts src/modules/documents/queries.ts "src/app/(app)/eventos/[id]/event-row-view.tsx" "src/app/(app)/eventos/[id]/page.tsx" tests/db/event-visibility.test.ts tests/db/events-queries.test.ts
git commit -m "feat(eventos): abrir un evento ajeno muestra solo la fila"
```

---

### Task 4: Mutaciones

**Files:**
- Modify: `src/modules/events/lock.ts`
- Modify: `src/usecases/document-access.ts` (`retryRender` nada más)
- Test: `tests/db/event-visibility.test.ts`

**Interfaces:**
- Consumes: `assertEventDetail` de Task 1.
- Produces: `LockedEvent` gana `sellerId: string`. `lockEventInScope` lanza `ForbiddenError` («No tienes permiso para esta acción») si el vendedor no es el asignado, después de rechazar el salón fuera de alcance con el texto de siempre.

- [ ] **Step 1: Write the failing test**

Agrega al describe de `tests/db/event-visibility.test.ts`:

```ts
it('el compañero no guarda datos y el evento queda igual', async () => {
  const { event, peer } = await seed()
  const { updateEventData } = await import('@/usecases/update-event-data')
  await expect(
    updateEventData(peer, event.id, { attendees: 10, notes: 'cambiado' }),
  ).rejects.toMatchObject({
    code: 'FORBIDDEN',
    message: 'No tienes permiso para esta acción',
  })
  const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
  expect(stored.notes).toBe('Nota interna')
  expect(stored.attendees).toBe(80)
})
```

`updateEventData(ctx, id, raw)` acepta `UpdateNonMonetaryInput`. `{ attendees: 10, notes: 'cambiado' }` es válido.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run --project db tests/db/event-visibility.test.ts`

Expected: FAIL, el guardado del compañero persiste o no lanza `FORBIDDEN`.

- [ ] **Step 3: Write minimal implementation**

En `lock.ts`, el SQL pasa a:

```ts
SELECT id, venue_id, seller_id, status::text AS status FROM events WHERE id = ${eventId} FOR UPDATE
```

`LockedEvent` suma `sellerId: string`. El mapeo usa `row.seller_id`.

Al final de `lockEventInScope`, después del `inScope` y antes del `return`:

```ts
assertEventDetail(ctx, locked)
```

Eso cubre datos, precio, apartado, abono, reprogramar, cancelar, confirmar, devolver y emitir, porque todos entran por `lockEventInScope`. El sistema regresa en `assertEventDetail` sin lanzar.

En `retryRender`, el `select` del documento incluye `event: { select: { venueId: true, sellerId: true } }`. Sustituye el `if (!doc || !inScope(...))` por:

```ts
if (!doc || eventVisibility(ctx, doc.event) !== 'full') throw new NotFoundError('Documento')
```

Así el reintento de un ajeno no llega al candado y no responde 403.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run --project db tests/db/event-visibility.test.ts tests/db/update-event-data.test.ts tests/db/hold-event.test.ts`

Expected: PASS. Si otra prueba de base esperaba que un vendedor distinto al asignado mutara un evento del mismo salón, actualiza esa prueba para usar al vendedor asignado o para esperar `FORBIDDEN`. No aflojes el candado.

- [ ] **Step 5: Commit**

```bash
git add src/modules/events/lock.ts src/usecases/document-access.ts tests/db/event-visibility.test.ts
git commit -m "fix(eventos): un vendedor no modifica el evento de un compañero"
```

---

### Task 5: Ficha del cliente y abonos

**Files:**
- Modify: `src/modules/customers/queries.ts` (`getWithEventsInScope`)
- Modify: `src/modules/payments/queries.ts` (`listForCustomer`)
- Modify: `src/app/(app)/clientes/[id]/page.tsx`
- Test: `tests/db/event-visibility.test.ts`

**Interfaces:**
- Consumes: `eventVisibility`, `EventScheduleItem`, `presentSchedule` no se exporta. Duplicar el mapeo aquí sería un segundo criterio: exporta `presentSchedule` desde `queries.ts` solo si la ficha puede recibirlo. Mejor: `getWithEventsInScope` arma `EventScheduleItem` llamando a `eventVisibility` con los mismos campos que `presentSchedule`. Mueve `presentSchedule` a `visibility.ts` y exportalo, para que la ficha y las listas usen una sola función. La firma es la de Task 2.
- Produces: `events` de la ficha es `EventScheduleItem[]`. `listForCustomer` omite abonos cuyo evento no es `full` para quien pregunta.

- [ ] **Step 1: Write the failing test**

Agrega:

```ts
it('la ficha no lista el abono del evento ajeno', async () => {
  const { venue, customer, event, peer } = await seed()
  await prisma.payment.create({
    data: {
      eventId: event.id,
      amount: 10000n,
      method: 'CASH',
      status: 'POSTED',
      paidAt: new Date('2026-12-02T18:00:00.000Z'),
      recordedAt: new Date('2026-12-02T18:00:00.000Z'),
      registeredById: 'ana',
    },
  })
  const { customersQueries } = await import('@/modules/customers/queries')
  const { paymentsQueries } = await import('@/modules/payments/queries')
  const ficha = await customersQueries.getWithEventsInScope(peer, customer.id)
  const shown = ficha.events.find((item) => item.eventId === event.id)
  expect(shown?.visibility).toBe('row')
  expect(JSON.stringify(shown)).not.toContain('Nota interna')
  expect(await paymentsQueries.listForCustomer(peer, customer.id)).toEqual([])
  expect(venue.name).toBe('Jardín')
})
```

Si `Payment` exige más columnas obligatorias, copia el `data` mínimo que ya usa `tests/db/post-payment.test.ts` o `tests/db/payments-queries.test.ts` para un abono `POSTED` en efectivo. No inventes columnas.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run --project db tests/db/event-visibility.test.ts`

Expected: FAIL, `listForCustomer` devuelve el abono o la ficha trae `notes`.

- [ ] **Step 3: Write minimal implementation**

Mueve `presentSchedule` a `src/modules/events/visibility.ts` y expórtalo. `queries.ts` lo importa. No dejes dos copias.

`getWithEventsInScope` deja de hacer `include: { venue }` sobre el evento entero. Usa `select` con `id`, `venueId`, `sellerId`, `eventDate`, `status`, `startLocal`, `endLocal`, `endsNextDay`, `venue: { select: { name: true } }`, `seller: { select: { name: true } }`. Mapea con `presentSchedule` y descarta `null`.

`listForCustomer` agrega al `select` del evento `venueId: true` y `sellerId: true`. En el `map`, si `eventVisibility(ctx, r.event) !== 'full'`, no incluyas esa fila (`flatMap`).

En `src/app/(app)/clientes/[id]/page.tsx`, la lista de eventos usa `event.eventId`, `event.venueName` y `EVENT_STATUS_PAINT[event.status].label`. Si `event.visibility === 'row'`, la meta suma ` · ${event.sellerName}` y, si hay horario, `event.startLocal`. No pintas notas ni precio.

`payHref`:

```ts
const payable = events.find((event) => event.visibility === 'full')
const payHref = payable ? `/eventos/${payable.eventId}` : '#nueva-reserva'
```

El botón vacío de Pagos usa `payHref`. Si no hay `payable`, su texto es «Nueva reserva» y no «Registrar pago».

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run --project db tests/db/event-visibility.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/events/visibility.ts src/modules/events/queries.ts src/modules/customers/queries.ts src/modules/payments/queries.ts "src/app/(app)/clientes/[id]/page.tsx" tests/db/event-visibility.test.ts
git commit -m "feat(clientes): la ficha no muestra abonos ni notas de un evento ajeno"
```

---

### Task 6: PDF, recibo y comprobante

**Files:**
- Modify: `src/usecases/document-access.ts` (`openDocument`)
- Modify: `src/usecases/open-payment-proof.ts`
- Test: `tests/db/event-visibility.test.ts`

**Interfaces:**
- Consumes: `eventVisibility`.
- Produces: sin firma nueva. `openDocument` y `openPaymentProof` lanzan `NotFoundError` cuando el acceso no es `full`.

- [ ] **Step 1: Write the failing test**

Agrega esta prueba. El rechazo ocurre antes de leer el disco, así que el PDF no tiene que existir:

```ts
it('el PDF y el comprobante ajenos responden como si no existieran', async () => {
  const { event, peer } = await seed()
  const payment = await prisma.payment.create({
    data: {
      eventId: event.id,
      amount: 10000n,
      method: 'CASH',
      paidAt: new Date('2026-12-02T18:00:00.000Z'),
      registeredById: 'ana',
    },
  })
  const template = await prisma.documentTemplate.findFirstOrThrow({
    where: { kind: 'RECEIPT', isActive: true },
  })
  const doc = await prisma.issuedDocument.create({
    data: {
      kind: 'RECEIPT',
      eventId: event.id,
      paymentId: payment.id,
      templateId: template.id,
      templateVersion: template.version,
      layoutVersion: template.layoutVersion,
      dataSnapshot: { prueba: true },
      folio: 'R-visibilidad-1',
      originalOf: `RECEIPT:${payment.id}`,
      issuedById: 'ana',
      renderStatus: 'READY',
      pdfPath: 'documents/no-existe.pdf',
      contentHash: 'abc',
    },
  })
  const proof = await prisma.paymentProof.create({
    data: {
      paymentId: payment.id,
      kind: 'PDF',
      path: 'proofs/no-existe.pdf',
      contentHash: 'abc',
      bytes: 4,
      uploadedById: 'ana',
      attachedAt: new Date('2026-12-02T18:00:00.000Z'),
    },
  })
  const { openDocument } = await import('@/usecases/document-access')
  const { openPaymentProof } = await import('@/usecases/open-payment-proof')
  await expect(openDocument(peer, doc.id)).rejects.toMatchObject({
    code: 'NOT_FOUND',
    message: 'Documento no encontrado',
  })
  await expect(openPaymentProof(peer, payment.id)).rejects.toMatchObject({
    code: 'NOT_FOUND',
    message: 'Comprobante no encontrado',
  })
  expect(proof.paymentId).toBe(payment.id)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run --project db tests/db/event-visibility.test.ts`

Expected: FAIL, el compañero descarga o el mensaje no es el de no encontrado.

- [ ] **Step 3: Write minimal implementation**

En `openDocument`, el `select` del evento incluye `sellerId: true`. Sustituye `if (!doc || !inScope(ctx, doc.event.venueId))` por:

```ts
if (!doc || eventVisibility(ctx, doc.event) !== 'full') throw new NotFoundError('Documento')
```

No leas el archivo si esa condición falla.

En `openPaymentProof`, el `select` anidado pasa a `event: { select: { venueId: true, sellerId: true } }`. Sustituye la condición de `inScope` por `eventVisibility(ctx, proof.payment.event) !== 'full'`, lanzando `NotFoundError('Comprobante')`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run --project db tests/db/event-visibility.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/usecases/document-access.ts src/usecases/open-payment-proof.ts tests/db/event-visibility.test.ts
git commit -m "fix(documentos): un evento ajeno no entrega el PDF ni el comprobante"
```

---

### Task 7: Citas

**Files:**
- Modify: `src/modules/appointments/access.ts`
- Modify: `src/modules/appointments/queries.ts`
- Modify: `src/app/(app)/citas/[id]/page.tsx`
- Modify: `src/app/(app)/citas/appointment-list.tsx`
- Modify: `src/app/(app)/(v0)/inicio/home-sections.tsx` (`UpcomingAppointmentsSection`)
- Modify: `src/app/(app)/calendario/page.tsx` (`loadCitas`)
- Modify: `src/app/(app)/clientes/[id]/page.tsx` (lista de citas)
- Modify: `tests/db/appointments-queries.test.ts`
- Create: `tests/unit/appointment-visibility.test.ts`

**Interfaces:**
- Consumes: nada de eventos salvo el mismo criterio `full | row | none`.
- Produces:
  - `export function appointmentVisibility(ctx: Ctx, appt: { venueId: string | null; sellerId: string }, inScopeOrShared: boolean): DetailAccess`
  - `appointmentScopeWhere` ya no agrega `sellerId: ctx.actor.id` para el vendedor. El alcance por salón y por cita sin salón queda igual.
  - `listRange`, `upcoming` y `forCustomer` devuelven `{ visibility: 'full'; ...campos actuales } | { visibility: 'row'; id: string; startsAt: Date; timeZone: string; kind: ...; status: ...; sellerName: string; venueName: string | null }`. La fila no tiene `customer` ni teléfono del vendedor.
  - `getForView` devuelve la misma unión. Fuera de alcance sigue lanzando `ForbiddenError` («Esta cita está fuera de tu alcance») o `NotFoundError('Cita')` si no existe. `assertAppointmentAccess` no cambia: editar la cita de otro sigue prohibido para el vendedor.

- [ ] **Step 1: Write the failing test**

Crea `tests/unit/appointment-visibility.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { appointmentVisibility } from '@/modules/appointments/access'

const sellerA: Ctx = {
  actor: { kind: 'user', id: 'a', role: 'SELLER', name: 'Ana' },
  venueIds: ['v1'],
}
const sellerB: Ctx = {
  actor: { kind: 'user', id: 'b', role: 'SELLER', name: 'Bea' },
  venueIds: ['v1'],
}

describe('appointmentVisibility (D-34, D-7)', () => {
  it('el asignado ve el detalle y el compañero del salón ve la fila', () => {
    const appt = { venueId: 'v1', sellerId: 'a' }
    expect(appointmentVisibility(sellerA, appt, true)).toBe('full')
    expect(appointmentVisibility(sellerB, appt, true)).toBe('row')
  })

  it('fuera de alcance no es fila', () => {
    expect(appointmentVisibility(sellerB, { venueId: 'v1', sellerId: 'a' }, false)).toBe('none')
  })

  it('una cita sin salón usa el alcance ya resuelto', () => {
    const call = { venueId: null, sellerId: 'a' }
    expect(appointmentVisibility(sellerA, call, true)).toBe('full')
    expect(appointmentVisibility(sellerB, call, true)).toBe('row')
    expect(appointmentVisibility(sellerB, call, false)).toBe('none')
  })
})
```

En `tests/db/appointments-queries.test.ts`, reescribe el primer caso para que el vendedor del salón A reciba también la cita que agendó el administrador en A, y el segundo caso para que `getForView` de esa cita devuelva `visibility: 'row'` sin `customer`. El administrador de otro salón sigue recibiendo `FORBIDDEN` en la cita sin salón. El administrador del salón A sigue recibiendo `view.customer.id`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run --project unit tests/unit/appointment-visibility.test.ts`

Expected: FAIL, `appointmentVisibility` no existe.

- [ ] **Step 3: Write minimal implementation**

En `access.ts`:

```ts
import type { DetailAccess } from '@/modules/events/visibility'

export function appointmentVisibility(
  ctx: Ctx,
  appt: { venueId: string | null; sellerId: string },
  inScopeOrShared: boolean,
): DetailAccess {
  if (ctx.actor.kind === 'system') return 'full'
  if (!inScopeOrShared) return 'none'
  if (ctx.actor.kind !== 'user') return 'none'
  if (ctx.actor.role !== 'SELLER') return 'full'
  return ctx.actor.id === appt.sellerId ? 'full' : 'row'
}
```

`events/visibility.ts` no importa citas. `access.ts` importa solo el tipo `DetailAccess` desde `@/modules/events/visibility`. No importa `service.ts`.

En `appointmentScopeWhere`, borra la variable `own` y el `AND` que la mete. El `return` del vendedor queda el mismo `OR` de salón y de cita sin salón que ya tiene el administrador. No cambies `assertAppointmentAccess`.

En `queries.ts`, un `presentAppointment(ctx, row)` con `inScopeOrShared: true` (la lista ya filtró). Si es `row`, devuelve solo `id`, `startsAt`, `timeZone`, `kind`, `status`, `sellerName: row.seller.name`, `venueName: row.venue?.name ?? null` y `visibility: 'row'`. Si es `full`, devuelve la fila actual más `visibility: 'full'`. `listRange`, `upcoming` y `forCustomer` mapean con esa función.

`getForView`: si no existe, `NotFoundError('Cita')`. Calcula `inScopeOrShared` con la misma regla que `assertAppointmentScope` (salón con `inScope`, cita sin salón con `sellerSharesScope`). Si es `none`, lanza el `ForbiddenError('Esta cita está fuera de tu alcance')` que ya lanza `assertAppointmentScope`. Si es `row`, devuelve el objeto fila (sin customer, sin notes, sin teléfonos). Si es `full`, devuelve la cita con `visibility: 'full'`.

Pantallas, en cada sitio que hoy lee `customer.name` de una cita de lista o de `getForView`:

- Si `visibility === 'row'`, el título es `sellerName`. La meta conserva hora, tipo o estado, y el salón. No leas `customer`, `notes` ni `phone`.
- `loadCitas` deja de filtrar todos los `CANCELLED`. Filtra `a.visibility === 'row' || a.status !== 'CANCELLED'`. El título de una fila es `a.sellerName`.
- `UpcomingAppointmentsSection` usa el mismo criterio.
- `CitaPage`: si `appt.visibility === 'row'`, devuelve una página con fecha, hora, salón si hay, estado y vendedor, enlace a `/citas`, y no renderices `AppointmentActions`, mensajes ni el formulario. El `summary` y `appt.customer` solo existen en la rama `full`.
- La ficha del cliente, en la lista de citas, usa el título de la fila cuando `visibility === 'row'` (vendedor, no el tipo como si fuera el cliente). La hora y el salón se quedan.

`AppointmentListRow` cambia de forma. Todo consumidor que lea `.customer` sin estrechar el tipo se corrige en esta tarea. `pnpm typecheck` al final de la tarea debe quedar en exit 0.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run --project unit tests/unit/appointment-visibility.test.ts`

Run: `pnpm exec vitest run --project db tests/db/appointments-queries.test.ts`

Expected: PASS.

Run: `pnpm typecheck`

Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/modules/appointments/access.ts src/modules/appointments/queries.ts "src/app/(app)/citas/[id]/page.tsx" src/app/(app)/citas/appointment-list.tsx "src/app/(app)/(v0)/inicio/home-sections.tsx" src/app/(app)/calendario/page.tsx "src/app/(app)/clientes/[id]/page.tsx" tests/unit/appointment-visibility.test.ts tests/db/appointments-queries.test.ts
git commit -m "feat(citas): el compañero ve la cita como fila y no la edita"
```

---

### Task 8: Documentación del área

El ejecutor la hace después de la Task 0. No copia la matriz al spec: cita §4.2 y D-34.

**Files:**
- Modify: `docs/funciones/eventos-y-cotizaciones.md`
- Modify: `docs/funciones/citas.md`
- Modify: `docs/qa/permisos.md`

- [ ] **Step 1: Eventos.** En la tabla «Quién puede hacerlo», la fila de editar datos del vendedor queda «Sí, solo en los eventos que tiene asignados». Agrega una fila: «Ver un evento de otro vendedor del mismo salón» → el vendedor ve la fila (salón, fecha, horario, estado y vendedor), sin cliente ni dinero. Agrega **EVT-RN-23**: el compañero no abre pestañas, no guarda, no ve abonos ni documentos; el PDF responde «Documento no encontrado» y el comprobante «Comprobante no encontrado»; al cambiar el vendedor el detalle pasa al nuevo. Fuente: spec §4.2, §4.3, D-34. Corrige **EVT-RN-05** para decir que el fuera de salón sigue sin revelar nada, y que el mismo salón ya no basta para el detalle.

- [ ] **Step 2: Citas.** Agrega la regla equivalente: el vendedor ve como fila la cita de un compañero que ya estaba en su alcance (salón compartido, o cita sin salón de alguien con quien comparte salón). No ve cliente, teléfono ni notas, y no la edita. Fuente: spec §4.2, D-7, D-34.

- [ ] **Step 3: QA.** En `docs/qa/permisos.md`, las filas de datos, precio, abono y documentos del vendedor dicen «Solo si es el vendedor asignado». Agrega la fila de la ocupación ajena como permitida en forma de fila. La cita de otro vendedor deja de ser «página no encontrada» para el compañero del mismo salón y pasa a «fila, sin acciones».

- [ ] **Step 4: Verificación de docs**

Run: `pnpm docs:check`

Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add docs/funciones/eventos-y-cotizaciones.md docs/funciones/citas.md docs/qa/permisos.md
git commit -m "docs(eventos): el detalle es del vendedor asignado"
```

---

## Self-review (coordinador, ya corrido al escribir)

Cobertura del diseño: D-1 a D-3 en Tasks 1 y 7; D-4 en Tasks 2, 3 y 5; D-5 en Tasks 5 y 6; D-6 en la prueba de Task 3 que llama a `eventsService.changeSeller` (no hay código nuevo: cada lectura usa el `sellerId` vigente); D-7 en Task 7; D-8 en el presentador de Tasks 2, 3 y 7; D-9 en `calendarStatusWhere` e `includeOnCalendar`. El parche del spec es la Task 0. Reportes, Cobros, Comisiones, Mensajes y la página pública no tienen tarea.

No hay `TBD`. `presentSchedule` se define en Task 2 y se mueve a `visibility.ts` en Task 5. `updateEventData` se llama con `{ attendees: 10, notes: 'cambiado' }`.
