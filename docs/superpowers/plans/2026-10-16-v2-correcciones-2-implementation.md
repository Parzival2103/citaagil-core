# V2 Correcciones 2 (antes de V3) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cerrar los defectos de V1/V2 que la auditoría del 2026-10-16 encontró después del primer plan de correcciones, para que V3 (pagos y saldo) arranque sobre transacciones, idempotencia, líneas de precio y salones que ya cumplen el spec.

**Architecture:** Cada corrección vive donde ya está la regla. `withTx` (`src/lib/db.ts`) gana el reintento acotado de §5.4 y la conexión de la app los timeouts de sesión. Los casos de uso con clave idempotente toman el candado del evento **antes** de `withIdempotency`, así la repetición vuelve a comprobar el alcance (§5.5), y `expireHoldIfDue` deja de guardar respuestas de "no hice nada". `EventLine` se anula con marca en lugar de borrarse (I-10). Las reglas de precio (§5.6 total ≥ 0, D-20) se aplican también al quitar líneas. Cambiar vendedor y archivar salones respetan el alcance por salón (D-05) y las reservas vivas. Un cron diario purga registros vencidos (§8.3).

**Tech Stack:** El mismo de V2 (Next.js 16.4, React 19, Prisma 7.10.0 + `@prisma/adapter-pg`, PostgreSQL 16, pg-boss 12.37.1, Zod 4, Vitest, Playwright). Sin paquetes nuevos.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (§4.3, §5.2 I-10, §5.4, §5.5, §5.6, §8.3, D-05, D-20, CA-25). Primer plan de correcciones (debe estar integrado antes de empezar): `docs/superpowers/plans/2026-10-16-v2-correcciones-implementation.md`.

## Decisiones del usuario (2026-10-16, no reabrir)

- **Líneas:** quitar una línea la **anula con marca** (`removedAt`, `removedById`), con una migración nueva. Nunca se borra (I-10).
- **Etapa Cotizado automática:** se queda como está (solo avanza de Contactado a Cotizado). El coordinador anota la desviación de §3.3 en el spec; este plan no toca código por ello.
- **Salones con reservas vivas:** archivar un salón o cambiar su modo de ocupación se **rechaza** si tiene eventos `HOLD` o `CONFIRMED`.
- **Entran en este cierre:** reintentos y timeouts (§5.4), idempotencia con candado previo y sin guardar no-ops (§5.5), cron `maintenance.cleanup` (§8.3) y la revisión renderizada de V2 con los tres roles (CA-25).

## Fuera de este plan (van como precondición del alcance de V3)

Saldo en `domain/balance.ts` y cabecera del Detalle con cobrado real; abono con importe 0; reglas de anticipo vigente; pagos sobre cancelados con cargo; indicadores de D-14. Tampoco entran: regresar `QUOTED → DRAFT` al quitar todas las líneas (V1 decidió que no regresa, hay prueba), proteger al último propietario (no hay pantalla que cambie rol ni archive usuarios todavía; la CLI `create-owner` recupera el acceso), `crypto.randomUUID` en HTTP sin TLS (solo afecta pruebas desde el celular por IP de la red local).

## Global Constraints

- **Predecesor:** este plan se ejecuta sobre `main` con el primer plan de correcciones ya integrado. Antes de la Task 1, `git log --oneline main | grep -c "C-1\|candado FOR UPDATE en cotizar"` debe dar ≥ 1 y `src/usecases/reschedule-event.ts` debe contener `HOLD_EXPIRED`. Si no, **detente** y avisa al coordinador.
- Patrón de mutación: `parse(Zod) → requireCtx() → usecase(ctx, input)` → `Result`; la Server Action no autoriza por su cuenta.
- Candado §5.4: `lockEventInScope(tx, ctx, eventId)` (`src/modules/events/lock.ts`) antes de leer estado o hijos; cambios de estado con `updateMany({ where: { id, status } })` + `count === 1`, si no `stateChanged()`. Orden de candados: `events` → `venues`.
- Dinero en `bigint` centavos (`src/lib/money.ts`); tiempo solo en `src/lib/time.ts`.
- **Una sola migración nueva** (Task 4). No editar migraciones aplicadas (`20261012213505_init`, `20261013203336_appearance_and_modules`, `20261014194003_customers_events_catalog`, `20261015132200_v2_occupancy_holds`).
- Prisma 7.10.0 exacto; prohibido `pnpm add prisma` sin versión. Sin dependencias nuevas.
- UI: español, tokens semánticos (sin hex), `min-h-11`, etiquetas además de color, nunca éxito antes de la respuesta del servidor. Ningún texto nuevo dice "turno".
- Concurrencia en pruebas: dos conexiones PostgreSQL reales con `waitForLockWait` o barreras de `tests/helpers/sync.ts`; nada de `setTimeout` como sincronización ni `Promise.all` sin barreras.
- Cierre de cada tarea: prueba del riesgo en verde + `pnpm typecheck` + `pnpm lint`; `pnpm build` en tareas que tocan `src/app`. Antes de cualquier comando: `export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"` y `pnpm db:up` si Postgres no corre.
- No correr `pnpm test:db` y `pnpm test:e2e` a la vez: comparten `TEST_DATABASE_URL`.
- Commits por tarea, `feat|fix|test|chore|docs(scope): …`, terminando con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. El ejecutor **no** edita `AGENTS.md`, `docs/status.md`, `docs/decisions.md`, `docs/agent/*`, el spec ni el plan maestro; no toca `../crmsalones` ni `../villanovenasur`.

---

## File Structure

| Ruta | Cambio |
|---|---|
| `src/lib/pg-error.ts` | `isRetryableTxError` (Task 1) |
| `src/lib/db.ts` | Timeouts de sesión en el adaptador; `withTx` reintenta `40P01`/`40001`/`P2034` hasta 2 veces (Task 1) |
| `src/usecases/hold-event.ts`, `cancel-event.ts`, `reschedule-event.ts` | Candado antes de `withIdempotency`; estado comprobado dentro (Task 2). `hold-event` y `reschedule-event` toman además el salón `FOR SHARE` (Task 7) |
| `src/usecases/expire-hold.ts` | Candado antes de la idempotencia; un no-op no deja registro (Task 2) |
| `src/jobs/queues.ts`, `src/jobs/boss.ts`, `src/jobs/worker.ts` | Cola y cron `maintenance.cleanup` (Task 3) |
| `src/jobs/handlers/maintenance-cleanup.ts` | Purga `IdempotencyRecord` y latidos de más de 30 días (Task 3) |
| `prisma/schema.prisma` + `prisma/migrations/<ts>_event_lines_removed_at/` | `EventLine.removedAt`, `removedById` (Task 4) |
| `src/usecases/quote-event-line.ts` | Quitar = anular; solo líneas vigentes; total ≥ 0; V no quita importe libre ni deja descuento sobre su tope (Tasks 4–5) |
| `src/modules/events/queries.ts` | Detalle sin líneas anuladas (Task 4); candidatos de vendedor por salón (Task 6) |
| `src/usecases/cancel-event.ts` | Tope del cargo con líneas vigentes (Task 4) |
| `src/modules/events/service.ts` | `changeSeller` exige que el nuevo vendedor tenga el salón (Task 6) |
| `src/app/(app)/eventos/[id]/page.tsx` | Candidatos de vendedor del salón del evento (Task 6) |
| `src/modules/venues/lock.ts` | `lockVenue(tx, venueId, mode)` (Task 7) |
| `src/modules/venues/service.ts` | Archivar o cambiar modo se rechaza con reservas vivas (Task 7) |
| `src/usecases/quick-capture.ts` | Salón inexistente o archivado → `NotFound` (Task 7) |
| `tests/unit/tx-retryable.test.ts`, `tests/db/tx-retry.test.ts`, `tests/db/idempotency-replay.test.ts`, `tests/db/maintenance-cleanup.test.ts`, `tests/db/venue-reservations.test.ts` | Nuevas |
| `tests/db/{expire-hold,worker-schedules,quote-event-line,events-service,events-queries,quick-capture}.test.ts` | Casos nuevos o ajustados |

Orden obligatorio: Tasks 1 → 8 en secuencia (Task 5 sigue a la 4 en el mismo archivo; la 7 toca archivos que cambia la 2).

---

### Task 1: Reintento acotado y timeouts de sesión (§5.4)

**Req/CA:** §5.4 "Reintentos. … Solo `40P01` (deadlock) y `40001` se reintentan hasta 2 veces con la misma clave de idempotencia; `23P01`/`23505` no se reintentan" y "Timeouts. `idle_in_transaction_session_timeout = 10s` y `statement_timeout = 15s` en la conexión de la app". Hoy no existe ningún reintento ni timeout (`grep -rn "40P01\|statement_timeout" src` vacío). V3 será la primera entrega con contención monetaria (CA-16).

**Files:**
- Modify: `src/lib/pg-error.ts`
- Modify: `src/lib/db.ts`
- Test: `tests/unit/tx-retryable.test.ts`, `tests/db/tx-retry.test.ts`

**Interfaces:**
- Produces: `isRetryableTxError(e: unknown): boolean` en `src/lib/pg-error.ts`. `withTx(fn, opts?: { timeoutMs?: number; retries?: number })`: misma firma de antes más `retries` (default 2). Repite `fn` completa con una transacción nueva; el registro idempotente de un intento fallido se revirtió con él, así que el reintento usa la misma clave sin conflicto.

- [ ] **Step 1: Escribir la prueba unitaria que falla**

Crea `tests/unit/tx-retryable.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { isRetryableTxError } from '@/lib/pg-error'

describe('isRetryableTxError (§5.4)', () => {
  it('pg directo: 40P01 y 40001 sí; 23P01, 23505 y otros no', () => {
    expect(isRetryableTxError({ code: '40P01' })).toBe(true)
    expect(isRetryableTxError({ code: '40001' })).toBe(true)
    expect(isRetryableTxError({ code: '23P01' })).toBe(false)
    expect(isRetryableTxError({ code: '23505' })).toBe(false)
    expect(isRetryableTxError(new Error('x'))).toBe(false)
    expect(isRetryableTxError(null)).toBe(false)
  })

  it('Prisma: P2010 con SQLSTATE 40P01 dentro, y P2034 (conflicto de escritura o deadlock)', () => {
    expect(
      isRetryableTxError({
        clientVersion: '7.10.0',
        code: 'P2010',
        meta: { driverAdapterError: { cause: { originalCode: '40P01' } } },
      }),
    ).toBe(true)
    expect(isRetryableTxError({ clientVersion: '7.10.0', code: 'P2034' })).toBe(true)
    expect(
      isRetryableTxError({
        clientVersion: '7.10.0',
        code: 'P2010',
        meta: { driverAdapterError: { cause: { originalCode: '23P01' } } },
      }),
    ).toBe(false)
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project unit tests/unit/tx-retryable.test.ts`
Expected: FAIL — `isRetryableTxError` no existe en `@/lib/pg-error`.

- [ ] **Step 3: Implementar `isRetryableTxError`**

Al final de `src/lib/pg-error.ts`, añade:

```ts
const RETRYABLE_SQLSTATE = new Set(['40P01', '40001'])

/**
 * §5.4: solo deadlock (`40P01`) y fallo de serialización (`40001`) se reintentan. Prisma reporta
 * algunos como `P2034` sin SQLSTATE. Los conflictos de negocio (`23P01`, `23505`) nunca.
 */
export function isRetryableTxError(e: unknown): boolean {
  if (RETRYABLE_SQLSTATE.has(pgErrorCode(e) ?? '')) return true
  if (!e || typeof e !== 'object') return false
  const err = e as { clientVersion?: unknown; code?: unknown }
  return 'clientVersion' in err && err.code === 'P2034'
}
```

Run: `pnpm vitest run --project unit tests/unit/tx-retryable.test.ts`
Expected: PASS.

- [ ] **Step 4: Escribir la prueba de integración que falla**

Crea `tests/db/tx-retry.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { lockEvent } from '@/modules/events/lock'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'
import { createBarrier } from '../helpers/sync'

describe('withTx (§5.4)', () => {
  beforeEach(resetScheduling)

  it('la conexión de la app trae statement_timeout 15 s e idle_in_transaction 10 s', async () => {
    const [st] = await prisma.$queryRaw<{ statement_timeout: string }[]>`SHOW statement_timeout`
    const [idle] = await prisma.$queryRaw<{ idle_in_transaction_session_timeout: string }[]>`
      SHOW idle_in_transaction_session_timeout`
    expect(st?.statement_timeout).toBe('15s')
    expect(idle?.idle_in_transaction_session_timeout).toBe('10s')
  })

  it('un deadlock real (40P01) se reintenta y las dos transacciones terminan', async () => {
    const venue = await seedVenue()
    const a = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    const b = await seedEvent(venue.id, { eventDate: '2030-03-17' })
    const aLocked = createBarrier()
    const bLocked = createBarrier()
    let runs1 = 0
    let runs2 = 0
    // Cada una toma su primera fila y espera a que la otra tome la suya; después piden la ajena.
    // PostgreSQL aborta a una con 40P01 (deadlock_timeout = 1 s); su reintento ya no espera barrera.
    const t1 = withTx(async (tx) => {
      runs1 += 1
      await lockEvent(tx, a.id)
      if (runs1 === 1) {
        aLocked.release()
        await bLocked.arrive()
      }
      await lockEvent(tx, b.id)
      await tx.event.update({ where: { id: a.id }, data: { notes: 't1' } })
    })
    const t2 = withTx(async (tx) => {
      runs2 += 1
      await lockEvent(tx, b.id)
      if (runs2 === 1) {
        bLocked.release()
        await aLocked.arrive()
      }
      await lockEvent(tx, a.id)
      await tx.event.update({ where: { id: b.id }, data: { notes: 't2' } })
    })
    await Promise.all([t1, t2])
    expect(runs1 + runs2).toBe(3)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: a.id } })).notes).toBe('t1')
    expect((await prisma.event.findUniqueOrThrow({ where: { id: b.id } })).notes).toBe('t2')
  })

  it('un conflicto de negocio no se reintenta', async () => {
    let runs = 0
    await expect(
      withTx(async () => {
        runs += 1
        throw Object.assign(new Error('choque'), { code: '23P01' })
      }),
    ).rejects.toThrow('choque')
    expect(runs).toBe(1)
  })

  it('agota 2 reintentos y propaga el último error', async () => {
    let runs = 0
    await expect(
      withTx(async () => {
        runs += 1
        throw Object.assign(new Error('deadlock'), { code: '40P01' })
      }),
    ).rejects.toThrow('deadlock')
    expect(runs).toBe(3)
  })
})
```

- [ ] **Step 5: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/tx-retry.test.ts`
Expected: FAIL — el primer caso recibe `0` (sin timeout); el segundo rechaza con un error de deadlock (`runs1 + runs2 = 2`); el cuarto `runs = 1`.

- [ ] **Step 6: Implementar timeouts y reintento**

En `src/lib/db.ts`:

1. Añade los imports:

```ts
import { logger } from './logger'
import { isRetryableTxError, pgErrorCode } from './pg-error'
```

2. En `create()`, reemplaza `const adapter = new PrismaPg({ connectionString: env.DATABASE_URL })` por:

```ts
  // §5.4: ninguna sentencia ni transacción ociosa retiene candados de forma indefinida.
  const adapter = new PrismaPg({
    connectionString: env.DATABASE_URL,
    statement_timeout: 15_000,
    idle_in_transaction_session_timeout: 10_000,
  })
```

Si `pnpm typecheck` rechaza alguna de las dos claves, usa en su lugar `options: '-c statement_timeout=15000 -c idle_in_transaction_session_timeout=10000'` junto a `connectionString` (mismo efecto; la prueba del Step 4 lo comprueba).

3. Reemplaza `withTx` completo por:

```ts
/**
 * §5.4: `READ COMMITTED`. Solo `40P01`/`40001` (y `P2034` de Prisma) se reintentan, hasta
 * `retries` veces, repitiendo `fn` completa en una transacción nueva. El intento fallido se revirtió
 * entero —incluido su `IdempotencyRecord`—, así que el reintento usa la misma clave sin conflicto.
 */
export async function withTx<T>(
  fn: (tx: Tx) => Promise<T>,
  opts: { timeoutMs?: number; retries?: number } = {},
): Promise<T> {
  const retries = opts.retries ?? 2
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await prisma.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: opts.timeoutMs ?? 15_000,
        maxWait: 5_000,
      })
    } catch (e) {
      if (attempt >= retries || !isRetryableTxError(e)) throw e
      logger.warn(
        { attempt: attempt + 1, sqlstate: pgErrorCode(e) },
        'transacción reintentada por bloqueo mutuo o serialización',
      )
    }
  }
}
```

- [ ] **Step 7: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project db tests/db/tx-retry.test.ts tests/db/hold-event.test.ts tests/db/expire-hold.test.ts tests/db/cancel-event.test.ts`
Expected: PASS.

- [ ] **Step 8: typecheck, lint y commit**

Run: `pnpm test && pnpm typecheck && pnpm lint`

```bash
git add src/lib/pg-error.ts src/lib/db.ts tests/unit/tx-retryable.test.ts tests/db/tx-retry.test.ts
git commit -m "fix(db): reintento acotado ante deadlock y timeouts de sesión (§5.4)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Candado antes de la idempotencia y sin no-ops guardados (§5.5)

**Req/CA:** §5.5 "Flujo dentro de la transacción, **después del bloqueo de fila** … si coincide → **re-autorizar al actor actual contra el recurso** y devolver `responseJson`"; §3.2 P-03 / D-14. Hoy `holdEvent`, `cancelEvent` y `rescheduleEvent` llaman a `withIdempotency` antes de `lockEventInScope`: la repetición devuelve la respuesta guardada sin comprobar alcance. `expireHoldIfDue` guarda `{ expired: false }` cuando el estado cambió bajo el candado; con la clave `hold-expire:<id>:<holdExpiresAt>`, si ese apartado vuelve a ser expirable con la misma fecha (en V3: se anuló el único pago), el cron recibirá para siempre la respuesta guardada y nunca lo expirará.

**Files:**
- Modify: `src/usecases/hold-event.ts`, `src/usecases/cancel-event.ts`, `src/usecases/reschedule-event.ts`, `src/usecases/expire-hold.ts`
- Test: `tests/db/idempotency-replay.test.ts` (nueva), `tests/db/expire-hold.test.ts`

**Interfaces:**
- Consumes: `lockEventInScope`, `lockEvent`, `assertStatus`, `stateChanged` (`src/modules/events/lock.ts`); `withIdempotency` (`src/lib/idempotency.ts`, sin cambios).
- Produces: mismas firmas públicas. Nuevo comportamiento: repetir una clave desde un actor sin alcance sobre el salón del evento → `ForbiddenError`. `expireHoldIfDue` solo escribe `IdempotencyRecord` cuando expira; si bajo el candado ya no procede, devuelve la respuesta guardada para esa clave (si otro disparo ya expiró) o `{ expired: false }` sin escribir nada.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/db/idempotency-replay.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { cancelEvent } from '@/usecases/cancel-event'
import { holdEvent } from '@/usecases/hold-event'
import {
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

describe('repetir una clave vuelve a comprobar el alcance (§5.5)', () => {
  beforeEach(resetScheduling)

  it('apartar: V de otro salón no obtiene la respuesta guardada', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const event = await seedEvent(a.id)
    const input = { idempotencyKey: randomUUID() }
    await holdEvent(owner, event.id, input)
    await expect(holdEvent(sellerOf(b.id), event.id, input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('cancelar: A de otro salón no obtiene la respuesta guardada', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const event = await seedEvent(a.id)
    const input = { idempotencyKey: randomUUID(), reason: 'El cliente desistió' }
    await cancelEvent(owner, event.id, input)
    await expect(cancelEvent(adminOf(b.id), event.id, input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('la repetición del mismo actor sigue devolviendo la misma respuesta', async () => {
    const a = await seedVenue({ name: 'A' })
    const event = await seedEvent(a.id)
    const input = { idempotencyKey: randomUUID() }
    const first = await holdEvent(owner, event.id, input)
    expect(await holdEvent(owner, event.id, input)).toEqual(first)
  })
})
```

En `tests/db/expire-hold.test.ts`, dentro del `describe`, añade:

```ts
  it('un no-op no deja clave: si el apartado vuelve a vencer en la misma fecha, expira (§5.5)', async () => {
    const venue = await seedVenue()
    const dueAt = new Date(Date.now() - 60_000)
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: dueAt })
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      // El disparo pasa la comprobación previa (vencido) y espera el candado; mientras tanto,
      // alguien lo extiende. Bajo el candado ya no procede.
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
      const pending = expireHoldIfDue(worker, event.id)
      await waitForLockWait(observer, 1)
      await holder.query(
        `UPDATE events SET hold_expires_at = '2099-01-01 00:00:00' WHERE id = $1`,
        [event.id],
      )
      await holder.query('COMMIT')
      expect(await pending).toEqual({ expired: false })
    } finally {
      await holder.end()
      await observer.end()
    }
    expect(await prisma.idempotencyRecord.count()).toBe(0)
    // Mismo vencimiento que la primera vez → misma clave. Debe expirar, no repetir "no expiró".
    await prisma.event.update({ where: { id: event.id }, data: { holdExpiresAt: dueAt } })
    expect(await expireHoldIfDue(worker, event.id)).toEqual({ expired: true })
  })
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/idempotency-replay.test.ts tests/db/expire-hold.test.ts`
Expected: FAIL — en `idempotency-replay` los dos primeros casos resuelven con la respuesta guardada en lugar de `FORBIDDEN`; en `expire-hold` el caso nuevo encuentra `1` registro y la última llamada devuelve `{ expired: false }`.

- [ ] **Step 3: `holdEvent` — candado primero**

En `src/usecases/hold-event.ts`, dentro de `withTx(async (tx) => { … })`, reemplaza el bloque desde `const { data } = await withIdempotency(` hasta `const locked = await lockEventInScope(tx, ctx, eventId)` + `assertStatus(locked, HOLDABLE)` por esta estructura (el resto del cuerpo de `run` queda igual):

```ts
    withTx(async (tx) => {
      // §5.5: el candado y el alcance van antes de la idempotencia, así la repetición de una clave
      // vuelve a comprobar que el actor actual puede tocar este evento.
      const locked = await lockEventInScope(tx, ctx, eventId)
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
          assertStatus(locked, HOLDABLE)
          const event = await tx.event.findUniqueOrThrow({
```

- [ ] **Step 4: `cancelEvent` — candado primero**

En `src/usecases/cancel-event.ts`, dentro de `withTx`, mueve `const locked = await lockEventInScope(tx, ctx, eventId)` a la primera línea del callback (antes de `withIdempotency`), con el mismo comentario de §5.5, y deja `assertStatus(locked, CANCELLABLE)` como primera línea de `run`. Resultado:

```ts
  return withTx(async (tx) => {
    // §5.5: candado y alcance antes de la idempotencia (la repetición se re-autoriza).
    const locked = await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'event.cancel',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { eventId, reason: input.reason, cancellationCharge: charge },
      },
      async (): Promise<CancelEventResult> => {
        assertStatus(locked, CANCELLABLE)
        const sum = await tx.eventLine.aggregate({ where: { eventId }, _sum: { amount: true } })
```

- [ ] **Step 5: `rescheduleEvent` — candado primero**

En `src/usecases/reschedule-event.ts`, igual: `const locked = await lockEventInScope(tx, ctx, eventId)` pasa a ser la primera línea del callback de `withTx`, antes de `withIdempotency`; dentro de `run` la primera línea es `assertStatus(locked, ['HOLD', 'CONFIRMED'])`, seguida sin cambios por la lectura de `before` y la comprobación `HOLD_EXPIRED` del primer plan de correcciones.

Run: `grep -n "withIdempotency\|lockEventInScope" src/usecases/hold-event.ts src/usecases/cancel-event.ts src/usecases/reschedule-event.ts`
Expected: en los tres archivos, la línea de `lockEventInScope` tiene número **menor** que la de `withIdempotency(`.

- [ ] **Step 6: `expireHoldIfDue` — candado primero y sin no-ops guardados**

Reemplaza en `src/usecases/expire-hold.ts` todo desde `const dueAt = head.holdExpiresAt` hasta el final de la función por:

```ts
  const dueAt = head.holdExpiresAt
  const key = `hold-expire:${eventId}:${dueAt.toISOString()}`
  return withTx(async (tx) => {
    await lockEvent(tx, eventId)
    const current = await tx.event.findUniqueOrThrow({
      where: { id: eventId },
      select: { status: true, holdExpiresAt: true },
    })
    // Bajo el candado: si alguien lo confirmó, canceló, extendió o ya lo expiró, no se toca. Un
    // "no hice nada" no se guarda: con la misma clave se repetiría aunque el apartado vuelva a ser
    // expirable con ese mismo vencimiento. Si otro disparo ya lo expiró, se devuelve su respuesta.
    if (current.status !== 'HOLD' || current.holdExpiresAt?.getTime() !== dueAt.getTime()) {
      const previous = await tx.idempotencyRecord.findUnique({
        where: { scope_key: { scope: 'event.hold', key } },
      })
      return (previous?.responseJson as ExpireHoldResult | null) ?? { expired: false }
    }
    // D-14: V3 añade aquí "si existe algún Payment POSTED → return { expired: false }", también
    // sin registro. En V2 no existe Payment.
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'event.hold',
        key,
        actorId: actorId(ctx),
        request: { eventId, holdExpiresAt: dueAt.toISOString() },
      },
      async (): Promise<ExpireHoldResult> => {
        await schedulingService.deleteEventOccupancy(tx, eventId)
        const updated = await tx.event.updateMany({
          where: { id: eventId, status: 'HOLD' },
          data: { status: 'EXPIRED', expiredAt: now },
        })
        if (updated.count !== 1) throw stateChanged()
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
    )
    return data
  })
}
```

Cambia el import de lock a `import { lockEvent, stateChanged } from '@/modules/events/lock'`. En el caso existente `'dos disparos concurrentes con la misma clave expiran una sola vez (§5.5)'` de `tests/db/expire-hold.test.ts`, actualiza solo el comentario: ahora ambos disparos esperan el candado de la fila; el segundo encuentra el evento `EXPIRED` y devuelve la respuesta guardada del primero. Las aserciones no cambian.

- [ ] **Step 7: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/idempotency-replay.test.ts tests/db/expire-hold.test.ts tests/db/hold-event.test.ts tests/db/hold-lifecycle.test.ts tests/db/cancel-event.test.ts tests/db/reschedule-event.test.ts`
Expected: PASS (incluidos los casos de idempotencia y `IDEMPOTENCY_MISMATCH` que ya existían).

- [ ] **Step 8: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/usecases/hold-event.ts src/usecases/cancel-event.ts src/usecases/reschedule-event.ts src/usecases/expire-hold.ts tests/db/idempotency-replay.test.ts tests/db/expire-hold.test.ts
git commit -m "fix(scheduling): candado antes de la idempotencia y sin no-ops guardados (§5.5)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Cron `maintenance.cleanup` (§8.3)

**Req/CA:** §8.3 `maintenance.cleanup` (cron diario: temporales de render, `IdempotencyRecord` > 30 días, latidos antiguos); I-10 (`IdempotencyRecord`, retención 30 días); §4.4 (actor de sistema con la acción `cleanup`). Hoy la cola no existe. Los temporales de render llegan con V4; aquí solo idempotencia y latidos.

**Files:**
- Create: `src/jobs/handlers/maintenance-cleanup.ts`
- Modify: `src/jobs/queues.ts`, `src/jobs/boss.ts`, `src/jobs/worker.ts`
- Test: `tests/db/maintenance-cleanup.test.ts`, `tests/db/worker-schedules.test.ts`

**Interfaces:**
- Produces: `runMaintenanceCleanup(now?: Date): Promise<{ idempotency: number; heartbeats: number }>`; constante `MAINTENANCE_CLEANUP_ACTOR = 'worker:maintenance.cleanup'`; `QUEUES.maintenanceCleanup = 'maintenance.cleanup'`; cron `'15 9 * * *'` (09:15 UTC, madrugada en México).

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/db/maintenance-cleanup.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { runMaintenanceCleanup } from '@/jobs/handlers/maintenance-cleanup'
import { truncateAll } from '../helpers/db'

const DAY = 86_400_000

describe('maintenance.cleanup (§8.3)', () => {
  beforeEach(truncateAll)

  it('borra claves idempotentes y latidos de más de 30 días; conserva lo reciente', async () => {
    const now = new Date('2030-06-01T12:00:00Z')
    await prisma.idempotencyRecord.createMany({
      data: [
        { scope: 'event.hold', key: 'vieja', requestHash: 'h', createdAt: new Date(now.getTime() - 31 * DAY) },
        { scope: 'event.hold', key: 'reciente', requestHash: 'h', createdAt: new Date(now.getTime() - 29 * DAY) },
      ],
    })
    await prisma.workerHeartbeat.createMany({
      data: [
        { name: 'cola.retirada', lastRunAt: new Date(now.getTime() - 31 * DAY) },
        { name: 'holds.expire', lastRunAt: new Date(now.getTime() - 60_000) },
      ],
    })
    expect(await runMaintenanceCleanup(now)).toEqual({ idempotency: 1, heartbeats: 1 })
    expect((await prisma.idempotencyRecord.findMany()).map((r) => r.key)).toEqual(['reciente'])
    expect((await prisma.workerHeartbeat.findMany({ orderBy: { name: 'asc' } })).map((h) => h.name)).toEqual([
      'holds.expire',
      'maintenance.cleanup',
    ])
  })
})
```

En `tests/db/worker-schedules.test.ts`, cambia el título del `it` a `'programa holds.expire, events.complete y maintenance.cleanup'` y añade después de la aserción de `events.complete`:

```ts
      expect(crons.get('maintenance.cleanup')).toBe('15 9 * * *')
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/maintenance-cleanup.test.ts tests/db/worker-schedules.test.ts`
Expected: FAIL — el módulo `@/jobs/handlers/maintenance-cleanup` no existe; el cron no está programado (`undefined`).

- [ ] **Step 3: Implementar**

Crea `src/jobs/handlers/maintenance-cleanup.ts`:

```ts
import { authorize, systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { recordHeartbeat } from './heartbeat'

export const MAINTENANCE_CLEANUP_ACTOR = 'worker:maintenance.cleanup'
const RETENTION_MS = 30 * 86_400_000

/**
 * §8.3 / I-10: `IdempotencyRecord` se conserva 30 días; los latidos que nadie actualiza en 30 días
 * son de colas retiradas. Los temporales de render se suman en V4.
 */
export async function runMaintenanceCleanup(
  now = new Date(),
): Promise<{ idempotency: number; heartbeats: number }> {
  authorize(systemCtx(MAINTENANCE_CLEANUP_ACTOR), 'system.cleanup')
  const cutoff = new Date(now.getTime() - RETENTION_MS)
  const idempotency = await prisma.idempotencyRecord.deleteMany({
    where: { createdAt: { lt: cutoff } },
  })
  const heartbeats = await prisma.workerHeartbeat.deleteMany({
    where: { lastRunAt: { lt: cutoff } },
  })
  await recordHeartbeat('maintenance.cleanup', true, `${idempotency.count}/${heartbeats.count}`)
  return { idempotency: idempotency.count, heartbeats: heartbeats.count }
}
```

En `src/jobs/queues.ts`, añade `maintenanceCleanup: 'maintenance.cleanup',` dentro de `QUEUES`.

En `src/jobs/boss.ts`, al final de `ensureQueues`, añade:

```ts
  await boss.createQueue(QUEUES.maintenanceCleanup, { retryLimit: 0, expireInSeconds: 600 })
```

En `src/jobs/worker.ts`, importa `import { runMaintenanceCleanup } from './handlers/maintenance-cleanup'` y, después del bloque de `events.complete`, añade:

```ts
  // 09:15 UTC: madrugada en México todo el año.
  await boss.schedule(QUEUES.maintenanceCleanup, '15 9 * * *', {}, { missed: 'once' })
  await boss.work(QUEUES.maintenanceCleanup, async () => {
    await runMaintenanceCleanup()
  })
```

- [ ] **Step 4: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/maintenance-cleanup.test.ts tests/db/worker-schedules.test.ts tests/db/health.test.ts`
Expected: PASS.

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/jobs tests/db/maintenance-cleanup.test.ts tests/db/worker-schedules.test.ts
git commit -m "feat(jobs): cron maintenance.cleanup purga idempotencia y latidos viejos (§8.3)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Quitar una línea la anula, no la borra (I-10)

**Req/CA:** I-10 ("*Históricos, nunca se borran:* `Event`, `EventLine`, …"); I-06; decisión del usuario 2026-10-16 (anular con marca). Hoy `removeEventLine` hace `tx.eventLine.delete`. Es la única migración de este plan.

**Files:**
- Modify: `prisma/schema.prisma` (modelo `EventLine`)
- Create: `prisma/migrations/<timestamp>_event_lines_removed_at/migration.sql` (generada)
- Modify: `src/usecases/quote-event-line.ts`, `src/modules/events/queries.ts`, `src/usecases/cancel-event.ts`
- Test: `tests/db/quote-event-line.test.ts`

**Interfaces:**
- Produces: `EventLine.removedAt: Date | null`, `EventLine.removedById: string | null`. Regla para todo lector presente y futuro (V3 la usa para el contratado): **una línea vigente es `removedAt: null`**. `removeEventLine` firma igual; una línea ya anulada → `NotFoundError('Línea')`.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `tests/db/quote-event-line.test.ts`, añade `import { eventsQueries } from '@/modules/events/queries'` y `import { cancelEvent } from '@/usecases/cancel-event'` y `import { randomUUID } from 'node:crypto'`. Reemplaza el caso `'quitar una línea no revierte QUOTED a DRAFT'` por:

```ts
  it('quitar una línea la anula (I-10) y no revierte QUOTED a DRAFT', async () => {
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
    const line = await prisma.eventLine.findUniqueOrThrow({ where: { id: lineId } })
    expect(line.removedAt).not.toBeNull()
    expect(line.removedById).toBe('s1')
    expect(line.amount).toBe(1_000_000n)
    const updatedEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(updatedEvent.status).toBe('QUOTED')
    await expect(removeEventLine(seller, event.id, lineId)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })

  it('las líneas anuladas no cuentan en el Detalle ni en el tope del cargo por cancelación', async () => {
    const { event, pkg } = await seedDraft()
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    const kept = await quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    const gone = await quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 2 })
    await removeEventLine(owner, event.id, gone.lineId)
    const detail = await eventsQueries.getDetailInScope(owner, event.id)
    expect(detail.lines.map((l) => l.id)).toEqual([kept.lineId])
    // Contratado vigente = 1 000 000; 1 000 001 excede el tope.
    await expect(
      cancelEvent(owner, event.id, {
        idempotencyKey: randomUUID(),
        reason: 'Prueba de tope',
        cancellationCharge: '10000.01',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'cancellationCharge' })
  })
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/quote-event-line.test.ts`
Expected: FAIL — TypeScript/Prisma no conoce `removedAt` (o la fila ya no existe: `findUniqueOrThrow` lanza).

- [ ] **Step 3: Esquema y migración**

En `prisma/schema.prisma`, dentro de `model EventLine`, después de `createdAt`, añade:

```prisma
  removedAt   DateTime?     @map("removed_at")
  removedById String?       @map("removed_by_id")
```

Run: `pnpm prisma migrate dev --name event_lines_removed_at`
Expected: una carpeta nueva `prisma/migrations/<timestamp>_event_lines_removed_at/` cuyo `migration.sql` contiene exactamente:

```sql
-- AlterTable
ALTER TABLE "event_lines" ADD COLUMN     "removed_at" TIMESTAMP(3),
ADD COLUMN     "removed_by_id" TEXT;
```

(espacios aparte). Si genera cualquier otra sentencia, **detente**: hay deriva previa; avisa al coordinador sin editar migraciones viejas.

- [ ] **Step 4: `removeEventLine` anula**

En `src/usecases/quote-event-line.ts`, dentro de `removeEventLine`, reemplaza:

```ts
    const line = await tx.eventLine.findUnique({ where: { id: lineId } })
    if (!line || line.eventId !== eventId) throw new NotFoundError('Línea')
    await tx.eventLine.delete({ where: { id: lineId } })
```

por:

```ts
    const line = await tx.eventLine.findUnique({ where: { id: lineId } })
    if (!line || line.eventId !== eventId || line.removedAt) throw new NotFoundError('Línea')
    // I-10: `EventLine` es histórico; quitar la anula y el contratado solo suma líneas vigentes.
    await tx.eventLine.update({
      where: { id: lineId },
      data: { removedAt: new Date(), removedById: actorId(ctx) },
    })
```

- [ ] **Step 5: Los lectores solo ven líneas vigentes**

1. `src/usecases/quote-event-line.ts`, en `quoteEventLine`: `include: { lines: true }` → `include: { lines: { where: { removedAt: null } } }`.
2. `src/modules/events/queries.ts`, en `getDetailInScope`: `lines: { orderBy: { createdAt: 'asc' } }` → `lines: { where: { removedAt: null }, orderBy: { createdAt: 'asc' } }`.
3. `src/usecases/cancel-event.ts`: `tx.eventLine.aggregate({ where: { eventId }, … })` → `tx.eventLine.aggregate({ where: { eventId, removedAt: null }, … })`.

Run: `grep -rn "eventLine\.\(aggregate\|findMany\|count\)\|lines: {\|lines: true" src`
Expected: cada coincidencia incluye `removedAt: null` (las de `src/modules/prototypes/` no leen la base y no aparecen).

- [ ] **Step 6: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/quote-event-line.test.ts tests/db/cancel-event.test.ts tests/db/events-queries.test.ts tests/db/v1-mutations-lock.test.ts tests/db/customers-events-schema.test.ts`
Expected: PASS.

Run: `pnpm prisma migrate dev --create-only --name drift_check`
Expected: `Already in sync`, sin carpeta nueva.

- [ ] **Step 7: typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`

```bash
git add prisma/schema.prisma prisma/migrations src/usecases/quote-event-line.ts src/modules/events/queries.ts src/usecases/cancel-event.ts tests/db/quote-event-line.test.ts
git commit -m "fix(events): quitar una línea la anula en lugar de borrarla (I-10)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Reglas de precio también al quitar líneas (§5.6, D-20)

**Req/CA:** §5.6 "Total contratado ≥ 0"; §4.3 "Evento: líneas con importe libre, cambiar unitarios — V: —" y "descuento ≤ `sellerMaxDiscountPct`"; D-20. Hoy un descuento de P/A puede dejar el contratado negativo (lo usaría V3 como exigible y base comisionable), un descuento solo en un borrador se acepta con total negativo, V puede quitar una línea de importe libre puesta por P/A, y V puede esquivar su tope agregando un descuento y quitando después la línea positiva.

**Files:**
- Modify: `src/usecases/quote-event-line.ts`
- Test: `tests/db/quote-event-line.test.ts`

**Interfaces:**
- Produces: `quoteEventLine` rechaza con `ValidationError('El total contratado no puede quedar negativo', 'amount')`. `removeEventLine` rechaza con `ValidationError('Quitar esta línea dejaría el total contratado en negativo; quita antes el descuento', 'lineId')`, con `ForbiddenError('Solo un administrador puede quitar una línea de importe libre')` si un actor sin `event.price.free` quita una línea `BASE`, y con `ValidationError('Quitar esta línea dejaría un descuento mayor al que tu rol permite; pide ayuda a un administrador', 'lineId')` si ese actor dejaría los descuentos vigentes por encima de `applyBps(Σ positivas vigentes, sellerMaxDiscountBps)`.

- [ ] **Step 1: Ajustar las pruebas viejas que contradicen §5.6 y escribir las nuevas**

En `tests/db/quote-event-line.test.ts`:

1. En el caso del tope de descuento del vendedor (el que termina con `expect(await prisma.eventLine.count()).toBe(3)`), cambia el descuento del propietario `amount: '-50000.00'` por `amount: '-5000.00'` (con `-50000.00` el contratado quedaba en −4 100 000 centavos).
2. Reemplaza el caso `'una línea de descuento sola no cotiza ni sugiere COTIZADO'` por:

```ts
  it('una línea de descuento sola se rechaza: el contratado no puede ser negativo (§5.6)', async () => {
    const { event, customer } = await seedDraft()
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    await expect(
      quoteEventLine(owner, event.id, { kind: 'DISCOUNT', description: 'Promo', amount: '-100.00' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'amount' })
    expect(await prisma.eventLine.count()).toBe(0)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('DRAFT')
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } })).pipelineStage).toBe(
      'CONTACTADO',
    )
  })
```

3. Añade al final del `describe`:

```ts
  it('P/A tampoco pueden dejar el contratado negativo con un descuento (§5.6)', async () => {
    const { event, pkg } = await seedDraft()
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    await quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    await expect(
      quoteEventLine(owner, event.id, { kind: 'DISCOUNT', description: 'Exceso', amount: '-10000.01' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'amount' })
    await quoteEventLine(owner, event.id, { kind: 'DISCOUNT', description: 'Todo', amount: '-10000.00' })
  })

  it('quitar la línea positiva que sostiene un descuento se rechaza (§5.6)', async () => {
    const { event, pkg } = await seedDraft()
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    const positive = await quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    await quoteEventLine(owner, event.id, { kind: 'DISCOUNT', description: 'Promo', amount: '-500.00' })
    await expect(removeEventLine(owner, event.id, positive.lineId)).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'lineId',
    })
    expect((await prisma.eventLine.findUniqueOrThrow({ where: { id: positive.lineId } })).removedAt).toBeNull()
  })

  it('V no quita una línea de importe libre (D-20)', async () => {
    const { venue, event } = await seedDraft()
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const free = await quoteEventLine(owner, event.id, {
      kind: 'BASE',
      description: 'Renta especial',
      unitAmount: '8000.00',
      quantity: 1,
    })
    await expect(removeEventLine(seller, event.id, free.lineId)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await removeEventLine(owner, event.id, free.lineId)
  })

  it('V no esquiva su tope quitando la línea positiva después del descuento (D-20)', async () => {
    const { venue, event, pkg } = await seedDraft(1000) // 10 %
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const big = await quoteEventLine(seller, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 2 })
    await quoteEventLine(seller, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    // Positivas = 3 000 000 → tope 300 000; usa 250 000.
    await quoteEventLine(seller, event.id, { kind: 'DISCOUNT', description: 'Promo', amount: '-2500.00' })
    // Sin la línea de 2 000 000, el tope sería 100 000 < 250 000.
    await expect(removeEventLine(seller, event.id, big.lineId)).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'lineId',
    })
  })
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/quote-event-line.test.ts`
Expected: FAIL en los cinco casos nuevos o reemplazados (las operaciones se aceptan).

- [ ] **Step 3: Implementar en `quoteEventLine`**

En `src/usecases/quote-event-line.ts`, añade `can` al import de `@/lib/authz`. En `quoteEventLine`, justo después del bloque del tope de descuento del vendedor (antes de `tx.eventLine.create`), añade:

```ts
    // §5.6: el total contratado nunca queda negativo, sea quien sea el actor.
    const activeTotal = event.lines.reduce((sum, l) => sum + l.amount, 0n)
    if (activeTotal + resolved.amount < 0n) {
      throw new ValidationError('El total contratado no puede quedar negativo', 'amount')
    }
```

- [ ] **Step 4: Implementar en `removeEventLine`**

En `removeEventLine`, después de la comprobación `if (!line || line.eventId !== eventId || line.removedAt) throw new NotFoundError('Línea')` y antes del `update` que la anula, añade:

```ts
    const rest = await tx.eventLine.findMany({
      where: { eventId, removedAt: null, id: { not: lineId } },
    })
    const restTotal = rest.reduce((sum, l) => sum + l.amount, 0n)
    if (restTotal < 0n) {
      throw new ValidationError(
        'Quitar esta línea dejaría el total contratado en negativo; quita antes el descuento',
        'lineId',
      )
    }
    // D-20: quien no fija importes libres no los quita, ni deja los descuentos sobre su tope.
    if (!can(ctx, 'event.price.free')) {
      if (line.kind === 'BASE') {
        throw new ForbiddenError('Solo un administrador puede quitar una línea de importe libre')
      }
      const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
      const positive = rest.filter((l) => l.amount > 0n).reduce((sum, l) => sum + l.amount, 0n)
      const discounts = rest
        .filter((l) => l.kind === 'DISCOUNT')
        .reduce((sum, l) => sum + -l.amount, 0n)
      if (discounts > applyBps(positive, settings.sellerMaxDiscountBps)) {
        throw new ValidationError(
          'Quitar esta línea dejaría un descuento mayor al que tu rol permite; pide ayuda a un administrador',
          'lineId',
        )
      }
    }
```

Asegura que `ForbiddenError` está en el import de `@/lib/errors` (el primer plan de correcciones pudo quitarlo).

- [ ] **Step 5: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/quote-event-line.test.ts tests/db/v1-mutations-lock.test.ts tests/db/ca1-isolation.test.ts`
Expected: PASS.

- [ ] **Step 6: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/usecases/quote-event-line.ts tests/db/quote-event-line.test.ts
git commit -m "fix(events): contratado nunca negativo y reglas de V al quitar líneas (§5.6, D-20)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: El nuevo vendedor debe tener el salón del evento (D-05)

**Req/CA:** D-05 (la asignación usuario↔salón define el alcance); §4.3 "Comisiones: ver propias"; D-20 "fuera de alcance no se revela nada". Hoy `changeSeller` acepta cualquier usuario activo: un vendedor sin asignación a ese salón queda como responsable de un evento que no puede abrir (y en V3 acumulará comisión sobre él). `listSellerCandidates` devuelve a todos los usuarios, también los de otros salones.

**Files:**
- Modify: `src/modules/events/service.ts` (`changeSeller`)
- Modify: `src/modules/events/queries.ts` (`listSellerCandidates`)
- Modify: `src/app/(app)/eventos/[id]/page.tsx`
- Test: `tests/db/events-service.test.ts`, `tests/db/events-queries.test.ts`

**Interfaces:**
- Produces: `eventsQueries.listSellerCandidates(ctx: Ctx, venueId: string)` — antes `(ctx)`. Exige `event.manage` y alcance sobre `venueId`; devuelve usuarios activos que son `OWNER` o tienen asignación a ese salón. `changeSeller` lanza `ValidationError('Ese vendedor no tiene asignado el salón del evento', 'sellerId')`.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `tests/db/events-service.test.ts`, dentro del `describe`, añade:

```ts
  it('el nuevo vendedor debe tener asignado el salón del evento (D-05)', async () => {
    const { venue, other, event } = await seedEvent()
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    await expect(
      eventsService.changeSeller(admin, event.id, { sellerId: other.id, reason: 'Reparto' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'sellerId' })
    await prisma.userVenueAssignment.create({ data: { userId: other.id, venueId: venue.id } })
    await eventsService.changeSeller(admin, event.id, { sellerId: other.id, reason: 'Reparto' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).sellerId).toBe(other.id)
  })

  it('un propietario puede quedar como vendedor sin asignación (alcance implícito)', async () => {
    const { venue, event } = await seedEvent()
    await prisma.user.create({ data: { id: 'p2', name: 'Dueño', email: 'p2@x.test', role: 'OWNER' } })
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    await eventsService.changeSeller(admin, event.id, { sellerId: 'p2', reason: 'Lo atiende el dueño' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).sellerId).toBe('p2')
  })
```

Revisa los casos existentes de este archivo que cambian a `other` (p. ej. el de `HOLD`/`CONFIRMED` de V2 y el de C-5): si cambian a `other` y esperan éxito, añade antes `await prisma.userVenueAssignment.create({ data: { userId: other.id, venueId: venue.id } })`; sin eso pasarían a fallar por la regla nueva, que es lo correcto.

En `tests/db/events-queries.test.ts`, reemplaza el caso `'listSellerCandidates exige event.manage (P/A), no user.manage'` por:

```ts
  it('listSellerCandidates: P/A del salón; solo propietarios y asignados a ese salón (D-05, D-20)', async () => {
    const { venueA, venueB } = await seed()
    await prisma.user.create({ data: { id: 'o', name: 'Dueña', email: 'o@x.test', role: 'OWNER' } })
    await prisma.user.create({ data: { id: 'vb', name: 'Solo B', email: 'vb@x.test', role: 'SELLER' } })
    await prisma.userVenueAssignment.createMany({
      data: [
        { userId: 'u1', venueId: venueA.id },
        { userId: 'vb', venueId: venueB.id },
      ],
    })
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    const adminA: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: [venueA.id] }
    const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: [venueA.id] }
    expect((await eventsQueries.listSellerCandidates(owner, venueA.id)).map((u) => u.id).sort()).toEqual(['o', 'u1'])
    expect((await eventsQueries.listSellerCandidates(adminA, venueA.id)).map((u) => u.id).sort()).toEqual(['o', 'u1'])
    await expect(eventsQueries.listSellerCandidates(adminA, venueB.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(eventsQueries.listSellerCandidates(seller, venueA.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
```

(Si `seed()` de ese archivo no devuelve `venueB`, añádelo a su `return`.)

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/events-service.test.ts tests/db/events-queries.test.ts`
Expected: FAIL — el cambio a `other` sin asignación se acepta; `listSellerCandidates` no acepta `venueId` y devuelve a `vb`.

- [ ] **Step 3: Implementar `changeSeller`**

En `src/modules/events/service.ts`, dentro de `changeSeller`, reemplaza:

```ts
      const seller = await tx.user.findUnique({ where: { id: input.sellerId } })
      if (!seller || seller.archivedAt) throw new NotFoundError('Vendedor')
```

por:

```ts
      const seller = await tx.user.findUnique({
        where: { id: input.sellerId },
        include: { venueAssignments: { where: { venueId: locked.venueId }, select: { venueId: true } } },
      })
      if (!seller || seller.archivedAt) throw new NotFoundError('Vendedor')
      // D-05: el responsable tiene que poder abrir el evento (y ver sus comisiones en V3).
      if (seller.role !== 'OWNER' && seller.venueAssignments.length === 0) {
        throw new ValidationError('Ese vendedor no tiene asignado el salón del evento', 'sellerId')
      }
```

- [ ] **Step 4: Implementar `listSellerCandidates` y la página**

En `src/modules/events/queries.ts`, reemplaza `listSellerCandidates` completo por:

```ts
  /** Candidatos para "cambiar vendedor": P/A con alcance sobre el salón; solo quien puede abrir
   * ese evento (propietarios y asignados), sin revelar usuarios de otros salones (D-05, D-20). */
  async listSellerCandidates(ctx: Ctx, venueId: string) {
    authorize(ctx, 'event.manage', venueId)
    return prisma.user.findMany({
      where: {
        archivedAt: null,
        OR: [{ role: 'OWNER' }, { venueAssignments: { some: { venueId } } }],
      },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    })
  },
```

En `src/app/(app)/eventos/[id]/page.tsx`: quita `sellers` del arreglo destructurado del primer `Promise.all` y su elemento `canManage ? eventsQueries.listSellerCandidates(ctx) : Promise.resolve([]),`. Después de `if (!event) notFound()`, cambia el segundo `Promise.all` a:

```ts
  const [history, occupancy, sellers] = await Promise.all([
    eventsQueries.listHistory(ctx, event.id),
    schedulingQueries.getEventOccupancy(ctx, event.id),
    canManage ? eventsQueries.listSellerCandidates(ctx, event.venueId) : Promise.resolve([]),
  ])
```

- [ ] **Step 5: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/events-service.test.ts tests/db/events-queries.test.ts tests/db/ca1-isolation.test.ts`
Expected: PASS.

- [ ] **Step 6: typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`

```bash
git add src/modules/events/service.ts src/modules/events/queries.ts "src/app/(app)/eventos/[id]/page.tsx" tests/db/events-service.test.ts tests/db/events-queries.test.ts
git commit -m "fix(events): el vendedor asignado debe tener el salón del evento (D-05)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Salones con reservas vivas y salones archivados

**Req/CA:** decisión del usuario 2026-10-16 (rechazar archivar o cambiar modo con reservas vivas); I-02 (un `HOLD`/`CONFIRMED` ocupa su salón); §5.3 ("cambios de buffers o turnos del salón afectan solo ocupaciones nuevas" — el modo no se cambia debajo de reservas). Hoy `venuesService.archive` y `update` no miran eventos, y `holdEvent`/`rescheduleEvent` leen el salón sin candado (un archivado concurrente no se ve). `quickCapture` acepta un `venueId` archivado o inexistente (este último termina en "Ocurrió un error inesperado" por la FK).

**Files:**
- Create: `src/modules/venues/lock.ts`
- Modify: `src/modules/venues/service.ts` (`archive`, `update`)
- Modify: `src/usecases/hold-event.ts`, `src/usecases/reschedule-event.ts`, `src/usecases/quick-capture.ts`
- Test: `tests/db/venue-reservations.test.ts` (nueva), `tests/db/quick-capture.test.ts`

**Interfaces:**
- Produces: `lockVenue(tx: Tx, venueId: string, mode: 'share' | 'update'): Promise<void>` en `src/modules/venues/lock.ts`. `venuesService.archive` y `venuesService.update` (si cambia `occupancyMode`) lanzan `ConflictError('VENUE_HAS_RESERVATIONS', …)` con el número de reservas. Orden de candados: `events` → `venues`; archivar solo toma `venues`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/db/venue-reservations.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { venuesService } from '@/modules/venues/service'
import { holdEvent } from '@/usecases/hold-event'
import { testDatabaseUrl } from '../helpers/db'
import {
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const base = {
  name: 'Salón Jardín',
  capacity: 150,
  occupancyMode: 'FULL_DAY' as const,
  shifts: [],
  bufferBeforeMin: 0,
  bufferAfterMin: 0,
}

describe('salones con reservas vivas', () => {
  beforeEach(resetScheduling)

  it('no se archiva con un apartado; sí cuando solo quedan borradores', async () => {
    const venue = await seedVenue()
    await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await seedEvent(venue.id, { eventDate: '2030-04-01' })
    const error = await venuesService.archive(owner, venue.id).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'VENUE_HAS_RESERVATIONS' })
    expect((error as Error).message).toContain('1 reserva apartada o confirmada')
    expect((await prisma.venue.findUniqueOrThrow({ where: { id: venue.id } })).archivedAt).toBeNull()
    await prisma.event.updateMany({ where: { venueId: venue.id, status: 'HOLD' }, data: { status: 'CANCELLED' } })
    await prisma.occupancy.deleteMany({ where: { venueId: venue.id } })
    await venuesService.archive(owner, venue.id)
  })

  it('no cambia de modo con un apartado; los buffers sí se pueden cambiar', async () => {
    const venue = await seedVenue()
    await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await expect(
      venuesService.update(owner, venue.id, { ...base, occupancyMode: 'TIME_RANGE' }),
    ).rejects.toMatchObject({ code: 'VENUE_HAS_RESERVATIONS' })
    await venuesService.update(owner, venue.id, { ...base, bufferAfterMin: 60 })
    expect((await prisma.venue.findUniqueOrThrow({ where: { id: venue.id } })).bufferAfterMin).toBe(60)
  })

  it('archivar espera a un apartado en curso y lo ve (candado del salón)', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM venues WHERE id = $1 FOR SHARE', [venue.id])
      await holder.query(`UPDATE events SET status = 'HOLD' WHERE id = $1`, [event.id])
      const pending = venuesService.archive(owner, venue.id).then(
        () => 'ok' as const,
        (e: unknown) => e,
      )
      await waitForLockWait(observer, 1)
      await holder.query('COMMIT')
      expect(await pending).toMatchObject({ code: 'VENUE_HAS_RESERVATIONS' })
    } finally {
      await holder.end()
      await observer.end()
    }
  })

  it('apartar espera a un archivado en curso y lo ve', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM venues WHERE id = $1 FOR UPDATE', [venue.id])
      await holder.query('UPDATE venues SET archived_at = now() WHERE id = $1', [venue.id])
      const pending = holdEvent(owner, event.id, { idempotencyKey: randomUUID() }).then(
        () => 'ok' as const,
        (e: unknown) => e,
      )
      await waitForLockWait(observer, 1)
      await holder.query('COMMIT')
      expect(await pending).toMatchObject({ code: 'VALIDATION', field: 'venueId' })
    } finally {
      await holder.end()
      await observer.end()
    }
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('DRAFT')
  })
})
```

En `tests/db/quick-capture.test.ts`, dentro del `describe`, añade:

```ts
  it('un salón archivado o inexistente no recibe borradores', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Viejo', archivedAt: new Date() } })
    await prisma.venue.create({ data: { name: 'Activo' } })
    await prisma.user.create({ data: { id: 'o', name: 'Dueña', email: 'o@x.test', role: 'OWNER' } })
    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'Dueña' }, venueIds: 'ALL' }
    const input = { newCustomer: { name: 'Ana Ruiz', phone: '6649998877' }, interestDate: '2030-05-10' }
    await expect(quickCapture(owner, { ...input, venueId: venue.id })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
    await expect(quickCapture(owner, { ...input, venueId: 'no-existe' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
    expect(await prisma.event.count()).toBe(0)
  })
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project db tests/db/venue-reservations.test.ts tests/db/quick-capture.test.ts`
Expected: FAIL — archivar y cambiar modo se aceptan; las dos carreras no esperan (`timeout esperando 1 transacción(es) bloqueada(s)`) o terminan en `'ok'`; `quickCapture` crea el borrador en el salón archivado y devuelve `INTERNAL` con el inexistente.

- [ ] **Step 3: Candado de salón**

Crea `src/modules/venues/lock.ts`:

```ts
import type { Tx } from '@/lib/db'

/**
 * Orden global de candados: `events` → `venues`. Apartar y reprogramar toman el salón `share`
 * (muchos a la vez); archivar o cambiar de modo lo toman `update` y así ven todo apartado ya
 * commiteado y bloquean los nuevos hasta terminar.
 */
export async function lockVenue(tx: Tx, venueId: string, mode: 'share' | 'update'): Promise<void> {
  if (mode === 'share') {
    await tx.$queryRaw`SELECT id FROM venues WHERE id = ${venueId} FOR SHARE`
  } else {
    await tx.$queryRaw`SELECT id FROM venues WHERE id = ${venueId} FOR UPDATE`
  }
}
```

- [ ] **Step 4: `venuesService` rechaza con reservas vivas**

En `src/modules/venues/service.ts`:

1. Imports: `import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors'`, `import type { Tx } from '@/lib/db'` y `import { lockVenue } from './lock'`.
2. Antes de `export const venuesService`, añade:

```ts
/** I-02: un HOLD/CONFIRMED ocupa este salón. Se cuenta con el salón ya bloqueado. */
async function assertNoLiveReservations(tx: Tx, venueId: string, action: string): Promise<void> {
  await lockVenue(tx, venueId, 'update')
  const live = await tx.event.count({
    where: { venueId, status: { in: ['HOLD', 'CONFIRMED'] } },
  })
  if (live > 0) {
    throw new ConflictError(
      'VENUE_HAS_RESERVATIONS',
      `No puedes ${action} este salón: tiene ${live} ${
        live === 1 ? 'reserva apartada o confirmada' : 'reservas apartadas o confirmadas'
      }. Reprográmalas a otro salón o cancélalas primero.`,
    )
  }
}
```

3. En `archive`, después de `if (!v) throw new NotFoundError('Salón')`, añade `await assertNoLiveReservations(tx, id, 'archivar')`.
4. En `update`, después de `if (!before || before.archivedAt) throw new NotFoundError('Salón')`, añade:

```ts
      if (input.occupancyMode !== before.occupancyMode) {
        await assertNoLiveReservations(tx, id, 'cambiar el modo de ocupación de')
      }
```

(Este módulo lee `events` solo para contar; no escribe tablas ajenas.)

- [ ] **Step 5: Apartar y reprogramar toman el salón `share`**

En `src/usecases/hold-event.ts`, importa `import { lockVenue } from '@/modules/venues/lock'` y, dentro de `run`, justo después de `assertStatus(locked, HOLDABLE)` y antes de leer `event` con `include: { venue: true }`, añade:

```ts
          // Un archivado concurrente no debe colarse entre leer el salón y ocuparlo.
          await lockVenue(tx, locked.venueId, 'share')
```

En `src/usecases/reschedule-event.ts`, importa lo mismo y, dentro de `run`, justo antes de `const venue = await tx.venue.findUnique({ where: { id: input.venueId } })`, añade:

```ts
            await lockVenue(tx, input.venueId, 'share')
```

- [ ] **Step 6: `quickCapture` valida el salón**

En `src/usecases/quick-capture.ts`, reemplaza:

```ts
  } else if (!inScope(ctx, venueId)) {
    throw new ForbiddenError('Este salón está fuera de tu alcance')
  }
```

por:

```ts
  } else {
    // NotFound si no existe o está archivado; Forbidden fuera de alcance.
    await venuesQueries.getInScope(ctx, venueId)
  }
```

y quita `inScope` del import de `@/lib/authz` si queda sin usos (`ForbiddenError` sigue en uso por el actor de sistema).

- [ ] **Step 7: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/venue-reservations.test.ts tests/db/quick-capture.test.ts tests/db/venues.test.ts tests/db/hold-event.test.ts tests/db/reschedule-event.test.ts tests/db/hold-lifecycle.test.ts`
Expected: PASS.

- [ ] **Step 8: typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`

```bash
git add src/modules/venues src/usecases/hold-event.ts src/usecases/reschedule-event.ts src/usecases/quick-capture.ts tests/db/venue-reservations.test.ts tests/db/quick-capture.test.ts
git commit -m "fix(venues): no archivar ni cambiar de modo con reservas vivas; candado del salón

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Puerta del cierre 2 y revisión renderizada de V2 con los tres roles (CA-25)

**Req/CA:** AGENTS.md "Comandos de verificación" e "Inicio y cierre de cada tarea"; CA-25 / D-25 ("una pantalla de negocio no se declara verificada sin revisión renderizada en móvil y escritorio: carga, error, vacío, contenido extenso"). Ni V2 ni el primer cierre registraron revisión renderizada; V1 nunca se recorrió como vendedor. El ejecutor **no** edita `docs/status.md`: entrega la salida y la lista al coordinador.

**Files:**
- Ninguno nuevo. Solo se corrigen fallos que aparezcan, en el archivo de la tarea que corresponda (con su propio commit `fix(…)`).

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

Expected: todo en verde. `pnpm test:db` incluye `tx-retry`, `idempotency-replay`, `maintenance-cleanup`, `venue-reservations`, `expire-hold`, `quote-event-line`, `events-service`, `events-queries`, `quick-capture`, `worker-schedules`.

- [ ] **Step 2: Comprobaciones de alcance**

Run: `ls prisma/migrations`
Expected: exactamente una carpeta nueva respecto al inicio del plan (`<timestamp>_event_lines_removed_at`).

Run: `pnpm prisma migrate dev --create-only --name drift_check`
Expected: `Already in sync`, sin carpeta nueva.

Run: `grep -rn "eventLine.delete\|tx.eventLine.delete" src`
Expected: sin coincidencias.

Run: `grep -rn -i "turno" "src/app/(app)/calendario" "src/app/(app)/eventos" "src/app/(app)/clientes" src/modules/scheduling`
Expected: sin coincidencias.

- [ ] **Step 3: Worker real (humo)**

Run: `pnpm worker` en una terminal; espera ~70 s; detén con Ctrl+C.
Expected: log `worker iniciado` sin errores. Con `pnpm dev` corriendo, `curl -s localhost:3000/api/health` muestra `holdsExpireAgeSec` numérico.

- [ ] **Step 4: Revisión renderizada (CA-25) con los tres roles**

Con `pnpm dev`, crea con `pnpm cli create-owner` (o el propietario existente) un administrador y un vendedor desde Configuración → Equipo, asignados al salón A; un segundo salón B sin ellos; datos: un evento por estado (interés, apartado, confirmado, realizado en fecha pasada, vencido, cancelado con cargo) en A y uno apartado en B. Recorre en **390×844** y **≥ 1280** y anota para cada fila: carga, error, vacío y contenido extenso (nombre de cliente largo, muchas líneas, muchos eventos en un día).

| Rol | Pantalla | Qué comprobar |
|---|---|---|
| Vendedor | `/calendario` mes y agenda | Solo eventos de A; sin "Bloquear esta fecha"; hoja de día con bloqueo sin "Quitar bloqueo" |
| Vendedor | `/eventos/<id>` de A | Apartar en `DRAFT`/`QUOTED`/`EXPIRED`; sin Confirmar/Extender/Reprogramar/Cancelar/Cambiar vendedor/Marcar realizado; Precio: sin "Importe libre"; "Quitar" en una línea de importe libre muestra "Solo un administrador…"; descuento sobre el tope rechazado con mensaje |
| Vendedor | `/eventos/<id>` de B (URL directa) | 404, sin datos del evento |
| Vendedor | `/clientes`, `/clientes/<id>` | Pestaña Eventos solo con A; "Nueva reserva" solo con salón A |
| Administrador | `/eventos/<id>` en cada estado | Botones de §4.3; "Cambiar vendedor" lista solo propietarios y asignados a A; cancelar con cargo mayor al contratado muestra el error y conserva lo escrito |
| Administrador | `/calendario?dia=<fecha>&bloqueo=1` | Bloquear y quitar con confirmación (primer cierre, C-12) |
| Propietario | `/configuracion/salones` | Archivar A muestra "No puedes archivar este salón: tiene N reservas…"; archivar un salón sin reservas funciona |
| Propietario | `/eventos/<id>` en `QUOTED` | Quitar una línea: desaparece del Precio, el contratado baja y el Historial muestra "Línea quitada" |

- [ ] **Step 5: Informe al coordinador**

Devuelve (sin editar `docs/status.md`): `git log --oneline <base>..HEAD`, salida resumida de los Steps 1–3, la tabla del Step 4 llena (rol × pantalla × tamaño × carga/error/vacío/extenso, con capturas si hubo fallos) y estas notas para que el coordinador las lleve al spec o al alcance de V3:

1. **Desviación aceptada de §3.3:** la etapa pasa sola de Contactado a Cotizado al cotizar (decisión del usuario 2026-10-16: dejarla y documentarla).
2. **Quitar todas las líneas positivas deja el evento `QUOTED`** (decisión de V1 con prueba); con §5.6 ahora el contratado queda ≥ 0.
3. **Precondiciones de V3 que este plan no cubrió:** saldo en `domain/balance.ts` (la cabecera del Detalle calcula en el cliente y muestra "Cobrado $0.00" fijo); abono con importe 0; anticipo vigente (regla del salón vs Settings, `FIXED` mayor que el contratado, contratado 0); cobro del cargo de un evento cancelado; criterio único de D-14 (`Payment POSTED` vs `cobrado > 0`); en `expireHoldIfDue` la comprobación de pagos también debe salir sin registro idempotente.
4. **Pendientes sin entrega:** proteger al último propietario en `setRole`/`archiveUser` cuando exista su pantalla; `crypto.randomUUID` falla fuera de HTTPS/localhost (pruebas por IP local).
