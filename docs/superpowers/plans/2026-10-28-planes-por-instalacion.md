# Planes por instalación — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada instalación declara en su `.env` el plan Starter, Plus o Max y los topes de salones y usuarios; el Propietario ya no enciende áreas.

**Architecture:** `parseEnv` rechaza una combinación que no esté en la tabla del diseño. `src/lib/plan.ts` es la única lectura de ese plan. Las mutaciones, la navegación y el worker preguntan ahí y dejan de leer `Settings.enabledModules`. No hay migración. Los abonos siguen siendo `Payment`. En Starter el precio es un solo renglón `BASE` y el abono nace `POSTED` sin comprobante ni recibo.

**Tech Stack:** Next.js 16.4, React 19, Prisma 7.10.0, Zod 4, Vitest, PostgreSQL 16. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-10-28-planes-por-instalacion-design.md`

## Global Constraints

- Prisma `7.10.0` exacto (`prisma`, `@prisma/client`, `@prisma/adapter-pg`). No `pnpm add`.
- Sin migración. La columna `enabled_modules` se queda. Nada la lee para autorizar.
- Dinero en `bigint` centavos. Tiempo solo con `src/lib/time`.
- `PLAN` es `starter`, `plus` o `max`. Topes exactos: Starter 1/3, Plus 3/8, Max 5/20, y Max con n≥1 es `5+n` salones y `20+6n` usuarios. Otra combinación no arranca.
- Área fuera del plan: `ForbiddenError` con `Tu plan no incluye documentos` (o citas, Cobros, comisiones, gastos, reportes, avisos de WhatsApp, catálogo). No usar `Módulo apagado` en esas vías.
- Tope: `Tu plan permite 1 salón. Archiva uno para crear otro.` y `Tu plan permite 3 usuarios. Archiva uno para crear otro.` con el número del archivo.
- Un aviso que despierta fuera de Max se cancela con motivo `PLAN`.
- No borrar salones, usuarios ni filas al bajar de plan. El tope solo bloquea el alta. Lo archivado no cuenta. El Propietario cuenta como usuario.
- Español. Táctil ≥ 44 px. Éxito solo tras confirmar en servidor.
- No editar `.env` (está fuera de git). Sí editar `.env.example`, la plantilla de instalación y CI.
- Hay cambios locales ajenos (Cobros, Comisiones, `scripts/dev/seed-local.ts`). No revertirlos ni mezclarlos en estos commits.
- Commits `feat|fix|test|docs(scope): …` solo de los archivos de la tarea.

---

### Task 1: El archivo de la instalación

**Files:**
- Modify: `src/lib/config.ts`
- Modify: `tests/unit/config.test.ts`
- Modify: `.env.example`
- Modify: `.github/workflows/ci.yml`
- Modify: `playwright.config.ts` (el objeto `webServer.env`)
- Test: `tests/unit/config.test.ts`

**Interfaces:**
- Consumes: `parseEnv(raw)` ya existe.
- Produces: `Env` incluye `PLAN: 'starter' | 'plus' | 'max'`, `MAX_VENUES: number`, `MAX_USERS: number`. `parseEnv` lanza `Error` cuyo mensaje empieza por `Configuración inválida:` si la combinación no está en la tabla.

- [ ] **Step 1: Write the failing test**

En `tests/unit/config.test.ts`, agrega las tres claves a `base` y estos casos. El primero falla porque `parseEnv` todavía ignora `PLAN`.

```ts
const base = {
  DATABASE_URL: 'postgresql://u:p@h/db',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3000',
  APP_URL: 'http://localhost:3000',
  APP_MODE: 'dev',
  FILES_DIR: './files',
  WHATSAPP_PROVIDER: 'fake',
  PLAN: 'max',
  MAX_VENUES: '5',
  MAX_USERS: '20',
}

it('acepta Starter, Plus, Max y dos pasos', () => {
  expect(parseEnv({ ...base, PLAN: 'starter', MAX_VENUES: '1', MAX_USERS: '3' })).toMatchObject({
    PLAN: 'starter',
    MAX_VENUES: 1,
    MAX_USERS: 3,
  })
  expect(parseEnv({ ...base, PLAN: 'plus', MAX_VENUES: '3', MAX_USERS: '8' })).toMatchObject({
    PLAN: 'plus',
    MAX_VENUES: 3,
    MAX_USERS: 8,
  })
  expect(parseEnv(base)).toMatchObject({ PLAN: 'max', MAX_VENUES: 5, MAX_USERS: 20 })
  expect(parseEnv({ ...base, MAX_VENUES: '6', MAX_USERS: '26' })).toMatchObject({
    MAX_VENUES: 6,
    MAX_USERS: 26,
  })
  expect(parseEnv({ ...base, MAX_VENUES: '7', MAX_USERS: '32' })).toMatchObject({
    MAX_VENUES: 7,
    MAX_USERS: 32,
  })
})

it('rechaza un plan o unos topes que no cuadran', () => {
  expect(() => parseEnv({ ...base, PLAN: undefined })).toThrow(/PLAN/)
  expect(() => parseEnv({ ...base, PLAN: 'plus', MAX_VENUES: '3', MAX_USERS: '10' })).toThrow(
    /no cuadra/,
  )
  expect(() => parseEnv({ ...base, MAX_VENUES: '4', MAX_USERS: '20' })).toThrow(/no cuadra/)
  expect(() => parseEnv({ ...base, MAX_VENUES: '6', MAX_USERS: '20' })).toThrow(/no cuadra/)
  expect(() => parseEnv({ ...base, MAX_VENUES: '7', MAX_USERS: '40' })).toThrow(/no cuadra/)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- tests/unit/config.test.ts`

Expected: FAIL. El caso de Starter no ve `PLAN` en el resultado, o el esquema rechaza las claves desconocidas.

- [ ] **Step 3: Write minimal implementation**

En `src/lib/config.ts`, dentro del objeto de Zod, después de `APP_MODE`:

```ts
PLAN: z.enum(['starter', 'plus', 'max']),
MAX_VENUES: z.coerce.number().int().positive(),
MAX_USERS: z.coerce.number().int().positive(),
```

Después de validar Lebytek y antes del `return e`, llama a esta función y, si devuelve un texto, `throw new Error(`Configuración inválida: ${reason}`)`.

```ts
export function planMismatch(plan: 'starter' | 'plus' | 'max', venues: number, users: number): string | null {
  const ok =
    (plan === 'starter' && venues === 1 && users === 3) ||
    (plan === 'plus' && venues === 3 && users === 8) ||
    (plan === 'max' && venues >= 5 && users === 20 + (venues - 5) * 6)
  return ok ? null : `PLAN=${plan} con ${venues} salones y ${users} usuarios no cuadra`
}
```

`parseEnv` sigue siendo la única función que lee `process.env` al importar el módulo. Quien corre la suite en local agrega a su `.env` (sin commitearlo):

```
PLAN=max
MAX_VENUES=5
MAX_USERS=20
```

En `.env.example`, las mismas tres líneas debajo de `APP_MODE`.

En `.github/workflows/ci.yml`, en el `env` de la raíz del workflow (junto a `APP_MODE`):

```yaml
PLAN: max
MAX_VENUES: '5'
MAX_USERS: '20'
```

En `playwright.config.ts`, dentro de `webServer.env`:

```ts
PLAN: 'max',
MAX_VENUES: '5',
MAX_USERS: '20',
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- tests/unit/config.test.ts`

Expected: PASS, incluidos los casos viejos de Lebytek y rehearsal.

- [ ] **Step 5: Commit**

```bash
git add src/lib/config.ts tests/unit/config.test.ts .env.example .github/workflows/ci.yml playwright.config.ts
git commit -m "$(cat <<'EOF'
feat(config): valida el plan y los topes al arrancar

EOF
)"
```

---

### Task 2: Qué enciende cada plan

**Files:**
- Create: `src/lib/plan.ts`
- Create: `tests/unit/plan.test.ts`
- Test: `tests/unit/plan.test.ts`

**Interfaces:**
- Consumes: `planMismatch` no hace falta aquí. Los nombres de plan son los de `Env['PLAN']`.
- Produces:

```ts
export type PlanName = 'starter' | 'plus' | 'max'
export type PlanArea =
  | 'catalog'
  | 'documents'
  | 'appointments'
  | 'cobros'
  | 'commissions'
  | 'expenses'
  | 'reports'
  | 'whatsapp'

export type ResolvedPlan = { name: PlanName; maxVenues: number; maxUsers: number }

export function resolvePlan(raw: { PLAN: PlanName; MAX_VENUES: number; MAX_USERS: number }): ResolvedPlan
export function currentPlan(): ResolvedPlan
export function areaOn(plan: PlanName, area: PlanArea): boolean
export function assertArea(plan: PlanName, area: PlanArea): void
export function venueCapMessage(maxVenues: number): string
export function userCapMessage(maxUsers: number): string
```

`assertArea` lanza `ForbiddenError` de `@/lib/errors`. `currentPlan()` lee `env` de `@/lib/config`.

- [ ] **Step 1: Write the failing test**

`tests/unit/plan.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { areaOn, assertArea, resolvePlan, userCapMessage, venueCapMessage } from '@/lib/plan'

describe('plan', () => {
  it('Starter no enciende áreas de pago formal; Plus enciende ventas; Max enciende operación', () => {
    const areas = [
      'catalog',
      'documents',
      'appointments',
      'cobros',
      'commissions',
      'expenses',
      'reports',
      'whatsapp',
    ] as const
    for (const area of areas) expect(areaOn('starter', area)).toBe(false)
    for (const area of ['catalog', 'documents', 'appointments', 'cobros'] as const) {
      expect(areaOn('plus', area)).toBe(true)
    }
    for (const area of ['commissions', 'expenses', 'reports', 'whatsapp'] as const) {
      expect(areaOn('plus', area)).toBe(false)
      expect(areaOn('max', area)).toBe(true)
    }
  })

  it('assertArea nombra el área', () => {
    expect(() => assertArea('starter', 'documents')).toThrow(/Tu plan no incluye documentos/)
    expect(() => assertArea('starter', 'appointments')).toThrow(/Tu plan no incluye citas/)
    expect(() => assertArea('starter', 'cobros')).toThrow(/Tu plan no incluye Cobros/)
    expect(() => assertArea('plus', 'expenses')).toThrow(/Tu plan no incluye gastos/)
    expect(() => assertArea('plus', 'commissions')).toThrow(/Tu plan no incluye comisiones/)
    expect(() => assertArea('plus', 'reports')).toThrow(/Tu plan no incluye reportes/)
    expect(() => assertArea('plus', 'whatsapp')).toThrow(/Tu plan no incluye avisos de WhatsApp/)
    expect(() => assertArea('plus', 'catalog')).not.toThrow()
  })

  it('resolvePlan copia los topes ya validados', () => {
    expect(resolvePlan({ PLAN: 'max', MAX_VENUES: 7, MAX_USERS: 32 })).toEqual({
      name: 'max',
      maxVenues: 7,
      maxUsers: 32,
    })
  })

  it('los textos del tope usan el número del archivo', () => {
    expect(venueCapMessage(1)).toBe('Tu plan permite 1 salón. Archiva uno para crear otro.')
    expect(userCapMessage(3)).toBe('Tu plan permite 3 usuarios. Archiva uno para crear otro.')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- tests/unit/plan.test.ts`

Expected: FAIL con módulo no encontrado.

- [ ] **Step 3: Write minimal implementation**

`src/lib/plan.ts` con el mapa: Starter vacío; Plus `catalog`, `documents`, `appointments`, `cobros`; Max ese conjunto más `commissions`, `expenses`, `reports`, `whatsapp`. Textos exactos del test. `assertArea` usa `ForbiddenError`. `currentPlan` devuelve `resolvePlan(env)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- tests/unit/plan.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/plan.ts tests/unit/plan.test.ts
git commit -m "$(cat <<'EOF'
feat(plan): define qué áreas enciende cada plan

EOF
)"
```

---

### Task 3: Topes al crear salón o usuario

**Files:**
- Modify: `src/modules/venues/service.ts` (`venuesService.create`)
- Modify: `src/modules/auth-access/service.ts` (`authAccess.createUser`, dentro del `withTx`, antes del `update`)
- Create: `tests/db/plan-caps.test.ts`
- Test: `tests/db/plan-caps.test.ts`

**Interfaces:**
- Consumes: `currentPlan()`, `venueCapMessage`, `userCapMessage`. `ValidationError` de `@/lib/errors`.
- Produces: `venuesService.create` cuenta `venue` con `archivedAt: null` y rechaza si `count >= currentPlan().maxVenues` antes del `create`. `authAccess.createUser` cuenta `user` con `archivedAt: null` (el alta de Better Auth ya insertó la fila: cuenta las demás vigentes y suma 1) y rechaza antes de fijar rol si no cabe. El usuario de Better Auth que no cupo se borra con `prisma.user.delete` para no dejar una cuenta a medias. Lanza `ValidationError` con el texto del tope.

El entorno de la suite es Max 5/20 (Task 1). Este archivo de prueba no puede cambiar `env` ya evaluado. Cuenta contra ese techo: crea 5 salones por el servicio y el sexto falla; crea usuarios hasta 20 vigentes contando al propietario del fixture.

- [ ] **Step 1: Write the failing test**

`tests/db/plan-caps.test.ts`. Usa `truncateAll` de `tests/helpers/db` en `beforeEach`. El contexto propietario es el de `tests/db/venues.test.ts`. El alta de usuario sigue el cuerpo de `tests/db/auth-access.test.ts` (`authAccess.createUser` con correo único). No escribas `enabledModules`.

```ts
it('el sexto salón vigente no cabe en Max 5', async () => {
  for (let i = 0; i < 5; i++) await venuesService.create(owner, { ...base, name: `Salón ${i}` })
  await expect(venuesService.create(owner, { ...base, name: 'De más' })).rejects.toThrow(
    'Tu plan permite 5 salones. Archiva uno para crear otro.',
  )
})

it('un salón archivado libera un lugar', async () => {
  const ids = []
  for (let i = 0; i < 5; i++) ids.push((await venuesService.create(owner, { ...base, name: `S${i}` })).id)
  await venuesService.archive(owner, ids[0]!)
  const extra = await venuesService.create(owner, { ...base, name: 'Hueco' })
  expect(extra.id).toBeTruthy()
})
```

El segundo caso de usuarios: crea el propietario con el mismo helper que `auth-access.test.ts` usa para el dueño, luego 19 usuarios `SELLER`, y el siguiente rechaza con `Tu plan permite 20 usuarios. Archiva uno para crear otro.` Archiva uno y el alta siguiente pasa. Si el helper del dueño no existe como exportación, copia las diez líneas con las que ese archivo crea al propietario y no inventes otro camino.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- tests/db/plan-caps.test.ts`

Expected: FAIL. El sexto salón se crea.

- [ ] **Step 3: Write minimal implementation**

En `venuesService.create`, dentro de `withTx`, antes de `tx.venue.create`:

```ts
const plan = currentPlan()
const venues = await tx.venue.count({ where: { archivedAt: null } })
if (venues >= plan.maxVenues) throw new ValidationError(venueCapMessage(plan.maxVenues))
```

En `authAccess.createUser`, después de comprobar que Better Auth persistió el correo y dentro del `withTx`, antes del `update`:

```ts
const plan = currentPlan()
const others = await tx.user.count({ where: { archivedAt: null, id: { not: id } } })
if (others + 1 > plan.maxUsers) {
  throw new ValidationError(userCapMessage(plan.maxUsers))
}
```

Si esa validación lanza, el `catch` exterior borra la fila `user` recién creada (`prisma.user.delete({ where: { id } })`) y relanza. No borres usuarios que ya existían.

`prisma.venue.create` directo (los fixtures) no pasa por el tope. No lo cambies.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- tests/db/plan-caps.test.ts tests/db/venues.test.ts tests/db/auth-access.test.ts`

Expected: PASS. `venues.test.ts` crea menos de 5 salones por caso.

- [ ] **Step 5: Commit**

```bash
git add src/modules/venues/service.ts src/modules/auth-access/service.ts tests/db/plan-caps.test.ts
git commit -m "$(cat <<'EOF'
feat(plan): el alta de salón y de usuario respeta el tope

EOF
)"
```

---

### Task 4: El servidor deja de leer enabledModules

**Files:**
- Modify: `src/usecases/document-access.ts` (`assertDocumentsOn`)
- Modify: `src/usecases/notifications-module.ts`
- Modify: `src/usecases/poll-reminder.ts`
- Modify: `src/usecases/send-reminder.ts`
- Modify: `src/usecases/schedule-appointment.ts` (primera línea del cuerpo, después de autorizar)
- Modify: `src/usecases/register-expense.ts` (los dos `assertModule`)
- Modify: `src/usecases/void-expense.ts`
- Modify: `src/usecases/pay-commission.ts`
- Modify: `src/usecases/void-commission-payment.ts`
- Modify: `src/usecases/adjust-commission.ts`
- Modify: `src/usecases/register-refund.ts` (después de `authorize`)
- Modify: `src/modules/notifications/queries.ts` (el `ForbiddenError('Módulo apagado')`)
- Modify: `src/modules/notifications/domain/templates.ts` (`CANCEL_REASON_LABEL`)
- Modify: `src/modules/catalog/service.ts` (cada método público, justo después de `authorize`)
- Modify: `src/modules/reports/queries.ts` (primera línea de `fetchMovements`, `fetchContractedSales`, `fetchOperatingResults`, `fetchPendingCollection`, `fetchOccupancy`)
- Modify: `src/modules/reports/export.ts` (`buildExport`, antes de `authorize`)
- Create: `tests/db/plan-gates.test.ts`
- Modify: los tests listados en el paso 3
- Test: `tests/db/plan-gates.test.ts`

**Interfaces:**
- Consumes: `currentPlan`, `assertArea`, `areaOn` de `@/lib/plan`.
- Produces: `notificationsOn(tx)` devuelve `areaOn(currentPlan().name, 'whatsapp')` y ya no lee `settings`. `assertDocumentsOn` llama `assertArea(currentPlan().name, 'documents')`. `sendReminder`, si el área está apagada, cancela con `'PLAN'`. El rótulo de `PLAN` en `CANCEL_REASON_LABEL` es `Tu plan no incluye avisos de WhatsApp`.

`vi.mock` es por archivo. Los casos de plan distinto de Max viven solo en `tests/db/plan-gates.test.ts`. El resto de la suite sigue en Max porque el `.env` de CI es Max: un `enabledModules` en falso ya no apaga nada.

- [ ] **Step 1: Write the failing test**

`tests/db/plan-gates.test.ts`. El mock tiene que leer una variable en el momento de la llamada:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlanName } from '@/lib/plan'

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
```

`beforeEach`: `truncateAll` y `active.name = 'max'`.

Copia el arreglo de `tests/db/expenses-service.test.ts` (salón, admin, `registerExpense`) y espera, con `active.name = 'starter'` y también con `'plus'`:

```ts
await expect(registerExpense(/* mismo input */)).rejects.toMatchObject({
  code: 'FORBIDDEN',
  message: 'Tu plan no incluye gastos',
})
expect(await prisma.expense.count()).toBe(0)
```

Con `active.name = 'max'` el mismo alta inserta una fila.

Copia el arreglo de `tests/db/adjust-commission.test.ts` del caso «módulo apagado» y, en Starter y Plus, espera `Tu plan no incluye comisiones`.

Copia el arreglo de `tests/db/document-access.test.ts` del caso «módulo apagado» y, en Starter, espera `Tu plan no incluye documentos` en la descarga. En Max la descarga no falla por plan.

Copia `scheduleIn` de `tests/db/schedule-appointment.test.ts`. En Starter, `scheduleAppointment` rechaza `Tu plan no incluye citas` y no inserta cita. En Plus, la cita se inserta y `messagesOf` tiene longitud 0. En Max, la cita se inserta y hay mensajes (el comportamiento actual con notificaciones encendidas).

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- tests/db/plan-gates.test.ts`

Expected: FAIL. Starter todavía crea el gasto.

- [ ] **Step 3: Write minimal implementation**

Sustituye cada `assertModule(parseEnabledModules(...), 'documents' | 'expenses' | 'commissions' | 'notifications')` por `assertArea(currentPlan().name, '<área>')` con este mapa: `documents` → `documents`, `expenses` → `expenses`, `commissions` → `commissions`, `notifications` → `whatsapp`. Quita el `select` de `enabledModules` que solo servía para eso.

`notificationsOn` queda así y ya no consulta la base:

```ts
export async function notificationsOn(_tx: Tx): Promise<boolean> {
  return areaOn(currentPlan().name, 'whatsapp')
}
```

`poll-reminder.ts` usa `notificationsOn` o `areaOn`; no lee `enabledModules`.

En `send-reminder.ts` el cancel pasa de `'MODULE_DISABLED'` a `'PLAN'` cuando `notificationsOn` es falso.

En `schedule-appointment.ts`, inmediatamente después de `authorize(ctx, 'appointment.write')` (o la acción que ya usa):

```ts
assertArea(currentPlan().name, 'appointments')
```

Haz lo mismo al inicio de `rescheduleAppointment`, `cancelAppointment`, `updateAppointment`, `closeAppointment` y `changeAppointmentSeller`: si el plan no tiene citas, no se mutan aunque la fila exista.

En `register-refund.ts`, después de `authorize(ctx, 'refund.manage')`:

```ts
assertArea(currentPlan().name, 'cobros')
```

En cada método público de `catalogService`, después de su `authorize`:

```ts
assertArea(currentPlan().name, 'catalog')
```

Primera línea de `fetchMovements`, `fetchContractedSales`, `fetchOperatingResults`, `fetchPendingCollection`, `fetchOccupancy` y de `buildExport`:

```ts
assertArea(currentPlan().name, 'reports')
```

`CANCEL_REASON_LABEL.PLAN = 'Tu plan no incluye avisos de WhatsApp'`. Deja `MODULE_DISABLED` en el mapa por si una fila vieja lo trae.

Borra, no los reescribas en su archivo, estos `it` (su comportamiento nuevo está en `plan-gates.test.ts`):

- `tests/db/expenses-service.test.ts`: «con el módulo apagado rechaza un gasto de salón y no inserta»
- `tests/db/register-expense-event.test.ts`: los dos `it` de módulo apagado
- `tests/db/adjust-commission.test.ts`: «con el módulo de comisiones apagado no inserta»
- `tests/db/document-access.test.ts`: «decisión 5: con el módulo apagado no se descarga ni se reintenta»
- `tests/db/contract-statement.test.ts`: el `it` que espera Forbidden por módulo apagado dentro de «alcance, sistema y módulo apagado». Deja los casos de fuera de alcance y de actor de sistema.
- `tests/db/reminders-send.test.ts`: la parte del `it` que apaga el módulo. Si el `it` también cubre plantilla deshabilitada, separa ese caso y bórralo solo el de módulo.
- `tests/db/reminders-stale.test.ts`: «retryMessage con el módulo de notificaciones apagado → FORBIDDEN»
- `tests/db/message-templates.test.ts`: la expectativa de módulo apagado dentro del `it` de plantillas. Deja el rechazo al administrador y la variable desconocida.
- `tests/db/schedule-appointment.test.ts`: «decisión 3: con notifications apagado la cita se crea sin mensajes ni trabajos»
- `tests/db/home-pending-v7.test.ts`: «con el módulo de documentos apagado el FAILED no aparece». En Max el FAILED sigue apareciendo; el ocultarlo por plan entra en la Task 6.
- `tests/db/receipt-issue.test.ts` y `tests/db/auto-contract.test.ts`: el `it` «con el módulo apagado se emite igual». En Max se sigue emitiendo; el caso Starter (no emitir) es la Task 5.

Quita los `setNotifications(false)` y los `update` de `enabledModules` que solo existían para esos `it`. `tests/helpers/appointments-seed.ts` puede seguir escribiendo el JSON: ya no autoriza.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- tests/db/plan-gates.test.ts tests/db/expenses-service.test.ts tests/db/adjust-commission.test.ts tests/db/document-access.test.ts tests/db/schedule-appointment.test.ts tests/db/reminders-send.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/usecases src/modules/notifications src/modules/catalog/service.ts src/modules/reports/queries.ts src/modules/reports/export.ts tests/db/plan-gates.test.ts tests/db/expenses-service.test.ts tests/db/register-expense-event.test.ts tests/db/adjust-commission.test.ts tests/db/document-access.test.ts tests/db/contract-statement.test.ts tests/db/reminders-send.test.ts tests/db/reminders-stale.test.ts tests/db/message-templates.test.ts tests/db/schedule-appointment.test.ts tests/db/home-pending-v7.test.ts tests/db/receipt-issue.test.ts tests/db/auto-contract.test.ts
git commit -m "$(cat <<'EOF'
feat(plan): las áreas se autorizan con el plan, no con la base

EOF
)"
```

---

### Task 5: Cuenta corta de Starter

**Files:**
- Modify: `src/modules/payments/schemas.ts` (`toPaymentDraft`)
- Modify: `src/usecases/post-payment.ts` (`postPaymentInTx`, `settlePaymentInTx`)
- Modify: `src/usecases/quote-event-line.ts` (`authorizeLineKind` y el cuerpo de `quoteEventLine`)
- Modify: `src/app/(app)/eventos/[id]/payment-fields.tsx`
- Modify: `src/app/(app)/eventos/[id]/event-price-tab.tsx`
- Modify: `src/app/(app)/eventos/[id]/page.tsx` (pasa el plan a precio, abono, devolución, gasto y `overBase`)
- Modify: `src/app/(app)/eventos/[id]/event-detail-view.tsx` (`showSettle`, pestañas, `showDepositWarning`)
- Modify: `src/app/(app)/eventos/[id]/event-header.tsx` (el aviso de anticipo insuficiente)
- Create: `tests/db/starter-account.test.ts`
- Test: `tests/db/starter-account.test.ts`

**Interfaces:**
- Consumes: `currentPlan`, `assertArea`, `areaOn`. `toPaymentDraft(raw, opts?: { skipProof?: boolean })`.
- Produces: con `skipProof: true`, transferencia y depósito no exigen `proofId` y el draft lleva `proofId: null`. `postPaymentInTx` en Starter guarda `POSTED`, no llama `issueReceiptInTx`, y llama `settlePaymentInTx` con `confirmable: false`. `settlePaymentInTx` no inserta el asiento de comisión si `areaOn(plan, 'commissions')` es falso. En Plus y Max el abono de transferencia sigue naciendo `PENDING_REVIEW` con comprobante, y el recibo se emite. En Starter, `quoteEventLine` solo acepta un `BASE` de cantidad 1, fuerza la descripción `Precio del evento`, y autoriza con `event.write` (el Vendedor lo tiene). Un segundo renglón, un `PACKAGE`, un `SERVICE` o un `DISCOUNT` lanzan `ForbiddenError('Tu plan no incluye catálogo')`. Si ya hay un `BASE` vigente y el cobrado es 0, marca `removedAt` en el viejo e inserta el nuevo en la misma transacción. Si el cobrado es mayor que 0, vale `lineChangePolicy` de hoy (motivo de P/A).

El archivo de prueba usa el mismo `vi.mock` de `active` que Task 4. No importes el mock: cópialo. Los dos archivos de prueba no se pisan.

- [ ] **Step 1: Write the failing test**

`tests/db/starter-account.test.ts`, `beforeEach(truncateAll)`.

Con `active.name = 'starter'`, un evento `HOLD` y un abono `TRANSFER` sin `proofId`: el pago queda `POSTED`, no hay `IssuedDocument`, el evento sigue `HOLD` aunque el monto cubra el anticipo de la empresa. El mismo abono en `DRAFT` se rechaza (la regla actual de `assertCanRegisterPayment`). Anular ese `POSTED` con el propietario funciona.

Con `active.name = 'plus'`, el mismo `TRANSFER` sin comprobante lanza `Adjunta el comprobante del abono`.

Con `active.name = 'starter'`, el vendedor agrega un `BASE` y el contratado del evento es ese monto. Un segundo `quoteEventLine` `PACKAGE` rechaza `Tu plan no incluye catálogo`. Volver a mandar un `BASE` con otro monto, sin abonos, deja un solo renglón vigente con el monto nuevo.

Usa los helpers de alta de evento y de abono que ya usan `tests/db/receipt-issue.test.ts` y `tests/db/quote-event-line.test.ts`. No crees un camino paralelo de dinero.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- tests/db/starter-account.test.ts`

Expected: FAIL. La transferencia sin comprobante no se guarda.

- [ ] **Step 3: Write minimal implementation**

`toPaymentDraft`:

```ts
export function toPaymentDraft(raw: PaymentInput, opts?: { skipProof?: boolean }): PaymentDraft {
  const input = parseInput(paymentInputSchema, raw)
  const amount = parseMoney(input.amount)
  if (amount <= 0n) throw new ValidationError('El importe debe ser mayor que cero', 'amount')
  const proofId =
    opts?.skipProof || !requiresProof(input.method) ? null : (input.proofId ?? null)
  if (!opts?.skipProof && requiresProof(input.method) && !proofId) {
    throw new ValidationError('Adjunta el comprobante del abono', 'proofId')
  }
  return { amount, method: input.method, paidOn: input.paidOn ?? null, reference: input.reference || null, note: input.note || null, proofId }
}
```

Estos tres llamadores pasan `{ skipProof: currentPlan().name === 'starter' }`: `src/usecases/register-payment.ts`, `src/usecases/hold-event.ts` y `src/usecases/extend-hold.ts`.

En `postPaymentInTx`, sustituye `const status = initialStatus(draft.method)` por:

```ts
const plan = currentPlan().name
const status = plan === 'starter' ? 'POSTED' : initialStatus(draft.method)
```

El bloque `if (status === 'POSTED')` llama `settlePaymentInTx` con `confirmable: plan !== 'starter'`. `issueReceiptInTx` y `autoIssueContractInTx` solo corren si `areaOn(plan, 'documents')`.

En `settlePaymentInTx`, envuelve el `accrualFor` y el `commissionsService.insert` en `if (areaOn(currentPlan().name, 'commissions'))`.

En `authorizeLineKind`:

```ts
function authorizeLineKind(ctx: Ctx, kind: ParsedAddLine['kind']): void {
  if (currentPlan().name === 'starter') {
    if (kind !== 'BASE') throw new ForbiddenError('Tu plan no incluye catálogo')
    authorize(ctx, 'event.write')
    return
  }
  authorize(ctx, kind === 'BASE' ? 'event.price.free' : 'event.price.catalog')
}
```

Dentro de la transacción de `quoteEventLine`, si el plan es Starter: fuerza `description = 'Precio del evento'` y `quantity = 1`. Si ya existe un `BASE` con `removedAt: null`, y `paymentsService.collectedFor` es 0, haz `update` de ese renglón con `removedAt: new Date()` y sigue con el insert. Si el cobrado es mayor que 0, no borres el renglón a mano: deja que `lineChangePolicy` exija motivo de P/A y, si pasa, entonces marca `removedAt` e inserta, para que nunca queden dos `BASE` vigentes.

En `event-price-tab.tsx`, una prop `singlePrice: boolean`. Si es verdadera, el formulario solo muestra un importe y envía `kind=BASE`, `quantity=1`, `description=Precio del evento`. No muestra paquete, servicio ni descuento. En `payment-fields.tsx`, una prop `requireProof: boolean`. El `ProofField` solo se pinta si `requireProof && requiresProof(method)`. `page.tsx` las calcula con `currentPlan().name === 'starter'`.

Oculta en esa página, cuando el área no está encendida, la pestaña Documentos (`documents`), el bloque de devolución (`cobros`) y el gasto del evento (`expenses`). La pestaña de abonos se queda: es la cuenta corta.

En `event-detail-view.tsx`, `showSettle` exige además `areaOn(currentPlan().name, 'documents')`, para que Starter no diga «Liquidar antes del …». En `page.tsx`, `overBase` solo se pasa si `areaOn(currentPlan().name, 'commissions')`. En `event-header.tsx`, el aviso de anticipo insuficiente solo se pinta si llega una prop `showDepositWarning`, y `event-detail-view.tsx` la pone en `areaOn(currentPlan().name, 'cobros')`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- tests/db/starter-account.test.ts tests/db/quote-event-line.test.ts tests/db/receipt-issue.test.ts`

Expected: PASS. Los casos de Plus/Max de recibo y cotización no cambian de resultado.

- [ ] **Step 5: Commit**

```bash
git add src/modules/payments/schemas.ts src/usecases/post-payment.ts src/usecases/quote-event-line.ts src/app/(app)/eventos tests/db/starter-account.test.ts
git commit -m "$(cat <<'EOF'
feat(plan): Starter cobra en el evento sin catálogo ni recibo

EOF
)"
```

---

### Task 6: Pantallas según el plan

**Files:**
- Modify: `src/components/shell/more-items.ts`
- Modify: `src/components/shell/nav.ts` (`navItems` ya recibe `cobros`)
- Modify: `src/app/(app)/layout.tsx`
- Modify: `tests/unit/more-items.test.ts`
- Modify: `src/app/(app)/cobros/page.tsx`
- Modify: `src/app/(app)/reportes/page.tsx`
- Modify: `src/app/(app)/comisiones/page.tsx`
- Modify: `src/app/(app)/mensajes/page.tsx`
- Modify: `src/app/(app)/citas/page.tsx`
- Modify: `src/app/(app)/(v0)/configuracion/catalogo/page.tsx`
- Modify: `src/app/(app)/(v0)/configuracion/plantillas-whatsapp/page.tsx`
- Modify: `src/app/(app)/(v0)/configuracion/config-items.ts`
- Modify: `src/app/(app)/(v0)/configuracion/apariencia/appearance-form.tsx`
- Modify: `src/modules/appearance/service.ts` (`save` y `reset`)
- Modify: `src/app/(app)/(v0)/configuracion/politicas/policies-form.tsx`
- Modify: `src/app/(app)/(v0)/configuracion/politicas/page.tsx`
- Modify: `src/app/(app)/(v0)/configuracion/empresa/page.tsx`
- Modify: `src/app/(app)/(v0)/inicio/page.tsx`
- Modify: `src/app/(app)/(v0)/inicio/pending.ts`
- Test: `tests/unit/more-items.test.ts`

**Interfaces:**
- Consumes: `currentPlan`, `areaOn`, `PlanName`.
- Produces: `moreItems(ctx, plan: PlanName)`. Citas si `areaOn(plan, 'appointments')`. Reportes si `areaOn(plan, 'reports')` y `can(ctx, 'report.read')`. Mensajes si `areaOn(plan, 'whatsapp')` y `can(ctx, 'message.manage')`. Comisiones si `areaOn(plan, 'commissions')` y `canSeeCommissions(ctx)`. Configuración si `can(ctx, 'settings.manage')`. `layout.tsx` deja de llamar `appearanceQueries.getModules`. Cobros en la barra solo si `can(ctx, 'cash.read') && areaOn(plan, 'cobros')`.

- [ ] **Step 1: Write the failing test**

Sustituye en `tests/unit/more-items.test.ts` el argumento de módulos por un `PlanName`. Casos:

```ts
expect(moreItems(owner, 'starter').map((i) => i.id)).toEqual(['configuracion'])
expect(moreItems(owner, 'plus').map((i) => i.id)).toEqual(['citas', 'configuracion'])
expect(moreItems(owner, 'max').map((i) => i.id)).toEqual([
  'citas',
  'reportes',
  'mensajes',
  'comisiones',
  'configuracion',
])
expect(moreItems(seller, 'max').map((i) => i.id)).not.toContain('reportes')
```

Ajusta `owner` y `seller` a los `Ctx` que el archivo ya construye. Si el vendedor de Max ve «Comisiones» por `commission.read.own`, el `toEqual` del propietario es el que fija el orden; el del vendedor solo afirma que no está Reportes.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- tests/unit/more-items.test.ts`

Expected: FAIL. La firma sigue pidiendo `modules`.

- [ ] **Step 3: Write minimal implementation**

Implementa `moreItems` como dice Interfaces. `layout.tsx`:

```ts
const plan = currentPlan().name
more={moreItems(ctx, plan)}
cobros={can(ctx, 'cash.read') && areaOn(plan, 'cobros')}
```

Cada página de la lista, antes de cargar datos, si el área está apagada: `notFound()`.

| Página | Área |
|---|---|
| `/cobros` | `cobros` |
| `/reportes` | `reports` |
| `/comisiones` | `commissions` |
| `/mensajes` | `whatsapp` |
| `/citas` | `appointments` |
| `/configuracion/catalogo` | `catalog` |
| `/configuracion/plantillas-whatsapp` | `whatsapp` |

`config-items.ts` exporta `configItems(plan: PlanName): ConfigItem[]`. Siempre: Empresa, Apariencia, Políticas, Salones, Equipo. Catálogo si `catalog`. Plantillas de WhatsApp si `whatsapp`. La pista de Apariencia queda `Color, logo y esquema`. El hub de configuración usa esa función.

`appearance-form.tsx`: borra el `fieldset` «Módulos». `appearanceService.save` deja de recibir `modulesRaw` y no llama `writeModules`. `reset` no escribe `enabledModules` ni el segundo `audit` de Settings por módulos. El formulario de guardar deja de mandar los hidden de módulos. Actualiza `tests/db/appearance.test.ts`: quita los `it` que esperan que `setModules` cambie lo que el menú autoriza. Si `setModules` se queda exportado y sin llamadores de pantalla, bórralo junto con `parseModules` solo si ningún test lo importa; si un test de logo llama `save` con el argumento de módulos, quita ese argumento.

`policies-form.tsx` recibe `showSales: boolean`. Si es falso, no pinta anticipo, días para liquidar ni descuento. `page.tsx` pasa `showSales={areaOn(currentPlan().name, 'catalog')}`. El parse del form, cuando `showSales` es falso, no lee esos campos y no los manda al servicio: el update de políticas en Starter solo escribe `holdHours`. Mira `src/modules/settings/service.ts` y, si el update exige el resto, parte el input para que horas solas sean válidas sin tocar el anticipo guardado.

`empresa/page.tsx` pinta `DocumentSettingsForm` solo si `areaOn(currentPlan().name, 'documents')`.

`inicio/page.tsx`: «Cobros del mes» solo con `cash.read` y `cobros`. «Flujo neto del mes» y «Pendiente a 30 días» solo con `reports`. El enlace «Agendar cita» y la sección de próximas citas solo con `appointments`. `pending.ts` arma la lista así:

- apartado vencido con abono: siempre (la cuenta corta también lo tiene)
- abonos por revisar, anticipo insuficiente: solo `cobros`
- PDF fallido: solo `documents`
- comisión sobre la base: solo `commissions`
- mensajes inciertos: solo `whatsapp`

No leas `enabledModules` en `pending.ts`.

`cobros/page.tsx`: `expensesOn = areaOn(currentPlan().name, 'expenses')`. Quita `getModules`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- tests/unit/more-items.test.ts tests/unit/nav.test.ts`

Run: `pnpm test:db -- tests/db/appearance.test.ts tests/db/home-pending-v7.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/shell/more-items.ts src/components/shell/nav.ts src/app tests/unit/more-items.test.ts src/modules/appearance/service.ts tests/db/appearance.test.ts
git commit -m "$(cat <<'EOF'
feat(plan): la navegación y la configuración siguen el plan

EOF
)"
```

---

### Task 7: Instalación, spec y catálogo

**Files:**
- Modify: `scripts/ops/.env.template`
- Modify: `scripts/ops/install.sh`
- Modify: `scripts/ops/ci-smoke.sh`
- Modify: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (D-24, la fila de no-objetivos de planes comerciales, la tabla de revisión: una fila r9 con fecha 2026-10-28)
- Modify: `docs/decisions.md` (fila D-24)
- Modify: `docs/funciones/configuracion.md` (CFG-RN-20 y CFG-RN-21)
- Modify: `docs/producto/lo-que-no-hace.md` (la frase de planes comerciales)
- Test: `pnpm docs:check`

**Interfaces:**
- Consumes: la tabla de topes de Task 1 y el párrafo «Texto que sustituye a D-24» del diseño.
- Produces: `install.sh` sigue siendo `install.sh <directorio> <imagen> <app_url> [app_mode]`. Exige en el entorno `PLAN`, `MAX_VENUES` y `MAX_USERS`. Si faltan, sale 1 con `Falta PLAN` (o la variable que falte) y no escribe `.env`. Sustituye en la plantilla `__PLAN__`, `__MAX_VENUES__` y `__MAX_USERS__`. No revalida la tabla en bash: el proceso Node ya no arranca si no cuadra, y el healthcheck de install falla.

- [ ] **Step 1: Write the failing check**

No hay test de Node para el bash. El fallo observable es `ci-smoke` o una lectura: la plantilla todavía no tiene `PLAN=`.

Agrega a `scripts/ops/.env.template`, debajo de `APP_MODE`:

```
PLAN=__PLAN__
MAX_VENUES=__MAX_VENUES__
MAX_USERS=__MAX_USERS__
```

- [ ] **Step 2: Confirm the template is incomplete until install substitutes**

Run: `grep -n PLAN scripts/ops/.env.template`

Expected: una línea `PLAN=__PLAN__`.

- [ ] **Step 3: Write minimal implementation**

Al inicio de `install.sh`, después de `set -euo pipefail`:

```bash
: "${PLAN:?Falta PLAN}"
: "${MAX_VENUES:?Falta MAX_VENUES}"
: "${MAX_USERS:?Falta MAX_USERS}"
```

En el `sed` que hoy sustituye `__VERSION__` y compañía, agrega `-e "s|__PLAN__|$PLAN|g" -e "s|__MAX_VENUES__|$MAX_VENUES|g" -e "s|__MAX_USERS__|$MAX_USERS|g"`.

En `scripts/ops/ci-smoke.sh`, las dos llamadas quedan:

```bash
PLAN=max MAX_VENUES=5 MAX_USERS=20 "$ROOT/scripts/ops/install.sh" "$WORK/a" "$IMAGE" http://127.0.0.1:3100 rehearsal
PLAN=max MAX_VENUES=5 MAX_USERS=20 "$ROOT/scripts/ops/install.sh" "$WORK/b" "$IMAGE" http://127.0.0.1:3101 rehearsal
```

En el spec de producto, sustituye el bullet D-24 por el párrafo citado en el diseño, sección «Texto que sustituye a D-24». En la lista de no-objetivos, la frase de planes comerciales pasa a: el plan vive en el `.env` de cada instalación; dentro de la aplicación no se cobra ni se administra la suscripción. Añade la fila r9 en la tabla de revisiones del spec: planes por instalación, D-24. En `docs/decisions.md`, la fila D-24 dice que el plan y los topes están en el `.env`, el Propietario no enciende áreas, y no hay cobro dentro de la app.

En `docs/funciones/configuracion.md`, CFG-RN-20 y CFG-RN-21 dejan de decir que el Propietario apaga cuatro módulos en Apariencia. Dicen: el plan de la instalación (Starter, Plus, Max) enciende las áreas de la tabla del diseño; Apariencia ya no tiene interruptores; bajar de plan oculta y rechaza, sin borrar. En `docs/producto/lo-que-no-hace.md`, la misma idea en una frase: no hay panel de suscripciones; el plan lo fija quien opera el servidor.

- [ ] **Step 4: Run the checks**

Run: `pnpm docs:check`

Run: `bash -n scripts/ops/install.sh && bash -n scripts/ops/ci-smoke.sh`

Expected: ambos exit 0. `docs:check` en verde.

- [ ] **Step 5: Commit**

```bash
git add scripts/ops/.env.template scripts/ops/install.sh scripts/ops/ci-smoke.sh docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md docs/decisions.md docs/funciones/configuracion.md docs/producto/lo-que-no-hace.md
git commit -m "$(cat <<'EOF'
docs(plan): el plan de cada instalación queda en el spec

EOF
)"
```

---

## Self-review

Cobertura del diseño: archivo y tabla (Task 1), áreas (Task 2), topes y archivado (Task 3), rechazo en servidor y motivo `PLAN` (Task 4), cuenta Starter y subida a Plus en los mismos `Payment` y `BASE` (Task 5), navegación, Inicio, Políticas, Empresa y Apariencia (Task 6), install y D-24 (Task 7). Fuera, como el diseño: onboarding, tarifa, soporte, Google Calendar, borrar la columna.

Los tests viejos de «módulo apagado» se borran en Task 4 porque el flag de la base ya no autoriza. Su reemplazo es `plan-gates.test.ts` y `starter-account.test.ts`.

`currentPlan()` lee `env` congelado al importar. Por eso la suite corre en Max y solo los archivos con `vi.mock` ven Starter o Plus. No hay un setter global.
