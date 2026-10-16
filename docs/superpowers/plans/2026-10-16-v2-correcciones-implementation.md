# V2 Correcciones tras la revisión — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cerrar los defectos de V2 que encontró la revisión del 2026-10-15 (C-1, C-2, C-3, C-5, C-6, C-7, C-8, C-9, C-10, C-12 y D-A) sin funcionalidad nueva ni migración nueva.

**Architecture:** Cada corrección vive donde ya está la regla: candado en las mutaciones de V1 (`quote-event-line.ts`, `events/service.ts`) con el `lockEventInScope` de V2; validación de horario y de fecha civil en `src/lib/time.ts` (una sola fuente, que también usa `localDateSchema`); los días ocupados del calendario salen de `occupancies.period` con una consulta nueva de `scheduling` y una función pura que combina eventos, ocupaciones y bloqueos; los formularios de V2 dejan de usar `<form action>` para no perder lo capturado ni la clave idempotente.

**Tech Stack:** El mismo de V2 (Next.js 16.4, React 19, Prisma 7.10.0, PostgreSQL 16, Zod 4, Vitest, Playwright). Sin paquetes nuevos.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (§3.2, §5.2 I-02/I-02b, §5.4, §5.5, D-19, D-25). **Alcance aprobado:** `docs/superpowers/plans/2026-10-16-v2-correcciones-scope.md` (clasificación del usuario del 2026-10-16; D-A = rechazar; C-3, C-10 y C-12 entran). Plan de V2 ya ejecutado: `docs/superpowers/plans/2026-10-15-v2-ocupacion-apartados-implementation.md`.

## Global Constraints

- Lo que el alcance dejó fuera **no se toca**: D-B (bloqueo no expira en línea), D-D (líneas en `HOLD`/`CONFIRMED`), D-C (aviso al vendedor, etapa Ganado), C-4 (carrera de zona horaria), C-11 (latido de `events.complete`).
- Patrón de mutación: `parse(Zod) → requireCtx() → usecase(ctx, input)` → `Result`; la Server Action no autoriza por su cuenta.
- Candado §5.4: `lockEventInScope(tx, ctx, eventId)` de `src/modules/events/lock.ts` antes de leer estado o hijos; cambios de estado con `updateMany({ where: { id, status } })` + `count === 1`, si no `stateChanged()`.
- Tiempo solo en `src/lib/time.ts`; prohibido `new Date(y, m, d)` (se usa `Date.UTC`, como ya hace ese archivo).
- **Sin migración nueva.** No tocar `prisma/migrations/*`.
- UI: español, tokens semánticos (sin hex), `min-h-11`, etiquetas además de color, nunca éxito antes de la respuesta del servidor. Ningún texto nuevo dice "turno".
- Concurrencia en pruebas: dos conexiones PostgreSQL reales con `waitForLockWait` (`tests/helpers/sync.ts`); nada de `setTimeout` como sincronización.
- Cierre de cada tarea: prueba del riesgo en verde + `pnpm typecheck` + `pnpm lint`; `pnpm build` en tareas de UI. Antes de cualquier comando: `export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"` y `pnpm db:up` si Postgres no corre.
- No correr `pnpm test:db` y `pnpm test:e2e` a la vez: comparten `TEST_DATABASE_URL`.
- Commits por tarea, `feat|fix|test|chore|docs(scope): …`, terminando con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. El ejecutor **no** edita `AGENTS.md`, `docs/status.md`, `docs/decisions.md`, `docs/agent/*` ni el plan maestro; no toca `../crmsalones` ni `../villanovenasur`.

---

## File Structure

| Ruta | Cambio |
|---|---|
| `eslint.config.mjs` | Ignora `.worktrees/**` (C-10) |
| `src/lib/time.ts` | `isValidLocalDate`; `parseDate` rechaza fechas inexistentes; `computePeriod` valida el horario antes de los buffers (C-2, C-3) |
| `src/modules/events/schemas.ts` | `localDateSchema` usa `isValidLocalDate` (C-3) |
| `src/app/(app)/calendario/page.tsx` | `?dia=` inválido no rompe la página (C-3); días ocupados por `period` (C-6); resumen para confirmar quitar bloqueo (C-12) |
| `src/usecases/quote-event-line.ts` | `quoteEventLine` y `removeEventLine` con candado (C-1) |
| `src/modules/events/service.ts` | `updateNonMonetary` con candado (C-1); `changeSeller` rechaza el mismo vendedor (C-5) |
| `src/usecases/reschedule-event.ts` | Rechaza `HOLD` vencido con `HOLD_EXPIRED` (D-A) |
| `src/modules/scheduling/queries.ts` | `listEventOccupancies` (C-6) |
| `src/modules/scheduling/calendar-days.ts` | `buildDayMarks`, función pura (C-6) |
| `src/app/(app)/calendario/quick-capture-sheet.tsx` | Aviso del servidor solo para el teléfono con que se guardó (C-7) |
| `src/app/(app)/submit-without-reset.ts` | Envío de `useActionState` sin reinicio del formulario (C-9) |
| `src/app/(app)/eventos/[id]/scheduling-actions.tsx` | `useSubmit` con `try/finally`, clave conservada y sin reinicio en error (C-8, C-9) |
| `src/app/(app)/calendario/admin-block-sheet.tsx`, `src/app/(app)/clientes/[id]/new-reservation-form.tsx` | Usan `submitWithoutReset` (C-9) |
| `src/app/(app)/calendario/remove-block-button.tsx` | Confirmación con resumen (C-12) |
| `tests/unit/{time,date-schemas,calendar-days}.test.ts` | Piezas puras |
| `tests/db/{v1-mutations-lock,events-service,reschedule-event,scheduling}.test.ts` | Integración |
| `tests/e2e/helpers.ts`, `tests/e2e/v2-correcciones.spec.ts`, `tests/e2e/quick-capture.spec.ts` | Recorridos en pantalla |

---

### Task 1: `pnpm lint` no analiza los worktrees (C-10)

**Req/CA:** AGENTS.md "Terminado de una tarea de código = prueba del riesgo presente y verde + `typecheck` + `lint` + `build`". Alcance C-10.

**Files:**
- Modify: `eslint.config.mjs:9-15`

- [ ] **Step 1: Reproducir el fallo**

Run: `ls .worktrees && pnpm lint; echo "exit=$?"`
Expected: existe `.worktrees/v2-ocupacion-apartados` y `exit=1`, con errores solo en rutas `.worktrees/…/.next/…`. Si `.worktrees/` no existe, crea uno temporal para reproducir: `git worktree add .worktrees/lint-probe HEAD && mkdir -p .worktrees/lint-probe/.next && printf 'module = 1\n' > .worktrees/lint-probe/.next/x.js` (y bórralo en el Step 4).

- [ ] **Step 2: Ignorar `.worktrees/`**

En `eslint.config.mjs`, dentro de `globalIgnores([...])`, añade después de `'next-env.d.ts',`:

```js
    // Worktrees de git dentro del repo (gitignored): cada uno tiene su propio .next y node_modules.
    '.worktrees/**',
```

- [ ] **Step 3: Verificar**

Run: `pnpm lint; echo "exit=$?"`
Expected: `exit=0` (puede quedar el aviso previo de `prettier.config.mjs`).

- [ ] **Step 4: Commit**

Si creaste `lint-probe`, quítalo: `git worktree remove --force .worktrees/lint-probe`.

```bash
git add eslint.config.mjs
git commit -m "chore(lint): ignorar .worktrees en eslint

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: El horario se valida antes de sumar buffers (C-2)

**Req/CA:** I-01b (duración mínima 15 min validada en servicio), alcance C-2: con buffers 60/60, 18:00–17:00 sin "cruza medianoche" hoy se acepta y se guarda como ocupación real.

**Files:**
- Modify: `src/lib/time.ts` (`computePeriod`, rama `TIME_RANGE`)
- Test: `tests/unit/time.test.ts`

**Interfaces:**
- Produces: `computePeriod` lanza `ValidationError('El fin debe ser posterior al inicio (mínimo 15 min)', 'endLocal')` si el horario **sin buffers** dura menos de 15 min o es negativo. La validación de 7 días sigue después de los buffers.

- [ ] **Step 1: Escribir la prueba que falla**

En `tests/unit/time.test.ts`, dentro de `describe('computePeriod', …)`, añade después del caso `'rechaza fin ≤ inicio sin endsNextDay y duración > 7 días'`:

```ts
  it('valida el horario antes de sumar buffers: invertido o corto falla aunque los buffers lo alarguen', () => {
    expect(() =>
      computePeriod({
        ...base,
        bufferBeforeMin: 60,
        bufferAfterMin: 60,
        mode: 'TIME_RANGE',
        eventDate: '2026-11-14',
        startLocal: '18:00',
        endLocal: '17:00',
      }),
    ).toThrow('El fin debe ser posterior al inicio')
    expect(() =>
      computePeriod({
        ...base,
        bufferAfterMin: 30,
        mode: 'TIME_RANGE',
        eventDate: '2026-11-14',
        startLocal: '10:00',
        endLocal: '10:10',
      }),
    ).toThrow('El fin debe ser posterior al inicio')
  })
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project unit tests/unit/time.test.ts`
Expected: FAIL en el caso nuevo — `expected [Function] to throw an error` (con buffers el intervalo dura 60 y 40 min).

- [ ] **Step 3: Implementar**

En `src/lib/time.ts`, dentro de `computePeriod`, en la rama `else` (TIME_RANGE), justo después de `end = localToInstant(endDate, input.endLocal, input.timeZone)`, añade:

```ts
    // El horario pedido debe ser válido por sí mismo: los buffers no pueden "arreglar" un fin
    // anterior al inicio (C-2).
    if ((end.getTime() - start.getTime()) / MINUTE < MIN_DURATION_MIN)
      throw new ValidationError('El fin debe ser posterior al inicio (mínimo 15 min)', 'endLocal')
```

La comprobación posterior a los buffers (`minutes < MIN_DURATION_MIN` y `> MAX_DURATION_MIN`) se queda igual.

- [ ] **Step 4: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project unit tests/unit/time.test.ts tests/unit/scheduling-period.test.ts`
Expected: PASS.

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/lib/time.ts tests/unit/time.test.ts
git commit -m "fix(time): validar el horario antes de sumar buffers

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Fechas civiles reales (C-3)

**Req/CA:** I-02b (`period` derivado de `eventDate`), alcance C-3: `2030-02-31` pasa `localDateSchema` y la ocupación cae el 3 de marzo.

**Files:**
- Modify: `src/lib/time.ts` (`isValidLocalDate`, `parseDate`)
- Modify: `src/modules/events/schemas.ts:3` (`localDateSchema`)
- Modify: `src/app/(app)/calendario/page.tsx` (`isIsoDate`)
- Test: `tests/unit/time.test.ts`, `tests/unit/date-schemas.test.ts`

**Interfaces:**
- Produces: `isValidLocalDate(d: string): boolean` en `src/lib/time.ts`. `parseDate` (interno) lanza `ValidationError('Fecha inválida (YYYY-MM-DD)', 'date')` si la fecha no existe, así que `addLocalDays`, `localToInstant`, `startOfLocalDay` y `computePeriod` también la rechazan. `localDateSchema` rechaza con `'Fecha inválida'`, y por herencia lo hacen `createDraftSchema.interestDate`, `updateNonMonetarySchema.interestDate`, `rescheduleEventSchema.eventDate` y `adminBlockSchema.date`.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `tests/unit/time.test.ts`, añade `isValidLocalDate` al import de `@/lib/time` y este bloque al final del archivo:

```ts
describe('fechas civiles (C-3)', () => {
  it('isValidLocalDate acepta solo fechas que existen', () => {
    expect(isValidLocalDate('2028-02-29')).toBe(true)
    expect(isValidLocalDate('2030-03-16')).toBe(true)
    expect(isValidLocalDate('2030-02-29')).toBe(false)
    expect(isValidLocalDate('2030-02-31')).toBe(false)
    expect(isValidLocalDate('2030-13-01')).toBe(false)
    expect(isValidLocalDate('2030-00-10')).toBe(false)
    expect(isValidLocalDate('2030-3-16')).toBe(false)
  })
  it('las conversiones rechazan una fecha inexistente en vez de desbordarla', () => {
    expect(() => addLocalDays('2030-02-31', 1)).toThrow('Fecha inválida')
    expect(() =>
      computePeriod({
        mode: 'FULL_DAY',
        eventDate: '2030-02-31',
        timeZone: TJ,
        bufferBeforeMin: 0,
        bufferAfterMin: 0,
      }),
    ).toThrow('Fecha inválida')
  })
})
```

Crea `tests/unit/date-schemas.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { createDraftSchema, localDateSchema } from '@/modules/events/schemas'
import { adminBlockSchema, rescheduleEventSchema } from '@/modules/scheduling/schemas'

describe('esquemas de fecha (C-3)', () => {
  it('localDateSchema rechaza fechas inexistentes', () => {
    expect(localDateSchema.safeParse('2030-03-16').success).toBe(true)
    expect(localDateSchema.safeParse('2030-02-31').success).toBe(false)
  })
  it('captura, reprogramación y bloqueo heredan la validación', () => {
    const draft = createDraftSchema.safeParse({
      newCustomer: { name: 'Ana', phone: '6640000000' },
      interestDate: '2030-02-31',
    })
    expect(draft.success).toBe(false)
    const reschedule = rescheduleEventSchema.safeParse({
      idempotencyKey: '0b9f0c4e-2a54-4d37-9a51-2f8f5a7d3c11',
      venueId: 'v1',
      eventDate: '2030-02-31',
    })
    expect(reschedule.success).toBe(false)
    expect(reschedule.error?.issues[0]?.path).toEqual(['eventDate'])
    const block = adminBlockSchema.safeParse({ venueId: 'v1', date: '2030-02-31', reason: 'Fumigación' })
    expect(block.success).toBe(false)
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project unit tests/unit/time.test.ts tests/unit/date-schemas.test.ts`
Expected: FAIL — `isValidLocalDate is not a function` / `addLocalDays('2030-02-31')` devuelve `'2030-03-04'` sin lanzar / `success` es `true`.

- [ ] **Step 3: Implementar en `lib/time`**

En `src/lib/time.ts`, reemplaza la función `parseDate` por:

```ts
/** `YYYY-MM-DD` que existe en el calendario civil (rechaza 2030-02-31 o 2030-13-01). */
export function isValidLocalDate(d: string): boolean {
  const m = DATE_RE.exec(d)
  if (!m) return false
  const y = Number(m[1]),
    mo = Number(m[2]),
    day = Number(m[3])
  const t = new Date(Date.UTC(y, mo - 1, day))
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === day
}

function parseDate(d: LocalDate): [number, number, number] {
  if (!isValidLocalDate(d)) throw new ValidationError('Fecha inválida (YYYY-MM-DD)', 'date')
  const m = DATE_RE.exec(d)!
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}
```

- [ ] **Step 4: Esquema y página**

En `src/modules/events/schemas.ts`, añade `import { isValidLocalDate } from '@/lib/time'` y reemplaza la línea 3 por:

```ts
export const localDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida')
  .refine(isValidLocalDate, 'Fecha inválida')
```

En `src/app/(app)/calendario/page.tsx`, cambia el import de `@/lib/time` a `import { addLocalDays, instantToLocal, isValidLocalDate, type LocalDate } from '@/lib/time'` y reemplaza `isIsoDate` por:

```ts
function isIsoDate(value: string | undefined): value is LocalDate {
  // Con `parseDate` estricto, `?dia=2030-02-31` haría fallar la página: se trata como ausente.
  return typeof value === 'string' && isValidLocalDate(value)
}
```

- [ ] **Step 5: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project unit && pnpm vitest run --project db tests/db/quick-capture.test.ts tests/db/events-service.test.ts tests/db/reschedule-event.test.ts tests/db/admin-block.test.ts`
Expected: PASS.

- [ ] **Step 6: typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`

```bash
git add src/lib/time.ts src/modules/events/schemas.ts "src/app/(app)/calendario/page.tsx" tests/unit/time.test.ts tests/unit/date-schemas.test.ts
git commit -m "fix(time): rechazar fechas civiles inexistentes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Candado en las mutaciones de V1 (C-1)

**Req/CA:** §5.4 ("toda operación que … modifica líneas, … estado, ocupación … empieza con `SELECT … FOR UPDATE`"), I-02/I-02b, alcance C-1: `quoteEventLine`, `removeEventLine` y `updateNonMonetary` leen con `findUnique`; con un apartado en curso pueden dejar un evento `QUOTED` con ocupación viva o mover `eventDate` debajo de ella.

**Files:**
- Modify: `src/usecases/quote-event-line.ts` (`quoteEventLine`, `removeEventLine`)
- Modify: `src/modules/events/service.ts` (`updateNonMonetary`; borra `loadInScope`)
- Test: `tests/db/v1-mutations-lock.test.ts`

**Interfaces:**
- Consumes: `lockEventInScope(tx, ctx, eventId): Promise<LockedEvent>`, `stateChanged()` de `src/modules/events/lock.ts`; `resetScheduling`, `seedVenue`, `seedEvent`, `owner` de `tests/helpers/scheduling-seed.ts`; `waitForLockWait` de `tests/helpers/sync.ts`.
- Produces: mismas firmas públicas. Errores y su orden se conservan: `NotFoundError('Evento')` → `ForbiddenError` → `ValidationError('El evento ya no admite cambios de precio en este estado')` / `('… de datos en este estado')`.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/db/v1-mutations-lock.test.ts`:

```ts
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { eventsService } from '@/modules/events/service'
import { quoteEventLine, removeEventLine } from '@/usecases/quote-event-line'
import { testDatabaseUrl } from '../helpers/db'
import { owner, resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

/**
 * Un `holdEvent` en curso: otra conexión toma la fila de `events`, la pasa a HOLD y solo hace
 * COMMIT cuando `run` ya está esperando un candado. Devuelve 'ok' o el error de `run`.
 */
async function raceAgainstHold(eventId: string, run: () => Promise<unknown>): Promise<unknown> {
  const holder = new pg.Client({ connectionString: testDatabaseUrl })
  const observer = new pg.Client({ connectionString: testDatabaseUrl })
  await holder.connect()
  await observer.connect()
  try {
    await holder.query('BEGIN')
    await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [eventId])
    await holder.query(`UPDATE events SET status = 'HOLD' WHERE id = $1`, [eventId])
    const outcome = run().then(
      () => 'ok' as const,
      (e: unknown) => e,
    )
    await waitForLockWait(observer, 1)
    await holder.query('COMMIT')
    return await outcome
  } finally {
    await holder.end()
    await observer.end()
  }
}

describe('mutaciones de V1 bajo candado (C-1)', () => {
  beforeEach(resetScheduling)

  it('agregar línea contra un apartado concurrente: falla y el evento sigue HOLD', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    const pkg = await prisma.package.create({ data: { name: 'Paquete', price: 1_000_000n } })
    const outcome = await raceAgainstHold(event.id, () =>
      quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 }),
    )
    expect(outcome).toMatchObject({ code: 'VALIDATION' })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.status).toBe('HOLD')
    expect(await prisma.eventLine.count({ where: { eventId: event.id } })).toBe(0)
  })

  it('quitar línea contra un apartado concurrente: falla y la línea sigue', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'QUOTED' })
    const line = await prisma.eventLine.create({
      data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 500_000n, amount: 500_000n },
    })
    const outcome = await raceAgainstHold(event.id, () => removeEventLine(owner, event.id, line.id))
    expect(outcome).toMatchObject({ code: 'VALIDATION' })
    expect(await prisma.eventLine.findUnique({ where: { id: line.id } })).not.toBeNull()
  })

  it('guardar datos contra un apartado concurrente: falla y la fecha no se mueve', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    const outcome = await raceAgainstHold(event.id, () =>
      eventsService.updateNonMonetary(owner, event.id, { interestDate: '2030-03-23' }),
    )
    expect(outcome).toMatchObject({ code: 'VALIDATION' })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after).toMatchObject({ status: 'HOLD', eventDate: '2030-03-16' })
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/v1-mutations-lock.test.ts`
Expected: FAIL — en el primer y el tercer caso `outcome` es `'ok'` (el evento queda `QUOTED` / con `eventDate = '2030-03-23'`); en el segundo, `timeout esperando 1 transacción(es) bloqueada(s)` (borrar la línea ni siquiera espera la fila).

- [ ] **Step 3: `quoteEventLine` y `removeEventLine`**

En `src/usecases/quote-event-line.ts`, añade el import:

```ts
import { lockEventInScope, stateChanged } from '@/modules/events/lock'
```

En `quoteEventLine`, reemplaza el inicio del `withTx` (desde `const event = await tx.event.findUnique(…)` hasta el `throw new ValidationError('El evento ya no admite cambios de precio en este estado')` incluido) por:

```ts
    // §5.4 (C-1): candado antes de leer estado y líneas; sin él, un apartado concurrente quedaba
    // pisado por la transición a QUOTED.
    const locked = await lockEventInScope(tx, ctx, eventId)
    if (locked.status !== 'DRAFT' && locked.status !== 'QUOTED') {
      throw new ValidationError('El evento ya no admite cambios de precio en este estado')
    }
    const event = await tx.event.findUniqueOrThrow({
      where: { id: eventId },
      include: { lines: true },
    })
```

y reemplaza `await tx.event.update({ where: { id: eventId }, data: { status: 'QUOTED' } })` por:

```ts
      const moved = await tx.event.updateMany({
        where: { id: eventId, status: 'DRAFT' },
        data: { status: 'QUOTED' },
      })
      if (moved.count !== 1) throw stateChanged()
```

En `removeEventLine`, reemplaza las líneas desde `const event = await tx.event.findUnique({ where: { id: eventId } })` hasta el `throw new ValidationError('El evento ya no admite cambios de precio en este estado')` incluido por:

```ts
    const locked = await lockEventInScope(tx, ctx, eventId)
    if (locked.status !== 'DRAFT' && locked.status !== 'QUOTED') {
      throw new ValidationError('El evento ya no admite cambios de precio en este estado')
    }
```

Quita del import de `@/lib/errors` lo que ya no se use (`ForbiddenError` si queda sin usos; `NotFoundError` sigue en uso por `'Línea'`) y `inScope` del import de `@/lib/authz` si queda sin usos.

- [ ] **Step 4: `updateNonMonetary`**

En `src/modules/events/service.ts`, dentro de `updateNonMonetary`, reemplaza:

```ts
      const before = await loadInScope(tx, ctx, id)
      assertDraftOrQuoted(before.status)
```

por:

```ts
      // §5.4 (C-1): candado antes de comprobar el estado; sin él, la fecha podía moverse debajo de
      // una ocupación recién creada.
      const locked = await lockEventInScope(tx, ctx, id)
      assertDraftOrQuoted(locked.status)
      const before = await tx.event.findUniqueOrThrow({ where: { id } })
```

Borra la función `loadInScope` (ya no tiene llamadores) y quita los imports que queden sin uso (`Tx`, `inScope`, `ForbiddenError`).

Run: `grep -n "loadInScope\|findUnique({ where: { id: eventId } })" src/modules/events/service.ts src/usecases/quote-event-line.ts`
Expected: sin coincidencias.

- [ ] **Step 5: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project db tests/db/v1-mutations-lock.test.ts tests/db/quote-event-line.test.ts tests/db/events-service.test.ts tests/db/ca1-isolation.test.ts`
Expected: PASS (las pruebas de V1 conservan sus errores y su orden).

- [ ] **Step 6: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/usecases/quote-event-line.ts src/modules/events/service.ts tests/db/v1-mutations-lock.test.ts
git commit -m "fix(events): candado FOR UPDATE en cotizar, quitar línea y guardar datos

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Cambiar vendedor al mismo vendedor no reescribe la tasa (C-5)

**Req/CA:** D-19 / I-07 (`Event.commissionRateBps` se copia al asignar o cambiar vendedor y no es editable), alcance C-5.

**Files:**
- Modify: `src/modules/events/service.ts` (`changeSeller`)
- Test: `tests/db/events-service.test.ts`

**Interfaces:**
- Produces: `changeSeller` lanza `ValidationError('Ese vendedor ya tiene asignado el evento', 'sellerId')` si `input.sellerId` es el vendedor actual. Nada se escribe ni se audita.

- [ ] **Step 1: Escribir la prueba que falla**

En `tests/db/events-service.test.ts`, dentro del `describe`, añade:

```ts
  it('cambiar al mismo vendedor no reescribe la tasa congelada (C-5, D-19)', async () => {
    const { venue, seller, event } = await seedEvent()
    await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 500 } })
    await prisma.user.update({ where: { id: seller.id }, data: { defaultCommissionBps: 300 } })
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    await expect(
      eventsService.changeSeller(admin, event.id, { sellerId: seller.id, reason: 'sin cambio' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'sellerId' })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.commissionRateBps).toBe(500)
    expect(
      await prisma.auditLog.count({ where: { entityId: event.id, action: 'event.changeSeller' } }),
    ).toBe(0)
  })
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/events-service.test.ts`
Expected: FAIL — la promesa se resuelve y `commissionRateBps` pasa a `300`.

- [ ] **Step 3: Implementar**

En `src/modules/events/service.ts`, dentro de `changeSeller`, justo después de leer `before` (y antes de buscar `seller`), añade:

```ts
      // D-19: la tasa se copia solo al asignar otro vendedor; "cambiar" al mismo la reescribiría.
      if (input.sellerId === before.sellerId) {
        throw new ValidationError('Ese vendedor ya tiene asignado el evento', 'sellerId')
      }
```

- [ ] **Step 4: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project db tests/db/events-service.test.ts`
Expected: PASS (todos, incluido el de `HOLD`/`CONFIRMED`, que ya cambia a `other`).

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/events/service.ts tests/db/events-service.test.ts
git commit -m "fix(events): cambiar al mismo vendedor no reescribe la tasa (D-19)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Reprogramar un apartado vencido se rechaza (D-A)

**Req/CA:** P-03 (un apartado vencido sin pagos ya no bloquea a terceros), alcance D-A (decidido 2026-10-16: **rechazar**). Hoy `rescheduleEvent` responde éxito y el cron lo expira en el minuto siguiente.

**Files:**
- Modify: `src/usecases/reschedule-event.ts`
- Test: `tests/db/reschedule-event.test.ts` (reemplaza el caso de `af86513`)

**Interfaces:**
- Produces: `rescheduleEvent` lanza `ConflictError('HOLD_EXPIRED', 'El apartado venció; extiéndelo primero')` cuando, bajo el candado, el evento está en `HOLD` con `holdExpiresAt <= now`. `CONFIRMED` no cambia. Tras `extendHold`, la reprogramación vuelve a funcionar.
- `withInlineExpiry(…, excludeEventId)` se queda como está: cubre la carrera en que el propio apartado vence entre el choque y la búsqueda de expirables (el reintento recibirá `HOLD_EXPIRED` bajo el candado).

- [ ] **Step 1: Reemplazar la prueba**

En `tests/db/reschedule-event.test.ts`, añade `import { extendHold } from '@/usecases/extend-hold'` y reemplaza el caso completo `'un HOLD vencido reprogramado sobre su propio intervalo no se expira a sí mismo (P-03)'` por:

```ts
  it('un HOLD vencido no se reprograma: hay que extenderlo primero (D-A)', async () => {
    const venue = await seedVenue({ name: 'Jardín', occupancyMode: 'TIME_RANGE' })
    const moving = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await holdEvent(owner, moving.id, { ...key(), startLocal: '14:00', endLocal: '18:00' })
    await prisma.event.update({
      where: { id: moving.id },
      data: { holdExpiresAt: new Date(Date.now() - 1_000) },
    })
    const occupancyBefore = await occupancyOf(moving.id)
    const target = {
      venueId: venue.id,
      eventDate: '2030-03-16',
      startLocal: '16:00',
      endLocal: '20:00',
    }

    const error = await rescheduleEvent(owner, moving.id, { ...key(), ...target }).catch(
      (e: unknown) => e,
    )
    expect(error).toMatchObject({ code: 'HOLD_EXPIRED' })
    expect((error as Error).message).toBe('El apartado venció; extiéndelo primero')
    expect(await occupancyOf(moving.id)).toEqual(occupancyBefore)
    expect(await prisma.event.findUniqueOrThrow({ where: { id: moving.id } })).toMatchObject({
      status: 'HOLD',
      startLocal: '14:00',
    })

    await extendHold(owner, moving.id, { reason: 'Pidió más tiempo' })
    await rescheduleEvent(owner, moving.id, { ...key(), ...target })
    expect(await prisma.event.findUniqueOrThrow({ where: { id: moving.id } })).toMatchObject({
      status: 'HOLD',
      startLocal: '16:00',
    })
    expect((await auditOf(moving.id)).map((r) => r.action)).toEqual([
      'event.hold',
      'event.extendHold',
      'event.reschedule',
    ])
  })
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/reschedule-event.test.ts`
Expected: FAIL en el caso nuevo — `error` es el resultado de una reprogramación exitosa, no `HOLD_EXPIRED`.

- [ ] **Step 3: Implementar**

En `src/usecases/reschedule-event.ts`:

1. Cambia el import de errores a `import { ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors'`.
2. En el `select` de `before`, añade `holdExpiresAt: true,`.
3. Justo después de leer `before`, añade:

```ts
            // D-A (2026-10-16): un apartado vencido ya no bloquea (P-03); moverlo daría un éxito que
            // el cron deshace al minuto. P/A lo extienden primero.
            if (
              locked.status === 'HOLD' &&
              before.holdExpiresAt !== null &&
              before.holdExpiresAt <= new Date()
            ) {
              throw new ConflictError('HOLD_EXPIRED', 'El apartado venció; extiéndelo primero')
            }
```

- [ ] **Step 4: Ejecutar y comprobar que pasa**

Run: `pnpm vitest run --project db tests/db/reschedule-event.test.ts tests/db/hold-lifecycle.test.ts`
Expected: PASS (9 casos en `reschedule-event.test.ts`).

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/usecases/reschedule-event.ts tests/db/reschedule-event.test.ts
git commit -m "fix(scheduling): reprogramar rechaza un apartado vencido (D-A)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 7: El calendario marca los días por ocupación real (C-6)

**Req/CA:** alcance V2 "Pantallas" ("un día está libre solo si no hay ocupación real"), alcance C-6: un evento que cruza medianoche, o cuyo buffer cae en otro día, deja ese día "libre" y abre la captura. Los bloqueos ya se pintan por `period` (`listBlocks` + `localDatesCovered`).

**Files:**
- Create: `src/modules/scheduling/calendar-days.ts`
- Modify: `src/modules/scheduling/queries.ts` (añade `listEventOccupancies`)
- Modify: `src/app/(app)/calendario/page.tsx` (día y mes)
- Test: `tests/unit/calendar-days.test.ts`, `tests/db/scheduling.test.ts`

**Interfaces:**
- Consumes: `localDatesCovered`, `venueClause`/`isoRange` (internos de `queries.ts`), `calendarKindOf`, `CalendarKind` (`status-paint.ts`).
- Produces:
  - `type EventOccupancyRow = { eventId: string; status: EventStatus; customerName: string; venueName: string; eventDate: LocalDate; dates: LocalDate[] }`
  - `schedulingQueries.listEventOccupancies(ctx, venueId: string | 'todos', from: LocalDate, toExclusive: LocalDate, timeZone: string): Promise<EventOccupancyRow[]>` (`venue.read` + alcance; `dates` recortadas a `[from, toExclusive)`)
  - `type DayMark = { id: string; kind: CalendarKind }`
  - `buildDayMarks({ events, occupancies, blocks }): Map<LocalDate, DayMark[]>` — un evento sin ocupación en su `eventDate`; uno con ocupación en cada fecha de `dates`; cada id una sola vez por día; `EXPIRED`/`CANCELLED` se ignoran.

- [ ] **Step 1: Escribir las pruebas que fallan**

`tests/unit/calendar-days.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { buildDayMarks } from '@/modules/scheduling/calendar-days'

describe('buildDayMarks (C-6)', () => {
  it('interés en su fecha; ocupación en cada día que toca, sin repetir; bloqueos por fecha', () => {
    const marks = buildDayMarks({
      events: [
        { eventId: 'interes', eventDate: '2030-03-10', status: 'DRAFT' },
        { eventId: 'noche', eventDate: '2030-03-14', status: 'CONFIRMED' },
        { eventId: 'vencido', eventDate: '2030-03-14', status: 'EXPIRED' },
      ],
      occupancies: [{ eventId: 'noche', status: 'CONFIRMED', dates: ['2030-03-14', '2030-03-15'] }],
      blocks: [{ id: 'b1', dates: ['2030-03-15'] }],
    })
    expect(marks.get('2030-03-10')).toEqual([{ id: 'interes', kind: 'interes' }])
    expect(marks.get('2030-03-14')).toEqual([{ id: 'noche', kind: 'confirmado' }])
    expect(marks.get('2030-03-15')).toEqual([
      { id: 'noche', kind: 'confirmado' },
      { id: 'b1', kind: 'bloqueo' },
    ])
    expect([...marks.keys()].sort()).toEqual(['2030-03-10', '2030-03-14', '2030-03-15'])
  })
  it('un evento del mes anterior que ocupa el día 1 se pinta solo por su ocupación', () => {
    const marks = buildDayMarks({
      events: [],
      occupancies: [{ eventId: 'e', status: 'HOLD', dates: ['2030-04-01'] }],
      blocks: [],
    })
    expect(marks.get('2030-04-01')).toEqual([{ id: 'e', kind: 'apartado' }])
  })
})
```

En `tests/db/scheduling.test.ts`, añade este caso al `describe`:

```ts
  it('listEventOccupancies: fechas que toca la ocupación de un evento (buffer al día siguiente) y alcance', async () => {
    const a = await seedVenue({ name: 'A', bufferAfterMin: 120 })
    const b = await seedVenue({ name: 'B' })
    const held = await seedHeldEvent(a.id, { eventDate: '2030-03-16', holdExpiresAt: inOneHour() })
    const rows = await schedulingQueries.listEventOccupancies(
      owner,
      'todos',
      '2030-03-01',
      '2030-04-01',
      TZ,
    )
    expect(rows).toEqual([
      {
        eventId: held.id,
        status: 'HOLD',
        customerName: expect.any(String),
        venueName: 'A',
        eventDate: '2030-03-16',
        dates: ['2030-03-16', '2030-03-17'],
      },
    ])
    const nextDay = await schedulingQueries.listEventOccupancies(
      owner,
      'todos',
      '2030-03-17',
      '2030-03-18',
      TZ,
    )
    expect(nextDay.map((r) => r.dates)).toEqual([['2030-03-17']])
    expect(
      await schedulingQueries.listEventOccupancies(sellerOf(b.id), 'todos', '2030-03-01', '2030-04-01', TZ),
    ).toEqual([])
  })
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project unit tests/unit/calendar-days.test.ts && pnpm vitest run --project db tests/db/scheduling.test.ts`
Expected: FAIL — `Cannot find module '@/modules/scheduling/calendar-days'` y `listEventOccupancies is not a function`.

- [ ] **Step 3: Función pura**

`src/modules/scheduling/calendar-days.ts`:

```ts
import type { EventStatus } from '@/generated/prisma/enums'
import type { LocalDate } from '@/lib/time'
import { calendarKindOf, type CalendarKind } from './status-paint'

export type DayMark = { id: string; kind: CalendarKind }

/**
 * Qué se pinta en cada día (C-6). Un evento sin ocupación (interés) cuenta en su `eventDate`; uno
 * con ocupación, en cada fecha que toca su `period` —cruce de medianoche y buffers incluidos—,
 * igual que un bloqueo. Cada id aparece una sola vez por día.
 */
export function buildDayMarks(input: {
  events: { eventId: string; eventDate: LocalDate; status: EventStatus }[]
  occupancies: { eventId: string; status: EventStatus; dates: LocalDate[] }[]
  blocks: { id: string; dates: LocalDate[] }[]
}): Map<LocalDate, DayMark[]> {
  const byDate = new Map<LocalDate, DayMark[]>()
  const seen = new Set<string>()
  const add = (date: LocalDate, mark: DayMark) => {
    const key = `${mark.id}\0${date}`
    if (seen.has(key)) return
    seen.add(key)
    const list = byDate.get(date) ?? []
    list.push(mark)
    byDate.set(date, list)
  }
  for (const e of input.events) {
    const kind = calendarKindOf(e.status)
    if (kind) add(e.eventDate, { id: e.eventId, kind })
  }
  for (const o of input.occupancies) {
    const kind = calendarKindOf(o.status)
    if (kind) for (const date of o.dates) add(date, { id: o.eventId, kind })
  }
  for (const b of input.blocks) for (const date of b.dates) add(date, { id: b.id, kind: 'bloqueo' })
  return byDate
}
```

- [ ] **Step 4: Consulta**

En `src/modules/scheduling/queries.ts`, añade `import type { EventStatus } from '@/generated/prisma/enums'`, el tipo debajo de `BlockRow`:

```ts
export type EventOccupancyRow = {
  eventId: string
  status: EventStatus
  customerName: string
  venueName: string
  eventDate: LocalDate
  dates: LocalDate[]
}
```

y este método dentro de `schedulingQueries`, después de `listBlocks`:

```ts
  /** Ocupaciones de evento que tocan las fechas locales `[from, toExclusive)` (C-6). */
  async listEventOccupancies(
    ctx: Ctx,
    venueId: string | 'todos',
    from: LocalDate,
    toExclusive: LocalDate,
    timeZone: string,
  ): Promise<EventOccupancyRow[]> {
    authorize(ctx, 'venue.read')
    const [rangeStart, rangeEnd] = isoRange({
      start: startOfLocalDay(from, timeZone),
      end: startOfLocalDay(toExclusive, timeZone),
    })
    const rows = await prisma.$queryRaw<
      {
        event_id: string
        status: EventStatus
        customer_name: string
        venue_name: string
        event_date: string
        start: Date
        end: Date
      }[]
    >`
      SELECT o.event_id, e.status::text AS status, c.name AS customer_name, v.name AS venue_name,
        e.event_date, lower(o.period) AS start, upper(o.period) AS "end"
      FROM occupancies o
      JOIN events e ON e.id = o.event_id
      JOIN customers c ON c.id = e.customer_id
      JOIN venues v ON v.id = o.venue_id
      WHERE o.kind = 'EVENT'
        AND o.period && tstzrange(${rangeStart}::timestamptz, ${rangeEnd}::timestamptz, '[)')
        ${venueClause(ctx, venueId)}
      ORDER BY lower(o.period), o.event_id`
    return rows.map((r) => ({
      eventId: r.event_id,
      status: r.status,
      customerName: r.customer_name,
      venueName: r.venue_name,
      eventDate: r.event_date,
      dates: localDatesCovered({ start: r.start, end: r.end }, timeZone).filter(
        (d) => d >= from && d < toExclusive,
      ),
    }))
  },
```

- [ ] **Step 5: Página — mes**

En `src/app/(app)/calendario/page.tsx`:

1. Imports: añade `import { buildDayMarks } from '@/modules/scheduling/calendar-days'` y añade `formatShortDate` al import de `@/lib/calendar-format`.
2. En la rama `if (vista === 'mes')`, reemplaza desde `const [monthMarkers, monthBlocks] = await Promise.all([` hasta el final del segundo `for (const block of monthBlocks) { … }` por:

```tsx
    const monthEnd = nextMonthStartOf(monthStart)
    const [monthMarkers, monthOccupancies, monthBlocks] = await Promise.all([
      eventsQueries.listByMonth(ctx, venue, monthStart),
      schedulingQueries.listEventOccupancies(ctx, venue, monthStart, monthEnd, company.timeZone),
      schedulingQueries.listBlocks(ctx, venue, monthStart, monthEnd, company.timeZone),
    ])
    const marks = buildDayMarks({
      events: monthMarkers,
      occupancies: monthOccupancies,
      blocks: monthBlocks,
    })
```

3. Dentro del `for (let d = 1; …)`, reemplaza `const onDate = byDate.get(iso) ?? { kinds: [], dots: [] }` por `const onDate = marks.get(iso) ?? []`, y en el objeto del día usa:

```tsx
        href: withQuery(PATH, {
          ...viewQuery,
          dia: iso,
          reserva: onDate.length === 0 ? '1' : undefined,
        }),
        ariaLabel: `${d} de ${monthName}, ${daySummary(onDate.map((m) => m.kind))}`,
        today: iso === today,
        selected: iso === dia,
        dots: onDate.map((m) => ({ id: m.id, className: CALENDAR_PAINT[m.kind].dot })),
```

4. Quita del archivo los imports que queden sin uso (`type MonthDot`, `type CalendarKind`).

- [ ] **Step 6: Página — día**

En la misma página, reemplaza la línea `const dayIsFree = dayEvents.length === 0 && dayBlocks.length === 0` (y su comentario) por:

```tsx
  const dayOccupancies = dia
    ? await schedulingQueries.listEventOccupancies(
        ctx,
        venue,
        dia,
        addLocalDays(dia, 1),
        company.timeZone,
      )
    : []
  // Eventos de otra fecha cuya ocupación (cruce de medianoche o buffer) cae en este día (C-6).
  const spillover = dayOccupancies.filter((o) => !dayEvents.some((e) => e.eventId === o.eventId))
  // "Libre" = sin interés ni ocupación real. Un día con solo un bloqueo abre la hoja de día.
  const dayIsFree = dayEvents.length === 0 && spillover.length === 0 && dayBlocks.length === 0
```

y en `<DaySheet … events={…}>` reemplaza la expresión de `events` por:

```tsx
        events={[
          ...dayEvents.flatMap((e) => {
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
          }),
          ...spillover.flatMap((o) => {
            const kind = calendarKindOf(o.status)
            return kind
              ? [
                  {
                    id: o.eventId,
                    href: `/eventos/${o.eventId}`,
                    title: o.customerName,
                    detail: `${CALENDAR_PAINT[kind].label} · ${o.venueName} · evento del ${formatShortDate(o.eventDate)}`,
                  },
                ]
              : []
          }),
        ]}
```

- [ ] **Step 7: Ejecutar y comprobar que pasan**

Run: `pnpm vitest run --project unit tests/unit/calendar-days.test.ts && pnpm vitest run --project db tests/db/scheduling.test.ts tests/db/events-queries.test.ts`
Expected: PASS.

- [ ] **Step 8: typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`

```bash
git add src/modules/scheduling/calendar-days.ts src/modules/scheduling/queries.ts "src/app/(app)/calendario/page.tsx" tests/unit/calendar-days.test.ts tests/db/scheduling.test.ts
git commit -m "fix(calendario): marcar los días que toca la ocupación real del evento

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: El aviso de duplicado no sobrevive a un cambio de teléfono (C-7)

**Req/CA:** alcance V2 huecos 1 y 2 ("Usar este cliente" enlaza al cliente del teléfono escrito), alcance C-7.

**Files:**
- Create: `tests/e2e/helpers.ts`
- Create: `tests/e2e/v2-correcciones.spec.ts`
- Modify: `tests/e2e/quick-capture.spec.ts` (usa `login` de `helpers.ts`)
- Modify: `src/app/(app)/calendario/quick-capture-sheet.tsx`

**Interfaces:**
- Produces (tests): `login(page: Page): Promise<void>` y `createDraftAndOpen(page: Page, p: { name: string; phone: string; date: string }): Promise<void>` en `tests/e2e/helpers.ts`. Teléfonos reservados para `v2-correcciones.spec.ts`: `6645550101`–`6645550199`; fechas en enero de 2027.

- [ ] **Step 1: Ayudantes de e2e**

`tests/e2e/helpers.ts`:

```ts
import { expect, type Page } from '@playwright/test'
import { E2E_EMAIL, E2E_PASSWORD } from './global-setup'

export async function login(page: Page): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('Correo').fill(E2E_EMAIL)
  await page.getByLabel('Contraseña').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/inicio/)
}

/** Crea un borrador con cliente nuevo desde la captura rápida y abre su Detalle. */
export async function createDraftAndOpen(
  page: Page,
  p: { name: string; phone: string; date: string },
): Promise<void> {
  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill(p.name)
  await page.getByLabel('Teléfono').fill(p.phone)
  await page.getByLabel('Fecha de interés').fill(p.date)
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await expect(page.getByRole('heading', { name: 'Guardado como borrador' })).toBeVisible()
  await page.getByRole('link', { name: 'Completar' }).click()
  await expect(page.getByRole('heading', { name: p.name })).toBeVisible()
}
```

En `tests/e2e/quick-capture.spec.ts`, borra la función local `login` y sus imports de `./global-setup`, y añade `import { login } from './helpers'` (cambia `import { expect, test, type Page }` a `import { expect, test }`).

- [ ] **Step 2: Escribir la prueba que falla**

`tests/e2e/v2-correcciones.spec.ts`:

```ts
import { expect, test } from '@playwright/test'
import { login } from './helpers'

test('C-7: el aviso de duplicado del servidor no sobrevive a un cambio de teléfono', async ({
  page,
}) => {
  await login(page)
  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill('Ana Ruiz')
  await page.getByLabel('Teléfono').fill('6645550101')
  await page.getByLabel('Fecha de interés').fill('2027-01-10')
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await expect(page.getByRole('heading', { name: 'Guardado como borrador' })).toBeVisible()

  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill('Ana R.')
  await page.getByLabel('Teléfono').fill('6645550101')
  await page.getByLabel('Fecha de interés').fill('2027-01-11')
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  // Aviso del servidor (role=alert) con "Crear uno nuevo de todos modos".
  await expect(page.getByRole('button', { name: 'Crear uno nuevo de todos modos' })).toBeVisible()

  await page.getByLabel('Teléfono').fill('6645550199')
  await expect(page.getByText('Ya existe un cliente con este teléfono')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Usar este cliente/ })).toHaveCount(0)
})
```

Run: `pnpm test:e2e tests/e2e/v2-correcciones.spec.ts`
Expected: FAIL — tras cambiar el teléfono, el texto y el botón siguen visibles (`toHaveCount(0)` recibe 1).

- [ ] **Step 3: Implementar**

En `src/app/(app)/calendario/quick-capture-sheet.tsx`, debajo del cálculo de `confirmDuplicate`, añade:

```tsx
  // C-7: el aviso del servidor vale solo para el teléfono con que se guardó. Si el usuario lo
  // cambió, manda la sugerencia en vivo del número nuevo.
  const serverMatches =
    duplicate && duplicate.length > 0 && alertPhone !== null && phone === alertPhone
      ? duplicate
      : null
```

y en el JSX reemplaza:

```tsx
        {duplicate && duplicate.length > 0 ? (
          <DuplicateMatches matches={duplicate} live={false} renderAction={renderUseCustomer}>
```

por:

```tsx
        {serverMatches ? (
          <DuplicateMatches matches={serverMatches} live={false} renderAction={renderUseCustomer}>
```

- [ ] **Step 4: Ejecutar y comprobar que pasa**

Run: `pnpm test:e2e`
Expected: PASS (`quick-capture.spec.ts` 3 + `v2-correcciones.spec.ts` 1).

- [ ] **Step 5: typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add tests/e2e/helpers.ts tests/e2e/v2-correcciones.spec.ts tests/e2e/quick-capture.spec.ts "src/app/(app)/calendario/quick-capture-sheet.tsx"
git commit -m "fix(calendario): el aviso de duplicado solo vale para su teléfono

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Envíos que conservan la clave y lo capturado (C-8, C-9)

**Req/CA:** §5.5 (la clave idempotente se reutiliza en el reintento), D-25 / regla "nunca éxito antes de confirmar en servidor", alcance C-8 (sin `try/finally`, un fallo de red pierde la clave y deja "enviando…") y C-9 (React 19 vacía los campos no controlados al terminar una acción de `<form action>` aunque devuelva error: Detalle, bloqueo, cancelar, nueva reserva).

**Files:**
- Create: `src/app/(app)/submit-without-reset.ts`
- Modify: `src/app/(app)/eventos/[id]/scheduling-actions.tsx` (`useSubmit` y los 5 formularios)
- Modify: `src/app/(app)/calendario/admin-block-sheet.tsx`
- Modify: `src/app/(app)/clientes/[id]/new-reservation-form.tsx`
- Test: `tests/e2e/v2-correcciones.spec.ts`

**Interfaces:**
- Consumes: `login`, `createDraftAndOpen` (Task 8).
- Produces:
  - `submitWithoutReset(dispatch: (fd: FormData) => void): (event: FormEvent<HTMLFormElement>) => void` — para formularios con `useActionState`.
  - `useSubmit(run, { idempotent? })` devuelve `{ onSubmit, pending, error }` (antes `{ action, … }`). Los formularios usan `onSubmit={onSubmit}`, no `action`. En éxito: renueva la clave y reinicia el formulario. En error devuelto: conserva campos y clave. En rechazo (red, 500): conserva campos y clave, y muestra `'No se pudo completar. Revisa tu conexión e inténtalo de nuevo.'`. Un segundo envío mientras hay uno en curso se ignora.

- [ ] **Step 1: Escribir las pruebas que fallan**

Añade a `tests/e2e/v2-correcciones.spec.ts` (y añade `createDraftAndOpen` al import de `./helpers`):

```ts
test('C-9: cancelar con error conserva motivo y cargo', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, { name: 'Cliente Cancela', phone: '6645550102', date: '2027-01-20' })
  await page.getByLabel('Motivo de cancelación').fill('Cliente desistió')
  await page.getByLabel('Cargo por cancelación (opcional)').fill('1')
  await page.getByRole('button', { name: 'Cancelar evento' }).click()
  await expect(page.getByText('El cargo no puede exceder lo contratado')).toBeVisible()
  await expect(page.getByLabel('Motivo de cancelación')).toHaveValue('Cliente desistió')
  await expect(page.getByLabel('Cargo por cancelación (opcional)')).toHaveValue('1')
})

test('C-9: bloquear una fecha ocupada conserva el motivo', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, { name: 'Cliente Bloqueo', phone: '6645550103', date: '2027-01-22' })
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(page.getByText('Apartado vence:')).toBeVisible()
  await page.goto('/calendario?mes=2027-01-01&dia=2027-01-22&bloqueo=1')
  await page.getByLabel('Motivo').fill('Fumigación')
  await page.getByRole('button', { name: 'Bloquear fecha' }).click()
  await expect(page.getByText(/ya está ocupado/)).toBeVisible()
  await expect(page.getByLabel('Motivo')).toHaveValue('Fumigación')
})

test('C-8: si la red falla, el reintento de Apartar reutiliza la misma clave', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, { name: 'Cliente Red', phone: '6645550104', date: '2027-01-24' })
  const keys: string[] = []
  let abortNext = true
  await page.route(/\/eventos\//, async (route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.continue()
    const key = /idempotencyKey[\s\S]*?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/.exec(
      request.postData() ?? '',
    )?.[1]
    if (key) keys.push(key)
    if (abortNext) {
      abortNext = false
      return route.abort()
    }
    return route.continue()
  })
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(page.getByText('No se pudo completar')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Apartar', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(page.getByText('Apartado vence:')).toBeVisible()
  expect(keys).toHaveLength(2)
  expect(keys[1]).toBe(keys[0])
})
```

La clave se lee del cuerpo multipart de la Server Action (el `FormData` va como parte con nombre terminado en `idempotencyKey`). Si `keys` queda vacío, imprime `request.postData()` una vez para ver el formato real y ajusta solo la expresión regular; las aserciones no cambian.

Run: `pnpm test:e2e tests/e2e/v2-correcciones.spec.ts`
Expected: FAIL — en los dos casos C-9, `toHaveValue` recibe `''`; en C-8, el fallo de red llega a `(app)/error.tsx` y no aparece "No se pudo completar".

- [ ] **Step 2: Ayudante para `useActionState`**

`src/app/(app)/submit-without-reset.ts`:

```ts
import { startTransition, type FormEvent } from 'react'

/**
 * `<form action={fn}>` en React 19 vacía los campos no controlados al terminar la acción aunque el
 * servidor responda con error (C-9). Este manejador envía el mismo FormData por `onSubmit`, sin
 * ese reinicio: lo capturado se conserva para corregirlo y reenviar.
 */
export function submitWithoutReset(
  dispatch: (fd: FormData) => void,
): (event: FormEvent<HTMLFormElement>) => void {
  return (event) => {
    event.preventDefault()
    const fd = new FormData(event.currentTarget)
    startTransition(() => dispatch(fd))
  }
}
```

En `src/app/(app)/calendario/admin-block-sheet.tsx`: añade `import { submitWithoutReset } from '../submit-without-reset'` y cambia `<form action={action} className="mt-3 grid gap-3">` por `<form onSubmit={submitWithoutReset(action)} className="mt-3 grid gap-3">`.

En `src/app/(app)/clientes/[id]/new-reservation-form.tsx`: añade `import { submitWithoutReset } from '../../submit-without-reset'` y cambia `<form action={action}` por `<form onSubmit={submitWithoutReset(action)}` (mismas clases).

- [ ] **Step 3: `useSubmit` del Detalle**

En `src/app/(app)/eventos/[id]/scheduling-actions.tsx`:

1. Cambia el import de React a `import { useRef, useState, useTransition, type FormEvent } from 'react'`.
2. Reemplaza la función `useSubmit` completa (con su comentario) por:

```tsx
/**
 * Envía un formulario a una Server Action y muestra su error, sin `<form action>`: así React no
 * vacía los campos cuando el servidor responde con error (C-9). Con `idempotent`, añade la clave
 * de §5.5: se crea en el primer envío del formulario abierto, se conserva ante un error o un
 * fallo de red (el reintento no duplica el efecto, C-8) y se renueva solo tras un éxito. No se
 * genera al renderizar, para que el HTML del servidor y el del cliente coincidan.
 */
function useSubmit<T>(
  run: (fd: FormData) => Promise<Result<T>>,
  opts: { idempotent?: boolean } = {},
) {
  const keyRef = useRef<string | null>(null)
  const inFlight = useRef(false)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) return
    inFlight.current = true
    const form = event.currentTarget
    const fd = new FormData(form)
    if (opts.idempotent) {
      keyRef.current ??= crypto.randomUUID()
      fd.set('idempotencyKey', keyRef.current)
    }
    setError(null)
    startTransition(async () => {
      try {
        const result = await run(fd)
        if (result.ok) {
          keyRef.current = null
          form.reset()
        } else {
          setError(result.error.message)
        }
      } catch {
        setError('No se pudo completar. Revisa tu conexión e inténtalo de nuevo.')
      } finally {
        inFlight.current = false
      }
    })
  }
  return { onSubmit, pending, error }
}
```

3. En `CancelForm`, `HoldForm`, `ReasonForm`, `RescheduleForm` y `CompleteForm`: cambia `const { action, pending, error } = useSubmit(` por `const { onSubmit, pending, error } = useSubmit(` y `<form action={action}` por `<form onSubmit={onSubmit}`.

Run: `grep -n "action={action}" "src/app/(app)/eventos/[id]/scheduling-actions.tsx" "src/app/(app)/calendario/admin-block-sheet.tsx" "src/app/(app)/clientes/[id]/new-reservation-form.tsx"`
Expected: sin coincidencias.

- [ ] **Step 4: Ejecutar y comprobar que pasan**

Run: `pnpm test:e2e`
Expected: PASS (`quick-capture.spec.ts` 3 + `v2-correcciones.spec.ts` 4).

- [ ] **Step 5: typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`

```bash
git add "src/app/(app)/submit-without-reset.ts" "src/app/(app)/eventos/[id]/scheduling-actions.tsx" "src/app/(app)/calendario/admin-block-sheet.tsx" "src/app/(app)/clientes/[id]/new-reservation-form.tsx" tests/e2e/v2-correcciones.spec.ts
git commit -m "fix(ui): los formularios de V2 conservan lo capturado y la clave idempotente

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: "Quitar bloqueo" pide confirmación (C-12)

**Req/CA:** spec "confirmación con resumen en acciones irreversibles"; I-10 (el `ADMIN_BLOCK` retirado se borra y se audita); alcance C-12.

**Files:**
- Modify: `src/app/(app)/calendario/remove-block-button.tsx`
- Modify: `src/app/(app)/calendario/page.tsx` (pasa `summary`)
- Modify: `tests/e2e/quick-capture.spec.ts` (tercer caso: confirmar y desistir)

**Interfaces:**
- Produces: `RemoveBlockButton({ occupancyId, summary }: { occupancyId: string; summary: string })`. Primer toque: "Quitar bloqueo" abre un `role="alertdialog"` con "¿Quitar este bloqueo?", el resumen y dos botones: "Sí, quitar bloqueo" (borra) y "No, conservar" (cierra sin tocar nada).

- [ ] **Step 1: Escribir la prueba que falla**

En `tests/e2e/quick-capture.spec.ts`, en el tercer caso (`'V2: ficha → nueva reserva → …'`), reemplaza las dos últimas líneas:

```ts
  await page.getByRole('button', { name: 'Quitar bloqueo' }).click()
  await expect(page.getByRole('heading', { name: 'Nueva reserva' })).toBeVisible()
```

por:

```ts
  await page.getByRole('button', { name: 'Quitar bloqueo' }).click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText('¿Quitar este bloqueo?')
  await expect(confirm).toContainText('Fumigación')
  await confirm.getByRole('button', { name: 'No, conservar' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page.getByText('Fumigación')).toBeVisible()

  await page.getByRole('button', { name: 'Quitar bloqueo' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, quitar bloqueo' }).click()
  await expect(page.getByRole('heading', { name: 'Nueva reserva' })).toBeVisible()
```

Run: `pnpm test:e2e tests/e2e/quick-capture.spec.ts`
Expected: FAIL — no aparece ningún `alertdialog` (el primer toque ya borra el bloqueo).

- [ ] **Step 2: Implementar el botón**

Reemplaza `src/app/(app)/calendario/remove-block-button.tsx` completo por:

```tsx
'use client'

import { useId, useState } from 'react'
import { removeAdminBlockAction } from './actions'

const dangerButton =
  'inline-flex min-h-11 items-center border border-destructive px-3 text-destructive disabled:opacity-100'
const plainButton =
  'inline-flex min-h-11 items-center border border-border bg-card px-3 disabled:opacity-100'

/** Quitar un bloqueo lo borra (I-10): pide confirmación con resumen antes (C-12). */
export function RemoveBlockButton({ occupancyId, summary }: { occupancyId: string; summary: string }) {
  const titleId = useId()
  const descId = useId()
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!confirming) {
    return (
      <div className="mt-1">
        <button type="button" onClick={() => setConfirming(true)} className={dangerButton}>
          Quitar bloqueo
        </button>
      </div>
    )
  }

  async function remove() {
    setPending(true)
    setError(null)
    try {
      const result = await removeAdminBlockAction(occupancyId)
      if (!result.ok) setError(result.error.message)
    } catch {
      setError('No se pudo completar. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="mt-2 border border-destructive bg-card p-3"
    >
      <p id={titleId} className="font-semibold">
        ¿Quitar este bloqueo?
      </p>
      <p id={descId} className="mt-1 break-words">
        {summary}. La fecha queda libre para apartar.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={remove} className={dangerButton}>
          {pending ? 'Quitando…' : 'Sí, quitar bloqueo'}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => setConfirming(false)}
          className={plainButton}
        >
          No, conservar
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
```

En `src/app/(app)/calendario/page.tsx`, dentro de `blocks={dayBlocks.map((b) => ({ … }))}`, cambia la línea de `action` por:

```tsx
          action: canBlock ? (
            <RemoveBlockButton
              occupancyId={b.id}
              summary={`${b.reason ?? 'Bloqueo'} · ${b.venueName} · ${formatLongDate(dia)}`}
            />
          ) : null,
```

- [ ] **Step 3: Ejecutar y comprobar que pasa**

Run: `grep -n -i "turno" "src/app/(app)/calendario/remove-block-button.tsx"` → sin coincidencias.

Run: `pnpm test:e2e`
Expected: PASS (todas).

- [ ] **Step 4: typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`

```bash
git add "src/app/(app)/calendario/remove-block-button.tsx" "src/app/(app)/calendario/page.tsx" tests/e2e/quick-capture.spec.ts
git commit -m "fix(calendario): confirmar con resumen antes de quitar un bloqueo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Puerta del cierre y material para el coordinador

**Req/CA:** AGENTS.md "Comandos de verificación" e "Inicio y cierre de cada tarea". El ejecutor no edita `docs/status.md`.

**Files:**
- Ninguno nuevo. Solo se corrigen fallos que aparezcan, en el archivo de la tarea que corresponda.

- [ ] **Step 1: Suite completa**

Run, uno por uno y anotando el resultado literal (no en paralelo `test:db` con `test:e2e`):

```bash
pnpm check:versions
pnpm typecheck
pnpm lint
pnpm test
pnpm test:db
pnpm build
pnpm test:e2e
```

Expected: todo en verde, **incluido `pnpm lint` con el worktree de V2 todavía en el árbol**.

- [ ] **Step 2: Comprobaciones de alcance**

Run: `grep -rn "findUnique({ where: { id: eventId }" src/usecases src/modules/events`
Expected: sin coincidencias en mutaciones (las consultas de `queries.ts` pueden seguir con `findUnique`).

Run: `grep -rn "action={action}" "src/app/(app)/eventos" "src/app/(app)/calendario/admin-block-sheet.tsx" "src/app/(app)/clientes/[id]"`
Expected: sin coincidencias.

Run: `git diff --stat af86513..HEAD -- prisma/`
Expected: vacío (sin migración nueva).

- [ ] **Step 3: Revisión renderizada (coordinador)**

Con el navegador, en móvil (390×844) y escritorio (≥1280):
- Calendario con un evento `TIME_RANGE` de 20:00 a 02:00: el día siguiente muestra el punto y su hoja dice "evento del …".
- Captura rápida: el aviso del servidor desaparece al cambiar el teléfono.
- Detalle: un error de cancelar o reprogramar deja los campos llenos. Reprogramar un apartado vencido muestra "El apartado venció; extiéndelo primero".
- Hoja de día: "Quitar bloqueo" abre la confirmación con resumen.

- [ ] **Step 4: Informe al coordinador**

Devuelve: `git log --oneline af86513..HEAD`, la salida resumida de los Steps 1 y 2, y fallos o desviaciones. El coordinador registra en `docs/status.md`:
- el cierre de V2 con estas correcciones;
- **D-C como pendiente:** aviso interno al vendedor al vencer un apartado (§3.2) y sugerir la etapa Ganado al confirmar (§3.3), sin entrega asignada;
- **lo que el alcance dejó así a propósito:** D-B, D-D, C-4 y C-11;
- **nota sobre el plan de V2:** el "Expected FAIL" del Step 2 de su Task 3 era falso; `31a3575` lo corrigió exigiendo que la espera esté en `FOR UPDATE`.
