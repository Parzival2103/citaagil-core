# V2 Ocupación y apartados — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar `Occupancy` real para eventos (apartar con vencimiento, confirmar sin anticipo, extender, reprogramar en sitio, cancelar con cargo, completar automático/manual, re-apartar vencidos) y para bloqueos administrativos, con candado real de fila y concurrencia probada con dos conexiones, cableado al Calendario (5 estados), al Detalle de evento y a la ficha de cliente, más la consulta en vivo de teléfono duplicado.

**Architecture:** `src/modules/scheduling/` es dueño de `Occupancy`: `period.ts` (adaptador puro hacia `computePeriod` de V0, sin reimplementarlo), `schemas.ts`, `service.ts` (escrituras SQL de `occupancies` que reciben `tx` y traducen `23P01` a `ConflictError` con salón y fecha), `queries.ts` (bloqueos vigentes, ocupación de un evento, búsquedas internas para el worker) y `status-paint.ts` (estado → token visual). `src/modules/events/lock.ts` concentra el candado §5.4 (`SELECT … FOR UPDATE` de `events`). Los casos de uso que tocan `Event` + `Occupancy` (+ `Company` para D-23) viven en `src/usecases/`, uno por archivo, con `withIdempotency` donde §5.5 lo nombra. El worker pg-boss gana `holds.expire` (cada minuto) y `events.complete` (cada hora) como funciones `run*()` probables sin levantar el worker.

**Tech Stack:** El mismo de V0–V1 (Next.js 16.4, React 19, Prisma 7.10.0 + `@prisma/adapter-pg`, PostgreSQL 16 + `btree_gist`, pg-boss 12.37.1, Zod 4, Vitest, Playwright). Sin paquetes nuevos.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r4) §3.2 (transiciones de `Event.status`), §3.4 (saldo, solo la parte sin `Payment`), §4.3 (permisos), §5.2 I-01/I-01b/I-02/I-02b, §5.3 D-23, §5.4, §5.5, §8.3, CA-2, CA-3 (parcial), CA-5, CA-14, CA-23, CA-25. **Alcance y decisiones aprobadas:** `docs/superpowers/plans/2026-10-14-v2-ocupacion-apartados-scope.md` (11 huecos cerrados, commit `087038d`). El ejecutor lee ambos; este plan no los sustituye.

## Global Constraints

Copiadas de `AGENTS.md`, del spec y del alcance de V2. Aplican a todas las tareas:

- Patrón de mutación: `parse(Zod) → requireCtx() → usecase(ctx, input)` → `Result<T>`. La Server Action **nunca** autoriza por su cuenta; el caso de uso llama `authorize()`. Errores de acción con `formError(e)` de `src/app/(app)/form-error.ts`.
- `src/lib/authz.ts` **no se modifica**: `event.hold` (SELLER_PLUS), `event.manage` (ADMIN_PLUS), `venue.block` (ADMIN_PLUS), `system.expireHold`, `system.completeEvent` ya existen desde V0.
- `src/modules/<m>` no importa el `service.ts` de otro módulo ni escribe tablas ajenas. Solo `src/usecases/*` coordinan `events` + `scheduling` (+ `company` para D-23) con la misma `tx`.
- Candado §5.4: toda mutación de V2 sobre un evento empieza con `SELECT id, venue_id, status FROM events WHERE id = $1 FOR UPDATE` (helper `lockEvent`/`lockEventInScope`, Task 3). Cambios de estado = `updateMany({ where: { id, status: esperado } })` + `count === 1`, si no `ConflictError('STATE_CHANGED')`.
- Idempotencia (§5.5) **solo** en `holdEvent` (`scope: 'event.hold'`), `rescheduleEvent` (`'event.reschedule'`), `cancelEvent` (`'event.cancel'`) y `expireHoldIfDue` (`'event.hold'`, clave `hold-expire:<eventId>:<holdExpiresAt ISO>`). **Sin** idempotencia en `confirmWithoutDeposit`, `extendHold`, `completeEvent`, `adminBlock`, `removeAdminBlock`, `changeSeller`. Las respuestas de casos de uso idempotentes son JSON-safe (ISO strings, centavos como cadena): `withIdempotency` devuelve en la repetición el JSON guardado.
- Dinero: `bigint` centavos; `parseMoney`/`formatMoney` de `src/lib/money.ts`. Nunca `number` para importes.
- Tiempo: solo `src/lib/time.ts` (`computePeriod`, `instantToLocal`, `startOfLocalDay`, `addLocalDays`). Prohibido `new Date(y, m, d)` y offsets fijos. `period` se escribe siempre con `tstzrange($start::timestamptz, $end::timestamptz, '[)')` y parámetros ISO.
- Prisma 7.10.0 exacto. **Una sola migración nueva** en toda la entrega (Task 1). No tocar `20261012213505_init`, `20261013203336_appearance_and_modules` ni `20261014194003_customers_events_catalog`. La exclusión `occupancies_no_overlap` y los `CHECK` de V0 no se tocan.
- Salones `occupancyMode = SHIFTS` **no se pueden apartar ni bloquear** en V2 (`ValidationError`). **Ningún texto de formulario de V2 dice "turno"**: los formularios piden "Hora de inicio", "Hora de fin" y "Termina al día siguiente (cruza la medianoche)" solo cuando el salón es `TIME_RANGE`; en `FULL_DAY` no piden horario.
- Sin `Payment`, "Apartar y abonar", fusión de clientes, KPIs de Inicio, `Appointment`, `cli change-timezone` (fuera de alcance).
- Pruebas de concurrencia con **dos conexiones PostgreSQL reales y sincronización explícita** (`waitForLockWait`, Task 1). `Promise.all` sin sincronización no cuenta como evidencia. El `sleep(200)` de V0 no se copia.
- UI: español, tokens semánticos (nunca hex de marca — `tests/unit/no-brand-hex.test.ts` lo vigila), etiquetas de texto además del color, táctil ≥ 44 px (`min-h-11`), nunca éxito antes de la respuesta del servidor.
- Cierre de cada tarea de código: la prueba del riesgo en verde + `pnpm typecheck` + `pnpm lint`; `pnpm build` en tareas de UI y en la final. Antes de cualquier comando: `export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"` y `pnpm db:up` si Postgres no corre.
- Commits pequeños por tarea, `feat|fix|test|chore|docs(scope): …`, terminando con la línea `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. El ejecutor **no** edita `AGENTS.md`, `docs/status.md`, `docs/decisions.md` ni el plan maestro; no toca `../crmsalones` ni `../villanovenasur`.

---

## File Structure

| Ruta | Responsabilidad |
|---|---|
| `prisma/schema.prisma` + `prisma/migrations/<ts>_v2_occupancy_holds/` | Columnas nuevas de `Event`, `@@unique([id, venueId])`, índice `(status, holdExpiresAt)`, relación compuesta `Occupancy → Event` con FK `DEFERRABLE INITIALLY DEFERRED` |
| `src/lib/pg-error.ts` | `pgErrorCode(e)`: SQLSTATE desde `pg` o desde Prisma (`P2010` → `meta.driverAdapterError.cause.originalCode`) |
| `src/modules/scheduling/period.ts` | `periodFor(venue, slot)` (adaptador a `computePeriod`), `slotTimesFor`, `localDatesCovered` |
| `src/modules/scheduling/status-paint.ts` | Estado → etiqueta + token: calendario (5 tipos) y evento (7 estados), `daySummary` |
| `src/modules/scheduling/schemas.ts` | Zod de apartar, reprogramar, cancelar, motivo, bloqueo; `parseInput` |
| `src/modules/scheduling/service.ts` | SQL de `occupancies` con `tx`: insertar/mover/borrar ocupación de evento, insertar/borrar bloqueo; `OccupancyOverlapError` |
| `src/modules/scheduling/queries.ts` | `listBlocks`, `getEventOccupancy` (con `ctx`); `findExpirableHoldsOverlapping`, `listDueHoldIds`, `listCompletableEventIds` (internas) |
| `src/modules/events/lock.ts` | `lockEvent`, `lockEventInScope`, `assertStatus`, `stateChanged` |
| `src/modules/events/service.ts` | `changeSeller` corregido (hueco 11); `cancel` eliminado |
| `src/modules/events/queries.ts` | Marcadores de calendario con estado (interés + ocupación real) |
| `src/usecases/expire-hold.ts` | `expireHoldIfDue` |
| `src/usecases/inline-expiry.ts` | `withInlineExpiry`: expira en línea apartados vencidos que chocan y reintenta una vez (P-03) |
| `src/usecases/hold-event.ts` | `holdEvent` (apartar / re-apartar) |
| `src/usecases/confirm-without-deposit.ts`, `src/usecases/extend-hold.ts` | Transiciones `HOLD→CONFIRMED` y `HOLD→HOLD` con motivo |
| `src/usecases/cancel-event.ts` | `cancelEvent` (reemplaza `eventsService.cancel`) |
| `src/usecases/reschedule-event.ts` | `rescheduleEvent` (CA-5) |
| `src/usecases/complete-event.ts` | `completeEvent` |
| `src/usecases/admin-block.ts` | `adminBlock`, `removeAdminBlock` |
| `src/jobs/queues.ts`, `src/jobs/boss.ts`, `src/jobs/worker.ts` | Colas y crons `holds.expire` / `events.complete` |
| `src/jobs/handlers/holds-expire.ts`, `src/jobs/handlers/events-complete.ts` | `runHoldsExpire()`, `runEventsComplete()` |
| `src/app/api/health/route.ts` | Añade `holdsExpireAgeSec` (§8.3) |
| `src/app/(app)/phone-lookup.ts`, `src/app/(app)/use-phone-matches.ts`, `src/app/(app)/duplicate-matches.tsx` | Consulta en vivo de teléfono duplicado (acción, hook con rebote, lista) |
| `src/app/(app)/slot-form.ts`, `src/components/scheduling/time-range-fields.tsx` | Lectura y campos de horario `TIME_RANGE` compartidos |
| `src/app/(app)/calendario/*` | Calendario de 5 estados, bloqueo administrativo, "Usar este cliente" |
| `src/components/calendar/day-sheet.tsx` | Hoja de día con bloqueos y "Bloquear esta fecha" |
| `src/app/(app)/eventos/[id]/*` | Botones por estado, cabecera con vencimiento y ocupación, Datos/Precio de solo lectura fuera de `DRAFT`/`QUOTED` |
| `src/app/(app)/clientes/*` | "Ver cliente existente" en el alta; "Nueva reserva" en la ficha |
| `tests/helpers/sync.ts`, `tests/helpers/scheduling-seed.ts` | `waitForLockWait`, `createEvent`; semillas de V2 |
| `tests/unit/{pg-error,scheduling-period,status-paint}.test.ts` | Piezas puras |
| `tests/db/*.test.ts` | Integración contra PostgreSQL real (detalle por tarea) |
| `tests/e2e/quick-capture.spec.ts` | Segundo tramo: "Usar este cliente" |

---
### Task 1: Migración — columnas de `Event`, FK compuesta diferida y ayudantes de sincronización

**Req/CA:** I-02b, CA-14 (FK compuesta, único por evento), alcance V2 "Modelo de datos" (FK `DEFERRABLE INITIALLY DEFERRED`).

**Files:**
- Modify: `prisma/schema.prisma` (modelos `Event` y `Occupancy`)
- Create: `prisma/migrations/<timestamp>_v2_occupancy_holds/migration.sql` (generado con `--create-only` y editado a mano en una línea)
- Modify: `tests/helpers/sync.ts` (añade `createEvent`, `waitForLockWait`)
- Modify: `tests/db/occupancy-exclusion.test.ts` (el caso "ADMIN_BLOCK bloquea un EVENT…" usaba `event_id` inexistentes; con la FK debe crear eventos reales)
- Modify: `tests/db/health.test.ts:16`, `tests/db/cli.test.ts:89` (nombre de la última migración)
- Test: `tests/db/occupancy-event-fk.test.ts`

**Interfaces:**
- Produces: columnas `events.hold_expires_at`, `expired_at`, `cancellation_charge_amount` (`BIGINT`), `completed_at`; índice único `events_id_venue_id_key`; índice `events_status_hold_expires_at_idx`; constraint `occupancies_event_id_venue_id_fkey` diferible. En Prisma: `Event.holdExpiresAt: Date | null`, `expiredAt`, `cancellationChargeAmount: bigint | null`, `completedAt`, `Event.occupancies`, `Occupancy.event`.
- Produces (tests): `createEvent(c: pg.Client, venueId: string, opts?: { status?: string; eventDate?: string }): Promise<string>` y `waitForLockWait(observer: pg.Client, minWaiters?: number, timeoutMs?: number): Promise<void>` en `tests/helpers/sync.ts`.

- [ ] **Step 1: Escribir ayudantes y la prueba que falla**

Añade al final de `tests/helpers/sync.ts`:

```ts
/** Evento mínimo (con vendedor y cliente propios) para pruebas SQL directas con la FK compuesta. */
export async function createEvent(
  c: pg.Client,
  venueId: string,
  opts: { status?: string; eventDate?: string } = {},
): Promise<string> {
  await c.query(
    `INSERT INTO "user" (id, name, email, role, "createdAt", "updatedAt")
     VALUES ('seed-seller', 'Vendedor', 'seed-seller@x.test', 'SELLER', now(), now())
     ON CONFLICT (id) DO NOTHING`,
  )
  const customer = await c.query<{ id: string }>(
    `INSERT INTO customers (id, name, phone, created_at, updated_at)
     VALUES (gen_random_uuid()::text, 'Cliente', '6640000000', now(), now()) RETURNING id`,
  )
  const r = await c.query<{ id: string }>(
    `INSERT INTO events (id, customer_id, venue_id, seller_id, commission_rate_bps, status, event_date, time_zone, created_at, updated_at)
     VALUES (gen_random_uuid()::text, $1, $2, 'seed-seller', 0, $3, $4, 'America/Tijuana', now(), now())
     RETURNING id`,
    [customer.rows[0]!.id, venueId, opts.status ?? 'DRAFT', opts.eventDate ?? '2030-01-10'],
  )
  return r.rows[0]!.id
}

/**
 * Espera a que al menos `minWaiters` sesiones de esta base estén bloqueadas esperando un candado
 * (fila de `events`, clave única o exclusión). Sustituye al `setTimeout(200)` de V0: la prueba avanza
 * solo cuando la otra transacción ya está realmente esperando.
 */
export async function waitForLockWait(
  observer: pg.Client,
  minWaiters = 1,
  timeoutMs = 5_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const { rows } = await observer.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM pg_stat_activity
       WHERE datname = current_database() AND wait_event_type = 'Lock' AND pid <> pg_backend_pid()`,
    )
    if ((rows[0]?.n ?? 0) >= minWaiters) return
    if (Date.now() > deadline) {
      throw new Error(`timeout esperando ${minWaiters} transacción(es) bloqueada(s)`)
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}
```

Crea `tests/db/occupancy-event-fk.test.ts`:

```ts
import type pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { truncateAll, withPgClient } from '../helpers/db'
import { createEvent, createVenue, insertBlock } from '../helpers/sync'

async function insertEventOccupancy(
  c: pg.Client,
  id: string,
  venueId: string,
  eventId: string,
  startIso: string,
  endIso: string,
): Promise<void> {
  await c.query(
    `INSERT INTO occupancies (id, venue_id, period, kind, event_id, created_at)
     VALUES ($1, $2, tstzrange($4::timestamptz, $5::timestamptz, '[)'), 'EVENT', $3, now())`,
    [id, venueId, eventId, startIso, endIso],
  )
}

describe('FK compuesta occupancies(event_id, venue_id) → events(id, venue_id) (I-02b, CA-14)', () => {
  beforeEach(truncateAll)

  it('existe, es diferible e inicialmente diferida', async () => {
    const { rows } = await withPgClient((c) =>
      c.query(
        `SELECT condeferrable, condeferred FROM pg_constraint
         WHERE conname = 'occupancies_event_id_venue_id_fkey'`,
      ),
    )
    expect(rows).toEqual([{ condeferrable: true, condeferred: true }])
  })

  it('rechaza una ocupación de evento con un salón distinto al del evento', async () => {
    await withPgClient(async (c) => {
      const a = await createVenue(c, 'A')
      const b = await createVenue(c, 'B')
      const eventId = await createEvent(c, a)
      await expect(
        insertEventOccupancy(c, 'o1', b, eventId, '2030-01-10T08:00Z', '2030-01-10T12:00Z'),
      ).rejects.toMatchObject({ code: '23503' })
    })
  })

  it('rechaza una segunda ocupación del mismo evento (índice único)', async () => {
    await withPgClient(async (c) => {
      const a = await createVenue(c, 'A')
      const eventId = await createEvent(c, a)
      await insertEventOccupancy(c, 'o1', a, eventId, '2030-01-10T08:00Z', '2030-01-10T12:00Z')
      await expect(
        insertEventOccupancy(c, 'o2', a, eventId, '2030-02-10T08:00Z', '2030-02-10T12:00Z'),
      ).rejects.toMatchObject({ code: '23505' })
    })
  })

  it('cambiar de salón: events primero y occupancies después commitea; solo events falla al COMMIT', async () => {
    await withPgClient(async (c) => {
      const a = await createVenue(c, 'A')
      const b = await createVenue(c, 'B')
      const eventId = await createEvent(c, a)
      await insertEventOccupancy(c, 'o1', a, eventId, '2030-01-10T08:00Z', '2030-01-10T12:00Z')

      await c.query('BEGIN')
      await c.query('UPDATE events SET venue_id = $1 WHERE id = $2', [b, eventId])
      await c.query(
        `UPDATE occupancies SET venue_id = $1,
           period = tstzrange('2030-01-11T08:00Z', '2030-01-11T12:00Z', '[)')
         WHERE event_id = $2`,
        [b, eventId],
      )
      await c.query('COMMIT')
      const moved = await c.query(
        'SELECT e.venue_id AS ev, o.venue_id AS ov FROM events e JOIN occupancies o ON o.event_id = e.id',
      )
      expect(moved.rows).toEqual([{ ev: b, ov: b }])

      await c.query('BEGIN')
      await c.query('UPDATE events SET venue_id = $1 WHERE id = $2', [a, eventId])
      await expect(c.query('COMMIT')).rejects.toMatchObject({ code: '23503' })
      const after = await c.query('SELECT venue_id FROM events WHERE id = $1', [eventId])
      expect(after.rows[0].venue_id).toBe(b)
    })
  })

  it('un ADMIN_BLOCK (event_id nulo) no activa la FK', async () => {
    await withPgClient(async (c) => {
      const a = await createVenue(c, 'A')
      await insertBlock(c, a, '2030-01-10T08:00Z', '2030-01-10T12:00Z')
      const { rows } = await c.query('SELECT count(*)::int AS n FROM occupancies')
      expect(rows[0].n).toBe(1)
    })
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/occupancy-event-fk.test.ts`
Expected: FAIL — el primer caso recibe `[]` (la constraint no existe) y los casos de `23503` no lanzan.

- [ ] **Step 3: Cambiar el schema**

En `prisma/schema.prisma`, modelo `Occupancy`: cambia el comentario de la sección a `// ---------- Ocupación (I-01, I-01b, I-02, I-02b: FK compuesta diferida a events desde V2) ----------` y añade la relación debajo de `venue`:

```prisma
  venue       Venue                    @relation(fields: [venueId], references: [id])
  event       Event?                   @relation(fields: [eventId, venueId], references: [id, venueId], onDelete: Restrict, onUpdate: NoAction)
```

Modelo `Event`: cambia el comentario de la sección a `// ---------- Eventos (V2: HOLD/CONFIRMED/EXPIRED/COMPLETED con ocupación real) ----------`, añade los cuatro campos después de `cancelReason`, la relación después de `lines` y los dos atributos de bloque:

```prisma
  cancelledAt              DateTime?   @map("cancelled_at")
  cancelReason             String?     @map("cancel_reason")
  holdExpiresAt            DateTime?   @map("hold_expires_at")
  expiredAt                DateTime?   @map("expired_at")
  cancellationChargeAmount BigInt?     @map("cancellation_charge_amount")
  completedAt              DateTime?   @map("completed_at")
```

```prisma
  lines             EventLine[]
  occupancies       Occupancy[]

  @@unique([id, venueId])
  @@index([venueId, eventDate])
  @@index([customerId])
  @@index([status, holdExpiresAt])
  @@map("events")
```

`@@index([status, holdExpiresAt])` sustituye al "índice parcial" de §8.3: Prisma no modela índices parciales y uno escrito a mano aparecería como deriva en el siguiente `migrate dev`. Las relaciones van modeladas en Prisma (no solo en SQL): una FK que solo existiera en SQL la borraría el siguiente `migrate dev`.

- [ ] **Step 4: Generar la migración sin aplicarla**

Run: `pnpm prisma migrate dev --create-only --name v2_occupancy_holds`
Expected: crea `prisma/migrations/<timestamp>_v2_occupancy_holds/migration.sql` con `ALTER TABLE "events" ADD COLUMN …` (cuatro columnas), `CREATE INDEX "events_status_hold_expires_at_idx"`, `CREATE UNIQUE INDEX "events_id_venue_id_key"` y, al final:

```sql
ALTER TABLE "occupancies" ADD CONSTRAINT "occupancies_event_id_venue_id_fkey" FOREIGN KEY ("event_id", "venue_id") REFERENCES "events"("id", "venue_id") ON DELETE RESTRICT ON UPDATE NO ACTION;
```

Si el archivo contiene cualquier otra sentencia (por ejemplo sobre `occupancies_no_overlap` o los `CHECK` de V0), detente y repórtalo: significa deriva previa y no debe aplicarse.

- [ ] **Step 5: Hacer la FK diferible (única edición manual)**

En esa última línea, inserta ` DEFERRABLE INITIALLY DEFERRED` antes del `;`:

```sql
ALTER TABLE "occupancies" ADD CONSTRAINT "occupancies_event_id_venue_id_fkey" FOREIGN KEY ("event_id", "venue_id") REFERENCES "events"("id", "venue_id") ON DELETE RESTRICT ON UPDATE NO ACTION DEFERRABLE INITIALLY DEFERRED;
```

Añade arriba de esa línea un comentario SQL:

```sql
-- I-02b. Diferida: rescheduleEvent actualiza events.venue_id y después occupancies(venue_id, period)
-- en una sola sentencia; la FK se comprueba al COMMIT, con ambas tablas ya consistentes.
```

- [ ] **Step 6: Aplicar, regenerar cliente y comprobar que no hay deriva**

Run: `pnpm db:migrate && pnpm db:generate`
Expected: aplica `<timestamp>_v2_occupancy_holds` en la base de desarrollo; genera el cliente.

Run: `pnpm prisma migrate dev --create-only --name drift_check`
Expected: `Already in sync, no schema change or pending migration was found.` y **no** se crea carpeta `drift_check`. Si se crea, bórrala y reporta la deriva (no la apliques).

- [ ] **Step 7: Actualizar las pruebas que dependen de la migración**

En `tests/db/health.test.ts:16` y `tests/db/cli.test.ts:89`, reemplaza `'20261014194003_customers_events_catalog'` por el nombre real de la carpeta nueva (`ls prisma/migrations`), por ejemplo `'20261015180000_v2_occupancy_holds'`.

En `tests/db/occupancy-exclusion.test.ts`, añade `createEvent` al import de `../helpers/sync` y reemplaza el caso `'ADMIN_BLOCK bloquea un EVENT solapado y al revés'` completo por:

```ts
  it('ADMIN_BLOCK bloquea un EVENT solapado y al revés', async () => {
    const v = await withPgClient((c) => createVenue(c))
    await withPgClient(async (c) => {
      const e1 = await createEvent(c, v)
      const e2 = await createEvent(c, v)
      await insertBlock(c, v, '2026-11-14T08:00Z', '2026-11-14T12:00Z')
      await expect(
        c.query(
          `INSERT INTO occupancies (id, venue_id, period, kind, event_id, created_at)
         VALUES ('ev-overlap', $1, tstzrange('2026-11-14T10:00Z', '2026-11-14T14:00Z', '[)'), 'EVENT', $2, now())`,
          [v, e1],
        ),
      ).rejects.toMatchObject({ code: '23P01' })

      await c.query(
        `INSERT INTO occupancies (id, venue_id, period, kind, event_id, created_at)
         VALUES ('ev-free', $1, tstzrange('2026-11-15T08:00Z', '2026-11-15T12:00Z', '[)'), 'EVENT', $2, now())`,
        [v, e2],
      )
      await expect(
        insertBlock(c, v, '2026-11-15T10:00Z', '2026-11-15T14:00Z'),
      ).rejects.toMatchObject({ code: '23P01' })
    })
  })
```

(Con la FK, la versión anterior fallaba con `23503` al insertar `event_id = 'evt-2'`, que no existe.)

- [ ] **Step 8: Ejecutar la suite de base de datos completa**

Run: `pnpm test:db`
Expected: PASS, incluidos los 5 casos nuevos de `occupancy-event-fk.test.ts`, `health.test.ts` y `cli.test.ts` con el nombre nuevo.

- [ ] **Step 9: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`
Expected: sin errores.

```bash
git add prisma/schema.prisma prisma/migrations tests/helpers/sync.ts tests/db/occupancy-event-fk.test.ts tests/db/occupancy-exclusion.test.ts tests/db/health.test.ts tests/db/cli.test.ts
git commit -m "feat(db): columnas de apartado y FK compuesta diferida occupancies→events

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Piezas puras — `pgErrorCode`, `periodFor` y pintura de estados

**Req/CA:** I-01 (`23P01` → `ConflictError` legible), I-02b (`period` derivado de `computePeriod`), D-25 (etiqueta además de color), alcance V2 "Pantallas" (5 estados de calendario) y "Qué no hace" (`SHIFTS` fuera; nunca "turno").

**Files:**
- Create: `src/lib/pg-error.ts`
- Create: `src/modules/scheduling/period.ts`
- Create: `src/modules/scheduling/status-paint.ts`
- Test: `tests/unit/pg-error.test.ts`, `tests/unit/scheduling-period.test.ts`, `tests/unit/status-paint.test.ts`

**Interfaces:**
- Consumes: `computePeriod`, `instantToLocal`, `addLocalDays`, `LocalDate`, `LocalTime` de `src/lib/time.ts`; `EventStatus` de `@/generated/prisma/enums`.
- Produces:
  - `pgErrorCode(e: unknown): string | undefined`
  - `type Period = { start: Date; end: Date }`
  - `type VenueTiming = { occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'; bufferBeforeMin: number; bufferAfterMin: number }`
  - `type Slot = { date: LocalDate; startLocal: LocalTime | null; endLocal: LocalTime | null; endsNextDay: boolean; timeZone: string }`
  - `type SlotTimes = { startLocal: LocalTime | null; endLocal: LocalTime | null; endsNextDay: boolean }`
  - `periodFor(venue: VenueTiming, slot: Slot): Period`
  - `slotTimesFor(mode: VenueTiming['occupancyMode'], input: { startLocal?: string | undefined; endLocal?: string | undefined; endsNextDay?: boolean | undefined }): SlotTimes`
  - `localDatesCovered(period: Period, timeZone: string): LocalDate[]`
  - `SHIFTS_UNSUPPORTED: string`
  - `type CalendarKind = 'interes' | 'apartado' | 'confirmado' | 'realizado' | 'bloqueo'`, `CALENDAR_ORDER`, `CALENDAR_PAINT: Record<CalendarKind, { label; dot; one; many }>`, `calendarKindOf(status: EventStatus): CalendarKind | null`, `daySummary(kinds: readonly CalendarKind[]): string`, `EVENT_STATUS_PAINT: Record<EventStatus, { label; border; text }>`

- [ ] **Step 1: Escribir las pruebas que fallan**

`tests/unit/pg-error.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { pgErrorCode } from '@/lib/pg-error'

describe('pgErrorCode', () => {
  it('lee el SQLSTATE de un error de pg', () => {
    expect(pgErrorCode({ code: '23P01', message: 'conflicting key value' })).toBe('23P01')
  })
  it('lee el SQLSTATE original de un error de consulta cruda de Prisma (P2010)', () => {
    const prismaError = {
      code: 'P2010',
      clientVersion: '7.10.0',
      meta: { driverAdapterError: { cause: { originalCode: '23P01', kind: 'postgres' } } },
    }
    expect(pgErrorCode(prismaError)).toBe('23P01')
  })
  it('no confunde un código de Prisma con un SQLSTATE', () => {
    expect(pgErrorCode({ code: 'P2002', clientVersion: '7.10.0', meta: {} })).toBeUndefined()
  })
  it('devuelve undefined para cualquier otra cosa', () => {
    expect(pgErrorCode(null)).toBeUndefined()
    expect(pgErrorCode(new Error('x'))).toBeUndefined()
    expect(pgErrorCode('23P01')).toBeUndefined()
  })
})
```

`tests/unit/scheduling-period.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  localDatesCovered,
  periodFor,
  SHIFTS_UNSUPPORTED,
  slotTimesFor,
} from '@/modules/scheduling/period'

const TZ = 'America/Tijuana'
const noTimes = { startLocal: null, endLocal: null, endsNextDay: false }

function errorOf(fn: () => unknown): unknown {
  try {
    fn()
  } catch (e) {
    return e
  }
  throw new Error('se esperaba un error')
}

describe('periodFor (adaptador a computePeriod de V0)', () => {
  it('FULL_DAY: día local completo ± buffers del salón', () => {
    const plain = periodFor(
      { occupancyMode: 'FULL_DAY', bufferBeforeMin: 0, bufferAfterMin: 0 },
      { date: '2026-11-14', ...noTimes, timeZone: TZ },
    )
    expect(plain.start.toISOString()).toBe('2026-11-14T08:00:00.000Z')
    expect(plain.end.toISOString()).toBe('2026-11-15T08:00:00.000Z')
    const buffered = periodFor(
      { occupancyMode: 'FULL_DAY', bufferBeforeMin: 60, bufferAfterMin: 30 },
      { date: '2026-11-14', ...noTimes, timeZone: TZ },
    )
    expect(buffered.start.toISOString()).toBe('2026-11-14T07:00:00.000Z')
    expect(buffered.end.toISOString()).toBe('2026-11-15T08:30:00.000Z')
  })

  it('TIME_RANGE: usa hora de inicio, hora de fin y cruce de medianoche', () => {
    const p = periodFor(
      { occupancyMode: 'TIME_RANGE', bufferBeforeMin: 0, bufferAfterMin: 0 },
      { date: '2026-11-14', startLocal: '20:00', endLocal: '02:00', endsNextDay: true, timeZone: TZ },
    )
    expect(p.start.toISOString()).toBe('2026-11-15T04:00:00.000Z')
    expect(p.end.toISOString()).toBe('2026-11-15T10:00:00.000Z')
  })

  it('TIME_RANGE sin horas → ValidationError en startLocal', () => {
    expect(
      errorOf(() =>
        periodFor(
          { occupancyMode: 'TIME_RANGE', bufferBeforeMin: 0, bufferAfterMin: 0 },
          { date: '2026-11-14', ...noTimes, timeZone: TZ },
        ),
      ),
    ).toMatchObject({ code: 'VALIDATION', field: 'startLocal' })
  })

  it('SHIFTS no se admite en V2 y el mensaje no dice "turno"', () => {
    expect(
      errorOf(() =>
        periodFor(
          { occupancyMode: 'SHIFTS', bufferBeforeMin: 0, bufferAfterMin: 0 },
          { date: '2026-11-14', ...noTimes, timeZone: TZ },
        ),
      ),
    ).toMatchObject({ code: 'VALIDATION', message: SHIFTS_UNSUPPORTED })
    expect(SHIFTS_UNSUPPORTED).not.toMatch(/turno/i)
  })
})

describe('slotTimesFor', () => {
  it('en FULL_DAY descarta las horas recibidas', () => {
    expect(slotTimesFor('FULL_DAY', { startLocal: '10:00', endLocal: '12:00', endsNextDay: true })).toEqual(
      noTimes,
    )
  })
  it('en TIME_RANGE conserva las horas', () => {
    expect(slotTimesFor('TIME_RANGE', { startLocal: '10:00', endLocal: '12:00' })).toEqual({
      startLocal: '10:00',
      endLocal: '12:00',
      endsNextDay: false,
    })
  })
})

describe('localDatesCovered', () => {
  it('un día completo toca una sola fecha local', () => {
    expect(
      localDatesCovered(
        { start: new Date('2026-11-14T08:00:00Z'), end: new Date('2026-11-15T08:00:00Z') },
        TZ,
      ),
    ).toEqual(['2026-11-14'])
  })
  it('un horario que cruza medianoche toca dos fechas', () => {
    expect(
      localDatesCovered(
        { start: new Date('2026-11-15T04:00:00Z'), end: new Date('2026-11-15T10:00:00Z') },
        TZ,
      ),
    ).toEqual(['2026-11-14', '2026-11-15'])
  })
})
```

`tests/unit/status-paint.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { EventStatus } from '@/generated/prisma/enums'
import {
  CALENDAR_ORDER,
  CALENDAR_PAINT,
  calendarKindOf,
  daySummary,
  EVENT_STATUS_PAINT,
} from '@/modules/scheduling/status-paint'

describe('pintura de estados (V2)', () => {
  it('cinco tipos de calendario en orden fijo, cada uno con punto distinto', () => {
    expect(CALENDAR_ORDER).toEqual(['interes', 'apartado', 'confirmado', 'realizado', 'bloqueo'])
    const dots = CALENDAR_ORDER.map((k) => CALENDAR_PAINT[k].dot)
    expect(new Set(dots).size).toBe(5)
    expect(CALENDAR_ORDER.map((k) => CALENDAR_PAINT[k].label)).toEqual([
      'Interés',
      'Apartado',
      'Confirmado',
      'Realizado',
      'Bloqueo',
    ])
  })

  it('estado del evento → tipo de calendario; vencido y cancelado no se pintan', () => {
    expect(calendarKindOf('DRAFT')).toBe('interes')
    expect(calendarKindOf('QUOTED')).toBe('interes')
    expect(calendarKindOf('HOLD')).toBe('apartado')
    expect(calendarKindOf('CONFIRMED')).toBe('confirmado')
    expect(calendarKindOf('COMPLETED')).toBe('realizado')
    expect(calendarKindOf('EXPIRED')).toBeNull()
    expect(calendarKindOf('CANCELLED')).toBeNull()
  })

  it('resumen textual del día acompaña al color', () => {
    expect(daySummary([])).toBe('libre')
    expect(daySummary(['interes'])).toBe('1 con interés')
    expect(daySummary(['bloqueo', 'apartado', 'apartado'])).toBe('2 apartados, 1 bloqueo')
  })

  it('cada estado del evento tiene etiqueta en español y clases nombradas', () => {
    for (const status of Object.values(EventStatus)) {
      const paint = EVENT_STATUS_PAINT[status]
      expect(paint.label.length).toBeGreaterThan(0)
      expect(paint.border).toMatch(/^border-/)
      expect(paint.text).toMatch(/^text-/)
    }
    expect(EVENT_STATUS_PAINT.HOLD.label).toBe('Apartado')
    expect(EVENT_STATUS_PAINT.EXPIRED.label).toBe('Vencido')
    expect(EVENT_STATUS_PAINT.COMPLETED.label).toBe('Realizado')
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project unit tests/unit/pg-error.test.ts tests/unit/scheduling-period.test.ts tests/unit/status-paint.test.ts`
Expected: FAIL — `Cannot find module '@/lib/pg-error'` (y los otros dos).

- [ ] **Step 3: Implementar**

`src/lib/pg-error.ts`:

```ts
/**
 * SQLSTATE de un error de PostgreSQL. Con `pg` directo viene en `code`; en una consulta cruda de
 * Prisma con `@prisma/adapter-pg` llega como `P2010` y el SQLSTATE real está en
 * `meta.driverAdapterError.cause.originalCode` (verificado con Prisma 7.10.0). Los errores de
 * Prisma traen `clientVersion`; con ellos nunca se lee `code` (sería `P20xx`, no un SQLSTATE).
 */
export function pgErrorCode(e: unknown): string | undefined {
  if (!e || typeof e !== 'object') return undefined
  const err = e as {
    code?: unknown
    clientVersion?: unknown
    meta?: { driverAdapterError?: { cause?: { originalCode?: unknown } } }
  }
  if ('clientVersion' in err) {
    const original = err.meta?.driverAdapterError?.cause?.originalCode
    return typeof original === 'string' ? original : undefined
  }
  return typeof err.code === 'string' ? err.code : undefined
}
```

`src/modules/scheduling/period.ts`:

```ts
import { ValidationError } from '@/lib/errors'
import {
  addLocalDays,
  computePeriod,
  instantToLocal,
  type LocalDate,
  type LocalTime,
} from '@/lib/time'

export type Period = { start: Date; end: Date }
export type VenueTiming = {
  occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
  bufferBeforeMin: number
  bufferAfterMin: number
}
export type Slot = {
  date: LocalDate
  startLocal: LocalTime | null
  endLocal: LocalTime | null
  endsNextDay: boolean
  timeZone: string
}
export type SlotTimes = Pick<Slot, 'startLocal' | 'endLocal' | 'endsNextDay'>

/** `SHIFTS` no tiene regla para elegir horario todavía (alcance V2, "Qué no hace"). */
export const SHIFTS_UNSUPPORTED = 'Este salón todavía no admite apartados ni bloqueos desde la app'

/**
 * Arma el `PeriodInput` de `computePeriod` (V0, `src/lib/time.ts`) desde el salón y el horario
 * pedido. No reimplementa la regla de día completo, buffers ni duración (I-02b).
 */
export function periodFor(venue: VenueTiming, slot: Slot): Period {
  if (venue.occupancyMode === 'SHIFTS') throw new ValidationError(SHIFTS_UNSUPPORTED, 'venueId')
  if (venue.occupancyMode === 'FULL_DAY') {
    return computePeriod({
      mode: 'FULL_DAY',
      eventDate: slot.date,
      timeZone: slot.timeZone,
      bufferBeforeMin: venue.bufferBeforeMin,
      bufferAfterMin: venue.bufferAfterMin,
    })
  }
  if (!slot.startLocal || !slot.endLocal) {
    throw new ValidationError(
      'Indica la hora de inicio y la hora de fin',
      slot.startLocal ? 'endLocal' : 'startLocal',
    )
  }
  return computePeriod({
    mode: 'TIME_RANGE',
    eventDate: slot.date,
    startLocal: slot.startLocal,
    endLocal: slot.endLocal,
    endsNextDay: slot.endsNextDay,
    timeZone: slot.timeZone,
    bufferBeforeMin: venue.bufferBeforeMin,
    bufferAfterMin: venue.bufferAfterMin,
  })
}

/** Horario que se guarda en el evento: en `FULL_DAY` (y `SHIFTS`) no hay horas. */
export function slotTimesFor(
  mode: VenueTiming['occupancyMode'],
  input: {
    startLocal?: string | undefined
    endLocal?: string | undefined
    endsNextDay?: boolean | undefined
  },
): SlotTimes {
  if (mode !== 'TIME_RANGE') return { startLocal: null, endLocal: null, endsNextDay: false }
  return {
    startLocal: input.startLocal ?? null,
    endLocal: input.endLocal ?? null,
    endsNextDay: input.endsNextDay ?? false,
  }
}

/** Fechas locales que toca `[start, end)`; sirve para pintar un bloqueo en cada día del mes. */
export function localDatesCovered(period: Period, timeZone: string): LocalDate[] {
  const first = instantToLocal(period.start, timeZone).date
  const last = instantToLocal(new Date(period.end.getTime() - 1), timeZone).date
  const dates: LocalDate[] = []
  for (let d = first; d <= last; d = addLocalDays(d, 1)) dates.push(d)
  return dates
}
```

`src/modules/scheduling/status-paint.ts`:

```ts
import type { EventStatus } from '@/generated/prisma/enums'

/**
 * Mapeo estado → color de datos reales (V2). No reutiliza `src/modules/prototypes/status.ts`
 * (solo `/prototipo/*` con fixtures), pero usa los mismos tokens nombrados que V0.5 aprobó.
 * V0.5 pintaba `bloqueo` con `muted-foreground`, el token que V1 asignó después a "Interés"; como
 * dos tipos no pueden compartir punto, `bloqueo` pasa a `bg-foreground`.
 */
export type CalendarKind = 'interes' | 'apartado' | 'confirmado' | 'realizado' | 'bloqueo'

export const CALENDAR_ORDER: readonly CalendarKind[] = [
  'interes',
  'apartado',
  'confirmado',
  'realizado',
  'bloqueo',
]

export const CALENDAR_PAINT: Record<
  CalendarKind,
  { label: string; dot: string; one: string; many: string }
> = {
  interes: { label: 'Interés', dot: 'bg-muted-foreground', one: 'con interés', many: 'con interés' },
  apartado: { label: 'Apartado', dot: 'bg-warning', one: 'apartado', many: 'apartados' },
  confirmado: { label: 'Confirmado', dot: 'bg-info', one: 'confirmado', many: 'confirmados' },
  realizado: { label: 'Realizado', dot: 'bg-success', one: 'realizado', many: 'realizados' },
  bloqueo: { label: 'Bloqueo', dot: 'bg-foreground', one: 'bloqueo', many: 'bloqueos' },
}

/** `EXPIRED` y `CANCELLED` no ocupan ni se muestran en el calendario. */
export function calendarKindOf(status: EventStatus): CalendarKind | null {
  switch (status) {
    case 'DRAFT':
    case 'QUOTED':
      return 'interes'
    case 'HOLD':
      return 'apartado'
    case 'CONFIRMED':
      return 'confirmado'
    case 'COMPLETED':
      return 'realizado'
    default:
      return null
  }
}

/** Texto que acompaña a los puntos de un día (D-25: etiqueta además de color). */
export function daySummary(kinds: readonly CalendarKind[]): string {
  if (kinds.length === 0) return 'libre'
  return CALENDAR_ORDER.flatMap((kind) => {
    const n = kinds.filter((k) => k === kind).length
    if (n === 0) return []
    return [`${n} ${n === 1 ? CALENDAR_PAINT[kind].one : CALENDAR_PAINT[kind].many}`]
  }).join(', ')
}

/** Insignia de estado del evento (Detalle y ficha de cliente). */
export const EVENT_STATUS_PAINT: Record<EventStatus, { label: string; border: string; text: string }> =
  {
    DRAFT: { label: 'Borrador', border: 'border-muted-foreground', text: 'text-muted-foreground' },
    QUOTED: { label: 'Cotizado', border: 'border-foreground', text: 'text-foreground' },
    HOLD: { label: 'Apartado', border: 'border-warning', text: 'text-warning' },
    CONFIRMED: { label: 'Confirmado', border: 'border-info', text: 'text-info' },
    COMPLETED: { label: 'Realizado', border: 'border-success', text: 'text-success' },
    CANCELLED: { label: 'Cancelado', border: 'border-destructive', text: 'text-destructive' },
    EXPIRED: {
      label: 'Vencido',
      border: 'border-dashed border-warning',
      text: 'text-muted-foreground',
    },
  }
```

(`QUOTED` pasa de `info` a `foreground` porque `info` es ahora "Confirmado".)

- [ ] **Step 4: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project unit tests/unit/pg-error.test.ts tests/unit/scheduling-period.test.ts tests/unit/status-paint.test.ts tests/unit/no-brand-hex.test.ts`
Expected: PASS.

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/lib/pg-error.ts src/modules/scheduling/period.ts src/modules/scheduling/status-paint.ts tests/unit/pg-error.test.ts tests/unit/scheduling-period.test.ts tests/unit/status-paint.test.ts
git commit -m "feat(scheduling): periodFor, pgErrorCode y pintura de estados

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 3: Candado real de fila y corrección de `changeSeller` (hueco 11)

**Req/CA:** §5.4 (candado + escritura condicional), alcance V2 "Casos de uso" → `changeSeller` (hueco 11): admite `DRAFT`, `QUOTED`, `HOLD`, `CONFIRMED`; toma `FOR UPDATE`; solo P/A (`event.manage`); sin idempotencia.

**Files:**
- Create: `src/modules/events/lock.ts`
- Modify: `src/modules/events/service.ts` (`changeSeller`)
- Test: `tests/db/events-service.test.ts` (añade 2 casos; los de `cancel` se reemplazan en Task 8)

**Interfaces:**
- Consumes: `Tx` (`@/lib/db`), `inScope`/`Ctx` (`@/lib/authz`), `EventStatus` (`@/generated/prisma/enums`), `waitForLockWait` (Task 1).
- Produces:
  - `type LockedEvent = { id: string; venueId: string; status: EventStatus }`
  - `lockEvent(tx: Tx, eventId: string): Promise<LockedEvent>` — `NotFoundError('Evento')` si no existe
  - `lockEventInScope(tx: Tx, ctx: Ctx, eventId: string): Promise<LockedEvent>` — además `ForbiddenError` fuera de alcance
  - `assertStatus(locked: LockedEvent, allowed: readonly EventStatus[]): void` — lanza `stateChanged()`
  - `stateChanged(): ConflictError` (`code: 'STATE_CHANGED'`)

- [ ] **Step 1: Escribir las pruebas que fallan**

En `tests/db/events-service.test.ts`, cambia los imports del inicio a:

```ts
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { eventsService } from '@/modules/events/service'
import { testDatabaseUrl, truncateAll } from '../helpers/db'
import { waitForLockWait } from '../helpers/sync'
```

Y añade estos dos casos dentro del `describe` existente (después de `'cambiar vendedor en CANCELLED rechaza VALIDATION'`):

```ts
  it('P/A cambian vendedor en HOLD y en CONFIRMED (hueco 11); V sigue sin poder', async () => {
    const { venue, other, event } = await seedEvent()
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'S1' },
      venueIds: [venue.id],
    }
    const adminOtherVenue: Ctx = {
      actor: { kind: 'user', id: 'a2', role: 'ADMIN', name: 'A2' },
      venueIds: ['otro-salon'],
    }
    for (const status of ['HOLD', 'CONFIRMED'] as const) {
      await prisma.event.update({ where: { id: event.id }, data: { status, sellerId: 's1' } })
      await expect(
        eventsService.changeSeller(seller, event.id, { sellerId: other.id, reason: 'reasignación' }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' })
      await expect(
        eventsService.changeSeller(adminOtherVenue, event.id, {
          sellerId: other.id,
          reason: 'reasignación',
        }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' })
      await eventsService.changeSeller(admin, event.id, {
        sellerId: other.id,
        reason: `cambio en ${status}`,
      })
      const updated = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
      expect(updated.status).toBe(status)
      expect(updated.sellerId).toBe(other.id)
    }
  })

  it('cambiar vendedor espera el candado real de la fila (FOR UPDATE), no lee con findUnique', async () => {
    const { venue, other, event } = await seedEvent()
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
      let settled = false
      const change = eventsService
        .changeSeller(admin, event.id, { sellerId: other.id, reason: 'reasignación' })
        .finally(() => {
          settled = true
        })
      await waitForLockWait(observer, 1)
      expect(settled).toBe(false)
      await holder.query('COMMIT')
      await change
      const updated = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
      expect(updated.sellerId).toBe(other.id)
    } finally {
      await holder.end()
      await observer.end()
    }
  })
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/events-service.test.ts`
Expected: FAIL — el primer caso nuevo recibe `VALIDATION` en `HOLD` ("ya no admite cambios de datos en este estado"); el segundo, `timeout esperando 1 transacción(es) bloqueada(s)` (V1 no espera el candado).

- [ ] **Step 3: Implementar `lock.ts`**

`src/modules/events/lock.ts`:

```ts
import type { EventStatus } from '@/generated/prisma/enums'
import { inScope, type Ctx } from '@/lib/authz'
import type { Tx } from '@/lib/db'
import { ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors'

export type LockedEvent = { id: string; venueId: string; status: EventStatus }

/** §5.4: candado real de la fila agregada. Toda mutación de un evento desde V2 empieza aquí. */
export async function lockEvent(tx: Tx, eventId: string): Promise<LockedEvent> {
  const rows = await tx.$queryRaw<{ id: string; venue_id: string; status: EventStatus }[]>`
    SELECT id, venue_id, status::text AS status FROM events WHERE id = ${eventId} FOR UPDATE`
  const row = rows[0]
  if (!row) throw new NotFoundError('Evento')
  return { id: row.id, venueId: row.venue_id, status: row.status }
}

export async function lockEventInScope(tx: Tx, ctx: Ctx, eventId: string): Promise<LockedEvent> {
  const locked = await lockEvent(tx, eventId)
  if (!inScope(ctx, locked.venueId)) throw new ForbiddenError('Este salón está fuera de tu alcance')
  return locked
}

export function stateChanged(): ConflictError {
  return new ConflictError(
    'STATE_CHANGED',
    'El evento cambió de estado. Recarga la página e inténtalo de nuevo.',
  )
}

export function assertStatus(locked: LockedEvent, allowed: readonly EventStatus[]): void {
  if (!allowed.includes(locked.status)) throw stateChanged()
}
```

- [ ] **Step 4: Corregir `changeSeller`**

En `src/modules/events/service.ts`, añade el import:

```ts
import { lockEventInScope } from './lock'
```

y la constante encima de `export const eventsService`:

```ts
/** Hueco 11: el vendedor se puede cambiar mientras la reserva sigue viva. */
const SELLER_CHANGE_STATUSES = ['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED'] as const
```

Reemplaza el método `changeSeller` completo por:

```ts
  async changeSeller(ctx: Ctx, id: string, raw: ChangeSellerInput): Promise<void> {
    authorize(ctx, 'event.manage')
    const input = parseWith(changeSellerSchema, raw)
    await withTx(async (tx) => {
      const locked = await lockEventInScope(tx, ctx, id)
      if (!(SELLER_CHANGE_STATUSES as readonly string[]).includes(locked.status)) {
        throw new ValidationError('El evento ya no admite cambio de vendedor en este estado')
      }
      const before = await tx.event.findUniqueOrThrow({
        where: { id },
        select: { sellerId: true },
      })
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
```

`updateNonMonetary` y `cancel` no cambian en esta tarea (`cancel` se elimina en Task 8).

- [ ] **Step 5: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/events-service.test.ts`
Expected: PASS (los 8 casos, incluido `'cambiar vendedor en CANCELLED rechaza VALIDATION'`).

- [ ] **Step 6: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/events/lock.ts src/modules/events/service.ts tests/db/events-service.test.ts
git commit -m "fix(events): candado FOR UPDATE y cambio de vendedor en HOLD/CONFIRMED

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Módulo `scheduling` — esquemas, escrituras de `occupancies` y consultas

**Req/CA:** I-01 (`23P01` → `ConflictError` con salón y fecha, CA-2), I-02 (una ocupación por evento), alcance V2 "Pantallas" (bloqueos vigentes por día) y §8.3 (búsquedas del worker).

**Files:**
- Create: `src/modules/scheduling/schemas.ts`
- Create: `src/modules/scheduling/service.ts`
- Create: `src/modules/scheduling/queries.ts`
- Create: `tests/helpers/scheduling-seed.ts`
- Test: `tests/db/scheduling.test.ts`

**Interfaces:**
- Consumes: `Period`, `periodFor`, `localDatesCovered` (Task 2); `pgErrorCode` (Task 2); `formatLongDate` (`@/lib/calendar-format`); `localDateSchema` (`@/modules/events/schemas`).
- Produces (`schemas.ts`):
  - `holdEventSchema` → `HoldEventInput = { idempotencyKey: string; startLocal?: string; endLocal?: string; endsNextDay?: boolean }`
  - `rescheduleEventSchema` → `RescheduleEventInput = { idempotencyKey: string; venueId: string; eventDate: string; startLocal?; endLocal?; endsNextDay? }`
  - `cancelEventSchema` → `CancelEventInput = { idempotencyKey: string; reason: string; cancellationCharge?: string }`
  - `reasonOnlySchema` → `ReasonOnlyInput = { reason: string }`
  - `adminBlockSchema` → `AdminBlockInput = { venueId: string; date: string; reason: string; startLocal?; endLocal?; endsNextDay? }`
  - `parseInput<S extends z.ZodType>(schema: S, raw: unknown): z.output<S>` (lanza `ValidationError` con `field`)
- Produces (`service.ts`):
  - `class OccupancyOverlapError extends ConflictError` (`code: 'OCCUPANCY_CONFLICT'`, `venueId: string`, `period: Period`, mensaje `"<salón> ya está ocupado el <fecha larga>"`)
  - `type OverlapLabel = { venueName: string; date: LocalDate }`
  - `schedulingService.insertEventOccupancy(tx, { eventId, venueId, period, createdById: string | null, label: OverlapLabel }): Promise<void>`
  - `schedulingService.moveEventOccupancy(tx, { eventId, venueId, period, label }): Promise<void>`
  - `schedulingService.deleteEventOccupancy(tx, eventId): Promise<number>`
  - `schedulingService.occupancyEndOf(tx, eventId): Promise<Date | null>`
  - `schedulingService.insertAdminBlock(tx, { venueId, period, reason, createdById, label }): Promise<string>`
  - `schedulingService.lockAdminBlock(tx, occupancyId): Promise<{ venueId: string; reason: string | null } | null>`
  - `schedulingService.deleteAdminBlock(tx, occupancyId): Promise<void>`
- Produces (`queries.ts`):
  - `type BlockRow = { id: string; venueId: string; venueName: string; reason: string | null; start: Date; end: Date; dates: LocalDate[] }`
  - `schedulingQueries.listBlocks(ctx, venueId: string | 'todos', from: LocalDate, toExclusive: LocalDate, timeZone: string): Promise<BlockRow[]>` (`venue.read`)
  - `schedulingQueries.getEventOccupancy(ctx, eventId): Promise<Period | null>` (`venue.read` + alcance)
  - Internas (sin `ctx`, solo para `src/usecases/*` y `src/jobs/*`, que ya autorizaron): `findExpirableHoldsOverlapping(venueId, period, now): Promise<string[]>`, `listDueHoldIds(now): Promise<string[]>`, `listCompletableEventIds(now): Promise<string[]>`
- Produces (tests): `tests/helpers/scheduling-seed.ts` con `TZ`, `owner`, `adminOf(...ids)`, `sellerOf(...ids)`, `resetScheduling()`, `seedVenue(data?)`, `seedEvent(venueId, data?)`, `seedHeldEvent(venueId, { eventDate?, holdExpiresAt })`, `occupancyOf(eventId)`, `auditOf(eventId)`.

- [ ] **Step 1: Escribir el ayudante de semillas**

`tests/helpers/scheduling-seed.ts`:

```ts
import { truncateAll } from './db'
import type { EventStatus } from '@/generated/prisma/enums'
import type { Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { periodFor } from '@/modules/scheduling/period'
import { schedulingService } from '@/modules/scheduling/service'
import { settingsService } from '@/modules/settings/service'

export const TZ = 'America/Tijuana'

export const owner: Ctx = {
  actor: { kind: 'user', id: 'u-owner', role: 'OWNER', name: 'Dueña' },
  venueIds: 'ALL',
}
export const adminOf = (...venueIds: string[]): Ctx => ({
  actor: { kind: 'user', id: 'u-admin', role: 'ADMIN', name: 'Admin' },
  venueIds,
})
export const sellerOf = (...venueIds: string[]): Ctx => ({
  actor: { kind: 'user', id: 'u-seller', role: 'SELLER', name: 'Vendedora' },
  venueIds,
})

/** Base vacía + `Company`/`Settings` por defecto (zona America/Tijuana, `holdHours` 48) + 3 usuarios. */
export async function resetScheduling(): Promise<void> {
  await truncateAll()
  await settingsService.ensureDefaults()
  await prisma.user.createMany({
    data: [
      { id: 'u-owner', name: 'Dueña', email: 'owner@x.test', role: 'OWNER' },
      { id: 'u-admin', name: 'Admin', email: 'admin@x.test', role: 'ADMIN' },
      { id: 'u-seller', name: 'Vendedora', email: 'seller@x.test', role: 'SELLER' },
    ],
  })
}

export function seedVenue(
  data: {
    name?: string
    occupancyMode?: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
    bufferBeforeMin?: number
    bufferAfterMin?: number
  } = {},
) {
  return prisma.venue.create({
    data: {
      name: data.name ?? 'Salón Jardín',
      occupancyMode: data.occupancyMode ?? 'FULL_DAY',
      bufferBeforeMin: data.bufferBeforeMin ?? 0,
      bufferAfterMin: data.bufferAfterMin ?? 0,
    },
  })
}

let customerSeq = 0
export async function seedEvent(
  venueId: string,
  data: { eventDate?: string; status?: EventStatus } = {},
) {
  customerSeq += 1
  const customer = await prisma.customer.create({
    data: {
      name: `Cliente ${customerSeq}`,
      phone: `66400${String(customerSeq).padStart(5, '0')}`,
    },
  })
  return prisma.event.create({
    data: {
      customerId: customer.id,
      venueId,
      sellerId: 'u-seller',
      commissionRateBps: 0,
      status: data.status ?? 'DRAFT',
      eventDate: data.eventDate ?? '2030-03-16',
      timeZone: TZ,
    },
  })
}

/**
 * Evento en HOLD con su ocupación de día completo, escrito sin `holdEvent` (que llega en Task 6).
 * Solo para salones `FULL_DAY`.
 */
export async function seedHeldEvent(
  venueId: string,
  data: { eventDate?: string; holdExpiresAt: Date },
) {
  const event = await seedEvent(venueId, { eventDate: data.eventDate ?? '2030-03-16' })
  const venue = await prisma.venue.findUniqueOrThrow({ where: { id: venueId } })
  const period = periodFor(venue, {
    date: event.eventDate,
    startLocal: null,
    endLocal: null,
    endsNextDay: false,
    timeZone: TZ,
  })
  await withTx(async (tx) => {
    await schedulingService.insertEventOccupancy(tx, {
      eventId: event.id,
      venueId,
      period,
      createdById: null,
      label: { venueName: venue.name, date: event.eventDate },
    })
    await tx.event.update({
      where: { id: event.id },
      data: { status: 'HOLD', holdExpiresAt: data.holdExpiresAt },
    })
  })
  return event
}

export async function occupancyOf(
  eventId: string,
): Promise<{ venueId: string; start: Date; end: Date } | null> {
  const rows = await prisma.$queryRaw<{ venue_id: string; start: Date; end: Date }[]>`
    SELECT venue_id, lower(period) AS start, upper(period) AS "end"
    FROM occupancies WHERE event_id = ${eventId}`
  const row = rows[0]
  return row ? { venueId: row.venue_id, start: row.start, end: row.end } : null
}

export function auditOf(eventId: string) {
  return prisma.auditLog.findMany({
    where: { entity: 'Event', entityId: eventId },
    orderBy: [{ at: 'asc' }, { id: 'asc' }],
  })
}
```

(`./db` va primero: fija `DATABASE_URL` a la base de pruebas antes de que se cree el cliente Prisma.)

- [ ] **Step 2: Escribir la prueba que falla**

`tests/db/scheduling.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { periodFor, type Period } from '@/modules/scheduling/period'
import { schedulingQueries } from '@/modules/scheduling/queries'
import { OccupancyOverlapError, schedulingService } from '@/modules/scheduling/service'
import {
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
  TZ,
} from '../helpers/scheduling-seed'

const fullDay = (date: string) => ({
  date,
  startLocal: null,
  endLocal: null,
  endsNextDay: false,
  timeZone: TZ,
})
const inOneHour = () => new Date(Date.now() + 3_600_000)
const oneSecondAgo = () => new Date(Date.now() - 1_000)

function block(venueId: string, venueName: string, period: Period, date: string) {
  return withTx((tx) =>
    schedulingService.insertAdminBlock(tx, {
      venueId,
      period,
      reason: 'Mantenimiento',
      createdById: 'u-owner',
      label: { venueName, date },
    }),
  )
}

describe('scheduling: occupancies', () => {
  beforeEach(resetScheduling)

  it('un choque de la exclusión se traduce a OCCUPANCY_CONFLICT con salón y fecha (CA-2)', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    await seedHeldEvent(venue.id, { eventDate: '2030-03-16', holdExpiresAt: inOneHour() })
    const error = await seedHeldEvent(venue.id, {
      eventDate: '2030-03-16',
      holdExpiresAt: inOneHour(),
    }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(OccupancyOverlapError)
    expect(error).toMatchObject({ code: 'OCCUPANCY_CONFLICT', venueId: venue.id })
    expect((error as Error).message).toBe(
      'Salón Jardín ya está ocupado el sábado 16 de marzo de 2030',
    )
  })

  it('moveEventOccupancy cambia salón y periodo en una sola sentencia (FK diferida)', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const event = await seedHeldEvent(a.id, { holdExpiresAt: inOneHour() })
    const target = periodFor(b, fullDay('2030-03-23'))
    await withTx(async (tx) => {
      await tx.event.update({ where: { id: event.id }, data: { venueId: b.id } })
      await schedulingService.moveEventOccupancy(tx, {
        eventId: event.id,
        venueId: b.id,
        period: target,
        label: { venueName: 'B', date: '2030-03-23' },
      })
    })
    expect(await occupancyOf(event.id)).toEqual({ venueId: b.id, ...target })
  })

  it('deleteEventOccupancy y occupancyEndOf', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
    const expected = periodFor(venue, fullDay('2030-03-16'))
    expect(await withTx((tx) => schedulingService.occupancyEndOf(tx, event.id))).toEqual(
      expected.end,
    )
    expect(await withTx((tx) => schedulingService.deleteEventOccupancy(tx, event.id))).toBe(1)
    expect(await withTx((tx) => schedulingService.deleteEventOccupancy(tx, event.id))).toBe(0)
    expect(await withTx((tx) => schedulingService.occupancyEndOf(tx, event.id))).toBeNull()
  })

  it('listBlocks: fechas que toca cada bloqueo, alcance y filtro de salón', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B', occupancyMode: 'TIME_RANGE' })
    await block(a.id, 'A', periodFor(a, fullDay('2030-03-14')), '2030-03-14')
    const night = periodFor(
      { occupancyMode: 'TIME_RANGE', bufferBeforeMin: 0, bufferAfterMin: 0 },
      { date: '2030-03-20', startLocal: '22:00', endLocal: '02:00', endsNextDay: true, timeZone: TZ },
    )
    await block(b.id, 'B', night, '2030-03-20')

    const all = await schedulingQueries.listBlocks(owner, 'todos', '2030-03-01', '2030-04-01', TZ)
    expect(all.map((r) => [r.venueName, r.dates])).toEqual([
      ['A', ['2030-03-14']],
      ['B', ['2030-03-20', '2030-03-21']],
    ])
    expect(all[0]).toMatchObject({ reason: 'Mantenimiento', venueId: a.id })

    const sellerA = await schedulingQueries.listBlocks(
      sellerOf(a.id),
      'todos',
      '2030-03-01',
      '2030-04-01',
      TZ,
    )
    expect(sellerA.map((r) => r.venueId)).toEqual([a.id])
    const onlyB = await schedulingQueries.listBlocks(owner, b.id, '2030-03-01', '2030-04-01', TZ)
    expect(onlyB.map((r) => r.venueId)).toEqual([b.id])
    const oneDay = await schedulingQueries.listBlocks(owner, 'todos', '2030-03-21', '2030-03-22', TZ)
    expect(oneDay.map((r) => r.dates)).toEqual([['2030-03-21']])
    expect(
      await schedulingQueries.listBlocks(owner, 'todos', '2030-04-01', '2030-05-01', TZ),
    ).toEqual([])
  })

  it('getEventOccupancy: periodo con ocupación, null sin ella, Forbidden fuera de alcance', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const held = await seedHeldEvent(a.id, { holdExpiresAt: inOneHour() })
    const draft = await seedEvent(a.id)
    expect(await schedulingQueries.getEventOccupancy(owner, held.id)).toEqual(
      periodFor(a, fullDay('2030-03-16')),
    )
    expect(await schedulingQueries.getEventOccupancy(owner, draft.id)).toBeNull()
    await expect(
      schedulingQueries.getEventOccupancy(sellerOf(b.id), held.id),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('findExpirableHoldsOverlapping: solo apartados vencidos que pisan el intervalo', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const expiredA = await seedHeldEvent(a.id, {
      eventDate: '2030-03-16',
      holdExpiresAt: oneSecondAgo(),
    })
    await seedHeldEvent(a.id, { eventDate: '2030-03-17', holdExpiresAt: inOneHour() })
    await seedHeldEvent(b.id, { eventDate: '2030-03-16', holdExpiresAt: oneSecondAgo() })
    const now = new Date()
    expect(
      await schedulingQueries.findExpirableHoldsOverlapping(
        a.id,
        periodFor(a, fullDay('2030-03-16')),
        now,
      ),
    ).toEqual([expiredA.id])
    expect(
      await schedulingQueries.findExpirableHoldsOverlapping(
        a.id,
        periodFor(a, fullDay('2030-03-17')),
        now,
      ),
    ).toEqual([])
  })

  it('listDueHoldIds y listCompletableEventIds', async () => {
    const venue = await seedVenue()
    const due = await seedHeldEvent(venue.id, {
      eventDate: '2030-03-16',
      holdExpiresAt: oneSecondAgo(),
    })
    await seedHeldEvent(venue.id, { eventDate: '2030-03-17', holdExpiresAt: inOneHour() })
    const past = await seedHeldEvent(venue.id, {
      eventDate: '2020-01-10',
      holdExpiresAt: inOneHour(),
    })
    const future = await seedHeldEvent(venue.id, {
      eventDate: '2030-03-18',
      holdExpiresAt: inOneHour(),
    })
    await prisma.event.updateMany({
      where: { id: { in: [past.id, future.id] } },
      data: { status: 'CONFIRMED', holdExpiresAt: null },
    })
    const now = new Date()
    expect(await schedulingQueries.listDueHoldIds(now)).toEqual([due.id])
    expect(await schedulingQueries.listCompletableEventIds(now)).toEqual([past.id])
  })
})
```

- [ ] **Step 3: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/scheduling.test.ts`
Expected: FAIL — `Cannot find module '@/modules/scheduling/service'`.

- [ ] **Step 4: Implementar `schemas.ts`**

`src/modules/scheduling/schemas.ts`:

```ts
import { z } from 'zod'
import { ValidationError } from '@/lib/errors'
import { localDateSchema } from '@/modules/events/schemas'

const timeSchema = z.string().regex(/^\d{2}:\d{2}$/, 'Hora inválida (HH:mm)')
const reasonSchema = z
  .string()
  .trim()
  .min(3, 'Escribe el motivo (mínimo 3 caracteres)')
  .max(500, 'El motivo no puede pasar de 500 caracteres')

/** La genera el cliente al abrir el formulario (§5.5). */
export const idempotencyKeySchema = z.uuid('Clave de operación inválida; recarga la página')

/** Horario: solo se usa si el salón es TIME_RANGE (ver `slotTimesFor`). */
const slotTimesSchema = z.object({
  startLocal: timeSchema.optional(),
  endLocal: timeSchema.optional(),
  endsNextDay: z.boolean().default(false),
})

export const holdEventSchema = slotTimesSchema.extend({ idempotencyKey: idempotencyKeySchema })
export type HoldEventInput = z.input<typeof holdEventSchema>

export const rescheduleEventSchema = slotTimesSchema.extend({
  idempotencyKey: idempotencyKeySchema,
  venueId: z.string().min(1, 'Elige un salón'),
  eventDate: localDateSchema,
})
export type RescheduleEventInput = z.input<typeof rescheduleEventSchema>

export const cancelEventSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
  cancellationCharge: z.string().trim().max(20).optional(),
})
export type CancelEventInput = z.input<typeof cancelEventSchema>

export const reasonOnlySchema = z.object({ reason: reasonSchema })
export type ReasonOnlyInput = z.input<typeof reasonOnlySchema>

export const adminBlockSchema = slotTimesSchema.extend({
  venueId: z.string().min(1, 'Elige un salón'),
  date: localDateSchema,
  reason: z
    .string()
    .trim()
    .min(3, 'Escribe el motivo (mínimo 3 caracteres)')
    .max(200, 'El motivo no puede pasar de 200 caracteres'),
})
export type AdminBlockInput = z.input<typeof adminBlockSchema>

export function parseInput<S extends z.ZodType>(schema: S, raw: unknown): z.output<S> {
  const result = schema.safeParse(raw)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new ValidationError(issue?.message ?? 'Datos inválidos', String(issue?.path[0] ?? ''))
  }
  return result.data
}
```

- [ ] **Step 5: Implementar `service.ts`**

`src/modules/scheduling/service.ts`:

```ts
import { formatLongDate } from '@/lib/calendar-format'
import type { Tx } from '@/lib/db'
import { ConflictError } from '@/lib/errors'
import { pgErrorCode } from '@/lib/pg-error'
import type { LocalDate } from '@/lib/time'
import type { Period } from './period'

/** Salón y fecha que el usuario reconoce, para el mensaje de choque (CA-2). */
export type OverlapLabel = { venueName: string; date: LocalDate }

/** `23P01` de `occupancies_no_overlap` (I-01). Lleva salón e intervalo para la expiración en línea. */
export class OccupancyOverlapError extends ConflictError {
  constructor(
    public readonly venueId: string,
    public readonly period: Period,
    label: OverlapLabel,
  ) {
    super('OCCUPANCY_CONFLICT', `${label.venueName} ya está ocupado el ${formatLongDate(label.date)}`)
  }
}

function rethrowOverlap(e: unknown, venueId: string, period: Period, label: OverlapLabel): never {
  if (pgErrorCode(e) === '23P01') throw new OccupancyOverlapError(venueId, period, label)
  throw e
}

/**
 * Único escritor de `occupancies`. Recibe la `tx` del caso de uso (§5.4) y nunca abre la suya.
 * `period` siempre semiabierto `[start, end)` desde instantes ISO (I-01b).
 */
export const schedulingService = {
  async insertEventOccupancy(
    tx: Tx,
    p: { eventId: string; venueId: string; period: Period; createdById: string | null; label: OverlapLabel },
  ): Promise<void> {
    try {
      await tx.$executeRaw`
        INSERT INTO occupancies (id, venue_id, period, kind, event_id, created_by_id, created_at)
        VALUES (gen_random_uuid()::text, ${p.venueId},
          tstzrange(${p.period.start.toISOString()}::timestamptz, ${p.period.end.toISOString()}::timestamptz, '[)'),
          'EVENT', ${p.eventId}, ${p.createdById}, now())`
    } catch (e) {
      rethrowOverlap(e, p.venueId, p.period, p.label)
    }
  },

  /** Reprogramar: salón y periodo en UNA sentencia, para que la exclusión vea solo el estado final. */
  async moveEventOccupancy(
    tx: Tx,
    p: { eventId: string; venueId: string; period: Period; label: OverlapLabel },
  ): Promise<void> {
    let count: number
    try {
      count = await tx.$executeRaw`
        UPDATE occupancies SET venue_id = ${p.venueId},
          period = tstzrange(${p.period.start.toISOString()}::timestamptz, ${p.period.end.toISOString()}::timestamptz, '[)')
        WHERE event_id = ${p.eventId}`
    } catch (e) {
      rethrowOverlap(e, p.venueId, p.period, p.label)
    }
    if (count !== 1) throw new Error(`I-02: el evento ${p.eventId} no tiene ocupación que mover`)
  },

  deleteEventOccupancy(tx: Tx, eventId: string): Promise<number> {
    return tx.$executeRaw`DELETE FROM occupancies WHERE event_id = ${eventId}`
  },

  async occupancyEndOf(tx: Tx, eventId: string): Promise<Date | null> {
    const rows = await tx.$queryRaw<{ end: Date }[]>`
      SELECT upper(period) AS "end" FROM occupancies WHERE event_id = ${eventId}`
    return rows[0]?.end ?? null
  },

  async insertAdminBlock(
    tx: Tx,
    p: { venueId: string; period: Period; reason: string; createdById: string | null; label: OverlapLabel },
  ): Promise<string> {
    try {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO occupancies (id, venue_id, period, kind, reason, created_by_id, created_at)
        VALUES (gen_random_uuid()::text, ${p.venueId},
          tstzrange(${p.period.start.toISOString()}::timestamptz, ${p.period.end.toISOString()}::timestamptz, '[)'),
          'ADMIN_BLOCK', ${p.reason}, ${p.createdById}, now())
        RETURNING id`
      return rows[0]!.id
    } catch (e) {
      rethrowOverlap(e, p.venueId, p.period, p.label)
    }
  },

  async lockAdminBlock(
    tx: Tx,
    occupancyId: string,
  ): Promise<{ venueId: string; reason: string | null } | null> {
    const rows = await tx.$queryRaw<{ venue_id: string; reason: string | null }[]>`
      SELECT venue_id, reason FROM occupancies
      WHERE id = ${occupancyId} AND kind = 'ADMIN_BLOCK' FOR UPDATE`
    const row = rows[0]
    return row ? { venueId: row.venue_id, reason: row.reason } : null
  },

  async deleteAdminBlock(tx: Tx, occupancyId: string): Promise<void> {
    await tx.$executeRaw`DELETE FROM occupancies WHERE id = ${occupancyId} AND kind = 'ADMIN_BLOCK'`
  },
}
```

- [ ] **Step 6: Implementar `queries.ts`**

`src/modules/scheduling/queries.ts`:

```ts
import { authorize, inScope, type Ctx } from '@/lib/authz'
import { Prisma, prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { startOfLocalDay, type LocalDate } from '@/lib/time'
import { localDatesCovered, type Period } from './period'

export type BlockRow = {
  id: string
  venueId: string
  venueName: string
  reason: string | null
  start: Date
  end: Date
  dates: LocalDate[]
}

/** Selector de salón AND alcance del usuario, igual que `venueScopeAnd` de `events/queries.ts`. */
function venueClause(ctx: Ctx, venueId: string | 'todos'): Prisma.Sql {
  const parts: Prisma.Sql[] = []
  if (venueId !== 'todos') parts.push(Prisma.sql`AND o.venue_id = ${venueId}`)
  if (ctx.venueIds !== 'ALL') {
    parts.push(
      ctx.venueIds.length === 0
        ? Prisma.sql`AND false`
        : Prisma.sql`AND o.venue_id IN (${Prisma.join(ctx.venueIds)})`,
    )
  }
  return parts.length === 0 ? Prisma.empty : Prisma.join(parts, ' ')
}

const isoRange = (p: Period) => [p.start.toISOString(), p.end.toISOString()] as const

export const schedulingQueries = {
  /** Bloqueos administrativos que tocan las fechas locales `[from, toExclusive)`. */
  async listBlocks(
    ctx: Ctx,
    venueId: string | 'todos',
    from: LocalDate,
    toExclusive: LocalDate,
    timeZone: string,
  ): Promise<BlockRow[]> {
    authorize(ctx, 'venue.read')
    const [rangeStart, rangeEnd] = isoRange({
      start: startOfLocalDay(from, timeZone),
      end: startOfLocalDay(toExclusive, timeZone),
    })
    const rows = await prisma.$queryRaw<
      { id: string; venue_id: string; venue_name: string; reason: string | null; start: Date; end: Date }[]
    >`
      SELECT o.id, o.venue_id, v.name AS venue_name, o.reason,
        lower(o.period) AS start, upper(o.period) AS "end"
      FROM occupancies o JOIN venues v ON v.id = o.venue_id
      WHERE o.kind = 'ADMIN_BLOCK'
        AND o.period && tstzrange(${rangeStart}::timestamptz, ${rangeEnd}::timestamptz, '[)')
        ${venueClause(ctx, venueId)}
      ORDER BY lower(o.period), o.id`
    return rows.map((r) => ({
      id: r.id,
      venueId: r.venue_id,
      venueName: r.venue_name,
      reason: r.reason,
      start: r.start,
      end: r.end,
      dates: localDatesCovered({ start: r.start, end: r.end }, timeZone).filter(
        (d) => d >= from && d < toExclusive,
      ),
    }))
  },

  async getEventOccupancy(ctx: Ctx, eventId: string): Promise<Period | null> {
    authorize(ctx, 'venue.read')
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { venueId: true },
    })
    if (!event) throw new NotFoundError('Evento')
    if (!inScope(ctx, event.venueId)) throw new ForbiddenError('Este salón está fuera de tu alcance')
    const rows = await prisma.$queryRaw<{ start: Date; end: Date }[]>`
      SELECT lower(period) AS start, upper(period) AS "end" FROM occupancies WHERE event_id = ${eventId}`
    const row = rows[0]
    return row ? { start: row.start, end: row.end } : null
  },

  /**
   * Interna (sin `ctx`): apartados vencidos cuya ocupación pisa `period` en `venueId` (P-03).
   * `hold_expires_at` es `timestamp` sin zona (convención Prisma, UTC): se compara con Prisma,
   * no en SQL crudo, para no depender del `TimeZone` de la sesión.
   */
  async findExpirableHoldsOverlapping(
    venueId: string,
    period: Period,
    now: Date,
  ): Promise<string[]> {
    const [start, end] = isoRange(period)
    const overlapping = await prisma.$queryRaw<{ event_id: string }[]>`
      SELECT event_id FROM occupancies
      WHERE venue_id = ${venueId} AND kind = 'EVENT'
        AND period && tstzrange(${start}::timestamptz, ${end}::timestamptz, '[)')`
    if (overlapping.length === 0) return []
    const rows = await prisma.event.findMany({
      where: {
        id: { in: overlapping.map((r) => r.event_id) },
        status: 'HOLD',
        holdExpiresAt: { lte: now },
      },
      select: { id: true },
      orderBy: { id: 'asc' },
    })
    return rows.map((r) => r.id)
  },

  /** Interna (worker `holds.expire`). */
  async listDueHoldIds(now: Date): Promise<string[]> {
    const rows = await prisma.event.findMany({
      where: { status: 'HOLD', holdExpiresAt: { lte: now } },
      select: { id: true },
      orderBy: { id: 'asc' },
    })
    return rows.map((r) => r.id)
  },

  /** Interna (worker `events.complete`): `CONFIRMED` cuya ocupación ya terminó (incluye buffer). */
  async listCompletableEventIds(now: Date): Promise<string[]> {
    const rows = await prisma.$queryRaw<{ id: string }[]>`
      SELECT e.id FROM events e JOIN occupancies o ON o.event_id = e.id
      WHERE e.status = 'CONFIRMED' AND upper(o.period) <= ${now.toISOString()}::timestamptz
      ORDER BY e.id`
    return rows.map((r) => r.id)
  },
}
```

- [ ] **Step 7: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project db tests/db/scheduling.test.ts`
Expected: PASS (7 casos).

- [ ] **Step 8: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/scheduling/schemas.ts src/modules/scheduling/service.ts src/modules/scheduling/queries.ts tests/helpers/scheduling-seed.ts tests/db/scheduling.test.ts
git commit -m "feat(scheduling): escrituras de occupancies, bloqueos vigentes y consultas del worker

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 5: `expireHoldIfDue` y el cron `holds.expire`

**Req/CA:** §3.2 `HOLD→EXPIRED` (borra `Occupancy`, registra `expiredAt`), P-03, §5.5 (clave `hold-expire:<eventId>:<holdExpiresAt>`, `scope: 'event.hold'`), §8.3 (`holds.expire` cada minuto con `missed: 'once'`; `/api/health` reporta la antigüedad del último `holds.expire`), CA-23 (actor de sistema, `actorLabel=worker:holds.expire`), alcance V2 (sin comprobar `Payment` todavía, pero en el sitio exacto donde V3 la añadirá).

**Files:**
- Create: `src/usecases/expire-hold.ts`
- Create: `src/jobs/handlers/holds-expire.ts`
- Modify: `src/jobs/queues.ts`, `src/jobs/boss.ts` (`ensureQueues`), `src/jobs/worker.ts`
- Modify: `src/app/api/health/route.ts`
- Test: `tests/db/expire-hold.test.ts`, `tests/db/worker-schedules.test.ts`, `tests/db/health.test.ts`

**Interfaces:**
- Consumes: `lockEvent` (Task 3), `schedulingService.deleteEventOccupancy`, `schedulingQueries.listDueHoldIds` (Task 4), `withIdempotency` (`@/lib/idempotency`), `recordHeartbeat` (`src/jobs/handlers/heartbeat.ts`).
- Produces:
  - `type ExpireHoldResult = { expired: boolean }`
  - `expireHoldIfDue(ctx: Ctx, eventId: string): Promise<ExpireHoldResult>` — exige `system.expireHold` (solo actor de sistema)
  - `HOLDS_EXPIRE_ACTOR = 'worker:holds.expire'`, `runHoldsExpire(now?: Date): Promise<{ checked: number; expired: number }>`
  - `QUEUES.holdsExpire = 'holds.expire'`
  - Audit `action: 'event.expire'`
  - `/api/health` → campo `holdsExpireAgeSec: number | null`

- [ ] **Step 1: Escribir las pruebas que fallan**

`tests/db/expire-hold.test.ts`:

```ts
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { runHoldsExpire } from '@/jobs/handlers/holds-expire'
import { expireHoldIfDue } from '@/usecases/expire-hold'
import { testDatabaseUrl } from '../helpers/db'
import {
  auditOf,
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const worker = systemCtx('worker:holds.expire')
const oneSecondAgo = () => new Date(Date.now() - 1_000)
const inOneHour = () => new Date(Date.now() + 3_600_000)

describe('expireHoldIfDue', () => {
  beforeEach(resetScheduling)

  it('HOLD vencido sin pagos → EXPIRED, borra la ocupación y audita como worker (CA-23)', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: oneSecondAgo() })
    expect(await expireHoldIfDue(worker, event.id)).toEqual({ expired: true })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.status).toBe('EXPIRED')
    expect(after.expiredAt).not.toBeNull()
    expect(after.eventDate).toBe('2030-03-16')
    expect(await occupancyOf(event.id)).toBeNull()
    const audit = await auditOf(event.id)
    expect(audit.map((a) => [a.action, a.actorLabel, a.actorId])).toEqual([
      ['event.expire', 'worker:holds.expire', null],
    ])
  })

  it('vigente, o en otro estado → no hace nada', async () => {
    const venue = await seedVenue()
    const live = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
    const draft = await seedEvent(venue.id, { eventDate: '2030-03-17' })
    expect(await expireHoldIfDue(worker, live.id)).toEqual({ expired: false })
    expect(await expireHoldIfDue(worker, draft.id)).toEqual({ expired: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: live.id } })).status).toBe('HOLD')
    expect(await occupancyOf(live.id)).not.toBeNull()
  })

  it('un usuario no puede invocarla: es acción de sistema (CA-23)', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: oneSecondAgo() })
    await expect(expireHoldIfDue(owner, event.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('dos disparos concurrentes con la misma clave expiran una sola vez (§5.5)', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: oneSecondAgo() })
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      // El candado de la fila retiene al primer disparo después de registrar su clave; el segundo
      // queda esperando esa misma clave. Así ambos pasan la comprobación previa sin candado.
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
      const first = expireHoldIfDue(worker, event.id)
      await waitForLockWait(observer, 1)
      const second = expireHoldIfDue(systemCtx('inline:event.hold', 'user:u-seller'), event.id)
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      const [a, b] = [await first, await second]
      expect(a).toEqual({ expired: true })
      expect(b).toEqual(a)
    } finally {
      await holder.end()
      await observer.end()
    }
    expect((await auditOf(event.id)).filter((r) => r.action === 'event.expire')).toHaveLength(1)
    expect(
      await prisma.idempotencyRecord.count({
        where: { scope: 'event.hold', key: { startsWith: `hold-expire:${event.id}:` } },
      }),
    ).toBe(1)
  })

  it('runHoldsExpire recorre vencidos de cualquier salón y registra su latido', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const dueA = await seedHeldEvent(a.id, { holdExpiresAt: oneSecondAgo() })
    const dueB = await seedHeldEvent(b.id, { holdExpiresAt: oneSecondAgo() })
    const live = await seedHeldEvent(a.id, { eventDate: '2030-03-17', holdExpiresAt: inOneHour() })
    expect(await runHoldsExpire()).toEqual({ checked: 2, expired: 2 })
    for (const id of [dueA.id, dueB.id]) {
      expect((await prisma.event.findUniqueOrThrow({ where: { id } })).status).toBe('EXPIRED')
    }
    expect((await prisma.event.findUniqueOrThrow({ where: { id: live.id } })).status).toBe('HOLD')
    const beat = await prisma.workerHeartbeat.findUniqueOrThrow({ where: { name: 'holds.expire' } })
    expect(beat.lastOk).toBe(true)
    expect(await runHoldsExpire()).toEqual({ checked: 0, expired: 0 })
  })
})
```

`tests/db/worker-schedules.test.ts`:

```ts
import { truncateAll } from '../helpers/db'
import { describe, expect, it } from 'vitest'
import { getBoss } from '@/jobs/boss'
import { startWorker } from '@/jobs/worker'

describe('worker: crons de V2 (§8.3)', () => {
  it('programa holds.expire cada minuto', async () => {
    await truncateAll()
    const worker = await startWorker()
    try {
      const boss = await getBoss()
      const crons = new Map((await boss.getSchedules()).map((s) => [s.name, s.cron]))
      expect(crons.get('holds.expire')).toBe('* * * * *')
    } finally {
      await worker.stop()
    }
  })
})
```

En `tests/db/health.test.ts`, dentro del primer caso añade al final `expect(body.holdsExpireAgeSec).toBeNull()`, y añade este caso:

```ts
  it('reporta la antigüedad del último holds.expire (§8.3)', async () => {
    await prisma.workerHeartbeat.createMany({
      data: [
        { name: 'worker.heartbeat', lastRunAt: new Date(), lastOk: true },
        { name: 'holds.expire', lastRunAt: new Date(Date.now() - 120_000), lastOk: true },
      ],
    })
    const body = await (await GET()).json()
    expect(body.holdsExpireAgeSec).toBeGreaterThanOrEqual(119)
    expect(body.holdsExpireAgeSec).toBeLessThan(130)
  })
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/expire-hold.test.ts tests/db/worker-schedules.test.ts tests/db/health.test.ts`
Expected: FAIL — `Cannot find module '@/usecases/expire-hold'`; `holds.expire` no programado; `holdsExpireAgeSec` `undefined`.

- [ ] **Step 3: Implementar `expireHoldIfDue`**

`src/usecases/expire-hold.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { lockEvent } from '@/modules/events/lock'
import { schedulingService } from '@/modules/scheduling/service'

export type ExpireHoldResult = { expired: boolean }

/**
 * P-03: única función de expiración. La llaman el cron `holds.expire` y, en línea, `holdEvent` /
 * `rescheduleEvent` cuando chocan con un apartado vencido. Idempotente por la clave de §5.5 y, aun
 * sin ella, por la escritura condicional `WHERE status = 'HOLD'`.
 */
export async function expireHoldIfDue(ctx: Ctx, eventId: string): Promise<ExpireHoldResult> {
  authorize(ctx, 'system.expireHold')
  const now = new Date()
  const head = await prisma.event.findUnique({
    where: { id: eventId },
    select: { status: true, holdExpiresAt: true },
  })
  if (!head || head.status !== 'HOLD' || !head.holdExpiresAt || head.holdExpiresAt > now) {
    return { expired: false }
  }
  const dueAt = head.holdExpiresAt
  const { data } = await withTx((tx) =>
    withIdempotency(
      tx,
      {
        scope: 'event.hold',
        key: `hold-expire:${eventId}:${dueAt.toISOString()}`,
        actorId: actorId(ctx),
        request: { eventId, holdExpiresAt: dueAt.toISOString() },
      },
      async (): Promise<ExpireHoldResult> => {
        await lockEvent(tx, eventId)
        const current = await tx.event.findUniqueOrThrow({
          where: { id: eventId },
          select: { status: true, holdExpiresAt: true },
        })
        // Bajo el candado: si alguien lo confirmó, canceló o extendió mientras tanto, no se toca.
        if (current.status !== 'HOLD' || current.holdExpiresAt?.getTime() !== dueAt.getTime()) {
          return { expired: false }
        }
        // D-14: V3 añade aquí "y no existe ningún Payment POSTED". En V2 no existe Payment, así
        // que la condición es vacuamente cierta.
        await schedulingService.deleteEventOccupancy(tx, eventId)
        const updated = await tx.event.updateMany({
          where: { id: eventId, status: 'HOLD' },
          data: { status: 'EXPIRED', expiredAt: now },
        })
        if (updated.count !== 1) return { expired: false }
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'event.expire',
          entity: 'Event',
          entityId: eventId,
          before: { status: 'HOLD', holdExpiresAt: dueAt },
          after: { status: 'EXPIRED', expiredAt: now },
        })
        return { expired: true }
      },
    ),
  )
  return data
}
```

- [ ] **Step 4: Implementar el trabajo y registrarlo**

`src/jobs/handlers/holds-expire.ts`:

```ts
import { systemCtx } from '@/lib/authz'
import { logger } from '@/lib/logger'
import { schedulingQueries } from '@/modules/scheduling/queries'
import { expireHoldIfDue } from '@/usecases/expire-hold'
import { recordHeartbeat } from './heartbeat'

export const HOLDS_EXPIRE_ACTOR = 'worker:holds.expire'

/** §8.3: cada vencido en su propia transacción y bajo su candado (dentro de `expireHoldIfDue`). */
export async function runHoldsExpire(now = new Date()): Promise<{ checked: number; expired: number }> {
  const ctx = systemCtx(HOLDS_EXPIRE_ACTOR)
  const ids = await schedulingQueries.listDueHoldIds(now)
  let expired = 0
  for (const id of ids) {
    try {
      if ((await expireHoldIfDue(ctx, id)).expired) expired += 1
    } catch (err) {
      logger.error({ err, eventId: id }, 'holds.expire: no se pudo expirar el apartado')
    }
  }
  await recordHeartbeat('holds.expire', true, `${expired}/${ids.length}`)
  return { checked: ids.length, expired }
}
```

`src/jobs/queues.ts`:

```ts
export const QUEUES = {
  ping: 'ping',
  heartbeat: 'worker.heartbeat',
  holdsExpire: 'holds.expire',
} as const
export type QueueName = (typeof QUEUES)[keyof typeof QUEUES]
```

En `src/jobs/boss.ts`, al final de `ensureQueues`:

```ts
  await boss.createQueue(QUEUES.holdsExpire, { retryLimit: 0, expireInSeconds: 120 })
```

En `src/jobs/worker.ts`, añade el import `import { runHoldsExpire } from './handlers/holds-expire'` y, después del bloque de `QUEUES.ping`:

```ts
  await boss.schedule(QUEUES.holdsExpire, '* * * * *', {}, { missed: 'once' })
  await boss.work(QUEUES.holdsExpire, async () => {
    await runHoldsExpire()
  })
```

- [ ] **Step 5: Reportar el latido en `/api/health`**

En `src/app/api/health/route.ts`, reemplaza la línea de `hb` y la de `age` por:

```ts
    const [hb, holds] = await Promise.all([
      prisma.workerHeartbeat.findUnique({ where: { name: 'worker.heartbeat' } }),
      prisma.workerHeartbeat.findUnique({ where: { name: 'holds.expire' } }),
    ])
    const ageOf = (row: { lastRunAt: Date } | null) =>
      row ? Math.round((Date.now() - row.lastRunAt.getTime()) / 1000) : null
    const age = ageOf(hb)
```

y añade `holdsExpireAgeSec: ageOf(holds),` debajo de `workerHeartbeatAgeSec: age,`. Solo se reporta: la alerta "sin latido > 5 min" de §8.3 es de operación (V9), no cambia `degraded`.

- [ ] **Step 6: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/expire-hold.test.ts tests/db/worker-schedules.test.ts tests/db/health.test.ts tests/db/pgboss-tx.test.ts`
Expected: PASS.

- [ ] **Step 7: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/usecases/expire-hold.ts src/jobs src/app/api/health/route.ts tests/db/expire-hold.test.ts tests/db/worker-schedules.test.ts tests/db/health.test.ts
git commit -m "feat(scheduling): expireHoldIfDue y cron holds.expire

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: `holdEvent` — apartar y re-apartar, con expiración en línea

**Req/CA:** §3.2 (`DRAFT`/`QUOTED`/`EXPIRED` → `HOLD`), §5.4 fila `holdEvent`, P-03 (expiración en línea + un solo reintento), D-23 (`Company.timeZoneLockedAt` en la primera ocupación), §5.5 (`event.hold`), CA-2, CA-3 (sin pagos), CA-23 (sistema no puede apartar), alcance V2 (horario solo en `TIME_RANGE`; `SHIFTS` fuera).

**Files:**
- Create: `src/usecases/inline-expiry.ts`
- Create: `src/usecases/hold-event.ts`
- Test: `tests/db/hold-event.test.ts`

**Interfaces:**
- Consumes: `lockEventInScope`, `assertStatus`, `stateChanged` (Task 3); `periodFor`, `slotTimesFor` (Task 2); `holdEventSchema`, `parseInput`, `OccupancyOverlapError`, `schedulingService.insertEventOccupancy`, `schedulingQueries.findExpirableHoldsOverlapping` (Task 4); `expireHoldIfDue`, `runHoldsExpire` (Task 5).
- Produces:
  - `withInlineExpiry<T>(ctx: Ctx, name: string, attempt: () => Promise<T>): Promise<T>`
  - `type HoldEventResult = { eventId: string; holdExpiresAt: string; start: string; end: string }` (ISO)
  - `holdEvent(ctx: Ctx, eventId: string, raw: HoldEventInput): Promise<HoldEventResult>`
  - Audit `action: 'event.hold'`; expiraciones en línea con `actorLabel` `inline:event.hold (user:<id>)`

- [ ] **Step 1: Escribir las pruebas que fallan**

`tests/db/hold-event.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { computePeriod } from '@/lib/time'
import { runHoldsExpire } from '@/jobs/handlers/holds-expire'
import { periodFor } from '@/modules/scheduling/period'
import { schedulingService } from '@/modules/scheduling/service'
import { settingsService } from '@/modules/settings/service'
import { holdEvent } from '@/usecases/hold-event'
import { testDatabaseUrl } from '../helpers/db'
import {
  auditOf,
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
  TZ,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const key = () => ({ idempotencyKey: randomUUID() })
const oneSecondAgo = () => new Date(Date.now() - 1_000)
const inOneHour = () => new Date(Date.now() + 3_600_000)
const fullDay = (date: string) => ({
  date,
  startLocal: null,
  endLocal: null,
  endsNextDay: false,
  timeZone: TZ,
})

describe('holdEvent', () => {
  beforeEach(resetScheduling)

  it('FULL_DAY: HOLD, vence en now + holdHours, ocupación = computePeriod y zona congelada (D-23)', async () => {
    const venue = await seedVenue({ bufferBeforeMin: 60, bufferAfterMin: 30 })
    const event = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    const before = Date.now()
    const result = await holdEvent(sellerOf(venue.id), event.id, key())
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.status).toBe('HOLD')
    expect(after.timeZone).toBe(TZ)
    const expires = after.holdExpiresAt!.getTime()
    expect(expires).toBeGreaterThanOrEqual(before + 48 * 3_600_000)
    expect(expires).toBeLessThanOrEqual(Date.now() + 48 * 3_600_000)
    const expected = computePeriod({
      mode: 'FULL_DAY',
      eventDate: '2030-03-16',
      timeZone: TZ,
      bufferBeforeMin: 60,
      bufferAfterMin: 30,
    })
    expect(await occupancyOf(event.id)).toEqual({ venueId: venue.id, ...expected })
    expect(result).toEqual({
      eventId: event.id,
      holdExpiresAt: after.holdExpiresAt!.toISOString(),
      start: expected.start.toISOString(),
      end: expected.end.toISOString(),
    })
    const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    expect(company.timeZoneLockedAt).not.toBeNull()
    await expect(
      settingsService.updateCompany(owner, { timeZone: 'America/Mexico_City' }),
    ).rejects.toMatchObject({ code: 'TIMEZONE_LOCKED' })
    expect((await auditOf(event.id)).map((a) => a.action)).toEqual(['event.hold'])
  })

  it('TIME_RANGE pide hora de inicio y fin y admite cruzar la medianoche', async () => {
    const venue = await seedVenue({ occupancyMode: 'TIME_RANGE' })
    const event = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await expect(holdEvent(owner, event.id, key())).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'startLocal',
    })
    await holdEvent(owner, event.id, {
      ...key(),
      startLocal: '20:00',
      endLocal: '02:00',
      endsNextDay: true,
    })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect([after.startLocal, after.endLocal, after.endsNextDay]).toEqual(['20:00', '02:00', true])
    expect(await occupancyOf(event.id)).toEqual({
      venueId: venue.id,
      ...computePeriod({
        mode: 'TIME_RANGE',
        eventDate: '2030-03-16',
        startLocal: '20:00',
        endLocal: '02:00',
        endsNextDay: true,
        timeZone: TZ,
        bufferBeforeMin: 0,
        bufferAfterMin: 0,
      }),
    })
  })

  it('SHIFTS no se puede apartar en V2', async () => {
    const venue = await seedVenue({ occupancyMode: 'SHIFTS' })
    const event = await seedEvent(venue.id)
    await expect(holdEvent(owner, event.id, key())).rejects.toMatchObject({ code: 'VALIDATION' })
    expect(await occupancyOf(event.id)).toBeNull()
  })

  it('permisos: V fuera de alcance → Forbidden; actor de sistema → Forbidden (CA-23)', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const event = await seedEvent(a.id)
    await expect(holdEvent(sellerOf(b.id), event.id, key())).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(
      holdEvent(systemCtx('worker:holds.expire'), event.id, key()),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('solo desde DRAFT, QUOTED o EXPIRED', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
    await expect(holdEvent(owner, event.id, key())).rejects.toMatchObject({
      code: 'STATE_CHANGED',
    })
  })

  it('CA-2: adyacentes no chocan; con buffer sí, con salón y fecha en el mensaje', async () => {
    const plain = await seedVenue({ name: 'Terraza', occupancyMode: 'TIME_RANGE' })
    const e1 = await seedEvent(plain.id)
    const e2 = await seedEvent(plain.id)
    await holdEvent(owner, e1.id, { ...key(), startLocal: '10:00', endLocal: '14:00' })
    await holdEvent(owner, e2.id, { ...key(), startLocal: '14:00', endLocal: '18:00' })

    const buffered = await seedVenue({
      name: 'Salón Real',
      occupancyMode: 'TIME_RANGE',
      bufferAfterMin: 30,
    })
    const e3 = await seedEvent(buffered.id)
    const e4 = await seedEvent(buffered.id)
    await holdEvent(owner, e3.id, { ...key(), startLocal: '10:00', endLocal: '14:00' })
    const error = await holdEvent(owner, e4.id, {
      ...key(),
      startLocal: '14:00',
      endLocal: '18:00',
    }).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'OCCUPANCY_CONFLICT' })
    expect((error as Error).message).toBe(
      'Salón Real ya está ocupado el sábado 16 de marzo de 2030',
    )
    expect((await prisma.event.findUniqueOrThrow({ where: { id: e4.id } })).status).toBe('DRAFT')
  })

  it('CA-2: un bloqueo administrativo impide el apartado', async () => {
    const venue = await seedVenue()
    await withTx((tx) =>
      schedulingService.insertAdminBlock(tx, {
        venueId: venue.id,
        period: periodFor(venue, fullDay('2030-03-16')),
        reason: 'Fumigación',
        createdById: 'u-owner',
        label: { venueName: venue.name, date: '2030-03-16' },
      }),
    )
    const event = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await expect(holdEvent(owner, event.id, key())).rejects.toMatchObject({
      code: 'OCCUPANCY_CONFLICT',
    })
  })

  for (const ending of ['COMMIT', 'ROLLBACK'] as const) {
    it(`CA-2 con dos conexiones: A ${ending} → B ${ending === 'COMMIT' ? 'recibe ConflictError' : 'commitea'}`, async () => {
      const venue = await seedVenue({ name: 'Salón Real' })
      const e1 = await seedEvent(venue.id)
      const e2 = await seedEvent(venue.id)
      const period = periodFor(venue, fullDay('2030-03-16'))
      const a = new pg.Client({ connectionString: testDatabaseUrl })
      const observer = new pg.Client({ connectionString: testDatabaseUrl })
      await a.connect()
      await observer.connect()
      try {
        // A: apartado de e1 en curso, sin commit.
        await a.query('BEGIN')
        await a.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [e1.id])
        await a.query(
          `INSERT INTO occupancies (id, venue_id, period, kind, event_id, created_at)
           VALUES (gen_random_uuid()::text, $1, tstzrange($2::timestamptz, $3::timestamptz, '[)'), 'EVENT', $4, now())`,
          [venue.id, period.start.toISOString(), period.end.toISOString(), e1.id],
        )
        await a.query(
          `UPDATE events SET status = 'HOLD',
             hold_expires_at = (now() + interval '48 hours') AT TIME ZONE 'UTC'
           WHERE id = $1`,
          [e1.id],
        )
        // B: holdEvent real sobre e2; su INSERT espera la decisión de A en la exclusión.
        const b = holdEvent(owner, e2.id, key()).then(
          () => 'ok' as const,
          (e: unknown) => e,
        )
        await waitForLockWait(observer, 1)
        await a.query(ending)
        const outcome = await b
        if (ending === 'COMMIT') {
          expect(outcome).toMatchObject({ code: 'OCCUPANCY_CONFLICT' })
          expect((outcome as Error).message).toContain('Salón Real')
          expect((await prisma.event.findUniqueOrThrow({ where: { id: e2.id } })).status).toBe(
            'DRAFT',
          )
        } else {
          expect(outcome).toBe('ok')
          expect((await prisma.event.findUniqueOrThrow({ where: { id: e2.id } })).status).toBe(
            'HOLD',
          )
        }
        expect(await prisma.$queryRaw`SELECT count(*)::int AS n FROM occupancies`).toEqual([{ n: 1 }])
      } finally {
        await a.end()
        await observer.end()
      }
    })
  }

  it('CA-3: un apartado vencido se expira en línea y el nuevo commitea; el cron después no hace nada', async () => {
    const venue = await seedVenue()
    const old = await seedHeldEvent(venue.id, {
      eventDate: '2030-03-16',
      holdExpiresAt: oneSecondAgo(),
    })
    const fresh = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await holdEvent(sellerOf(venue.id), fresh.id, key())
    const oldAfter = await prisma.event.findUniqueOrThrow({ where: { id: old.id } })
    expect(oldAfter.status).toBe('EXPIRED')
    expect(oldAfter.expiredAt).not.toBeNull()
    expect(await occupancyOf(old.id)).toBeNull()
    expect((await prisma.event.findUniqueOrThrow({ where: { id: fresh.id } })).status).toBe('HOLD')
    expect((await auditOf(old.id)).map((a) => [a.action, a.actorLabel])).toEqual([
      ['event.expire', 'inline:event.hold (user:u-seller)'],
    ])
    expect(await runHoldsExpire()).toEqual({ checked: 0, expired: 0 })
  })

  it('un apartado vigente no se expira en línea: ConflictError y sigue HOLD', async () => {
    const venue = await seedVenue()
    const live = await seedHeldEvent(venue.id, { eventDate: '2030-03-16', holdExpiresAt: inOneHour() })
    const fresh = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await expect(holdEvent(owner, fresh.id, key())).rejects.toMatchObject({
      code: 'OCCUPANCY_CONFLICT',
    })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: live.id } })).status).toBe('HOLD')
  })

  it('CA-3: re-apartar desde EXPIRED crea ocupación nueva y conserva expiredAt', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: oneSecondAgo() })
    await runHoldsExpire()
    const expired = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(expired.status).toBe('EXPIRED')
    await holdEvent(owner, event.id, key())
    const again = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(again.status).toBe('HOLD')
    expect(again.expiredAt).toEqual(expired.expiredAt)
    expect(await occupancyOf(event.id)).not.toBeNull()
    expect((await auditOf(event.id)).map((a) => a.action)).toEqual(['event.expire', 'event.hold'])
  })

  it('idempotencia: misma clave y payload → un efecto y la misma respuesta; payload distinto → IDEMPOTENCY_MISMATCH', async () => {
    const venue = await seedVenue({ occupancyMode: 'TIME_RANGE' })
    const event = await seedEvent(venue.id)
    const input = { ...key(), startLocal: '18:00', endLocal: '23:00' }
    const first = await holdEvent(owner, event.id, input)
    const second = await holdEvent(owner, event.id, input)
    expect(second).toEqual(first)
    expect((await auditOf(event.id)).filter((a) => a.action === 'event.hold')).toHaveLength(1)
    expect(await prisma.$queryRaw`SELECT count(*)::int AS n FROM occupancies`).toEqual([{ n: 1 }])
    await expect(
      holdEvent(owner, event.id, { ...input, endLocal: '23:30' }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH' })
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/hold-event.test.ts`
Expected: FAIL — `Cannot find module '@/usecases/hold-event'`.

- [ ] **Step 3: Implementar la expiración en línea**

`src/usecases/inline-expiry.ts`:

```ts
import { actorLabel, systemCtx, type Ctx } from '@/lib/authz'
import { schedulingQueries } from '@/modules/scheduling/queries'
import { OccupancyOverlapError } from '@/modules/scheduling/service'
import { expireHoldIfDue } from './expire-hold'

/**
 * P-03 (b): si `attempt` choca con la exclusión y el ocupante es un `HOLD` vencido (sin pagos en
 * V2), lo expira con `expireHoldIfDue` —cada uno en su transacción y bajo su candado— y reintenta
 * una sola vez. La transacción que chocó ya hizo rollback (incluido su registro de idempotencia),
 * así que el reintento vuelve a correr completo con la misma clave. Si no hay nada expirable, el
 * `OccupancyOverlapError` original (salón y fecha) sube tal cual.
 */
export async function withInlineExpiry<T>(
  ctx: Ctx,
  name: string,
  attempt: () => Promise<T>,
): Promise<T> {
  try {
    return await attempt()
  } catch (e) {
    if (!(e instanceof OccupancyOverlapError)) throw e
    const ids = await schedulingQueries.findExpirableHoldsOverlapping(e.venueId, e.period, new Date())
    if (ids.length === 0) throw e
    const system = systemCtx(name, actorLabel(ctx))
    for (const id of ids) await expireHoldIfDue(system, id)
    return attempt()
  }
}
```

- [ ] **Step 4: Implementar `holdEvent`**

`src/usecases/hold-event.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ValidationError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { assertStatus, lockEventInScope, stateChanged } from '@/modules/events/lock'
import { periodFor, slotTimesFor } from '@/modules/scheduling/period'
import { holdEventSchema, parseInput, type HoldEventInput } from '@/modules/scheduling/schemas'
import { schedulingService } from '@/modules/scheduling/service'
import { withInlineExpiry } from './inline-expiry'

export type HoldEventResult = { eventId: string; holdExpiresAt: string; start: string; end: string }

/** Re-apartar desde `EXPIRED` es la misma transición (§3.2), no un caso de uso aparte. */
const HOLDABLE = ['DRAFT', 'QUOTED', 'EXPIRED'] as const

export async function holdEvent(
  ctx: Ctx,
  eventId: string,
  raw: HoldEventInput,
): Promise<HoldEventResult> {
  authorize(ctx, 'event.hold')
  const input = parseInput(holdEventSchema, raw)
  return withInlineExpiry(ctx, 'inline:event.hold', () =>
    withTx(async (tx) => {
      const { data } = await withIdempotency(
        tx,
        {
          scope: 'event.hold',
          key: input.idempotencyKey,
          actorId: actorId(ctx),
          request: {
            eventId,
            startLocal: input.startLocal ?? null,
            endLocal: input.endLocal ?? null,
            endsNextDay: input.endsNextDay,
          },
        },
        async (): Promise<HoldEventResult> => {
          const locked = await lockEventInScope(tx, ctx, eventId)
          assertStatus(locked, HOLDABLE)
          const event = await tx.event.findUniqueOrThrow({
            where: { id: eventId },
            include: { venue: true },
          })
          if (event.venue.archivedAt) throw new ValidationError('El salón está archivado', 'venueId')
          const company = await tx.company.findUniqueOrThrow({ where: { id: 1 } })
          const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
          const times = slotTimesFor(event.venue.occupancyMode, input)
          // Zona y buffers vigentes al escribir (§5.3); quedan congelados en `period`.
          const period = periodFor(event.venue, {
            date: event.eventDate,
            ...times,
            timeZone: company.timeZone,
          })
          await schedulingService.insertEventOccupancy(tx, {
            eventId,
            venueId: event.venueId,
            period,
            createdById: actorId(ctx),
            label: { venueName: event.venue.name, date: event.eventDate },
          })
          const now = new Date()
          const holdExpiresAt = new Date(now.getTime() + settings.holdHours * 3_600_000)
          const updated = await tx.event.updateMany({
            where: { id: eventId, status: locked.status },
            data: { status: 'HOLD', holdExpiresAt, ...times, timeZone: company.timeZone },
          })
          if (updated.count !== 1) throw stateChanged()
          // D-23: la primera ocupación real de la instalación congela la zona horaria.
          await tx.company.updateMany({
            where: { id: 1, timeZoneLockedAt: null },
            data: { timeZoneLockedAt: now },
          })
          await audit.record(tx, {
            actorId: actorId(ctx),
            actorLabel: actorLabel(ctx),
            action: 'event.hold',
            entity: 'Event',
            entityId: eventId,
            before: { status: locked.status },
            after: { status: 'HOLD', holdExpiresAt, start: period.start, end: period.end },
          })
          return {
            eventId,
            holdExpiresAt: holdExpiresAt.toISOString(),
            start: period.start.toISOString(),
            end: period.end.toISOString(),
          }
        },
      )
      return data
    }),
  )
}
```

- [ ] **Step 5: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project db tests/db/hold-event.test.ts tests/db/expire-hold.test.ts`
Expected: PASS (13 casos en `hold-event.test.ts`).

- [ ] **Step 6: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/usecases/inline-expiry.ts src/usecases/hold-event.ts tests/db/hold-event.test.ts
git commit -m "feat(scheduling): holdEvent con expiración en línea, idempotencia y zona congelada

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 7: `confirmWithoutDeposit` y `extendHold`

**Req/CA:** §3.2 (`HOLD→CONFIRMED` manual P/A con motivo, `holdExpiresAt = null`, la `Occupancy` no cambia; `HOLD→HOLD` extender con motivo), §5.4 (candado + escritura condicional), alcance V2 (sin idempotencia en ambos).

**Files:**
- Create: `src/usecases/confirm-without-deposit.ts`
- Create: `src/usecases/extend-hold.ts`
- Test: `tests/db/hold-lifecycle.test.ts`

**Interfaces:**
- Consumes: `lockEventInScope`, `assertStatus`, `stateChanged` (Task 3); `reasonOnlySchema`, `parseInput` (Task 4); `runHoldsExpire` (Task 5); `holdEvent` (Task 6, en pruebas).
- Produces:
  - `confirmWithoutDeposit(ctx: Ctx, eventId: string, raw: ReasonOnlyInput): Promise<void>` — audit `'event.confirmWithoutDeposit'`
  - `extendHold(ctx: Ctx, eventId: string, raw: ReasonOnlyInput): Promise<{ holdExpiresAt: string }>` — audit `'event.extendHold'`

- [ ] **Step 1: Escribir las pruebas que fallan**

`tests/db/hold-lifecycle.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { runHoldsExpire } from '@/jobs/handlers/holds-expire'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { extendHold } from '@/usecases/extend-hold'
import {
  adminOf,
  auditOf,
  occupancyOf,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const inOneHour = () => new Date(Date.now() + 3_600_000)
const oneSecondAgo = () => new Date(Date.now() - 1_000)

describe('confirmWithoutDeposit', () => {
  beforeEach(resetScheduling)

  it('HOLD → CONFIRMED, sin vencimiento, con la misma ocupación y motivo auditado', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
    const occupancyBefore = await occupancyOf(event.id)
    await confirmWithoutDeposit(adminOf(venue.id), event.id, { reason: 'Cliente de confianza' })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.status).toBe('CONFIRMED')
    expect(after.holdExpiresAt).toBeNull()
    expect(await occupancyOf(event.id)).toEqual(occupancyBefore)
    const audit = await auditOf(event.id)
    expect(audit.map((a) => [a.action, a.reason])).toEqual([
      ['event.confirmWithoutDeposit', 'Cliente de confianza'],
    ])
    expect(await runHoldsExpire()).toEqual({ checked: 0, expired: 0 })
  })

  it('solo P/A, con motivo, en su alcance y desde HOLD', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const held = await seedHeldEvent(a.id, { holdExpiresAt: inOneHour() })
    const draft = await seedEvent(a.id, { eventDate: '2030-03-17' })
    await expect(
      confirmWithoutDeposit(sellerOf(a.id), held.id, { reason: 'quiero confirmar' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      confirmWithoutDeposit(adminOf(b.id), held.id, { reason: 'fuera de alcance' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(confirmWithoutDeposit(adminOf(a.id), held.id, { reason: '' })).rejects.toMatchObject(
      { code: 'VALIDATION', field: 'reason' },
    )
    await expect(
      confirmWithoutDeposit(adminOf(a.id), draft.id, { reason: 'no aplica' }),
    ).rejects.toMatchObject({ code: 'STATE_CHANGED' })
  })
})

describe('extendHold', () => {
  beforeEach(resetScheduling)

  it('HOLD → HOLD con nuevo vencimiento = now + holdHours; un vencido aún no barrido se salva', async () => {
    await prisma.settings.update({ where: { id: 1 }, data: { holdHours: 24 } })
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: oneSecondAgo() })
    const before = Date.now()
    const result = await extendHold(adminOf(venue.id), event.id, { reason: 'Pidió un día más' })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.status).toBe('HOLD')
    expect(after.holdExpiresAt!.getTime()).toBeGreaterThanOrEqual(before + 24 * 3_600_000)
    expect(after.holdExpiresAt!.getTime()).toBeLessThanOrEqual(Date.now() + 24 * 3_600_000)
    expect(result).toEqual({ holdExpiresAt: after.holdExpiresAt!.toISOString() })
    expect(await runHoldsExpire()).toEqual({ checked: 0, expired: 0 })
    const audit = await auditOf(event.id)
    expect(audit.map((a) => [a.action, a.reason])).toEqual([
      ['event.extendHold', 'Pidió un día más'],
    ])
  })

  it('solo P/A y solo desde HOLD', async () => {
    const venue = await seedVenue()
    const held = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
    await expect(
      extendHold(sellerOf(venue.id), held.id, { reason: 'más tiempo' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await prisma.event.update({ where: { id: held.id }, data: { status: 'CONFIRMED' } })
    await expect(
      extendHold(adminOf(venue.id), held.id, { reason: 'más tiempo' }),
    ).rejects.toMatchObject({ code: 'STATE_CHANGED' })
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/hold-lifecycle.test.ts`
Expected: FAIL — `Cannot find module '@/usecases/confirm-without-deposit'`.

- [ ] **Step 3: Implementar**

`src/usecases/confirm-without-deposit.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { audit } from '@/modules/audit/service'
import { assertStatus, lockEventInScope, stateChanged } from '@/modules/events/lock'
import { parseInput, reasonOnlySchema, type ReasonOnlyInput } from '@/modules/scheduling/schemas'

/** §3.2: P/A confirman un apartado sin anticipo, con motivo. La ocupación no cambia. */
export async function confirmWithoutDeposit(
  ctx: Ctx,
  eventId: string,
  raw: ReasonOnlyInput,
): Promise<void> {
  authorize(ctx, 'event.manage')
  const input = parseInput(reasonOnlySchema, raw)
  await withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
    assertStatus(locked, ['HOLD'])
    const before = await tx.event.findUniqueOrThrow({
      where: { id: eventId },
      select: { holdExpiresAt: true },
    })
    const updated = await tx.event.updateMany({
      where: { id: eventId, status: 'HOLD' },
      data: { status: 'CONFIRMED', holdExpiresAt: null },
    })
    if (updated.count !== 1) throw stateChanged()
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'event.confirmWithoutDeposit',
      entity: 'Event',
      entityId: eventId,
      before: { status: 'HOLD', holdExpiresAt: before.holdExpiresAt },
      after: { status: 'CONFIRMED' },
      reason: input.reason,
    })
  })
}
```

`src/usecases/extend-hold.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { audit } from '@/modules/audit/service'
import { assertStatus, lockEventInScope, stateChanged } from '@/modules/events/lock'
import { parseInput, reasonOnlySchema, type ReasonOnlyInput } from '@/modules/scheduling/schemas'

/** §3.2: `HOLD → HOLD` con nuevo vencimiento `now + Settings.holdHours`, con motivo. */
export async function extendHold(
  ctx: Ctx,
  eventId: string,
  raw: ReasonOnlyInput,
): Promise<{ holdExpiresAt: string }> {
  authorize(ctx, 'event.manage')
  const input = parseInput(reasonOnlySchema, raw)
  return withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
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
    return { holdExpiresAt: holdExpiresAt.toISOString() }
  })
}
```

- [ ] **Step 4: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project db tests/db/hold-lifecycle.test.ts`
Expected: PASS (4 casos).

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/usecases/confirm-without-deposit.ts src/usecases/extend-hold.ts tests/db/hold-lifecycle.test.ts
git commit -m "feat(scheduling): confirmar sin anticipo y extender apartado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: `cancelEvent` reemplaza a `eventsService.cancel`

**Req/CA:** §3.2 (`DRAFT`…`CONFIRMED` → `CANCELLED`: borra `Occupancy`, `cancellationChargeAmount` default 0 y tope = contratado; D-16), §3.4 (`exigible = cancellationChargeAmount` si `CANCELLED`), §5.5 (`event.cancel`), alcance V2 ("reemplaza a `eventsService.cancel`, no lo complementa": se borran el método, su esquema, su Server Action anterior y sus pruebas).

**Files:**
- Create: `src/usecases/cancel-event.ts`
- Create: `src/app/(app)/eventos/[id]/scheduling-actions.tsx` (formulario de cancelar; Task 15 añade el resto)
- Modify: `src/modules/events/service.ts` (borra `cancel`), `src/modules/events/schemas.ts` (borra `cancelEventSchema`/`CancelEventInput`)
- Modify: `src/app/(app)/eventos/[id]/actions.ts` (`cancelEventAction`)
- Modify: `src/app/(app)/eventos/[id]/event-detail-view.tsx` (usa el formulario nuevo; saldo de cancelado)
- Modify: `src/app/(app)/eventos/[id]/page.tsx` (pasa `cancellationChargeAmount`)
- Modify: `tests/db/events-service.test.ts` (borra los 2 casos de `cancel`)
- Test: `tests/db/cancel-event.test.ts`

**Interfaces:**
- Consumes: Task 3 (`lockEventInScope`, `assertStatus`, `stateChanged`), Task 4 (`cancelEventSchema`, `parseInput`, `schedulingService.deleteEventOccupancy`), Task 6 (`holdEvent`, en pruebas), Task 7 (`confirmWithoutDeposit`, en pruebas).
- Produces:
  - `type CancelEventResult = { eventId: string; cancellationChargeAmount: string }` (centavos como cadena)
  - `cancelEvent(ctx: Ctx, eventId: string, raw: CancelEventInput): Promise<CancelEventResult>` — audit `'event.cancel'`
  - `cancelEventAction(eventId: string, fd: FormData): Promise<Result<CancelEventResult>>` (lee `idempotencyKey`, `reason`, `cancellationCharge`)
  - En `scheduling-actions.tsx`: `useSubmit` (interno), `CancelForm({ eventId, maxCharge }: { eventId: string; maxCharge: string })`, `fieldClass`, `primaryButton`

- [ ] **Step 1: Escribir la prueba que falla**

`tests/db/cancel-event.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { cancelEvent } from '@/usecases/cancel-event'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { holdEvent } from '@/usecases/hold-event'
import {
  adminOf,
  auditOf,
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const key = () => ({ idempotencyKey: randomUUID() })

async function confirmedWithLines(venueId: string, amount: bigint) {
  const event = await seedEvent(venueId, { eventDate: '2030-03-16' })
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: amount, amount },
  })
  await holdEvent(owner, event.id, key())
  await confirmWithoutDeposit(owner, event.id, { reason: 'Confirmado por teléfono' })
  return event
}

describe('cancelEvent', () => {
  beforeEach(resetScheduling)

  it('DRAFT → CANCELLED con cargo 0 por defecto y motivo', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    const result = await cancelEvent(adminOf(venue.id), event.id, {
      ...key(),
      reason: 'Cliente desistió',
    })
    expect(result).toEqual({ eventId: event.id, cancellationChargeAmount: '0' })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.status).toBe('CANCELLED')
    expect(after.cancelReason).toBe('Cliente desistió')
    expect(after.cancelledAt).not.toBeNull()
    expect(after.cancellationChargeAmount).toBe(0n)
  })

  it('HOLD → CANCELLED borra la ocupación: la fecha queda libre para otro apartado', async () => {
    const venue = await seedVenue()
    const first = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await holdEvent(owner, first.id, key())
    await cancelEvent(owner, first.id, { ...key(), reason: 'Ya no viene' })
    expect(await occupancyOf(first.id)).toBeNull()
    const second = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await holdEvent(owner, second.id, key())
    expect((await prisma.event.findUniqueOrThrow({ where: { id: second.id } })).status).toBe('HOLD')
    const after = await prisma.event.findUniqueOrThrow({ where: { id: first.id } })
    expect(after.eventDate).toBe('2030-03-16')
  })

  it('CONFIRMED con cargo dentro del contratado; fuera de rango → VALIDATION', async () => {
    const venue = await seedVenue()
    const event = await confirmedWithLines(venue.id, 1_000_000n)
    await expect(
      cancelEvent(owner, event.id, { ...key(), reason: 'Cambio de planes', cancellationCharge: '10000.01' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'cancellationCharge' })
    await expect(
      cancelEvent(owner, event.id, { ...key(), reason: 'Cambio de planes', cancellationCharge: '-5' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'cancellationCharge' })
    const result = await cancelEvent(owner, event.id, {
      ...key(),
      reason: 'Cambio de planes',
      cancellationCharge: '2,500.00',
    })
    expect(result.cancellationChargeAmount).toBe('250000')
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.cancellationChargeAmount).toBe(250_000n)
    expect(await occupancyOf(event.id)).toBeNull()
  })

  it('solo P/A con motivo; un cancelado no se cancela otra vez', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    await expect(
      cancelEvent(sellerOf(venue.id), event.id, { ...key(), reason: 'cliente canceló' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(cancelEvent(owner, event.id, { ...key(), reason: '' })).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'reason',
    })
    await cancelEvent(owner, event.id, { ...key(), reason: 'cliente canceló' })
    await expect(
      cancelEvent(owner, event.id, { ...key(), reason: 'otra vez' }),
    ).rejects.toMatchObject({ code: 'STATE_CHANGED' })
  })

  it('idempotencia: misma clave y payload → un efecto; payload distinto → IDEMPOTENCY_MISMATCH', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    const input = { ...key(), reason: 'Cliente desistió' }
    const first = await cancelEvent(owner, event.id, input)
    const second = await cancelEvent(owner, event.id, input)
    expect(second).toEqual(first)
    expect((await auditOf(event.id)).filter((a) => a.action === 'event.cancel')).toHaveLength(1)
    await expect(
      cancelEvent(owner, event.id, { ...input, reason: 'Otro motivo' }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH' })
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/cancel-event.test.ts`
Expected: FAIL — `Cannot find module '@/usecases/cancel-event'`.

- [ ] **Step 3: Implementar `cancelEvent`**

`src/usecases/cancel-event.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ValidationError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { formatMoney, parseMoney } from '@/lib/money'
import { audit } from '@/modules/audit/service'
import { assertStatus, lockEventInScope, stateChanged } from '@/modules/events/lock'
import { cancelEventSchema, parseInput, type CancelEventInput } from '@/modules/scheduling/schemas'
import { schedulingService } from '@/modules/scheduling/service'

export type CancelEventResult = { eventId: string; cancellationChargeAmount: string }

const CANCELLABLE = ['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED'] as const

function parseCharge(text: string | undefined): bigint {
  if (!text) return 0n
  try {
    return parseMoney(text)
  } catch (e) {
    if (e instanceof ValidationError) throw new ValidationError(e.message, 'cancellationCharge')
    throw e
  }
}

/**
 * §3.2 + D-16. Único camino para cancelar desde V2 (sustituye a `eventsService.cancel` de V1):
 * en cualquiera de los cuatro estados vivos borra la ocupación si existe, para no dejar la fecha
 * ocupada por un evento cancelado.
 */
export async function cancelEvent(
  ctx: Ctx,
  eventId: string,
  raw: CancelEventInput,
): Promise<CancelEventResult> {
  authorize(ctx, 'event.manage')
  const input = parseInput(cancelEventSchema, raw)
  const charge = parseCharge(input.cancellationCharge)
  return withTx(async (tx) => {
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'event.cancel',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { eventId, reason: input.reason, cancellationCharge: charge },
      },
      async (): Promise<CancelEventResult> => {
        const locked = await lockEventInScope(tx, ctx, eventId)
        assertStatus(locked, CANCELLABLE)
        const sum = await tx.eventLine.aggregate({ where: { eventId }, _sum: { amount: true } })
        const contracted = sum._sum.amount ?? 0n
        const cap = contracted > 0n ? contracted : 0n
        if (charge > cap) {
          throw new ValidationError(
            `El cargo no puede exceder lo contratado (${formatMoney(cap)})`,
            'cancellationCharge',
          )
        }
        const removed = await schedulingService.deleteEventOccupancy(tx, eventId)
        const updated = await tx.event.updateMany({
          where: { id: eventId, status: locked.status },
          data: {
            status: 'CANCELLED',
            cancelledAt: new Date(),
            cancelReason: input.reason,
            cancellationChargeAmount: charge,
          },
        })
        if (updated.count !== 1) throw stateChanged()
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'event.cancel',
          entity: 'Event',
          entityId: eventId,
          before: { status: locked.status, occupancyRemoved: removed > 0 },
          after: { status: 'CANCELLED', cancellationChargeAmount: charge },
          reason: input.reason,
        })
        return { eventId, cancellationChargeAmount: charge.toString() }
      },
    )
    return data
  })
}
```

- [ ] **Step 4: Borrar el camino de V1**

En `src/modules/events/service.ts`: borra el método `cancel` completo y quita `cancelEventSchema` y `type CancelEventInput` del import de `./schemas`.

En `src/modules/events/schemas.ts`: borra el bloque

```ts
export const cancelEventSchema = z.object({
  reason: z.string().trim().min(3).max(500),
})
export type CancelEventInput = z.input<typeof cancelEventSchema>
```

En `tests/db/events-service.test.ts`: borra los casos `'cancelar exige motivo, solo P/A, y deja CANCELLED'` y `'cancelar en HOLD rechaza VALIDATION y conserva HOLD'` (su cobertura pasa a `cancel-event.test.ts`).

Run: `grep -rn "eventsService.cancel\|cancelEventSchema" src tests`
Expected: solo aparece `cancelEventSchema` de `src/modules/scheduling/schemas.ts` y su uso en `src/usecases/cancel-event.ts`.

- [ ] **Step 5: Server Action y formulario**

En `src/app/(app)/eventos/[id]/actions.ts`, añade el import `import { cancelEvent, type CancelEventResult } from '@/usecases/cancel-event'` y reemplaza `cancelEventAction` por:

```ts
export async function cancelEventAction(
  eventId: string,
  fd: FormData,
): Promise<Result<CancelEventResult>> {
  try {
    const ctx = await requireCtx()
    const charge = String(fd.get('cancellationCharge') ?? '').trim()
    const result = await cancelEvent(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
      ...(charge ? { cancellationCharge: charge } : {}),
    })
    revalidatePath(`/eventos/${eventId}`)
    revalidatePath('/calendario')
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
```

Crea `src/app/(app)/eventos/[id]/scheduling-actions.tsx`:

```tsx
'use client'

import { useRef, useState } from 'react'
import { formatMoney } from '@/lib/money'
import type { Result } from '@/lib/result'
import { cancelEventAction } from './actions'

export const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
export const primaryButton =
  'inline-flex min-h-11 w-fit items-center bg-primary px-3.5 font-semibold text-primary-foreground disabled:opacity-100'
const dangerButton =
  'inline-flex min-h-11 w-fit items-center border border-destructive px-3.5 text-destructive disabled:opacity-100'

/**
 * Envía un formulario a una Server Action y muestra su error. Con `idempotent`, añade la clave de
 * §5.5: se crea en el primer envío del formulario abierto, se reutiliza si hay que reintentar (un
 * fallo de red no duplica el efecto) y se renueva solo tras un éxito. No se genera al renderizar
 * para que el HTML del servidor y el del cliente coincidan.
 */
function useSubmit<T>(
  run: (fd: FormData) => Promise<Result<T>>,
  opts: { idempotent?: boolean } = {},
) {
  const keyRef = useRef<string | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function action(fd: FormData) {
    setPending(true)
    setError(null)
    if (opts.idempotent) {
      keyRef.current ??= crypto.randomUUID()
      fd.set('idempotencyKey', keyRef.current)
    }
    const result = await run(fd)
    setPending(false)
    if (result.ok) keyRef.current = null
    else setError(result.error.message)
  }
  return { action, pending, error }
}

function FormError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="text-destructive">
      {message}
    </p>
  ) : null
}

export function CancelForm({ eventId, maxCharge }: { eventId: string; maxCharge: string }) {
  const { action, pending, error } = useSubmit((fd) => cancelEventAction(eventId, fd), {
    idempotent: true,
  })
  return (
    <form action={action} className="mt-6 grid max-w-md gap-2 border-t border-border pt-4">
      <h2 className="text-sm font-semibold">Cancelar evento</h2>
      <label className="grid gap-1">
        <span>Motivo de cancelación</span>
        <input name="reason" required minLength={3} className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Cargo por cancelación (opcional)</span>
        <input
          name="cancellationCharge"
          inputMode="decimal"
          placeholder="0.00"
          aria-describedby="cargo-ayuda"
          className={fieldClass}
        />
      </label>
      <p id="cargo-ayuda" className="text-sm text-muted-foreground">
        Máximo {formatMoney(BigInt(maxCharge))}. Vacío = sin cargo.
      </p>
      <FormError message={error} />
      <button type="submit" className={dangerButton} disabled={pending}>
        {pending ? 'Cancelando…' : 'Cancelar evento'}
      </button>
    </form>
  )
}
```

En `src/app/(app)/eventos/[id]/event-detail-view.tsx`:

1. Quita `cancelEventAction` del import de `./actions` y añade `import { CancelForm } from './scheduling-actions'`.
2. Borra la función `CancelForm` local completa.
3. En `type EventDetail`, añade `cancellationChargeAmount: string | null` después de `notes`.
4. Encima de `export function EventDetailView`, añade:

```ts
const CANCELLABLE = ['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED']
```

5. Dentro de `EventDetailView`, reemplaza las líneas de `credit` y `pending` por (§3.4 con `cobrado = 0` hasta V3):

```ts
  const exigible =
    event.status === 'CANCELLED' ? BigInt(event.cancellationChargeAmount ?? '0') : sum
  const pending = exigible > 0n ? exigible : 0n
  const credit = exigible < 0n ? -exigible : 0n
```

6. Reemplaza `{event.status !== 'CANCELLED' ? <CancelForm eventId={event.id} /> : null}` por:

```tsx
          {CANCELLABLE.includes(event.status) ? (
            <CancelForm eventId={event.id} maxCharge={(sum > 0n ? sum : 0n).toString()} />
          ) : null}
```

En `src/app/(app)/eventos/[id]/page.tsx`, dentro del objeto `event={{ … }}`, añade después de `notes: event.notes,`:

```ts
          cancellationChargeAmount: event.cancellationChargeAmount?.toString() ?? null,
```

- [ ] **Step 6: Ejecutar pruebas**

Run: `pnpm vitest run --project db tests/db/cancel-event.test.ts tests/db/events-service.test.ts`
Expected: PASS (5 + 6 casos).

- [ ] **Step 7: typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`
Expected: sin errores.

```bash
git add src/usecases/cancel-event.ts src/modules/events/service.ts src/modules/events/schemas.ts "src/app/(app)/eventos/[id]" tests/db/cancel-event.test.ts tests/db/events-service.test.ts
git commit -m "feat(events): cancelEvent con cargo e idempotencia reemplaza al cancel de V1

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 9: `rescheduleEvent` (CA-5)

**Req/CA:** §3.2 (reprogramar `HOLD`/`CONFIRMED` en sitio), §5.4 fila `rescheduleEvent` (alcance origen y destino; exclusión fallida revierte todo), P-03 (también `reschedule()` expira en línea al chocar con un apartado vencido), §5.5 (`event.reschedule`), CA-5 (a)–(d) + reprogramación contra cancelación concurrente (`STATE_CHANGED`), alcance V2 (orden: `UPDATE events` primero, `UPDATE occupancies SET venue_id, period` después en una sola sentencia, gracias a la FK diferida de Task 1).

**Files:**
- Create: `src/usecases/reschedule-event.ts`
- Test: `tests/db/reschedule-event.test.ts`

**Interfaces:**
- Consumes: Task 2 (`periodFor`, `slotTimesFor`), Task 3 (`lockEventInScope`, `assertStatus`, `stateChanged`), Task 4 (`rescheduleEventSchema`, `parseInput`, `schedulingService.moveEventOccupancy`), Task 6 (`withInlineExpiry`, `holdEvent`), Task 7 (`confirmWithoutDeposit`), Task 8 (`cancelEvent`), `waitForLockWait` (Task 1).
- Produces:
  - `type RescheduleEventResult = { eventId: string; venueId: string; eventDate: string; start: string; end: string }`
  - `rescheduleEvent(ctx: Ctx, eventId: string, raw: RescheduleEventInput): Promise<RescheduleEventResult>` — audit `'event.reschedule'`

- [ ] **Step 1: Escribir la prueba que falla**

`tests/db/reschedule-event.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { computePeriod } from '@/lib/time'
import { cancelEvent } from '@/usecases/cancel-event'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { holdEvent } from '@/usecases/hold-event'
import { rescheduleEvent } from '@/usecases/reschedule-event'
import { testDatabaseUrl } from '../helpers/db'
import {
  adminOf,
  auditOf,
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  TZ,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const key = () => ({ idempotencyKey: randomUUID() })

async function confirmed(
  venueId: string,
  eventDate: string,
  times: { startLocal?: string; endLocal?: string } = {},
) {
  const event = await seedEvent(venueId, { eventDate })
  await holdEvent(owner, event.id, { ...key(), ...times })
  await confirmWithoutDeposit(owner, event.id, { reason: 'Confirmado por teléfono' })
  return event
}

function snapshot(eventId: string) {
  return prisma.event.findUniqueOrThrow({
    where: { id: eventId },
    select: { venueId: true, eventDate: true, startLocal: true, endLocal: true, status: true },
  })
}

describe('rescheduleEvent (CA-5)', () => {
  beforeEach(resetScheduling)

  it('(a) 2 h más tarde solapando su propio intervalo original → éxito, sin autoconflicto', async () => {
    const venue = await seedVenue({ occupancyMode: 'TIME_RANGE' })
    const event = await confirmed(venue.id, '2030-03-16', { startLocal: '14:00', endLocal: '18:00' })
    const result = await rescheduleEvent(owner, event.id, {
      ...key(),
      venueId: venue.id,
      eventDate: '2030-03-16',
      startLocal: '16:00',
      endLocal: '20:00',
    })
    const expected = computePeriod({
      mode: 'TIME_RANGE',
      eventDate: '2030-03-16',
      startLocal: '16:00',
      endLocal: '20:00',
      endsNextDay: false,
      timeZone: TZ,
      bufferBeforeMin: 0,
      bufferAfterMin: 0,
    })
    expect(await occupancyOf(event.id)).toEqual({ venueId: venue.id, ...expected })
    expect(await snapshot(event.id)).toMatchObject({
      startLocal: '16:00',
      endLocal: '20:00',
      status: 'CONFIRMED',
    })
    expect(result).toEqual({
      eventId: event.id,
      venueId: venue.id,
      eventDate: '2030-03-16',
      start: expected.start.toISOString(),
      end: expected.end.toISOString(),
    })
  })

  it('(b) a otro salón libre → Event.venueId y Occupancy.venue_id cambian juntos', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const event = await confirmed(a.id, '2030-03-16')
    await rescheduleEvent(owner, event.id, { ...key(), venueId: b.id, eventDate: '2030-03-23' })
    expect(await snapshot(event.id)).toMatchObject({ venueId: b.id, eventDate: '2030-03-23' })
    expect((await occupancyOf(event.id))?.venueId).toBe(b.id)
    const other = await seedEvent(a.id, { eventDate: '2030-03-16' })
    await holdEvent(owner, other.id, key())
    expect((await auditOf(event.id)).map((r) => r.action)).toContain('event.reschedule')
  })

  it('(c) a un intervalo ocupado por otra reserva → ConflictError y todo queda intacto', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'Salón B' })
    const event = await confirmed(a.id, '2030-03-16')
    const blocker = await seedEvent(b.id, { eventDate: '2030-03-23' })
    await holdEvent(owner, blocker.id, key())
    const before = { event: await snapshot(event.id), occupancy: await occupancyOf(event.id) }
    const error = await rescheduleEvent(owner, event.id, {
      ...key(),
      venueId: b.id,
      eventDate: '2030-03-23',
    }).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'OCCUPANCY_CONFLICT' })
    expect((error as Error).message).toBe('Salón B ya está ocupado el sábado 23 de marzo de 2030')
    expect({ event: await snapshot(event.id), occupancy: await occupancyOf(event.id) }).toEqual(
      before,
    )
  })

  it('(d) a un salón fuera del alcance de A → Forbidden', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const event = await confirmed(a.id, '2030-03-16')
    await expect(
      rescheduleEvent(adminOf(a.id), event.id, { ...key(), venueId: b.id, eventDate: '2030-03-23' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(await snapshot(event.id)).toMatchObject({ venueId: a.id, eventDate: '2030-03-16' })
  })

  it('solo HOLD o CONFIRMED', async () => {
    const venue = await seedVenue()
    const draft = await seedEvent(venue.id)
    await expect(
      rescheduleEvent(owner, draft.id, { ...key(), venueId: venue.id, eventDate: '2030-03-23' }),
    ).rejects.toMatchObject({ code: 'STATE_CHANGED' })
  })

  it('choca con un apartado vencido → lo expira en línea y reprograma (P-03)', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const event = await confirmed(a.id, '2030-03-16')
    const stale = await seedHeldEvent(b.id, {
      eventDate: '2030-03-23',
      holdExpiresAt: new Date(Date.now() - 1_000),
    })
    await rescheduleEvent(owner, event.id, { ...key(), venueId: b.id, eventDate: '2030-03-23' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: stale.id } })).status).toBe('EXPIRED')
    expect((await occupancyOf(event.id))?.venueId).toBe(b.id)
    expect((await auditOf(stale.id)).map((r) => r.actorLabel)).toEqual([
      'inline:event.reschedule (user:u-owner)',
    ])
  })

  it('contra cancelación concurrente: la segunda en obtener el candado recibe STATE_CHANGED', async () => {
    const venue = await seedVenue()
    const event = await confirmed(venue.id, '2030-03-16')
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
      // Postgres atiende en orden de llegada a quienes esperan la misma fila: primero cancelar.
      const cancel = cancelEvent(owner, event.id, { ...key(), reason: 'Cliente canceló' }).then(
        () => 'ok' as const,
        (e: unknown) => e,
      )
      await waitForLockWait(observer, 1)
      const reschedule = rescheduleEvent(owner, event.id, {
        ...key(),
        venueId: venue.id,
        eventDate: '2030-03-23',
      }).then(
        () => 'ok' as const,
        (e: unknown) => e,
      )
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      expect(await cancel).toBe('ok')
      expect(await reschedule).toMatchObject({ code: 'STATE_CHANGED' })
    } finally {
      await holder.end()
      await observer.end()
    }
    expect(await snapshot(event.id)).toMatchObject({ status: 'CANCELLED', eventDate: '2030-03-16' })
    expect(await occupancyOf(event.id)).toBeNull()
  })

  it('idempotencia: misma clave y payload → un efecto; payload distinto → IDEMPOTENCY_MISMATCH', async () => {
    const venue = await seedVenue()
    const event = await confirmed(venue.id, '2030-03-16')
    const input = { ...key(), venueId: venue.id, eventDate: '2030-03-23' }
    const first = await rescheduleEvent(owner, event.id, input)
    const second = await rescheduleEvent(owner, event.id, input)
    expect(second).toEqual(first)
    expect((await auditOf(event.id)).filter((r) => r.action === 'event.reschedule')).toHaveLength(1)
    await expect(
      rescheduleEvent(owner, event.id, { ...input, eventDate: '2030-03-30' }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH' })
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/reschedule-event.test.ts`
Expected: FAIL — `Cannot find module '@/usecases/reschedule-event'`.

- [ ] **Step 3: Implementar**

`src/usecases/reschedule-event.ts`:

```ts
import { actorId, actorLabel, authorize, inScope, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { assertStatus, lockEventInScope, stateChanged } from '@/modules/events/lock'
import { periodFor, slotTimesFor } from '@/modules/scheduling/period'
import {
  parseInput,
  rescheduleEventSchema,
  type RescheduleEventInput,
} from '@/modules/scheduling/schemas'
import { schedulingService } from '@/modules/scheduling/service'
import { withInlineExpiry } from './inline-expiry'

export type RescheduleEventResult = {
  eventId: string
  venueId: string
  eventDate: string
  start: string
  end: string
}

export async function rescheduleEvent(
  ctx: Ctx,
  eventId: string,
  raw: RescheduleEventInput,
): Promise<RescheduleEventResult> {
  authorize(ctx, 'event.manage')
  const input = parseInput(rescheduleEventSchema, raw)
  // Alcance destino (CA-5 d); el de origen se comprueba bajo el candado.
  if (!inScope(ctx, input.venueId)) throw new ForbiddenError('Este salón está fuera de tu alcance')
  return withInlineExpiry(ctx, 'inline:event.reschedule', () =>
    withTx(async (tx) => {
      const { data } = await withIdempotency(
        tx,
        {
          scope: 'event.reschedule',
          key: input.idempotencyKey,
          actorId: actorId(ctx),
          request: {
            eventId,
            venueId: input.venueId,
            eventDate: input.eventDate,
            startLocal: input.startLocal ?? null,
            endLocal: input.endLocal ?? null,
            endsNextDay: input.endsNextDay,
          },
        },
        async (): Promise<RescheduleEventResult> => {
          const locked = await lockEventInScope(tx, ctx, eventId)
          assertStatus(locked, ['HOLD', 'CONFIRMED'])
          const before = await tx.event.findUniqueOrThrow({
            where: { id: eventId },
            select: {
              venueId: true,
              eventDate: true,
              startLocal: true,
              endLocal: true,
              endsNextDay: true,
              timeZone: true,
            },
          })
          const venue = await tx.venue.findUnique({ where: { id: input.venueId } })
          if (!venue || venue.archivedAt) throw new NotFoundError('Salón')
          const company = await tx.company.findUniqueOrThrow({ where: { id: 1 } })
          const times = slotTimesFor(venue.occupancyMode, input)
          const period = periodFor(venue, {
            date: input.eventDate,
            ...times,
            timeZone: company.timeZone,
          })
          // FK diferida (Task 1): primero el evento, después la ocupación (salón + periodo) en una
          // sola sentencia. Si la exclusión falla, la transacción entera hace rollback.
          const updated = await tx.event.updateMany({
            where: { id: eventId, status: locked.status },
            data: {
              venueId: venue.id,
              eventDate: input.eventDate,
              ...times,
              timeZone: company.timeZone,
            },
          })
          if (updated.count !== 1) throw stateChanged()
          await schedulingService.moveEventOccupancy(tx, {
            eventId,
            venueId: venue.id,
            period,
            label: { venueName: venue.name, date: input.eventDate },
          })
          await audit.record(tx, {
            actorId: actorId(ctx),
            actorLabel: actorLabel(ctx),
            action: 'event.reschedule',
            entity: 'Event',
            entityId: eventId,
            before,
            after: {
              venueId: venue.id,
              eventDate: input.eventDate,
              ...times,
              start: period.start,
              end: period.end,
            },
          })
          return {
            eventId,
            venueId: venue.id,
            eventDate: input.eventDate,
            start: period.start.toISOString(),
            end: period.end.toISOString(),
          }
        },
      )
      return data
    }),
  )
}
```

- [ ] **Step 4: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project db tests/db/reschedule-event.test.ts`
Expected: PASS (8 casos).

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/usecases/reschedule-event.ts tests/db/reschedule-event.test.ts
git commit -m "feat(scheduling): reprogramar en sitio con FK diferida (CA-5)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: `completeEvent` y el cron `events.complete`

**Req/CA:** §3.2 (`CONFIRMED→COMPLETED` por sistema al pasar `upper(period)` —incluye buffer posterior— o manual P/A; conserva la `Occupancy`, D-17), §8.3 (`events.complete` cron horario), CA-14 (un `HOLD` retroactivo solapado con un `COMPLETED` recibe `ConflictError`), CA-23 (`actorLabel=worker:events.complete`), alcance V2 (sin idempotencia).

**Files:**
- Create: `src/usecases/complete-event.ts`
- Create: `src/jobs/handlers/events-complete.ts`
- Modify: `src/jobs/queues.ts`, `src/jobs/boss.ts`, `src/jobs/worker.ts`
- Test: `tests/db/complete-event.test.ts`, `tests/db/worker-schedules.test.ts`

**Interfaces:**
- Consumes: Task 3 (`lockEventInScope`, `assertStatus`, `stateChanged`), Task 4 (`schedulingService.occupancyEndOf`, `schedulingQueries.listCompletableEventIds`), Task 6/7 (`holdEvent`, `confirmWithoutDeposit`, en pruebas).
- Produces:
  - `completeEvent(ctx: Ctx, eventId: string): Promise<{ completedAt: string }>` — sistema: `system.completeEvent`; usuario: `event.manage`; audit `'event.complete'`
  - `EVENTS_COMPLETE_ACTOR = 'worker:events.complete'`, `runEventsComplete(now?: Date): Promise<{ checked: number; completed: number }>`
  - `QUEUES.eventsComplete = 'events.complete'`

- [ ] **Step 1: Escribir las pruebas que fallan**

`tests/db/complete-event.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { runEventsComplete } from '@/jobs/handlers/events-complete'
import { completeEvent } from '@/usecases/complete-event'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { holdEvent } from '@/usecases/hold-event'
import {
  adminOf,
  auditOf,
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const key = () => ({ idempotencyKey: randomUUID() })

async function confirmed(venueId: string, eventDate: string) {
  const event = await seedEvent(venueId, { eventDate })
  await holdEvent(owner, event.id, key())
  await confirmWithoutDeposit(owner, event.id, { reason: 'Confirmado por teléfono' })
  return event
}

describe('completeEvent', () => {
  beforeEach(resetScheduling)

  it('manual P/A después del fin → COMPLETED y conserva la ocupación (D-17, CA-14)', async () => {
    const venue = await seedVenue()
    const event = await confirmed(venue.id, '2020-01-10')
    const occupancy = await occupancyOf(event.id)
    const result = await completeEvent(adminOf(venue.id), event.id)
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.status).toBe('COMPLETED')
    expect(after.completedAt?.toISOString()).toBe(result.completedAt)
    expect(await occupancyOf(event.id)).toEqual(occupancy)
  })

  it('CA-14: un HOLD retroactivo que pisa un evento COMPLETED recibe ConflictError', async () => {
    const venue = await seedVenue()
    const done = await confirmed(venue.id, '2020-01-10')
    await completeEvent(owner, done.id)
    const late = await seedEvent(venue.id, { eventDate: '2020-01-10' })
    await expect(holdEvent(owner, late.id, key())).rejects.toMatchObject({
      code: 'OCCUPANCY_CONFLICT',
    })
  })

  it('antes del fin → VALIDATION; V → Forbidden; HOLD → STATE_CHANGED', async () => {
    const venue = await seedVenue()
    const future = await confirmed(venue.id, '2030-03-16')
    await expect(completeEvent(owner, future.id)).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(completeEvent(sellerOf(venue.id), future.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    const held = await seedEvent(venue.id, { eventDate: '2020-01-11' })
    await holdEvent(owner, held.id, key())
    await expect(completeEvent(owner, held.id)).rejects.toMatchObject({ code: 'STATE_CHANGED' })
  })

  it('runEventsComplete completa los CONFIRMED ya terminados de cualquier salón como worker (CA-23)', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const pastA = await confirmed(a.id, '2020-01-10')
    const pastB = await confirmed(b.id, '2020-01-10')
    const future = await confirmed(a.id, '2030-03-16')
    expect(await runEventsComplete()).toEqual({ checked: 2, completed: 2 })
    for (const id of [pastA.id, pastB.id]) {
      expect((await prisma.event.findUniqueOrThrow({ where: { id } })).status).toBe('COMPLETED')
      const last = (await auditOf(id)).at(-1)
      expect([last?.action, last?.actorLabel]).toEqual(['event.complete', 'worker:events.complete'])
    }
    expect((await prisma.event.findUniqueOrThrow({ where: { id: future.id } })).status).toBe(
      'CONFIRMED',
    )
    expect(await runEventsComplete()).toEqual({ checked: 0, completed: 0 })
  })
})
```

En `tests/db/worker-schedules.test.ts`, cambia el título del caso a `'programa holds.expire cada minuto y events.complete cada hora'` y añade antes del `finally`:

```ts
      expect(crons.get('events.complete')).toBe('0 * * * *')
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/complete-event.test.ts tests/db/worker-schedules.test.ts`
Expected: FAIL — `Cannot find module '@/usecases/complete-event'`; `events.complete` sin programar.

- [ ] **Step 3: Implementar el caso de uso**

`src/usecases/complete-event.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ValidationError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { assertStatus, lockEventInScope, stateChanged } from '@/modules/events/lock'
import { schedulingService } from '@/modules/scheduling/service'

/**
 * §3.2: `CONFIRMED → COMPLETED` cuando ya pasó `upper(period)` (fin + buffer posterior). Igual para
 * el cron `events.complete` y para "Marcar realizado" de P/A. La ocupación se conserva (D-17).
 */
export async function completeEvent(ctx: Ctx, eventId: string): Promise<{ completedAt: string }> {
  authorize(ctx, ctx.actor.kind === 'system' ? 'system.completeEvent' : 'event.manage')
  return withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
    assertStatus(locked, ['CONFIRMED'])
    const end = await schedulingService.occupancyEndOf(tx, eventId)
    if (!end) throw new Error(`I-02: el evento confirmado ${eventId} no tiene ocupación`)
    const now = new Date()
    if (now < end) {
      throw new ValidationError(
        'El evento todavía no termina; podrás marcarlo como realizado después del cierre',
      )
    }
    const updated = await tx.event.updateMany({
      where: { id: eventId, status: 'CONFIRMED' },
      data: { status: 'COMPLETED', completedAt: now },
    })
    if (updated.count !== 1) throw stateChanged()
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'event.complete',
      entity: 'Event',
      entityId: eventId,
      before: { status: 'CONFIRMED' },
      after: { status: 'COMPLETED', completedAt: now },
    })
    return { completedAt: now.toISOString() }
  })
}
```

- [ ] **Step 4: Implementar el trabajo y registrarlo**

`src/jobs/handlers/events-complete.ts`:

```ts
import { systemCtx } from '@/lib/authz'
import { logger } from '@/lib/logger'
import { schedulingQueries } from '@/modules/scheduling/queries'
import { completeEvent } from '@/usecases/complete-event'

export const EVENTS_COMPLETE_ACTOR = 'worker:events.complete'

/** §8.3: `CONFIRMED` con `upper(period) <= now` → `completeEvent`, cada uno en su transacción. */
export async function runEventsComplete(
  now = new Date(),
): Promise<{ checked: number; completed: number }> {
  const ctx = systemCtx(EVENTS_COMPLETE_ACTOR)
  const ids = await schedulingQueries.listCompletableEventIds(now)
  let completed = 0
  for (const id of ids) {
    try {
      await completeEvent(ctx, id)
      completed += 1
    } catch (err) {
      logger.error({ err, eventId: id }, 'events.complete: no se pudo completar el evento')
    }
  }
  return { checked: ids.length, completed }
}
```

En `src/jobs/queues.ts`, añade `eventsComplete: 'events.complete',` dentro de `QUEUES` (después de `holdsExpire`).

En `src/jobs/boss.ts`, al final de `ensureQueues`:

```ts
  await boss.createQueue(QUEUES.eventsComplete, { retryLimit: 0, expireInSeconds: 900 })
```

En `src/jobs/worker.ts`, añade el import `import { runEventsComplete } from './handlers/events-complete'` y, después del bloque de `holdsExpire`:

```ts
  await boss.schedule(QUEUES.eventsComplete, '0 * * * *', {}, { missed: 'once' })
  await boss.work(QUEUES.eventsComplete, async () => {
    await runEventsComplete()
  })
```

- [ ] **Step 5: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/complete-event.test.ts tests/db/worker-schedules.test.ts`
Expected: PASS.

- [ ] **Step 6: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/usecases/complete-event.ts src/jobs tests/db/complete-event.test.ts tests/db/worker-schedules.test.ts
git commit -m "feat(scheduling): completeEvent y cron events.complete

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 11: Bloqueo administrativo — `adminBlock` y `removeAdminBlock`

**Req/CA:** §4.3 (`venue.block`, P/A), I-10 (`ADMIN_BLOCK` retirados se borran y se auditan), CA-2 (un `ADMIN_BLOCK` bloquea un `HOLD` y viceversa), D-23 (la primera ocupación también puede ser un bloqueo), alcance V2 (horario solo en `TIME_RANGE`; sin idempotencia).

**Files:**
- Create: `src/usecases/admin-block.ts`
- Test: `tests/db/admin-block.test.ts`

**Interfaces:**
- Consumes: Task 2 (`periodFor`, `slotTimesFor`), Task 4 (`adminBlockSchema`, `parseInput`, `schedulingService.insertAdminBlock`/`lockAdminBlock`/`deleteAdminBlock`), Task 6 (`holdEvent`, en pruebas).
- Produces:
  - `adminBlock(ctx: Ctx, raw: AdminBlockInput): Promise<{ occupancyId: string }>` — audit `'venue.block'` sobre `entity: 'Occupancy'`
  - `removeAdminBlock(ctx: Ctx, occupancyId: string): Promise<void>` — audit `'venue.unblock'`
  - El bloqueo cubre exactamente lo pedido: **sin** buffers del salón.

- [ ] **Step 1: Escribir la prueba que falla**

`tests/db/admin-block.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { computePeriod } from '@/lib/time'
import { adminBlock, removeAdminBlock } from '@/usecases/admin-block'
import { holdEvent } from '@/usecases/hold-event'
import {
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
  TZ,
} from '../helpers/scheduling-seed'

const key = () => ({ idempotencyKey: randomUUID() })

async function blockRow(occupancyId: string) {
  const rows = await prisma.$queryRaw<
    { kind: string; reason: string | null; created_by_id: string | null; start: Date; end: Date }[]
  >`
    SELECT kind::text AS kind, reason, created_by_id, lower(period) AS start, upper(period) AS "end"
    FROM occupancies WHERE id = ${occupancyId}`
  return rows[0] ?? null
}

function blockAudit(occupancyId: string) {
  return prisma.auditLog.findMany({
    where: { entity: 'Occupancy', entityId: occupancyId },
    orderBy: [{ at: 'asc' }, { id: 'asc' }],
  })
}

describe('adminBlock / removeAdminBlock', () => {
  beforeEach(resetScheduling)

  it('P/A bloquean el día completo, sin buffers del salón, con zona congelada y auditoría', async () => {
    const venue = await seedVenue({ bufferBeforeMin: 60, bufferAfterMin: 60 })
    const { occupancyId } = await adminBlock(adminOf(venue.id), {
      venueId: venue.id,
      date: '2030-03-16',
      reason: 'Fumigación',
    })
    const row = await blockRow(occupancyId)
    expect(row).toMatchObject({ kind: 'ADMIN_BLOCK', reason: 'Fumigación', created_by_id: 'u-admin' })
    expect({ start: row!.start, end: row!.end }).toEqual(
      computePeriod({
        mode: 'FULL_DAY',
        eventDate: '2030-03-16',
        timeZone: TZ,
        bufferBeforeMin: 0,
        bufferAfterMin: 0,
      }),
    )
    const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    expect(company.timeZoneLockedAt).not.toBeNull()
    expect((await blockAudit(occupancyId)).map((a) => [a.action, a.reason])).toEqual([
      ['venue.block', 'Fumigación'],
    ])
  })

  it('TIME_RANGE pide hora de inicio y fin; SHIFTS no se admite', async () => {
    const range = await seedVenue({ name: 'Terraza', occupancyMode: 'TIME_RANGE' })
    const shifts = await seedVenue({ name: 'Patio', occupancyMode: 'SHIFTS' })
    await expect(
      adminBlock(owner, { venueId: range.id, date: '2030-03-16', reason: 'Evento privado' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'startLocal' })
    const { occupancyId } = await adminBlock(owner, {
      venueId: range.id,
      date: '2030-03-16',
      reason: 'Evento privado',
      startLocal: '22:00',
      endLocal: '02:00',
      endsNextDay: true,
    })
    const row = await blockRow(occupancyId)
    expect({ start: row!.start, end: row!.end }).toEqual(
      computePeriod({
        mode: 'TIME_RANGE',
        eventDate: '2030-03-16',
        startLocal: '22:00',
        endLocal: '02:00',
        endsNextDay: true,
        timeZone: TZ,
        bufferBeforeMin: 0,
        bufferAfterMin: 0,
      }),
    )
    await expect(
      adminBlock(owner, { venueId: shifts.id, date: '2030-03-16', reason: 'Evento privado' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
  })

  it('permisos y validación: V → Forbidden; A fuera de alcance → Forbidden; motivo corto → VALIDATION', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    await expect(
      adminBlock(sellerOf(a.id), { venueId: a.id, date: '2030-03-16', reason: 'Fumigación' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      adminBlock(adminOf(a.id), { venueId: b.id, date: '2030-03-16', reason: 'Fumigación' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      adminBlock(owner, { venueId: a.id, date: '2030-03-16', reason: 'x' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'reason' })
  })

  it('CA-2: un bloqueo choca con un HOLD y un HOLD choca con un bloqueo', async () => {
    const venue = await seedVenue({ name: 'Salón Real' })
    const held = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await holdEvent(owner, held.id, key())
    const error = await adminBlock(owner, {
      venueId: venue.id,
      date: '2030-03-16',
      reason: 'Fumigación',
    }).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'OCCUPANCY_CONFLICT' })
    expect((error as Error).message).toBe('Salón Real ya está ocupado el sábado 16 de marzo de 2030')

    await adminBlock(owner, { venueId: venue.id, date: '2030-03-17', reason: 'Fumigación' })
    const late = await seedEvent(venue.id, { eventDate: '2030-03-17' })
    await expect(holdEvent(owner, late.id, key())).rejects.toMatchObject({
      code: 'OCCUPANCY_CONFLICT',
    })
  })

  it('removeAdminBlock libera la fecha y audita; no toca ocupaciones de evento', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const { occupancyId } = await adminBlock(owner, {
      venueId: a.id,
      date: '2030-03-16',
      reason: 'Fumigación',
    })
    await expect(removeAdminBlock(sellerOf(a.id), occupancyId)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(removeAdminBlock(adminOf(b.id), occupancyId)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await removeAdminBlock(adminOf(a.id), occupancyId)
    expect(await blockRow(occupancyId)).toBeNull()
    expect((await blockAudit(occupancyId)).map((r) => r.action)).toEqual([
      'venue.block',
      'venue.unblock',
    ])

    const event = await seedEvent(a.id, { eventDate: '2030-03-16' })
    await holdEvent(owner, event.id, key())
    const [eventOccupancy] = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM occupancies WHERE event_id = ${event.id}`
    await expect(removeAdminBlock(owner, eventOccupancy!.id)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/admin-block.test.ts`
Expected: FAIL — `Cannot find module '@/usecases/admin-block'`.

- [ ] **Step 3: Implementar**

`src/usecases/admin-block.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { periodFor, slotTimesFor } from '@/modules/scheduling/period'
import { adminBlockSchema, parseInput, type AdminBlockInput } from '@/modules/scheduling/schemas'
import { schedulingService } from '@/modules/scheduling/service'

/** P/A bloquean una fecha (o un horario en salones TIME_RANGE). Solo depende de la exclusión (§5.4). */
export async function adminBlock(ctx: Ctx, raw: AdminBlockInput): Promise<{ occupancyId: string }> {
  authorize(ctx, 'venue.block')
  const input = parseInput(adminBlockSchema, raw)
  authorize(ctx, 'venue.block', input.venueId)
  return withTx(async (tx) => {
    const venue = await tx.venue.findUnique({ where: { id: input.venueId } })
    if (!venue || venue.archivedAt) throw new NotFoundError('Salón')
    const company = await tx.company.findUniqueOrThrow({ where: { id: 1 } })
    const times = slotTimesFor(venue.occupancyMode, input)
    // El bloqueo cubre exactamente lo pedido: el montaje y la limpieza son de los eventos.
    const period = periodFor(
      { occupancyMode: venue.occupancyMode, bufferBeforeMin: 0, bufferAfterMin: 0 },
      { date: input.date, ...times, timeZone: company.timeZone },
    )
    const occupancyId = await schedulingService.insertAdminBlock(tx, {
      venueId: venue.id,
      period,
      reason: input.reason,
      createdById: actorId(ctx),
      label: { venueName: venue.name, date: input.date },
    })
    // D-23: si el primer uso real de ocupación es un bloqueo, también congela la zona.
    await tx.company.updateMany({
      where: { id: 1, timeZoneLockedAt: null },
      data: { timeZoneLockedAt: new Date() },
    })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'venue.block',
      entity: 'Occupancy',
      entityId: occupancyId,
      after: { venueId: venue.id, date: input.date, ...times, start: period.start, end: period.end },
      reason: input.reason,
    })
    return { occupancyId }
  })
}

export async function removeAdminBlock(ctx: Ctx, occupancyId: string): Promise<void> {
  authorize(ctx, 'venue.block')
  await withTx(async (tx) => {
    const block = await schedulingService.lockAdminBlock(tx, occupancyId)
    if (!block) throw new NotFoundError('Bloqueo')
    authorize(ctx, 'venue.block', block.venueId)
    await schedulingService.deleteAdminBlock(tx, occupancyId)
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'venue.unblock',
      entity: 'Occupancy',
      entityId: occupancyId,
      before: block,
    })
  })
}
```

- [ ] **Step 4: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project db tests/db/admin-block.test.ts`
Expected: PASS (5 casos).

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/usecases/admin-block.ts tests/db/admin-block.test.ts
git commit -m "feat(scheduling): bloqueo administrativo y retiro auditado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Consultas de calendario con estado

**Req/CA:** alcance V2 "Pantallas" → Calendario: la consulta por día y por mes deja de mirar solo `DRAFT`/`QUOTED` e incluye `HOLD`/`CONFIRMED`/`COMPLETED` con su estado; `EXPIRED` y `CANCELLED` no se muestran. El Detalle necesita el modo del salón.

**Files:**
- Modify: `src/modules/events/queries.ts`
- Test: `tests/db/events-queries.test.ts`

**Interfaces:**
- Produces:
  - `CALENDAR_STATUSES: readonly EventStatus[]` = `['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED', 'COMPLETED']`
  - `type CalendarMarker = { eventId: string; customerName: string; eventDate: string; status: EventStatus }`
  - `eventsQueries.listOnDate(ctx, venueId, date): Promise<{ eventId: string; customerName: string; status: EventStatus; venueName: string }[]>`
  - `eventsQueries.listByMonth(...)`: `CalendarMarker[]`
  - `eventsQueries.listAgenda(...)`: filas de Prisma (incluyen `status`) con `CALENDAR_STATUSES`
  - `eventsQueries.getDetailInScope(...)`: `venue: { name: string; occupancyMode: OccupancyMode }`

- [ ] **Step 1: Escribir la prueba que falla**

En `tests/db/events-queries.test.ts`, reemplaza la expectativa de la línea 66:

```ts
    expect(await eventsQueries.listOnDate(sellerBoth, venueA.id, '2026-11-14')).toEqual([
      { eventId: eventA.id, customerName: customer.name, status: 'DRAFT', venueName: 'Salón A' },
    ])
```

y añade este caso al `describe`:

```ts
  it('calendario: interés + ocupación real con su estado; vencidos y cancelados no aparecen', async () => {
    const { venueA, customer, eventA } = await seed()
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    const ids: Record<string, string> = { DRAFT: eventA.id }
    for (const status of ['HOLD', 'CONFIRMED', 'COMPLETED', 'EXPIRED', 'CANCELLED'] as const) {
      const e = await prisma.event.create({
        data: {
          customerId: customer.id,
          venueId: venueA.id,
          sellerId: 'u1',
          commissionRateBps: 0,
          eventDate: '2026-11-14',
          timeZone: 'America/Tijuana',
          status,
        },
      })
      ids[status] = e.id
    }
    const onDate = await eventsQueries.listOnDate(owner, venueA.id, '2026-11-14')
    expect(onDate.map((r) => r.status).sort()).toEqual(['COMPLETED', 'CONFIRMED', 'DRAFT', 'HOLD'])
    const month = await eventsQueries.listByMonth(owner, venueA.id, '2026-11-01')
    expect(month.find((m) => m.eventId === ids.HOLD)?.status).toBe('HOLD')
    expect(month.map((m) => m.eventId)).not.toContain(ids.EXPIRED)
    expect(month.map((m) => m.eventId)).not.toContain(ids.CANCELLED)
    const agenda = await eventsQueries.listAgenda(owner, venueA.id, '2026-11-01', '2026-11-30')
    expect(agenda.map((a) => a.status).sort()).toEqual(['COMPLETED', 'CONFIRMED', 'DRAFT', 'HOLD'])
    const detail = await eventsQueries.getDetailInScope(owner, ids.HOLD!)
    expect(detail.venue).toEqual({ name: 'Salón A', occupancyMode: 'FULL_DAY' })
  })
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/events-queries.test.ts`
Expected: FAIL — `listOnDate` devuelve objetos sin `status`/`venueName`; el caso nuevo solo ve `DRAFT`.

- [ ] **Step 3: Implementar**

En `src/modules/events/queries.ts`:

1. Añade los imports y la constante, y cambia el tipo del marcador:

```ts
import type { EventStatus } from '@/generated/prisma/enums'
```

```ts
/** Lo que se pinta en el calendario: interés (sin ocupación) y ocupación real. */
export const CALENDAR_STATUSES = [
  'DRAFT',
  'QUOTED',
  'HOLD',
  'CONFIRMED',
  'COMPLETED',
] as const satisfies readonly EventStatus[]

export type CalendarMarker = {
  eventId: string
  customerName: string
  eventDate: string
  status: EventStatus
}
```

2. En `listOnDate`, `listByMonth` y `listAgenda`, cambia `status: { in: ['DRAFT', 'QUOTED'] }` por `status: { in: [...CALENDAR_STATUSES] }`.

3. En `listOnDate`, cambia el `include` y el `map`:

```ts
      include: { customer: { select: { name: true } }, venue: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    })
    return rows.map((r) => ({
      eventId: r.id,
      customerName: r.customer.name,
      status: r.status,
      venueName: r.venue.name,
    }))
```

4. En `listByMonth`, añade `status: r.status,` al objeto devuelto y cambia el comentario a `/** Un marcador por evento del mes (interés u ocupación real); el llamador agrupa por \`eventDate\`. */`.

5. En `getDetailInScope`, cambia `venue: { select: { name: true } }` por `venue: { select: { name: true, occupancyMode: true } }`.

- [ ] **Step 4: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project db tests/db/events-queries.test.ts tests/db/ca1-isolation.test.ts`
Expected: PASS.

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`
Expected: sin errores (el Calendario sigue compilando: solo lee `eventId`/`customerName`/`eventDate` hasta Task 14).

```bash
git add src/modules/events/queries.ts tests/db/events-queries.test.ts
git commit -m "feat(events): marcadores de calendario con estado de ocupación

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 13: Consulta en vivo del teléfono y "Usar este cliente" (huecos 1 y 2)

**Req/CA:** alcance V2 "Decisiones" y "Pantallas" → Captura rápida y alta de cliente: el campo Teléfono consulta `customersQueries.findDuplicatesByPhone` **mientras se escribe** (rebote; al completar 10 dígitos), antes de pulsar Guardar; en captura rápida cada coincidencia ofrece "Usar este cliente" (crea el evento con `customerId`); en el alta de Clientes, "Ver cliente existente". La comprobación al guardar no cambia y sigue siendo la autoridad. Prueba: Vitest en `tests/db/quick-capture.test.ts` (elegir `customerId` de un match no crea otro `Customer`).

**Files:**
- Create: `src/app/(app)/phone-lookup.ts` (Server Action de lectura)
- Create: `src/app/(app)/use-phone-matches.ts` (hook cliente con rebote)
- Create: `src/app/(app)/duplicate-matches.tsx` (lista compartida)
- Modify: `src/app/(app)/calendario/quick-capture-sheet.tsx`
- Modify: `src/app/(app)/clientes/customer-form.tsx`
- Modify: `tests/db/quick-capture.test.ts`

**Interfaces:**
- Consumes: `customersQueries.findDuplicatesByPhone(ctx, phone): Promise<DuplicateMatch[]>` y `type DuplicateMatch = { id; name; phone }` (V1); `createDraftAction` (V1, ya lee `customerId` del `FormData`).
- Produces:
  - `lookupPhoneAction(phone: string): Promise<Result<DuplicateMatch[]>>` ('use server'; teléfono que no sea de 10 dígitos → `ok([])` sin consultar)
  - `usePhoneMatches(phone: string, delayMs?: number): { matches: DuplicateMatch[]; checking: boolean }`
  - `DuplicateMatches({ matches, live, renderAction, children? })`
  - En captura rápida, el botón "Usar este cliente" es `type="submit" name="customerId" value={id} formNoValidate`: el `FormData` del envío lleva `customerId` y `createDraftAction` llama `quickCapture` con `{ customerId }` en vez de `newCustomer`.

- [ ] **Step 1: Escribir la prueba del contrato**

Añade a `tests/db/quick-capture.test.ts`, dentro del `describe('quickCapture')`:

```ts
  it('teléfono repetido: elegir un cliente de las coincidencias enlaza el evento sin crear otro (huecos 1 y 2)', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    await quickCapture(seller, {
      newCustomer: { name: 'Ana Ruiz', phone: '6645551234' },
      interestDate: '2026-11-21',
    })
    const warned = await quickCapture(seller, {
      newCustomer: { name: 'Ana R.', phone: '6645551234' },
      interestDate: '2026-11-28',
    })
    if (warned.kind !== 'duplicate') throw new Error('se esperaba el aviso de duplicado')
    const chosen = warned.matches[0]!
    const result = await quickCapture(seller, { customerId: chosen.id, interestDate: '2026-11-28' })
    if (result.kind !== 'created') throw new Error('se esperaba created')
    expect(result.customerId).toBe(chosen.id)
    expect(await prisma.customer.count()).toBe(1)
    const event = await prisma.event.findUniqueOrThrow({ where: { id: result.eventId } })
    expect(event.customerId).toBe(chosen.id)
    expect(event.eventDate).toBe('2026-11-28')
  })
```

- [ ] **Step 2: Ejecutarla**

Run: `pnpm vitest run --project db tests/db/quick-capture.test.ts`
Expected: PASS. `quickCapture` ya admite `customerId` desde V1; la prueba fija el contrato del que dependen el botón nuevo y el Playwright de Task 17, para que un cambio posterior no lo rompa en silencio.

- [ ] **Step 3: Server Action, hook y lista**

`src/app/(app)/phone-lookup.ts`:

```ts
'use server'

import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { customersQueries, type DuplicateMatch } from '@/modules/customers/queries'
import { formError } from './form-error'

/** Lectura para la sugerencia en vivo. Mismo permiso que el aviso al guardar (`customer.write`). */
export async function lookupPhoneAction(phone: string): Promise<Result<DuplicateMatch[]>> {
  try {
    if (!/^\d{10}$/.test(phone)) return ok([])
    const ctx = await requireCtx()
    return ok(await customersQueries.findDuplicatesByPhone(ctx, phone))
  } catch (e) {
    return formError(e)
  }
}
```

`src/app/(app)/use-phone-matches.ts`:

```ts
'use client'

import { useEffect, useState } from 'react'
import type { DuplicateMatch } from '@/modules/customers/queries'
import { lookupPhoneAction } from './phone-lookup'

const PHONE_RE = /^\d{10}$/

/**
 * Consulta en vivo de clientes con el mismo teléfono mientras se escribe. Dispara con 10 dígitos y
 * rebote; es una ayuda: la comprobación al guardar (`quickCapture`, `customersService.create`)
 * sigue siendo la autoridad. El resultado se guarda junto al teléfono consultado, así un
 * resultado viejo nunca se muestra para otro número (y no hay `setState` síncrono en el efecto).
 */
export function usePhoneMatches(
  phone: string,
  delayMs = 300,
): { matches: DuplicateMatch[]; checking: boolean } {
  const [result, setResult] = useState<{ phone: string; matches: DuplicateMatch[] } | null>(null)
  const valid = PHONE_RE.test(phone)
  useEffect(() => {
    if (!valid) return
    let cancelled = false
    const timer = setTimeout(() => {
      void lookupPhoneAction(phone).then((r) => {
        if (!cancelled) setResult({ phone, matches: r.ok ? r.data : [] })
      })
    }, delayMs)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [phone, valid, delayMs])
  const fresh = valid && result !== null && result.phone === phone
  return { matches: fresh && result ? result.matches : [], checking: valid && !fresh }
}
```

`src/app/(app)/duplicate-matches.tsx`:

```tsx
import type { ReactNode } from 'react'
import type { DuplicateMatch } from '@/modules/customers/queries'

/**
 * Coincidencias por teléfono. `live` = sugerencia mientras se escribe (`role="status"`, no
 * interrumpe); sin `live` = aviso del servidor al guardar (`role="alert"`).
 */
export function DuplicateMatches({
  matches,
  live,
  renderAction,
  children,
}: {
  matches: DuplicateMatch[]
  live: boolean
  renderAction: (match: DuplicateMatch) => ReactNode
  children?: ReactNode
}) {
  return (
    <div className="border border-warning bg-card p-3" role={live ? 'status' : 'alert'}>
      <p className="font-semibold">Ya existe un cliente con este teléfono:</p>
      <ul className="mt-1 grid gap-2">
        {matches.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="break-words">
              {m.name} · {m.phone}
            </span>
            {renderAction(m)}
          </li>
        ))}
      </ul>
      {children}
    </div>
  )
}
```

- [ ] **Step 4: Captura rápida**

En `src/app/(app)/calendario/quick-capture-sheet.tsx`:

1. Imports:

```tsx
import { useActionState, useState } from 'react'
import Link from 'next/link'
import type { DuplicateMatch } from '@/modules/customers/queries'
import { DuplicateMatches } from '../duplicate-matches'
import { usePhoneMatches } from '../use-phone-matches'
import { createDraftAction } from './actions'
```

2. Debajo de `primaryButton`, añade:

```tsx
const secondaryButton =
  'inline-flex min-h-11 items-center border border-border bg-card px-3 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-100'
```

3. Después de `const [confirmedPhone, setConfirmedPhone] = useState<string | null>(null)`, añade `const live = usePhoneMatches(phone)`.

4. Después del cálculo de `confirmDuplicate`, añade:

```tsx
  // Botón de envío del mismo formulario: el FormData lleva `customerId` y no se valida `required`
  // (el nombre no hace falta cuando se elige un cliente existente).
  const renderUseCustomer = (m: DuplicateMatch) => (
    <button
      type="submit"
      name="customerId"
      value={m.id}
      formNoValidate
      disabled={pending}
      aria-label={`Usar este cliente: ${m.name}`}
      className={secondaryButton}
    >
      Usar este cliente
    </button>
  )
```

5. Borra el bloque `{duplicate && duplicate.length > 0 ? ( <div className="mt-2 border border-warning …" role="alert"> … </div> ) : null}` que hoy está **antes** del `<form>`, y coloca dentro del `<form>`, justo después del `<label>` de Teléfono:

```tsx
        {duplicate && duplicate.length > 0 ? (
          <DuplicateMatches matches={duplicate} live={false} renderAction={renderUseCustomer}>
            <button
              type="button"
              className="mt-2 inline-flex min-h-11 items-center border border-border bg-card px-3"
              onClick={() => {
                if (alertPhone && phone === alertPhone) setConfirmedPhone(alertPhone)
              }}
            >
              Crear uno nuevo de todos modos
            </button>
          </DuplicateMatches>
        ) : live.matches.length > 0 ? (
          <DuplicateMatches matches={live.matches} live renderAction={renderUseCustomer} />
        ) : null}
```

El resto del formulario (Nombre, Teléfono, Fecha de interés, Salón, nota, error, "Guardar borrador") y la vista de éxito no cambian.

- [ ] **Step 5: Alta de cliente**

En `src/app/(app)/clientes/customer-form.tsx`:

1. Imports:

```tsx
import { useActionState, useState } from 'react'
import Link from 'next/link'
import type { DuplicateMatch } from '@/modules/customers/queries'
import { DuplicateMatches } from '../duplicate-matches'
import { usePhoneMatches } from '../use-phone-matches'
import { createCustomerAction } from './actions'
```

2. Después de `const [confirmedPhone, setConfirmedPhone] = useState<string | null>(null)`, añade `const live = usePhoneMatches(phone)`.

3. Antes del `return`, añade:

```tsx
  const renderViewCustomer = (m: DuplicateMatch) => (
    <Link
      href={`/clientes/${m.id}`}
      className="inline-flex min-h-11 items-center font-semibold text-primary-on-page underline"
    >
      Ver cliente existente
    </Link>
  )
```

4. Reemplaza el bloque `{duplicate && duplicate.length > 0 ? ( <div className="border border-warning bg-card p-3" role="alert"> … </div> ) : null}` por:

```tsx
      {duplicate && duplicate.length > 0 ? (
        <DuplicateMatches matches={duplicate} live={false} renderAction={renderViewCustomer}>
          <button
            type="button"
            className="mt-2 inline-flex min-h-11 items-center border border-border bg-card px-3"
            onClick={() => {
              if (alertPhone && phone === alertPhone) setConfirmedPhone(alertPhone)
            }}
          >
            Crear uno nuevo de todos modos
          </button>
        </DuplicateMatches>
      ) : live.matches.length > 0 ? (
        <DuplicateMatches matches={live.matches} live renderAction={renderViewCustomer} />
      ) : null}
```

- [ ] **Step 6: Verificar**

Run: `pnpm vitest run --project db tests/db/quick-capture.test.ts tests/db/customers.test.ts && pnpm typecheck && pnpm lint && pnpm build`
Expected: PASS y build sin errores. El comportamiento en vivo se prueba en Task 17 (Playwright) y se revisa renderizado en CA-25 (Task 18).

- [ ] **Step 7: Commit**

```bash
git add "src/app/(app)/phone-lookup.ts" "src/app/(app)/use-phone-matches.ts" "src/app/(app)/duplicate-matches.tsx" "src/app/(app)/calendario/quick-capture-sheet.tsx" "src/app/(app)/clientes/customer-form.tsx" tests/db/quick-capture.test.ts
git commit -m "feat(customers): aviso de teléfono duplicado en vivo y usar cliente existente

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 14: Calendario de 5 estados y bloqueo administrativo

**Req/CA:** alcance V2 "Pantallas" → Calendario: 5 entradas (Interés, Apartado, Confirmado, Realizado, Bloqueo); un día con solo un bloqueo abre la hoja de día (no la captura rápida); la hoja muestra el bloqueo con "Quitar bloqueo" (P/A); en un día libre P/A ven "Bloquear esta fecha" junto a "Nueva reserva"; el formulario de bloqueo pide motivo y, **solo en `TIME_RANGE`**, hora de inicio, hora de fin y si cruza medianoche; ningún texto dice "turno". D-25 (texto además de color), CA-25.

**Files:**
- Create: `src/app/(app)/slot-form.ts`
- Create: `src/components/scheduling/time-range-fields.tsx`
- Create: `src/app/(app)/calendario/admin-block-sheet.tsx`
- Create: `src/app/(app)/calendario/remove-block-button.tsx`
- Modify: `src/app/(app)/calendario/actions.ts`
- Modify: `src/app/(app)/calendario/quick-capture-sheet.tsx` (prop `blockHref`)
- Modify: `src/components/calendar/day-sheet.tsx`
- Modify: `src/app/(app)/calendario/page.tsx` (reemplazo completo)
- Test: `tests/unit/slot-form.test.ts`

**Interfaces:**
- Consumes: Task 2 (`CALENDAR_ORDER`, `CALENDAR_PAINT`, `calendarKindOf`, `daySummary`, `CalendarKind`), Task 4 (`schedulingQueries.listBlocks`), Task 11 (`adminBlock`, `removeAdminBlock`), Task 12 (`listOnDate` con `status`/`venueName`, `listByMonth` con `status`, `listAgenda` con `status`).
- Produces:
  - `readSlotTimes(fd: FormData): { startLocal?: string; endLocal?: string; endsNextDay: boolean }`
  - `TimeRangeFields({ defaults }: { defaults?: { startLocal: string | null; endLocal: string | null; endsNextDay: boolean } | undefined })` — campos `startLocal`, `endLocal`, `endsNextDay` (checkbox, valor `'1'`)
  - `adminBlockAction(_prev, fd): Promise<Result<{ occupancyId: string }>>`, `removeAdminBlockAction(occupancyId): Promise<Result<null>>`
  - `DaySheet` gana `blocks?: DaySheetBlock[]` y `blockHref?: string | null`; `type DaySheetBlock = { id: string; title: string; detail: string; action: ReactNode }`
  - URL: `/calendario?dia=YYYY-MM-DD&bloqueo=1` abre la hoja de bloqueo (solo P/A)

- [ ] **Step 1: Escribir la prueba que falla**

`tests/unit/slot-form.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { readSlotTimes } from '@/app/(app)/slot-form'

function form(entries: Record<string, string>): FormData {
  const fd = new FormData()
  for (const [k, v] of Object.entries(entries)) fd.set(k, v)
  return fd
}

describe('readSlotTimes', () => {
  it('sin campos de horario (FULL_DAY) no envía horas', () => {
    expect(readSlotTimes(form({ reason: 'x' }))).toEqual({ endsNextDay: false })
  })
  it('lee hora de inicio, hora de fin y cruce de medianoche', () => {
    expect(
      readSlotTimes(form({ startLocal: '20:00', endLocal: '02:00', endsNextDay: '1' })),
    ).toEqual({ startLocal: '20:00', endLocal: '02:00', endsNextDay: true })
  })
})
```

Run: `pnpm vitest run --project unit tests/unit/slot-form.test.ts`
Expected: FAIL — `Cannot find module '@/app/(app)/slot-form'`.

- [ ] **Step 2: Lectura y campos de horario compartidos**

`src/app/(app)/slot-form.ts`:

```ts
/**
 * Lee los campos de `TimeRangeFields`. En salones FULL_DAY el formulario no los muestra y aquí no
 * se envían horas; el caso de uso las ignora de todos modos (`slotTimesFor`).
 */
export function readSlotTimes(fd: FormData): {
  startLocal?: string
  endLocal?: string
  endsNextDay: boolean
} {
  const startLocal = String(fd.get('startLocal') ?? '').trim()
  const endLocal = String(fd.get('endLocal') ?? '').trim()
  return {
    ...(startLocal ? { startLocal } : {}),
    ...(endLocal ? { endLocal } : {}),
    endsNextDay: fd.get('endsNextDay') === '1',
  }
}
```

`src/components/scheduling/time-range-fields.tsx`:

```tsx
const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'

type TimeDefaults = { startLocal: string | null; endLocal: string | null; endsNextDay: boolean }

/** Horario de salones TIME_RANGE (apartar, reprogramar, bloquear). Nunca se muestra en FULL_DAY. */
export function TimeRangeFields({ defaults }: { defaults?: TimeDefaults | undefined }) {
  return (
    <fieldset className="grid gap-3 border border-border p-3">
      <legend className="px-1 text-sm font-semibold">Horario</legend>
      <label className="grid gap-1">
        <span>Hora de inicio</span>
        <input
          name="startLocal"
          type="time"
          required
          defaultValue={defaults?.startLocal ?? ''}
          className={fieldClass}
        />
      </label>
      <label className="grid gap-1">
        <span>Hora de fin</span>
        <input
          name="endLocal"
          type="time"
          required
          defaultValue={defaults?.endLocal ?? ''}
          className={fieldClass}
        />
      </label>
      <label className="flex min-h-11 items-center gap-2">
        <input
          name="endsNextDay"
          type="checkbox"
          value="1"
          defaultChecked={defaults?.endsNextDay ?? false}
          className="size-5"
        />
        <span>Termina al día siguiente (cruza la medianoche)</span>
      </label>
    </fieldset>
  )
}
```

Run: `pnpm vitest run --project unit tests/unit/slot-form.test.ts`
Expected: PASS.

- [ ] **Step 3: Server Actions de bloqueo**

En `src/app/(app)/calendario/actions.ts`, añade imports:

```ts
import { adminBlock, removeAdminBlock } from '@/usecases/admin-block'
import { readSlotTimes } from '../slot-form'
```

y al final:

```ts
export async function adminBlockAction(
  _prev: Result<{ occupancyId: string }> | null,
  fd: FormData,
): Promise<Result<{ occupancyId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await adminBlock(ctx, {
      venueId: String(fd.get('venueId') ?? ''),
      date: String(fd.get('date') ?? ''),
      reason: String(fd.get('reason') ?? ''),
      ...readSlotTimes(fd),
    })
    revalidatePath('/calendario')
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function removeAdminBlockAction(occupancyId: string): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await removeAdminBlock(ctx, occupancyId)
    revalidatePath('/calendario')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
```

- [ ] **Step 4: Hoja de bloqueo y botón de quitar**

`src/app/(app)/calendario/admin-block-sheet.tsx`:

```tsx
'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import { sheetFrame } from '@/components/calendar/day-sheet'
import { TimeRangeFields } from '@/components/scheduling/time-range-fields'
import { formatLongDate } from '@/lib/calendar-format'
import { adminBlockAction } from './actions'

const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const closeLink =
  'inline-flex min-h-11 items-center font-semibold text-primary-on-page focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

type BlockVenue = { id: string; name: string; occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE' }

/** Bloqueo administrativo (P/A). `venues` llega sin salones SHIFTS (no admitidos en V2). */
export function AdminBlockSheet({
  closeHref,
  date,
  venues,
  defaultVenueId,
}: {
  closeHref: string
  date: string
  venues: BlockVenue[]
  defaultVenueId: string
}) {
  const [state, action, pending] = useActionState(adminBlockAction, null)
  const [venueId, setVenueId] = useState(defaultVenueId)
  const selected = venues.find((v) => v.id === venueId) ?? venues[0]

  if (state?.ok) {
    return (
      <aside role="dialog" aria-labelledby="bloqueo-titulo" className={sheetFrame}>
        <Link href={closeHref} className={closeLink}>
          Cerrar
        </Link>
        <h2 id="bloqueo-titulo" className="text-xl font-semibold">
          Fecha bloqueada
        </h2>
        <p className="mt-2 break-words">
          {formatLongDate(date)} queda bloqueada en {selected?.name ?? 'el salón'}.
        </p>
      </aside>
    )
  }

  return (
    <aside role="dialog" aria-labelledby="bloqueo-titulo" className={sheetFrame}>
      <Link href={closeHref} className={closeLink}>
        Cerrar
      </Link>
      <h2 id="bloqueo-titulo" className="text-xl font-semibold">
        Bloquear fecha
      </h2>
      <p className="mt-1">{formatLongDate(date)}</p>
      {!selected ? (
        <p className="mt-3 text-muted-foreground">
          Ningún salón admite bloqueos desde la app todavía.
        </p>
      ) : (
        <form action={action} className="mt-3 grid gap-3">
          <input type="hidden" name="date" value={date} />
          {venues.length > 1 ? (
            <label className="grid gap-1">
              <span>Salón</span>
              <select
                name="venueId"
                value={selected.id}
                onChange={(e) => setVenueId(e.target.value)}
                className={fieldClass}
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <input type="hidden" name="venueId" value={selected.id} />
          )}
          <label className="grid gap-1">
            <span>Motivo</span>
            <input name="reason" required minLength={3} maxLength={200} className={fieldClass} />
          </label>
          {selected.occupancyMode === 'TIME_RANGE' ? (
            <TimeRangeFields />
          ) : (
            <p className="text-sm text-muted-foreground">Se bloquea el día completo.</p>
          )}
          {state && !state.ok ? (
            <p role="alert" className="text-destructive">
              {state.error.message}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            className="block min-h-11 w-full bg-primary px-3.5 py-2 text-left font-semibold text-primary-foreground disabled:opacity-100"
          >
            {pending ? 'Bloqueando…' : 'Bloquear fecha'}
          </button>
        </form>
      )}
    </aside>
  )
}
```

`src/app/(app)/calendario/remove-block-button.tsx`:

```tsx
'use client'

import { useState } from 'react'
import { removeAdminBlockAction } from './actions'

export function RemoveBlockButton({ occupancyId }: { occupancyId: string }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="mt-1">
      <button
        type="button"
        disabled={pending}
        onClick={async () => {
          setPending(true)
          setError(null)
          const result = await removeAdminBlockAction(occupancyId)
          setPending(false)
          if (!result.ok) setError(result.error.message)
        }}
        className="inline-flex min-h-11 items-center border border-destructive px-3 text-destructive disabled:opacity-100"
      >
        {pending ? 'Quitando…' : 'Quitar bloqueo'}
      </button>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
```

- [ ] **Step 5: Hoja de día con bloqueos**

Reemplaza `src/components/calendar/day-sheet.tsx` completo por:

```tsx
import type { ReactNode } from 'react'
import Link from 'next/link'

export const sheetFrame =
  'fixed inset-x-0 bottom-14 z-30 max-h-[70%] overflow-auto border-t border-foreground bg-card p-4 md:static md:inset-auto md:z-auto md:max-h-none md:overflow-visible md:border-t-0 md:border-l md:border-border md:bg-transparent md:p-0 md:pl-5'

const rowLink =
  'block min-h-11 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

export type DaySheetEvent = { id: string; href: string; title: string; detail: string }
export type DaySheetBlock = { id: string; title: string; detail: string; action: ReactNode }

export function DaySheet({
  title,
  closeHref,
  reserveHref,
  events,
  blocks = [],
  blockHref = null,
}: {
  title: string
  closeHref: string
  reserveHref: string
  events: DaySheetEvent[]
  blocks?: DaySheetBlock[]
  blockHref?: string | null
}) {
  return (
    <aside role="dialog" aria-labelledby="dia-titulo" className={sheetFrame}>
      <Link
        href={closeHref}
        className={`inline-flex min-h-11 items-center font-semibold text-primary-on-page ${focusRing}`}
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
        {blocks.map((block) => (
          <li key={block.id} className="border-t border-border py-3">
            <span className="block font-semibold break-words">{block.title}</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">{block.detail}</span>
            {block.action}
          </li>
        ))}
        {events.length === 0 && blocks.length === 0 ? (
          <li className="py-3 text-muted-foreground">Sin eventos este día.</li>
        ) : null}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href={reserveHref}
          className={`inline-flex min-h-11 items-center bg-primary px-3.5 font-semibold text-primary-foreground ${focusRing}`}
        >
          Nueva reserva
        </Link>
        {blockHref ? (
          <Link
            href={blockHref}
            className={`inline-flex min-h-11 items-center border border-border bg-card px-3.5 font-semibold ${focusRing}`}
          >
            Bloquear esta fecha
          </Link>
        ) : null}
      </div>
    </aside>
  )
}
```

- [ ] **Step 6: "Bloquear esta fecha" en la captura rápida**

En `src/app/(app)/calendario/quick-capture-sheet.tsx`:

1. Añade `blockHref` a las props (tipo `blockHref: string | null`) en la desestructuración y en el tipo.
2. Justo después del `</form>` de la vista principal (no en la vista de éxito), añade:

```tsx
      {blockHref ? (
        <Link
          href={blockHref}
          className="mt-3 inline-flex min-h-11 items-center border border-border bg-card px-3.5 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Bloquear esta fecha
        </Link>
      ) : null}
```

- [ ] **Step 7: Página del Calendario**

Reemplaza `src/app/(app)/calendario/page.tsx` completo por:

```tsx
import type { ReactNode } from 'react'
import Link from 'next/link'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import {
  daysInMonth,
  formatLongDate,
  formatMonthTitle,
  mondayOffset,
  monthNameOf,
  weekdayOf,
} from '@/lib/calendar-format'
import { addLocalDays, instantToLocal, type LocalDate } from '@/lib/time'
import { AppShell } from '@/components/shell/app-shell'
import { AgendaList, type AgendaItem } from '@/components/calendar/agenda-list'
import { DaySheet } from '@/components/calendar/day-sheet'
import { MonthGrid, type MonthDay, type MonthDot } from '@/components/calendar/month-grid'
import { eventsQueries } from '@/modules/events/queries'
import { schedulingQueries } from '@/modules/scheduling/queries'
import {
  CALENDAR_ORDER,
  CALENDAR_PAINT,
  calendarKindOf,
  daySummary,
  type CalendarKind,
} from '@/modules/scheduling/status-paint'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { AdminBlockSheet } from './admin-block-sheet'
import { QuickCaptureSheet } from './quick-capture-sheet'
import { RemoveBlockButton } from './remove-block-button'

export const instant = false

const PATH = '/calendario'
const LEGEND = CALENDAR_ORDER.map((kind) => ({
  label: CALENDAR_PAINT[kind].label,
  className: CALENDAR_PAINT[kind].dot,
}))

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function isIsoDate(value: string | undefined): value is LocalDate {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function monthStartOf(date: LocalDate): LocalDate {
  return `${date.slice(0, 7)}-01`
}

function nextMonthStartOf(monthStart: LocalDate): LocalDate {
  return `${addLocalDays(monthStart, 31).slice(0, 7)}-01`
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
  const venues = [
    { id: 'todos', name: 'Todos' },
    ...venueList.map((v) => ({ id: v.id, name: v.name })),
  ]
  const salon = first(query.salon)
  const venue = venueCount > 1 && salon && venues.some((v) => v.id === salon) ? salon : 'todos'
  const vista = first(query.vista) === 'agenda' ? 'agenda' : 'mes'
  const diaParam = first(query.dia)
  const dia = isIsoDate(diaParam) ? diaParam : undefined
  const reserva = first(query.reserva) === '1'
  const canBlock = can(ctx, 'venue.block')
  const bloqueo = canBlock && first(query.bloqueo) === '1'

  const today = instantToLocal(new Date(), company.timeZone).date
  const monthParam = first(query.mes)
  const monthStart = isIsoDate(monthParam) ? monthStartOf(monthParam) : monthStartOf(today)

  const viewQuery: Record<string, string | undefined> = {
    salon: venueCount > 1 && venue !== 'todos' ? venue : undefined,
    vista: vista === 'agenda' ? 'agenda' : undefined,
    mes: monthStart !== monthStartOf(today) ? monthStart : undefined,
  }
  const closeHref = withQuery(PATH, viewQuery)
  const reserveHref = withQuery(PATH, { ...viewQuery, ...(dia ? { dia } : {}), reserva: '1' })
  const blockHref = canBlock && dia ? withQuery(PATH, { ...viewQuery, dia, bloqueo: '1' }) : null
  const retryHref = withQuery(PATH, {})

  const dayEvents = dia ? await eventsQueries.listOnDate(ctx, venue, dia) : []
  const dayBlocks = dia
    ? await schedulingQueries.listBlocks(ctx, venue, dia, addLocalDays(dia, 1), company.timeZone)
    : []
  // "Libre" = sin interés ni ocupación real. Un día con solo un bloqueo abre la hoja de día.
  const dayIsFree = dayEvents.length === 0 && dayBlocks.length === 0
  const showBlockForm = bloqueo && Boolean(dia)
  const showReservation = !showBlockForm && (reserva || (Boolean(dia) && dayIsFree))
  const showDetail = !showBlockForm && !showReservation && Boolean(dia)

  const blockVenues = venueList
    .filter((v) => v.occupancyMode !== 'SHIFTS')
    .map((v) => ({ id: v.id, name: v.name, occupancyMode: v.occupancyMode }))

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

  const panel =
    showBlockForm && dia ? (
      <AdminBlockSheet
        closeHref={closeHref}
        date={dia}
        venues={blockVenues}
        defaultVenueId={
          blockVenues.some((v) => v.id === venue) ? venue : (blockVenues[0]?.id ?? '')
        }
      />
    ) : showDetail && dia ? (
      <DaySheet
        title={formatLongDate(dia)}
        closeHref={closeHref}
        reserveHref={reserveHref}
        blockHref={blockHref}
        events={dayEvents.flatMap((e) => {
          const kind = calendarKindOf(e.status)
          return kind
            ? [
                {
                  id: e.eventId,
                  href: `/eventos/${e.eventId}`,
                  title: e.customerName,
                  detail: `${CALENDAR_PAINT[kind].label} · ${e.venueName}`,
                },
              ]
            : []
        })}
        blocks={dayBlocks.map((b) => ({
          id: b.id,
          title: b.reason ?? 'Bloqueo',
          detail: `Bloqueo · ${b.venueName}`,
          action: canBlock ? <RemoveBlockButton occupancyId={b.id} /> : null,
        }))}
      />
    ) : showReservation ? (
      <QuickCaptureSheet
        closeHref={closeHref}
        date={dia ?? today}
        venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
        showVenueField={venueCount > 1}
        defaultVenueId={venue !== 'todos' ? venue : (venueList[0]?.id ?? '')}
        blockHref={blockHref}
      />
    ) : null

  if (vista === 'mes') {
    const [monthMarkers, monthBlocks] = await Promise.all([
      eventsQueries.listByMonth(ctx, venue, monthStart),
      schedulingQueries.listBlocks(
        ctx,
        venue,
        monthStart,
        nextMonthStartOf(monthStart),
        company.timeZone,
      ),
    ])
    const byDate = new Map<string, { kinds: CalendarKind[]; dots: MonthDot[] }>()
    const slotOf = (date: string) => {
      const existing = byDate.get(date)
      if (existing) return existing
      const created = { kinds: [] as CalendarKind[], dots: [] as MonthDot[] }
      byDate.set(date, created)
      return created
    }
    for (const marker of monthMarkers) {
      const kind = calendarKindOf(marker.status)
      if (!kind) continue
      const slot = slotOf(marker.eventDate)
      slot.kinds.push(kind)
      slot.dots.push({ id: marker.eventId, className: CALENDAR_PAINT[kind].dot })
    }
    for (const block of monthBlocks) {
      for (const date of block.dates) {
        const slot = slotOf(date)
        slot.kinds.push('bloqueo')
        slot.dots.push({ id: `${block.id}:${date}`, className: CALENDAR_PAINT.bloqueo.dot })
      }
    }

    const monthName = monthNameOf(monthStart)
    const total = daysInMonth(monthStart)
    const days: MonthDay[] = []
    for (let d = 1; d <= total; d++) {
      const iso = `${monthStart.slice(0, 7)}-${String(d).padStart(2, '0')}`
      const onDate = byDate.get(iso) ?? { kinds: [], dots: [] }
      days.push({
        iso,
        day: d,
        href: withQuery(PATH, {
          ...viewQuery,
          dia: iso,
          reserva: onDate.kinds.length === 0 ? '1' : undefined,
        }),
        ariaLabel: `${d} de ${monthName}, ${daySummary(onDate.kinds)}`,
        today: iso === today,
        selected: iso === dia,
        dots: onDate.dots,
      })
    }

    return frame(
      <div
        className={
          panel ? 'md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:items-start md:gap-6' : undefined
        }
      >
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
          <MonthGrid leadingBlanks={mondayOffset(monthStart)} days={days} legend={LEGEND} />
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
    const kind = calendarKindOf(row.status)
    if (!kind) continue
    agenda.push({
      id: row.id,
      href: `/eventos/${row.id}`,
      showDate: row.eventDate !== previous,
      day: String(Number(row.eventDate.slice(8, 10))),
      weekday: weekdayOf(row.eventDate as LocalDate).slice(0, 3),
      month: monthNameOf(row.eventDate as LocalDate).slice(0, 3),
      dateLabel: formatLongDate(row.eventDate as LocalDate),
      title: row.customer.name,
      detail: `${CALENDAR_PAINT[kind].label} · ${row.venue.name}`,
    })
    previous = row.eventDate
  }

  return frame(
    <div
      className={
        panel ? 'md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:items-start md:gap-6' : undefined
      }
    >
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
            <h2 className="text-xl font-semibold">Sin eventos en 60 días</h2>
            <p>Hasta el {formatLongDate(agendaEnd)} no hay eventos registrados.</p>
            <Link
              href={reserveHref}
              className="inline-flex min-h-11 w-fit items-center bg-primary px-3.5 font-semibold text-primary-foreground"
            >
              Nueva reserva
            </Link>
          </section>
        ) : (
          <AgendaList
            items={agenda}
            note={`Agenda del ${formatLongDate(today)} al ${formatLongDate(agendaEnd)}.`}
          />
        )}
        <Link href={retryHref} className="sr-only">
          Reintentar
        </Link>
      </div>
      {panel}
    </div>,
  )
}
```

- [ ] **Step 8: Verificar**

Run: `grep -rn -i "turno" "src/app/(app)/calendario" src/components/scheduling src/components/calendar`
Expected: sin coincidencias.

Run: `pnpm test && pnpm typecheck && pnpm lint && pnpm build`
Expected: PASS y build sin errores.

Comprobación manual mínima con `pnpm dev` (la revisión CA-25 completa es de Task 18): como P, `/calendario` muestra la leyenda de 5 entradas; un día libre abre "Nueva reserva" con "Bloquear esta fecha"; bloquear un día lo pinta con "Bloqueo" y al abrirlo aparece "Quitar bloqueo".

- [ ] **Step 9: Commit**

```bash
git add "src/app/(app)/slot-form.ts" src/components/scheduling/time-range-fields.tsx "src/app/(app)/calendario" src/components/calendar/day-sheet.tsx tests/unit/slot-form.test.ts
git commit -m "feat(calendario): 5 estados, bloqueos visibles y bloqueo administrativo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 15: Detalle de evento — botones por estado, cabecera y edición restringida

**Req/CA:** alcance V2 "Pantallas" → Detalle: "Apartar" (`DRAFT`/`QUOTED`/`EXPIRED`, P/A/V; en `TIME_RANGE` pide hora de inicio/fin y cruce de medianoche); en `HOLD` "Confirmar sin anticipo", "Extender apartado", "Reprogramar" (P/A) y la fecha de vencimiento visible en la cabecera; en `CONFIRMED` "Reprogramar" y "Marcar realizado" (P/A); "Cancelar" (Task 8) y "Cambiar vendedor" (hueco 11) siguen en su sitio. §3.2 (`COMPLETED` cierra edición de fechas y líneas). Nunca éxito antes de la respuesta del servidor. CA-25.

**Files:**
- Modify: `src/app/(app)/eventos/[id]/actions.ts` (5 acciones nuevas)
- Modify: `src/app/(app)/eventos/[id]/scheduling-actions.tsx` (añade los formularios de reserva)
- Modify: `src/app/(app)/eventos/[id]/event-detail-view.tsx`
- Modify: `src/app/(app)/eventos/[id]/page.tsx`

**Interfaces:**
- Consumes: Task 6 (`holdEvent`, `HoldEventResult`), Task 7 (`confirmWithoutDeposit`, `extendHold`), Task 9 (`rescheduleEvent`, `RescheduleEventResult`), Task 10 (`completeEvent`), Task 4 (`schedulingQueries.getEventOccupancy`), Task 2 (`EVENT_STATUS_PAINT`), Task 14 (`readSlotTimes`, `TimeRangeFields`), Task 12 (`getDetailInScope` con `venue.occupancyMode`).
- Produces:
  - `holdEventAction(eventId, fd): Promise<Result<HoldEventResult>>`, `confirmWithoutDepositAction(eventId, fd): Promise<Result<null>>`, `extendHoldAction(eventId, fd): Promise<Result<{ holdExpiresAt: string }>>`, `rescheduleEventAction(eventId, fd): Promise<Result<RescheduleEventResult>>`, `completeEventAction(eventId): Promise<Result<{ completedAt: string }>>`
  - `type VenueOption = { id: string; name: string; occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE' }`
  - `SchedulingActions({ event, canHold, canManage, canComplete, venues })`

Decisión de esta tarea (no está en el alcance; queda anotada para el coordinador): Datos y Precio siguen editables **solo** en `DRAFT`/`QUOTED`, como en V1. Fuera de esos estados se muestran de solo lectura con una nota. Así `eventDate`/horario no pueden separarse de `period` (I-02b) y la fecha solo se mueve con "Reprogramar". Editar líneas o notas de un `HOLD`/`CONFIRMED` (§5.4 `changeEventLines`) queda pendiente.

- [ ] **Step 1: Server Actions**

En `src/app/(app)/eventos/[id]/actions.ts`, añade los imports:

```ts
import { completeEvent } from '@/usecases/complete-event'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { extendHold } from '@/usecases/extend-hold'
import { holdEvent, type HoldEventResult } from '@/usecases/hold-event'
import { rescheduleEvent, type RescheduleEventResult } from '@/usecases/reschedule-event'
import { readSlotTimes } from '../../slot-form'
```

y al final del archivo:

```ts
function revalidateEvent(eventId: string): void {
  revalidatePath(`/eventos/${eventId}`)
  revalidatePath('/calendario')
}

export async function holdEventAction(
  eventId: string,
  fd: FormData,
): Promise<Result<HoldEventResult>> {
  try {
    const ctx = await requireCtx()
    const result = await holdEvent(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      ...readSlotTimes(fd),
    })
    revalidateEvent(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function confirmWithoutDepositAction(
  eventId: string,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await confirmWithoutDeposit(ctx, eventId, { reason: String(fd.get('reason') ?? '') })
    revalidateEvent(eventId)
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function extendHoldAction(
  eventId: string,
  fd: FormData,
): Promise<Result<{ holdExpiresAt: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await extendHold(ctx, eventId, { reason: String(fd.get('reason') ?? '') })
    revalidateEvent(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function rescheduleEventAction(
  eventId: string,
  fd: FormData,
): Promise<Result<RescheduleEventResult>> {
  try {
    const ctx = await requireCtx()
    const result = await rescheduleEvent(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      venueId: String(fd.get('venueId') ?? ''),
      eventDate: String(fd.get('eventDate') ?? ''),
      ...readSlotTimes(fd),
    })
    revalidateEvent(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function completeEventAction(
  eventId: string,
): Promise<Result<{ completedAt: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await completeEvent(ctx, eventId)
    revalidateEvent(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
```

- [ ] **Step 2: Formularios de reserva**

En `src/app/(app)/eventos/[id]/scheduling-actions.tsx`:

1. Cambia los imports a:

```tsx
'use client'

import { useRef, useState } from 'react'
import type { EventStatus } from '@/generated/prisma/enums'
import { TimeRangeFields } from '@/components/scheduling/time-range-fields'
import { formatMoney } from '@/lib/money'
import type { Result } from '@/lib/result'
import {
  cancelEventAction,
  completeEventAction,
  confirmWithoutDepositAction,
  extendHoldAction,
  holdEventAction,
  rescheduleEventAction,
} from './actions'
```

2. Añade al final del archivo (después de `CancelForm`):

```tsx
export type VenueOption = {
  id: string
  name: string
  occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
}

type SchedulingEvent = {
  id: string
  status: EventStatus
  eventDate: string
  venueId: string
  occupancyMode: VenueOption['occupancyMode']
  startLocal: string | null
  endLocal: string | null
  endsNextDay: boolean
}

const UNSUPPORTED_VENUE = 'Este salón todavía no admite apartados desde la app.'

function HoldForm({ event }: { event: SchedulingEvent }) {
  const { action, pending, error } = useSubmit((fd) => holdEventAction(event.id, fd), {
    idempotent: true,
  })
  const label = event.status === 'EXPIRED' ? 'Re-apartar' : 'Apartar'
  if (event.occupancyMode === 'SHIFTS') {
    return <p className="text-muted-foreground">{UNSUPPORTED_VENUE}</p>
  }
  return (
    <form action={action} className="grid gap-2">
      <h3 className="font-semibold">{label} la fecha</h3>
      {event.occupancyMode === 'TIME_RANGE' ? (
        <TimeRangeFields defaults={event} />
      ) : (
        <p className="text-sm text-muted-foreground">Se aparta el día completo.</p>
      )}
      <p className="text-sm text-muted-foreground">
        El apartado vence si no se confirma antes del plazo.
      </p>
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Apartando…' : label}
      </button>
    </form>
  )
}

function ReasonForm({
  title,
  submitLabel,
  pendingLabel,
  run,
}: {
  title: string
  submitLabel: string
  pendingLabel: string
  run: (fd: FormData) => Promise<Result<unknown>>
}) {
  const { action, pending, error } = useSubmit(run)
  return (
    <form action={action} className="grid gap-2">
      <h3 className="font-semibold">{title}</h3>
      <label className="grid gap-1">
        <span>Motivo</span>
        <input name="reason" required minLength={3} className={fieldClass} />
      </label>
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? pendingLabel : submitLabel}
      </button>
    </form>
  )
}

function RescheduleForm({ event, venues }: { event: SchedulingEvent; venues: VenueOption[] }) {
  const { action, pending, error } = useSubmit((fd) => rescheduleEventAction(event.id, fd), {
    idempotent: true,
  })
  const [venueId, setVenueId] = useState(
    venues.some((v) => v.id === event.venueId) ? event.venueId : (venues[0]?.id ?? ''),
  )
  const selected = venues.find((v) => v.id === venueId)
  if (!selected) return <p className="text-muted-foreground">{UNSUPPORTED_VENUE}</p>
  return (
    <form action={action} className="grid gap-2">
      <h3 className="font-semibold">Reprogramar</h3>
      {venues.length > 1 ? (
        <label className="grid gap-1">
          <span>Salón</span>
          <select
            name="venueId"
            value={selected.id}
            onChange={(e) => setVenueId(e.target.value)}
            className={fieldClass}
          >
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="venueId" value={selected.id} />
      )}
      <label className="grid gap-1">
        <span>Nueva fecha</span>
        <input
          name="eventDate"
          type="date"
          required
          defaultValue={event.eventDate}
          className={fieldClass}
        />
      </label>
      {selected.occupancyMode === 'TIME_RANGE' ? (
        <TimeRangeFields
          key={selected.id}
          defaults={selected.id === event.venueId ? event : undefined}
        />
      ) : null}
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Reprogramando…' : 'Reprogramar'}
      </button>
    </form>
  )
}

function CompleteForm({ eventId }: { eventId: string }) {
  const { action, pending, error } = useSubmit(() => completeEventAction(eventId))
  return (
    <form action={action} className="grid gap-2">
      <h3 className="font-semibold">Evento realizado</h3>
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Guardando…' : 'Marcar realizado'}
      </button>
    </form>
  )
}

/** Acciones de reserva según estado y rol (alcance V2 "Pantallas" → Detalle). */
export function SchedulingActions({
  event,
  canHold,
  canManage,
  canComplete,
  venues,
}: {
  event: SchedulingEvent
  canHold: boolean
  canManage: boolean
  canComplete: boolean
  venues: VenueOption[]
}) {
  const s = event.status
  const showHold = canHold && (s === 'DRAFT' || s === 'QUOTED' || s === 'EXPIRED')
  const showHoldManagement = canManage && s === 'HOLD'
  const showReschedule = canManage && (s === 'HOLD' || s === 'CONFIRMED')
  const showComplete = canManage && s === 'CONFIRMED'
  const reschedulable = venues.filter((v) => v.occupancyMode !== 'SHIFTS')
  const nothing = !showHold && !showHoldManagement && !showReschedule && !showComplete

  return (
    <section
      aria-labelledby="reserva-acciones"
      className="mt-6 grid max-w-md gap-5 border-t border-border pt-4"
    >
      <h2 id="reserva-acciones" className="text-sm font-semibold">
        Reserva
      </h2>
      {showHold ? <HoldForm event={event} /> : null}
      {showHoldManagement ? (
        <>
          <ReasonForm
            title="Confirmar sin anticipo"
            submitLabel="Confirmar sin anticipo"
            pendingLabel="Confirmando…"
            run={(fd) => confirmWithoutDepositAction(event.id, fd)}
          />
          <ReasonForm
            title="Extender apartado"
            submitLabel="Extender apartado"
            pendingLabel="Extendiendo…"
            run={(fd) => extendHoldAction(event.id, fd)}
          />
        </>
      ) : null}
      {showReschedule ? <RescheduleForm event={event} venues={reschedulable} /> : null}
      {showComplete ? (
        canComplete ? (
          <CompleteForm eventId={event.id} />
        ) : (
          <p className="text-muted-foreground">
            Podrás marcarlo como realizado cuando termine la ocupación del salón.
          </p>
        )
      ) : null}
      {nothing ? (
        <p className="text-muted-foreground">Sin acciones de reserva en este estado.</p>
      ) : null}
    </section>
  )
}
```

`TimeRangeFields defaults={event}` funciona porque `SchedulingEvent` incluye `startLocal`, `endLocal` y `endsNextDay`.

- [ ] **Step 3: Vista del Detalle**

En `src/app/(app)/eventos/[id]/event-detail-view.tsx`:

1. Imports: añade

```tsx
import type { EventStatus } from '@/generated/prisma/enums'
import { EVENT_STATUS_PAINT } from '@/modules/scheduling/status-paint'
```

y cambia el import de `./scheduling-actions` a:

```tsx
import { CancelForm, SchedulingActions, type VenueOption } from './scheduling-actions'
```

2. Borra la constante `STATUS_PAINT` y su comentario.

3. En `ACTION_LABEL`, añade:

```ts
  'event.hold': 'Fecha apartada',
  'event.expire': 'Apartado vencido',
  'event.confirmWithoutDeposit': 'Confirmado sin anticipo',
  'event.extendHold': 'Apartado extendido',
  'event.reschedule': 'Reprogramado',
  'event.complete': 'Marcado como realizado',
```

4. Reemplaza `type EventDetail` por:

```ts
type EventDetail = {
  id: string
  status: EventStatus
  eventDate: string
  startLocal: string | null
  endLocal: string | null
  endsNextDay: boolean
  attendees: number | null
  type: string | null
  notes: string | null
  cancellationChargeAmount: string | null
  holdExpiresLabel: string | null
  occupancyLabel: string | null
  customer: { name: string }
  venue: { id: string; name: string; occupancyMode: VenueOption['occupancyMode'] }
  seller: { id: string; name: string }
  lines: Line[]
}
```

5. Después de la función `Data`, añade:

```tsx
function DataSummary({ event }: { event: EventDetail }) {
  return (
    <div className="grid max-w-md gap-3">
      <dl className="grid gap-3">
        <div>
          <dt className="text-[0.8125rem] text-muted-foreground">Fecha</dt>
          <dd>{formatLongDate(event.eventDate as LocalDate)}</dd>
        </div>
        {event.startLocal && event.endLocal ? (
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Horario</dt>
            <dd>
              {event.startLocal} a {event.endLocal}
              {event.endsNextDay ? ' del día siguiente' : ''}
            </dd>
          </div>
        ) : null}
        <div>
          <dt className="text-[0.8125rem] text-muted-foreground">Asistentes</dt>
          <dd>{event.attendees ?? 'Sin dato'}</dd>
        </div>
        <div>
          <dt className="text-[0.8125rem] text-muted-foreground">Tipo</dt>
          <dd className="break-words">{event.type ?? 'Sin dato'}</dd>
        </div>
        <div>
          <dt className="text-[0.8125rem] text-muted-foreground">Notas</dt>
          <dd className="break-words whitespace-pre-wrap">{event.notes ?? 'Sin notas'}</dd>
        </div>
      </dl>
      <p className="text-sm text-muted-foreground">
        Los datos se editan mientras el evento es borrador o cotización. Para cambiar fecha u
        horario de un apartado o confirmado se usa Reprogramar.
      </p>
    </div>
  )
}
```

6. En `Price`, añade la prop `editable: boolean` (en la desestructuración y en el tipo). Envuelve el `<button … onClick={() => handleRemove(line.id)} …>` en `{editable ? ( … ) : null}`. Reemplaza el `<form action={async (fd) => { … }} className="mt-4 grid max-w-md gap-3">…</form>` completo por `{editable ? ( <form …>…</form> ) : ( <p className="mt-4 text-muted-foreground">El precio se edita mientras el evento es borrador o cotización.</p> )}` (el contenido del `<form>` no cambia). El aviso "El catálogo aún no tiene precios." de `noCatalogAtAll` se muestra solo si `editable`.

7. Reemplaza la firma y el inicio de `EventDetailView` (hasta antes del `return`) por:

```tsx
export function EventDetailView({
  event,
  packages,
  services,
  sellers,
  role,
  history,
  canHold,
  canComplete,
  venues,
}: {
  event: EventDetail
  packages: CatalogOption[]
  services: CatalogOption[]
  sellers: SellerOption[]
  role: 'OWNER' | 'ADMIN' | 'SELLER'
  history: HistoryRow[]
  canHold: boolean
  canComplete: boolean
  venues: VenueOption[]
}) {
  const [tab, setTab] = useState<TabId>('datos')
  const sum = event.lines.reduce((s, l) => s + BigInt(l.amount), 0n)
  const exigible =
    event.status === 'CANCELLED' ? BigInt(event.cancellationChargeAmount ?? '0') : sum
  const pending = exigible > 0n ? exigible : 0n
  const credit = exigible < 0n ? -exigible : 0n
  const canManage = role !== 'SELLER'
  const editable = event.status === 'DRAFT' || event.status === 'QUOTED'
  const statusPaint = EVENT_STATUS_PAINT[event.status]
```

8. En el `<header>`, después del `<p>` de la insignia de estado, añade:

```tsx
        {event.status === 'HOLD' && event.holdExpiresLabel ? (
          <p className="font-semibold text-warning">Apartado vence: {event.holdExpiresLabel}</p>
        ) : null}
        {event.occupancyLabel ? (
          <p className="text-sm">Ocupa el salón: {event.occupancyLabel}</p>
        ) : null}
```

9. En el `tabpanel`, reemplaza la rama `tab === 'datos'` y la de `tab === 'precio'` por:

```tsx
        {tab === 'datos' ? (
          <>
            {editable ? (
              <Data
                key={`${event.eventDate}\0${event.attendees ?? ''}\0${event.type ?? ''}\0${event.notes ?? ''}`}
                event={event}
              />
            ) : (
              <DataSummary event={event} />
            )}
            <SchedulingActions
              key={event.status}
              event={{
                id: event.id,
                status: event.status,
                eventDate: event.eventDate,
                venueId: event.venue.id,
                occupancyMode: event.venue.occupancyMode,
                startLocal: event.startLocal,
                endLocal: event.endLocal,
                endsNextDay: event.endsNextDay,
              }}
              canHold={canHold}
              canManage={canManage}
              canComplete={canComplete}
              venues={venues}
            />
          </>
        ) : null}
        {tab === 'precio' ? (
          <Price
            event={event}
            packages={packages}
            services={services}
            canFreePrice={canManage}
            editable={editable}
          />
        ) : null}
```

(`key={event.status}` reinicia los formularios —y su clave de idempotencia— cuando el estado cambia tras un éxito.)

`ChangeSellerForm` y el `CancelForm` del final no cambian (Task 8 ya dejó `CANCELLABLE`).

- [ ] **Step 4: Página del Detalle**

En `src/app/(app)/eventos/[id]/page.tsx`:

1. Imports: añade `import { can } from '@/lib/authz'` y `import { schedulingQueries } from '@/modules/scheduling/queries'`. Renombra `formatHistoryAt` a `formatInstant` (y su uso en `history`).

2. Reemplaza `const history = await eventsQueries.listHistory(ctx, event.id)` por:

```ts
  const [history, occupancy] = await Promise.all([
    eventsQueries.listHistory(ctx, event.id),
    schedulingQueries.getEventOccupancy(ctx, event.id),
  ])
  const tz = company.timeZone
```

3. En el objeto `event={{ … }}`: añade después de `eventDate`:

```ts
          startLocal: event.startLocal,
          endLocal: event.endLocal,
          endsNextDay: event.endsNextDay,
```

después de `cancellationChargeAmount`:

```ts
          holdExpiresLabel: event.holdExpiresAt ? formatInstant(event.holdExpiresAt, tz) : null,
          occupancyLabel: occupancy
            ? `${formatInstant(occupancy.start, tz)} a ${formatInstant(occupancy.end, tz)}`
            : null,
```

y reemplaza `venue: { name: event.venue.name },` por:

```ts
          venue: {
            id: event.venueId,
            name: event.venue.name,
            occupancyMode: event.venue.occupancyMode,
          },
```

4. Añade las props nuevas de `EventDetailView` (después de `history={…}`):

```tsx
        canHold={can(ctx, 'event.hold')}
        canComplete={
          event.status === 'CONFIRMED' && occupancy !== null && occupancy.end <= new Date()
        }
        venues={venueList.map((v) => ({ id: v.id, name: v.name, occupancyMode: v.occupancyMode }))}
```

- [ ] **Step 5: Verificar**

Run: `grep -rn -i "turno" "src/app/(app)/eventos"`
Expected: sin coincidencias.

Run: `pnpm typecheck && pnpm lint && pnpm build && pnpm test:db`
Expected: sin errores; la suite de base sigue en verde.

Comprobación manual mínima con `pnpm dev` (CA-25 completo en Task 18): como P, un borrador muestra "Apartar"; tras apartar, la cabecera muestra "Apartado vence: …" y "Ocupa el salón: …", y aparecen "Confirmar sin anticipo", "Extender apartado" y "Reprogramar"; Datos y Precio pasan a solo lectura.

- [ ] **Step 6: Commit**

```bash
git add "src/app/(app)/eventos/[id]"
git commit -m "feat(eventos): apartar, confirmar, extender, reprogramar y marcar realizado en el detalle

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 16: Ficha de cliente — "Nueva reserva"

**Req/CA:** alcance V2 "Decisiones" (crear un evento desde la ficha) y "Pantallas" → Clientes: botón "Nueva reserva" en `/clientes/[id]`; mismo `quickCapture` con `customerId` fijo; solo pide salón (si hay más de uno) y fecha de interés. CA-25.

**Files:**
- Create: `src/app/(app)/clientes/[id]/new-reservation-form.tsx`
- Modify: `src/app/(app)/clientes/[id]/page.tsx`
- Modify: `src/app/(app)/calendario/actions.ts` (`createDraftAction` también revalida la ficha)

**Interfaces:**
- Consumes: `createDraftAction(_prev, fd)` (V1; con `customerId` en el `FormData` llama `quickCapture(ctx, { customerId, venueId?, interestDate })`); `EVENT_STATUS_PAINT` (Task 2).
- Produces: `NewReservationForm({ customerId, venues, showVenueField, defaultDate })`.

- [ ] **Step 1: Revalidar la ficha al crear**

En `src/app/(app)/calendario/actions.ts`, dentro de `createDraftAction`, reemplaza `if (result.kind === 'created') revalidatePath('/calendario')` por:

```ts
    if (result.kind === 'created') {
      revalidatePath('/calendario')
      revalidatePath(`/clientes/${result.customerId}`)
    }
```

- [ ] **Step 2: Formulario**

`src/app/(app)/clientes/[id]/new-reservation-form.tsx`:

```tsx
'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { createDraftAction } from '../../calendario/actions'

const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const primaryButton =
  'inline-flex min-h-11 w-fit items-center bg-primary px-3.5 font-semibold text-primary-foreground disabled:opacity-100'

/** Captura rápida con el cliente ya elegido: solo fecha de interés y salón (si hay más de uno). */
export function NewReservationForm({
  customerId,
  venues,
  showVenueField,
  defaultDate,
}: {
  customerId: string
  venues: { id: string; name: string }[]
  showVenueField: boolean
  defaultDate: string
}) {
  const [state, action, pending] = useActionState(createDraftAction, null)

  if (state?.ok && state.data.kind === 'created') {
    return (
      <div role="status" className="grid max-w-md gap-2 border border-border bg-card p-4">
        <p className="font-semibold">Guardado como borrador</p>
        <p>La fecha no está apartada.</p>
        <Link href={`/eventos/${state.data.eventId}`} className={primaryButton}>
          Completar
        </Link>
      </div>
    )
  }
  if (venues.length === 0) {
    return <p className="text-muted-foreground">No tienes salones asignados para crear una reserva.</p>
  }
  return (
    <form action={action} className="grid max-w-md gap-3 border border-border bg-card p-4">
      <h2 className="text-sm font-semibold">Nueva reserva</h2>
      <input type="hidden" name="customerId" value={customerId} />
      <label className="grid gap-1">
        <span>Fecha de interés</span>
        <input
          name="interestDate"
          type="date"
          required
          defaultValue={defaultDate}
          className={fieldClass}
        />
      </label>
      {showVenueField ? (
        <label className="grid gap-1">
          <span>Salón</span>
          <select name="venueId" defaultValue={venues[0]?.id} className={fieldClass}>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <p className="text-sm text-muted-foreground">Queda como borrador. La fecha no queda apartada.</p>
      {state && !state.ok ? (
        <p role="alert" className="text-destructive">
          {state.error.message}
        </p>
      ) : null}
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Guardando…' : 'Guardar borrador'}
      </button>
    </form>
  )
}
```

- [ ] **Step 3: Ficha**

En `src/app/(app)/clientes/[id]/page.tsx`:

1. Imports: añade

```tsx
import { instantToLocal } from '@/lib/time'
import { EVENT_STATUS_PAINT } from '@/modules/scheduling/status-paint'
import { NewReservationForm } from './new-reservation-form'
```

2. Borra la constante `STATUS_LABEL` y, en la lista de eventos, reemplaza `{STATUS_LABEL[e.status] ?? e.status}` por `{EVENT_STATUS_PAINT[e.status].label}` (misma etiqueta que el Detalle: "Realizado", "Vencido", etc.).

3. Justo antes de `<h2 className="mt-6 text-sm font-semibold">Eventos</h2>`, añade:

```tsx
      <div className="mt-6">
        <NewReservationForm
          customerId={customer.id}
          venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
          showVenueField={venueList.length > 1}
          defaultDate={instantToLocal(new Date(), company.timeZone).date}
        />
      </div>
```

- [ ] **Step 4: Verificar**

Run: `pnpm typecheck && pnpm lint && pnpm build && pnpm vitest run --project db tests/db/quick-capture.test.ts`
Expected: sin errores; PASS. El recorrido se prueba en Task 17.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/clientes/[id]" "src/app/(app)/calendario/actions.ts"
git commit -m "feat(clientes): nueva reserva desde la ficha del cliente

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 17: Playwright — "Usar este cliente" y recorrido de V2

**Req/CA:** alcance V2 "Pruebas" → Playwright segundo tramo de `tests/e2e/quick-capture.spec.ts`: repetir un teléfono ya usado, la sugerencia aparece **antes de guardar**, click en "Usar este cliente", un solo `Customer` en la base. Además, un recorrido móvil que ejercita las pantallas nuevas (ficha → nueva reserva → apartar → calendario con "Apartado" → bloquear → quitar bloqueo), que sirve de evidencia funcional de Tasks 14–16.

**Files:**
- Modify: `tests/e2e/quick-capture.spec.ts`

**Interfaces:**
- Consumes: `E2E_EMAIL`, `E2E_PASSWORD` (`tests/e2e/global-setup.ts`; la cuenta es **P**, con un salón `FULL_DAY` "Salón E2E"); `withPgClient` (`tests/helpers/db.ts`).

- [ ] **Step 1: Escribir las pruebas**

Reemplaza `tests/e2e/quick-capture.spec.ts` completo por:

```ts
import { expect, test, type Page } from '@playwright/test'
import { withPgClient } from '../helpers/db'
import { E2E_EMAIL, E2E_PASSWORD } from './global-setup'

async function login(page: Page): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('Correo').fill(E2E_EMAIL)
  await page.getByLabel('Contraseña').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/inicio/)
}

test('onboarding (ya cubierto) → cliente → captura rápida (CA-11 parcial)', async ({ page }) => {
  await login(page)
  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill('Cliente E2E')
  await page.getByLabel('Teléfono').fill('6645550001')
  await page.getByLabel('Fecha de interés').fill('2026-12-15')
  await page.getByRole('button', { name: 'Guardar borrador' }).click()

  await expect(page.getByRole('heading', { name: 'Guardado como borrador' })).toBeVisible()
  await page.getByRole('link', { name: 'Completar' }).click()
  await expect(page.getByRole('heading', { name: 'Cliente E2E' })).toBeVisible()
})

test('teléfono repetido: la sugerencia aparece antes de guardar y "Usar este cliente" no crea otro (huecos 1 y 2)', async ({
  page,
}) => {
  const phone = '6645550002'
  await login(page)
  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill('Cliente Repetido')
  await page.getByLabel('Teléfono').fill(phone)
  await page.getByLabel('Fecha de interés').fill('2026-12-16')
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await expect(page.getByRole('heading', { name: 'Guardado como borrador' })).toBeVisible()

  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Teléfono').fill(phone)
  // Sin pulsar Guardar: la consulta en vivo ya encontró la coincidencia.
  await expect(page.getByText('Ya existe un cliente con este teléfono')).toBeVisible()
  await page.getByLabel('Fecha de interés').fill('2026-12-17')
  await page.getByRole('button', { name: /Usar este cliente/ }).click()
  await expect(page.getByRole('heading', { name: 'Guardado como borrador' })).toBeVisible()

  const counts = await withPgClient(async (c) => {
    const customers = await c.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM customers WHERE phone = $1',
      [phone],
    )
    const events = await c.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM events e JOIN customers cu ON cu.id = e.customer_id
       WHERE cu.phone = $1`,
      [phone],
    )
    return { customers: customers.rows[0]!.n, events: events.rows[0]!.n }
  })
  expect(counts).toEqual({ customers: 1, events: 2 })
})

test('V2: ficha → nueva reserva → apartar → calendario → bloquear y quitar bloqueo', async ({
  page,
}) => {
  await login(page)
  await page.goto('/clientes')
  await page.getByLabel('Nombre', { exact: true }).fill('Cliente Ficha')
  await page.getByLabel('Teléfono', { exact: true }).fill('6645550003')
  await page.getByRole('button', { name: 'Crear cliente' }).click()
  await expect(page.getByText('Cliente creado.')).toBeVisible()
  await page.getByRole('link', { name: /Cliente Ficha/ }).click()

  await page.getByLabel('Fecha de interés').fill('2026-12-20')
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await page.getByRole('link', { name: 'Completar' }).click()
  await expect(page.getByRole('heading', { name: 'Cliente Ficha' })).toBeVisible()

  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(page.getByText('Apartado vence:')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirmar sin anticipo' })).toBeVisible()

  await page.goto('/calendario?mes=2026-12-01')
  await expect(page.getByRole('link', { name: '20 de diciembre, 1 apartado' })).toBeVisible()

  await page.goto('/calendario?mes=2026-12-01&dia=2026-12-21&bloqueo=1')
  await page.getByLabel('Motivo').fill('Fumigación')
  await page.getByRole('button', { name: 'Bloquear fecha' }).click()
  await expect(page.getByRole('heading', { name: 'Fecha bloqueada' })).toBeVisible()

  await page.goto('/calendario?mes=2026-12-01&dia=2026-12-21')
  await expect(page.getByRole('link', { name: '21 de diciembre, 1 bloqueo' })).toBeVisible()
  await expect(page.getByText('Fumigación')).toBeVisible()
  await page.getByRole('button', { name: 'Quitar bloqueo' }).click()
  await expect(page.getByRole('heading', { name: 'Nueva reserva' })).toBeVisible()
})
```

- [ ] **Step 2: Ejecutar**

Run: `pnpm test:e2e`
Expected: 3 passed. Si el segundo caso no encuentra "Ya existe un cliente con este teléfono" antes de guardar, revisa primero que `usePhoneMatches` reciba el teléfono de 10 dígitos (Task 13) antes de tocar la prueba.

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/quick-capture.spec.ts
git commit -m "test(e2e): usar cliente existente y recorrido de apartado y bloqueo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 18: Puerta de V2 — verificación completa y material de cierre para el coordinador

**Req/CA:** `AGENTS.md` "Inicio y cierre de cada tarea" y "Comandos de verificación"; CA-2, CA-3 (parcial), CA-5, CA-14, CA-23, CA-25; alcance V2 "Pruebas y criterios de cierre". El ejecutor **no** edita `docs/status.md`: entrega al coordinador la salida de los comandos y la lista de revisión renderizada.

**Files:**
- Ninguno nuevo. Solo se corrigen fallos que aparezcan, en el archivo de la tarea que corresponda.

- [ ] **Step 1: Suite completa**

Run (cada uno; anota el resultado literal):

```bash
pnpm check:versions
pnpm typecheck
pnpm lint
pnpm test
pnpm test:db
pnpm build
pnpm test:e2e
```

Expected: todo en verde. `pnpm test:db` incluye, como mínimo: `occupancy-event-fk`, `occupancy-exclusion`, `scheduling`, `expire-hold`, `worker-schedules`, `hold-event`, `hold-lifecycle`, `cancel-event`, `reschedule-event`, `complete-event`, `admin-block`, `events-service`, `events-queries`, `quick-capture`, `health`, `cli`.

- [ ] **Step 2: Comprobaciones de alcance**

Run: `grep -rn -i "turno" "src/app/(app)/calendario" "src/app/(app)/eventos" "src/app/(app)/clientes" src/components/scheduling src/components/calendar src/modules/scheduling`
Expected: sin coincidencias.

Run: `grep -rn "eventsService.cancel\|STATUS_LABEL\|INTERES_DOT" src`
Expected: sin coincidencias.

Run: `grep -rln "withIdempotency" src/usecases`
Expected: exactamente `cancel-event.ts`, `expire-hold.ts`, `hold-event.ts`, `reschedule-event.ts`.

Run: `pnpm prisma migrate dev --create-only --name drift_check`
Expected: `Already in sync…` y ninguna carpeta nueva.

Run: `ls prisma/migrations`
Expected: exactamente una carpeta nueva respecto a `087038d` (`<timestamp>_v2_occupancy_holds`).

- [ ] **Step 3: Worker real (humo)**

Run: `pnpm worker` en una terminal; espera ~70 s; detén con Ctrl+C.
Expected: log `worker iniciado`, sin errores; después, `curl -s localhost:3000/api/health` con `pnpm dev` corriendo muestra `holdsExpireAgeSec` con un número (no `null`).

- [ ] **Step 4: Lista de revisión renderizada (CA-25) para el coordinador**

El coordinador la ejecuta con el navegador (móvil 390×844 y escritorio ≥ 1280) y la registra en `docs/status.md`. Datos: como P, crear un salón `TIME_RANGE` además del `FULL_DAY`; un evento por estado (interés, apartado, confirmado, realizado en fecha pasada, vencido) y un bloqueo.

| Pantalla | URL | Estados a revisar |
|---|---|---|
| Calendario mes | `/calendario?mes=<mes con datos>` | leyenda de 5 entradas; puntos distintos por estado; día con solo un bloqueo abre la hoja de día; día libre abre la captura con "Bloquear esta fecha" (P/A) y sin él (V); mes vacío; día con muchos eventos (overflow) |
| Hoja de bloqueo | `/calendario?dia=<fecha>&bloqueo=1` | salón `FULL_DAY` (sin horario, "Se bloquea el día completo") y `TIME_RANGE` (hora de inicio, hora de fin, "Termina al día siguiente"); error de choque con salón y fecha; éxito "Fecha bloqueada"; ningún texto "turno" |
| Hoja de día | `/calendario?dia=<fecha con bloqueo>` | bloqueo con motivo y "Quitar bloqueo" (P/A); sin botón para V |
| Agenda | `/calendario?vista=agenda` | etiquetas Interés/Apartado/Confirmado/Realizado; vacío "Sin eventos en 60 días" |
| Captura rápida | `/calendario?reserva=1` | la sugerencia de teléfono aparece al escribir 10 dígitos, **antes** de guardar, con "Usar este cliente"; aviso del servidor si se ignora |
| Detalle | `/eventos/<id>` en cada estado | `DRAFT`/`QUOTED`: "Apartar" (con horario si `TIME_RANGE`); `HOLD`: "Apartado vence", "Ocupa el salón", Confirmar/Extender/Reprogramar; `CONFIRMED`: Reprogramar y "Marcar realizado" o la nota de espera; `EXPIRED`: "Re-apartar"; `CANCELLED`: pendiente = cargo; Datos y Precio de solo lectura fuera de `DRAFT`/`QUOTED`; errores visibles (`STATE_CHANGED`, conflicto); nombre de cliente largo (overflow) |
| Alta de cliente | `/clientes` | sugerencia en vivo con "Ver cliente existente" |
| Ficha | `/clientes/<id>` | "Nueva reserva" con 1 salón (sin selector) y con 2+ (con selector); éxito con "Completar"; etiquetas de estado de V2 |

- [ ] **Step 5: Informe al coordinador**

Devuelve al coordinador (sin editar `docs/status.md`): lista de commits de V2 (`git log --oneline 087038d..HEAD`), salida resumida de cada comando del Step 1 y 2, cualquier fallo o desviación, y estas decisiones de implementación para que las registre o las lleve al usuario:

1. **Expiración en línea también en `rescheduleEvent`** (§3.2 P-03 la nombra para `hold()` y `reschedule()`; el alcance solo la detallaba en `holdEvent`).
2. **Datos y Precio solo editables en `DRAFT`/`QUOTED`**: no hay edición de líneas ni notas en `HOLD`/`CONFIRMED` (§5.4 nombra `changeEventLines`); pendiente de decidir si entra en V3 junto con el saldo.
3. **`@@index([status, holdExpiresAt])`** en lugar del índice parcial de §8.3 (Prisma lo trataría como deriva).
4. **`EXPIRED` y `CANCELLED` no se pintan en el calendario** (siguen visibles en la ficha del cliente y en su Detalle).
5. **"Bloqueo" usa `bg-foreground`** (V0.5 usaba `muted-foreground`, que V1 asignó a "Interés"); "Cotizado" pasa de `info` a `foreground` porque `info` es "Confirmado".
6. **Reprogramar contra cancelar**: si gana la cancelación, la reprogramación recibe `STATE_CHANGED` (probado); si gana la reprogramación, la cancelación posterior es válida desde `CONFIRMED` y también se aplica (estado final consistente: cancelado sin ocupación).
7. **`completeEvent` manual exige que la ocupación ya haya terminado**, igual que el cron (§3.2 dice "al pasar `upper(period)`"); el botón muestra una nota mientras tanto.
8. **Bloqueos administrativos sin buffers del salón** y sin expiración en línea de apartados vencidos (no está en §5.4 para bloqueos).
