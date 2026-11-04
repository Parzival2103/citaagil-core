# Semilla y vaciado de desarrollo — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un solo camino `pnpm wipe:local` / `pnpm seed:local -- --profile …` que vacíe duro o siembre datos sintéticos creíbles (historial relativo a hoy + capa viva) en desarrollo, y en staging solo con flag explícito.

**Architecture:** Biblioteca en `src/seed/` (entra en la imagen, para que V9 la reutilice) con guardias de entorno, perfiles (`empty` | `smoke` | `metrics` | `full`) y flags, y entradas delgadas en `scripts/dev/`. Wipe → base → historial (Prisma + SQL de `tstzrange` para ocupaciones) → vivo (casos de uso). El generador de calendario y nombres es puro y se prueba sin BD.

**Tech Stack:** Node 22+, `tsx`, Prisma 7.10.0, Vitest (unit sin BD; db solo donde haga falta), `sharp` para PNG mínimo. Sin dependencias nuevas. Tiempo solo con `src/lib/time`. Dinero en `bigint` centavos.

**Spec:** `docs/superpowers/specs/2026-10-29-seed-dev-wipe-design.md` (revisado el 2026-11-02).

> **Revisión del 2026-11-02 (coordinador).** El plan se escribió antes de que V8 entrara en `main`. Cambios: el código pasa de `scripts/dev/seed/` a `src/seed/`; `scripts/dev/seed-local.ts` se **crea** (nunca existió, aunque `package.json` ya declara `seed:local`); el vaciado deja la instalación como recién creada (borra las marcas del asistente y el bloqueo de zona, políticas a los valores de fábrica del schema, plantillas de WhatsApp a sus textos); la base marca el asistente como hecho; la lista de tablas a vaciar se deduce de la base como en `tests/helpers/db.ts`. Ninguna casilla estaba marcada: se ejecuta desde la Task 1.

> **Cierre del 2026-11-03 (coordinador).** DeepSeek ejecutó las Tasks 1–8 desde una rama cortada de un `main` anterior, con la versión previa de este plan (código en `scripts/dev/seed/`, vaciado con valores escritos a mano, sin marcas del asistente). El coordinador lo alineó con esta revisión en la rama `cursor/semilla`: movió el código a `src/seed/`, reescribió el vaciado (tablas deducidas, marcas y bloqueo de zona borrados, políticas del schema, plantillas a sus textos), la base pone las marcas, el historial bloquea la zona, la comprobación final revisa las marcas y `full` tiene prueba propia. Registro en `docs/status.md`.

## Global Constraints

- Solo herramientas de entorno. No cambia reglas de negocio ni CA. Respeta V8: solo escribe o borra `Company.onboardingConfirmedAt` y `Settings.policiesConfirmedAt`, y la base las escribe por `settingsService` con `{ confirmOnboarding: true }`.
- Guardia: `APP_MODE=dev` + base `citaagil_dev` OK; `APP_MODE=rehearsal` exige `--i-know-this-is-staging`; cualquier otra cosa aborta.
- `SEED_PASSWORD` ≥ 10 cuando el perfil crea/resetea usuarios. `SEED_OWNER_EMAIL` opcional.
- Fechas relativas a la corrida (zona de `Company.timeZone`, default `America/Tijuana`). Nunca fechas fijas de calendario.
- Historial: escritura directa (Prisma/SQL). Vivo: casos de uso. No exponer backdate en la app.
- Un solo Propietario conservado; el resto de usuarios `@citaagil.local` se recrean.
- `src/seed/` no se importa desde la app (`src/app`, `src/modules`, `src/usecases`): solo desde `scripts/dev/` y, en V9, desde `src/cli`. `runSeed` no lee `process.argv` ni llama a `process.exit`.
- Sin migración: la semilla no cambia el schema.
- Commits `feat|fix|test|docs(scope): …` solo de la tarea. No secretos.
- No importar el dump legacy; solo el diccionario versionado en repo.
- Densidad orientativa del diseño: alta 22–28, media 14–18, baja 8–12 eventos/mes. Si una corrida `metrics` supera ~3 min en máquina típica, el ejecutor puede bajar un factor `DENSITY_SCALE=0.5` documentado en el código del generador (constante, no flag nuevo salvo que haga falta).

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `src/seed/cli.ts` | Parse de args |
| `src/seed/guard.ts` | Detección de entorno y abortos |
| `src/seed/rng.ts` | RNG con `--seed` |
| `src/seed/names.ts` | Pilas, apellidos, conceptos de gasto, teléfonos MX |
| `src/seed/calendar.ts` | Meses relativos, curva de densidad, fechas de evento/abono |
| `src/seed/password.ts` | `SEED_PASSWORD` |
| `src/seed/wipe.ts` | Vaciado a instalación recién creada |
| `src/seed/base.ts` | Salones, catálogo, equipo, asistente hecho |
| `src/seed/history.ts` | Eventos/abonos/gastos/ocupaciones/comisiones del pasado |
| `src/seed/live.ts` | Capa viva vía casos de uso |
| `src/seed/assert.ts` | Conteos mínimos al final |
| `src/seed/index.ts` | `runSeed(args)` compartido (V9 lo reutiliza) |
| `scripts/dev/seed-local.ts` | **Nuevo.** Entrada `seed:local`: lee argv, llama `runSeed`, fija el código de salida |
| `scripts/dev/wipe-local.ts` | **Nuevo.** Entrada `wipe:local` → perfil `empty` |
| `package.json` | `seed:local` ya existe; agregar `wipe:local` |
| `tests/unit/seed-*.test.ts` | Guard, calendar, names, cli parse |
| `docs/tecnica/operacion.md` | Cómo usar wipe/seed (y aviso staging) |

---

### Task 1: CLI, guardias y RNG

**Files:**
- Create: `src/seed/cli.ts`
- Create: `src/seed/guard.ts`
- Create: `src/seed/rng.ts`
- Create: `tests/unit/seed-cli.test.ts`
- Create: `tests/unit/seed-guard.test.ts`

**Interfaces:**
- Produces:
  - `export type SeedProfile = 'empty' | 'smoke' | 'metrics' | 'full'`
  - `export type SeedArgs = { profile: SeedProfile; months: number; seed: number; noWipe: boolean; stagingOk: boolean }`
  - `export function parseSeedArgs(argv: string[]): SeedArgs` — sin `--profile` lanza `Error` con `/--profile/`.
  - `export type SeedEnvKind = 'dev' | 'staging' | 'forbidden'`
  - `export function detectSeedEnv(input: { appMode: string | undefined; databaseUrl: string | undefined }): { kind: SeedEnvKind; dbName: string }`
  - `export function assertSeedAllowed(env: ReturnType<typeof detectSeedEnv>, stagingOk: boolean): void`
  - `export function createRng(seed: number): { next(): number; int(min: number, max: number): number; pick<T>(xs: readonly T[]): T }`

- [x] **Step 1: Write the failing tests**

```ts
// tests/unit/seed-cli.test.ts
import { describe, expect, it } from 'vitest'
import { parseSeedArgs } from '@/seed/cli'

describe('parseSeedArgs', () => {
  it('exige --profile', () => {
    expect(() => parseSeedArgs([])).toThrow(/--profile/)
  })
  it('lee perfil, months, seed, flags', () => {
    expect(
      parseSeedArgs([
        '--profile',
        'metrics',
        '--months',
        '6',
        '--seed',
        '42',
        '--no-wipe',
        '--i-know-this-is-staging',
      ]),
    ).toEqual({
      profile: 'metrics',
      months: 6,
      seed: 42,
      noWipe: true,
      stagingOk: true,
    })
  })
  it('defaults: months 7, seed 1, noWipe false', () => {
    expect(parseSeedArgs(['--profile', 'smoke'])).toMatchObject({
      profile: 'smoke',
      months: 7,
      seed: 1,
      noWipe: false,
      stagingOk: false,
    })
  })
})
```

```ts
// tests/unit/seed-guard.test.ts
import { describe, expect, it } from 'vitest'
import { assertSeedAllowed, detectSeedEnv } from '@/seed/guard'

describe('detectSeedEnv', () => {
  it('acepta dev + citaagil_dev', () => {
    expect(
      detectSeedEnv({
        appMode: 'dev',
        databaseUrl: 'postgresql://u:p@localhost:5432/citaagil_dev',
      }),
    ).toEqual({ kind: 'dev', dbName: 'citaagil_dev' })
  })
  it('marca rehearsal como staging', () => {
    expect(
      detectSeedEnv({
        appMode: 'rehearsal',
        databaseUrl: 'postgresql://u:p@db:5432/citaagil',
      }).kind,
    ).toBe('staging')
  })
  it('prohíbe prod u otra base en modo raro', () => {
    expect(
      detectSeedEnv({
        appMode: 'prod',
        databaseUrl: 'postgresql://u:p@db:5432/citaagil',
      }).kind,
    ).toBe('forbidden')
  })
})

describe('assertSeedAllowed', () => {
  it('deja pasar staging solo con flag', () => {
    const st = detectSeedEnv({
      appMode: 'rehearsal',
      databaseUrl: 'postgresql://u:p@db:5432/citaagil',
    })
    expect(() => assertSeedAllowed(st, false)).toThrow(/i-know-this-is-staging/)
    expect(() => assertSeedAllowed(st, true)).not.toThrow()
  })
})
```

- [x] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- tests/unit/seed-cli.test.ts tests/unit/seed-guard.test.ts`

Expected: FAIL (módulos ausentes).

- [x] **Step 3: Implement cli, guard, rng**

`parseSeedArgs`: recorrer `argv`; ignorar un `--` suelto (pnpm lo reenvía en `pnpm seed:local -- --profile …`); valores desconocidos → `Error` con el flag. `months` entero ≥ 1. `seed` entero. Agregar a la prueba un caso con `['--', '--profile', 'smoke']`.

`detectSeedEnv`: parsear pathname de `DATABASE_URL`; `appMode === 'dev' && dbName === 'citaagil_dev'` → `dev`; `appMode === 'rehearsal'` → `staging`; resto → `forbidden`.

`createRng`: mulberry32 o xorshift32 a partir de `seed`; `int` inclusivo; `pick` falla si array vacío.

- [x] **Step 4: Run tests to verify they pass**

Run: `pnpm test -- tests/unit/seed-cli.test.ts tests/unit/seed-guard.test.ts`

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add src/seed/cli.ts src/seed/guard.ts src/seed/rng.ts \
  tests/unit/seed-cli.test.ts tests/unit/seed-guard.test.ts
git commit -m "feat(seed): CLI, guardias de entorno y RNG"
```

---

### Task 2: Calendario relativo, densidad y nombres

**Files:**
- Create: `src/seed/calendar.ts`
- Create: `src/seed/names.ts`
- Create: `tests/unit/seed-calendar.test.ts`
- Create: `tests/unit/seed-names.test.ts`

**Interfaces:**
- Consumes: `createRng` de Task 1; `addLocalDays` / `instantToLocal` de `@/lib/time`.
- Produces:
  - `export type DensityBand = 'high' | 'mid' | 'low'`
  - `export function densityForMonth(monthIndex: number /* 1-12 */): DensityBand`
  - `export function eventsPerMonth(band: DensityBand, rng: ReturnType<typeof createRng>, scale?: number): number` — high 22–28, mid 14–18, low 8–12, luego `Math.max(1, round(n * scale))` con `scale` default `1`.
  - `export function buildHistoryMonths(opts: { todayLocalDate: string; monthsBack: number; timeZone: string }): { yearMonth: string; band: DensityBand }[]` — `todayLocalDate` es `YYYY-MM-DD`; genera `monthsBack` meses hacia atrás **incluyendo** el mes de `today` como el más reciente del historial pasado (días ≤ hoy).
  - `export function pickEventDateInMonth(yearMonth: string, rng: …, todayLocalDate: string): string` — día aleatorio del mes, si el mes es el actual entonces día ≤ hoy.
  - `export function paymentSchedule(opts: { createdLocal: string; eventDate: string; totalCents: bigint; rng: … }): { paidAtLocal: string; amountCents: bigint; reference: string }[]` — 2–4 abonos que suman `totalCents`, fechas entre created y event, montos redondos (múltiplos de 50_00n cuando quepa).
  - `export const GIVEN_NAMES: readonly string[]`, `export const FAMILY_NAMES: readonly string[]`, `export const EXPENSE_CONCEPTS: readonly string[]`
  - `export function personName(rng): string`, `export function mxPhone(rng, used: Set<string>): string` — 10 dígitos, no colisiona.

Nombres: ≥ 40 pilas y ≥ 40 apellidos inspirados en etiquetas tipo «Omar», «Violeta», «Coronado», «Ibarra», «García» (mezclables). Conceptos ≥ 20: limpieza, químicos, internet, decoración, cloro, etc. **Sin** teléfonos ni correos del dump real.

- [x] **Step 1: Write the failing tests**

```ts
// tests/unit/seed-calendar.test.ts
import { describe, expect, it } from 'vitest'
import { buildHistoryMonths, densityForMonth, eventsPerMonth, paymentSchedule } from '@/seed/calendar'
import { createRng } from '@/seed/rng'

it('junio y diciembre son high; febrero mid o low', () => {
  expect(densityForMonth(6)).toBe('high')
  expect(densityForMonth(12)).toBe('high')
  expect(['mid', 'low']).toContain(densityForMonth(2))
})

it('eventsPerMonth respeta bandas', () => {
  const rng = createRng(1)
  const n = eventsPerMonth('high', rng)
  expect(n).toBeGreaterThanOrEqual(22)
  expect(n).toBeLessThanOrEqual(28)
})

it('buildHistoryMonths es relativo a today', () => {
  const months = buildHistoryMonths({
    todayLocalDate: '2026-10-29',
    monthsBack: 3,
    timeZone: 'America/Tijuana',
  })
  expect(months.map((m) => m.yearMonth)).toEqual(['2026-08', '2026-09', '2026-10'])
})

it('paymentSchedule suma el total y cae en el rango', () => {
  const rng = createRng(7)
  const parts = paymentSchedule({
    createdLocal: '2026-01-10',
    eventDate: '2026-03-15',
    totalCents: 10_000_00n,
    rng,
  })
  expect(parts.length).toBeGreaterThanOrEqual(2)
  expect(parts.reduce((s, p) => s + p.amountCents, 0n)).toBe(10_000_00n)
  for (const p of parts) {
    expect(p.paidAtLocal >= '2026-01-10').toBe(true)
    expect(p.paidAtLocal <= '2026-03-15').toBe(true)
  }
})

it('--seed fijo reproduce conteos', () => {
  const a = eventsPerMonth('mid', createRng(42))
  const b = eventsPerMonth('mid', createRng(42))
  expect(a).toBe(b)
})
```

```ts
// tests/unit/seed-names.test.ts
import { describe, expect, it } from 'vitest'
import { FAMILY_NAMES, GIVEN_NAMES, mxPhone, personName } from '@/seed/names'
import { createRng } from '@/seed/rng'

it('tiene espectro amplio', () => {
  expect(GIVEN_NAMES.length).toBeGreaterThanOrEqual(40)
  expect(FAMILY_NAMES.length).toBeGreaterThanOrEqual(40)
})

it('teléfonos únicos de 10 dígitos', () => {
  const rng = createRng(3)
  const used = new Set<string>()
  for (let i = 0; i < 30; i++) {
    const p = mxPhone(rng, used)
    expect(p).toMatch(/^\d{10}$/)
    used.add(p)
  }
  expect(used.size).toBe(30)
})

it('personName mezcla pila y apellido', () => {
  const n = personName(createRng(9))
  expect(n.split(' ').length).toBeGreaterThanOrEqual(2)
})
```

- [x] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- tests/unit/seed-calendar.test.ts tests/unit/seed-names.test.ts`

Expected: FAIL.

- [x] **Step 3: Implement calendar + names**

Curva sugerida (fija en código):  
`high`: 5,6,7,8,11,12 · `mid`: 3,4,9,10 · `low`: 1,2.  
Ajusta solo si un test de banda lo exige.

`mxPhone`: prefijos mexicanos plausibles `55`/`33`/`664`/`686` + dígitos del RNG; reintentar si está en `used`.

- [x] **Step 4: Run tests to verify they pass**

Run: `pnpm test -- tests/unit/seed-calendar.test.ts tests/unit/seed-names.test.ts`

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add src/seed/calendar.ts src/seed/names.ts \
  tests/unit/seed-calendar.test.ts tests/unit/seed-names.test.ts
git commit -m "feat(seed): calendario relativo, densidad y diccionario de nombres"
```

---

### Task 3: Wipe duro

**Files:**
- Create: `src/seed/wipe.ts`
- Create: `src/seed/password.ts` — lee `SEED_PASSWORD`, falla si tiene menos de 10 caracteres
- Modify: (ningún schema)
- Test: `tests/db/seed-wipe.test.ts` (proyecto db)

**Interfaces:**
- Consumes: `prisma` de `@/lib/db`
- Produces:
  - `export async function requireSeedPassword(): Promise<string>`
  - `export async function findKeptOwner(email?: string): Promise<{ id: string; name: string; email: string; role: string }>`
  - `export async function wipeHard(ownerId: string): Promise<void>` — deja la instalación como recién creada, conservando la fila `company` (nombre, datos fiscales, logo, color, tema) y al Propietario.

Pasos de `wipeHard`, en una sola conexión:

1. **Truncate deducido, no a mano.** Igual que `truncateAll` de `tests/helpers/db.ts`: leer `pg_tables` del esquema `public` y truncar con `RESTART IDENTITY CASCADE` todas **excepto** `_prisma_migrations`, `document_templates`, `message_templates`, `company`, `settings`, `user`, `account` y `worker_heartbeats`. Así entran solas las tablas nuevas (y `audit_log`, `session`, `verification`, `venues`, `packages`, `services`). Una tabla nueva que deba conservarse se agrega a la lista de excepciones con un comentario.
2. `DELETE FROM "user" WHERE id <> $ownerId` (`account` cae en cascada).
3. Empresa: `onboardingConfirmedAt = null` y `timeZoneLockedAt = null`. Nada más.
4. Políticas a fábrica: borrar la fila `settings` y llamar `settingsService.ensureDefaults()`, que la recrea con los defaults del schema (48 h, 20 %, 14 días, 5 %, módulos encendidos, `policiesConfirmedAt` nulo). No escribir los valores a mano: el schema es la única fuente.
5. Plantillas de WhatsApp a `MESSAGE_TEMPLATE_DEFAULTS` (`@/modules/notifications/domain/templates`), como hace `truncateAll`.

`findKeptOwner(email?)`: con `email`, el OWNER con ese correo; sin él, el único OWNER cuyo correo no termina en `@citaagil.local`. Cero o más de uno → `Error` que pide `SEED_OWNER_EMAIL`.

- [x] **Step 1: Write the failing db test**

```ts
// tests/db/seed-wipe.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
// helpers existentes del proyecto db para owner/venues si los hay;
// si no, crear owner mínimo en beforeAll y limpiar en afterAll.

describe('wipeHard', () => {
  it('deja company + un owner y cero eventos/clientes/paquetes', async () => {
    // Arrange: resetScheduling() + un evento, un paquete, empresa y políticas confirmadas,
    // zona bloqueada, holdHours 24 y una plantilla editada
    // Act: await wipeHard(ownerId)
    // Assert:
    expect(await prisma.event.count()).toBe(0)
    expect(await prisma.customer.count()).toBe(0)
    expect(await prisma.package.count()).toBe(0)
    expect(await prisma.venue.count()).toBe(0)
    expect(await prisma.user.count()).toBe(1)
    const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    expect(company.name).toBe('Villa') // se conserva
    expect(company.onboardingConfirmedAt).toBeNull()
    expect(company.timeZoneLockedAt).toBeNull()
    const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    expect(settings.holdHours).toBe(48)
    expect(settings.depositRuleValue).toBe(2000n)
    expect(settings.policiesConfirmedAt).toBeNull()
    expect(await needsOnboarding(owner)).toBe(true)
  })
  it('sin SEED_OWNER_EMAIL y con dos propietarios reales, aborta', async () => { /* … */ })
})
```

El arrange usa los helpers que ya existen: `resetScheduling`, `seedVenue`, `seedEvent`, `owner` de `tests/helpers/scheduling-seed`, y `settingsService.updateCompany` / `updateSettings` con `{ confirmOnboarding: true }` como `tests/db/onboarding-progress.test.ts`.

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- tests/db/seed-wipe.test.ts`

Expected: FAIL (módulo ausente o wipe no borra packages/venues).

- [x] **Step 3: Implement wipe + password**

Partir de `truncateAll` en `tests/helpers/db.ts` (misma consulta a `pg_tables`), con la lista de excepciones de arriba. No importar `tests/` desde `src/`: copiar la consulta.

- [x] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- tests/db/seed-wipe.test.ts`

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add src/seed/wipe.ts src/seed/password.ts tests/db/seed-wipe.test.ts
git commit -m "feat(seed): vaciado deja la instalación como recién creada"
```

---

### Task 4: Capa base (salones, catálogo, equipo)

**Files:**
- Create: `src/seed/base.ts`
- Test: `tests/db/seed-base.test.ts`

**Interfaces:**
- Consumes: `wipeHard`, `requireSeedPassword`; servicios existentes: `authAccess.createUser` / `authAccess.setVenueAssignments` y `updateUserCommission` (`src/modules/auth-access/service.ts`), `venuesService.create`, `catalogService.createPackage` / `createService`, `settingsService.updateCompany` / `updateSettings`. `Ctx` de usuario Propietario armado como en `tests/helpers/scheduling-seed` (`owner`).
- Produces:
  - `export type SeedBase = { owner: Ctx; admin: Ctx; sellers: Ctx[]; venues: { jardinId: string; terrazaId: string }; packageIds: string[]; serviceIds: string[]; timeZone: string }`
  - `export async function seedBase(opts: { ownerRow: …; password: string }): Promise<SeedBase>`

Comportamiento:
1. Crear/actualizar 2 venues: «Jardín del Lago» (FULL_DAY, capacity 150) y «Terraza Poniente» (TIME_RANGE, capacity 80, buffers 60/30).
2. 2 packages + 2 services con precios `bigint` (p. ej. 8_000_00n … 18_000_00n).
3. Usuarios: `andrea.solis@citaagil.local` SELLER 10 %, `diego.ramos@citaagil.local` SELLER ~5 %, un ADMIN; asignar ambos salones al admin y jardín a vendedores.
4. Resetear password del owner y de los nuevos con `SEED_PASSWORD`.
5. Asistente hecho: `settingsService.updateCompany(owner, { name: <el que ya tiene> }, { confirmOnboarding: true })` y `settingsService.updateSettings(owner, { holdHours: <el que ya tiene> }, { confirmOnboarding: true })`. Las políticas quedan en los valores de fábrica que dejó el vaciado; la base no los cambia. Si la empresa sigue llamándose «Mi empresa», ponerle un nombre creíble (p. ej. «Eventos del Valle»).

- [x] **Step 1: Write the failing db test**

Assert: tras `seedBase`, `venue.count() === 2`, `package.count() >= 2`, `user.count() === 4` (owner+admin+2 sellers), assignments &gt; 0, `company.onboardingConfirmedAt` y `settings.policiesConfirmedAt` no nulos, y `needsOnboarding(owner) === false`.

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- tests/db/seed-base.test.ts`

Expected: FAIL.

- [x] **Step 3: Implement seedBase**

Usar los servicios listados arriba; la comisión del vendedor se fija con `updateUserCommission`. No abrir eventos todavía.

- [x] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- tests/db/seed-base.test.ts`

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add src/seed/base.ts tests/db/seed-base.test.ts
git commit -m "feat(seed): capa base de salones, catálogo y equipo"
```

---

### Task 5: Capa historial (Prisma + ocupaciones SQL)

**Files:**
- Create: `src/seed/history.ts`
- Create: `tests/unit/seed-history-plan.test.ts` (plan puro: cuántos eventos por mes con seed fijo)
- Create: `tests/db/seed-history.test.ts` (un mes pequeño insertado)

**Interfaces:**
- Consumes: `SeedBase`, calendar/names/rng, `prisma`, patrón SQL de `src/modules/scheduling/service.ts` para `tstzrange`.
- Produces:
  - `export async function seedHistory(opts: { base: SeedBase; monthsBack: number; seed: number; today: Date; scale?: number }): Promise<{ events: number; payments: number; expenses: number }>`

Reglas de inserción (historial):
- Por cada mes de `buildHistoryMonths`, `eventsPerMonth(band, rng, scale)`.
- Mix por evento (rng): COMPLETED liquidado ~70 %, CANCELLED ~10 %, COMPLETED/CONFIRMED con saldo parcial ~15 %, QUOTED abandonado ~5 %.
- Customer nuevo por evento (nombre `personName`, phone `mxPhone`).
- Event: `eventDate` local, `timeZone` de company, `sellerId` alternando vendedores, `commissionRateBps` del vendedor, `status`, `completedAt` si COMPLETED (= fin del día del evento en zona).
- Una `EventLine` BASE con `unitAmount`/`amount` en rango 4_000_00n–25_000_00n.
- Ocupación EVENT solo si status ∈ HOLD|CONFIRMED|COMPLETED: `INSERT … tstzrange` día completo o rango 14:00–22:00 según modo del salón (copiar helper mínimo de scheduling; no importar `service.ts` de otro módulo desde scripts — SQL inline en `history.ts` está bien).
- Pagos CASH `POSTED` con `paidAt`/`recordedAt` históricos según `paymentSchedule`; `registeredById` = seller o owner. **No** PENDING_REVIEW en historial.
- Gastos: 0–2 `OPERATING`/`EVENT` POSTED ligados si COMPLETED; + 3–6 operativos del mes (`EXPENSE_CONCEPTS`, `venueId` de un salón).
- Comisiones: por cada pago POSTED de evento COMPLETED, insertar `CommissionEntry` con `kind`/`sourceType` alineados al dominio actual (leer un insert real en tests de comisiones o en `commissions` service y copiar los enums exactos). Opcional en esta tarea: 1–2 `CommissionPayment` POSTED en meses ya cerrados.

- Zona: el historial no pasa por `holdEvent`, que es quien fija la zona. Al terminar, si `company.timeZoneLockedAt` es nulo y hay eventos con ocupación, ponerlo con la fecha de la corrida, como haría el primer apartado real (D-23).

Escala en test db: `monthsBack: 1`, `scale: 0.15` para no hinchar CI.

- [x] **Step 1: Write failing unit + db tests**

Unit: con `seed=42`, `monthsBack=7`, `today=2026-10-29`, la suma de `eventsPerMonth` planificada está entre 80 y 200 (sin insertar).  
Db: `seedHistory` con 1 mes scale bajo → `payment.count() >= events liquidados`, `expense.count() >= 3`.

- [x] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- tests/unit/seed-history-plan.test.ts` y `pnpm test:db -- tests/db/seed-history.test.ts`

Expected: FAIL.

- [x] **Step 3: Implement history.ts**

Cuidado: exclusiones GiST de ocupaciones — no solapar dos COMPLETED el mismo día en el mismo salón FULL_DAY; el RNG debe reintentar fecha o cambiar de salón (máx N intentos, si no, saltar ese evento y contar warning en consola).

- [x] **Step 4: Run tests to verify they pass**

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add src/seed/history.ts tests/unit/seed-history-plan.test.ts tests/db/seed-history.test.ts
git commit -m "feat(seed): historial sintético relativo con abonos y gastos"
```

---

### Task 6: Capa viva (casos de uso)

**Files:**
- Create: `src/seed/live.ts`
- Create: `tests/db/seed-live.test.ts`

**Interfaces:**
- Consumes: `SeedBase`; usecases `quickCapture`, `quoteEventLine`, `holdEvent`, `registerPayment`, `stagePaymentProof`, `acceptPayment` (según perfil); appointments si `full`.
- Produces:
  - `export async function seedLive(opts: { base: SeedBase; profile: 'smoke' | 'metrics' | 'full'; password: string }): Promise<void>`

| Perfil | Contenido mínimo vivo |
|---|---|
| `smoke` | 2 eventos futuros (HOLD o CONFIRMED) vía usecases; 1 cita próxima si el módulo está disponible |
| `metrics` | smoke + 1 transferencia `PENDING_REVIEW` con proof PNG + 1 HOLD activo + saldo pendiente visible |
| `full` | metrics + 1 cotizado DRAFT/QUOTED + 1 cita con mensaje fake si aplica + Andrea con al menos una comisión del mes en curso, para que Comisiones se lea con cifras |

Fechas vivas: días hacia adelante relativos a hoy (`addLocalDays`), nunca pasado.

- [x] **Step 1: Write failing db test**

Tras `seedLive` smoke: `event.count({ where: { status: { in: ['HOLD','CONFIRMED'] }, eventDate: { gte: today } } }) >= 1`.

- [x] **Step 2: Run to verify fail → Step 3 implement → Step 4 pass**

- [x] **Step 5: Commit**

```bash
git add src/seed/live.ts tests/db/seed-live.test.ts
git commit -m "feat(seed): capa viva con casos de uso"
```

---

### Task 7: Orquestación, asserts y entradas

**Files:**
- Create: `src/seed/assert.ts`
- Create: `src/seed/index.ts`
- Create: `scripts/dev/seed-local.ts` → entrada delgada: `parseSeedArgs(process.argv.slice(2))`, `await runSeed(args)`, `process.exitCode = 1` y mensaje en español si lanza
- Create: `scripts/dev/wipe-local.ts` → igual, con `profile: 'empty'` y solo `--i-know-this-is-staging`
- Modify: `package.json` — `seed:local` ya apunta a `scripts/dev/seed-local.ts`; agregar `"wipe:local": "node --import tsx scripts/dev/wipe-local.ts"`

**Interfaces:**
- Produces: `export async function runSeed(args: SeedArgs): Promise<void>`
  1. `detectSeedEnv` + `assertSeedAllowed`
  2. `requireSeedPassword` si profile ≠ empty **o** si empty pero se resetea owner (empty también puede pedir password si resetea — el diseño: empty no recrea usuarios; **no exige** password; smoke+ sí)
  3. `findKeptOwner`
  4. unless `noWipe`: `wipeHard`
  5. if empty: assert counts 0 y return
  6. `seedBase` → if metrics|full: `seedHistory` → if smoke|metrics|full: `seedLive`
  7. `assertSeed(profile, counts)`

Asserts mínimos:

| Perfil | Assert |
|---|---|
| empty | events=0, customers=0, packages=0, venues=0, users=1, marcas del asistente nulas |
| smoke | venues=2, users≥4, events≥2, marcas del asistente puestas |
| metrics | events≥40 (con months=7 scale=1), payments POSTED≥20, expenses≥10 |
| full | metrics + appointments≥1 o pending review≥1 |

Si `scale` o máquina pequeña hace flaky el ≥40, parametrizar assert con el mismo `scale` usado.

- [x] **Step 1: Manual/script smoke (documentado en el paso)**

Con BD local:

```bash
SEED_PASSWORD='una frase de prueba larga' pnpm wipe:local
SEED_PASSWORD='una frase de prueba larga' pnpm seed:local -- --profile smoke --seed 1
SEED_PASSWORD='una frase de prueba larga' pnpm seed:local -- --profile empty
```

Expected: sin throw; segunda corrida deja datos y el Propietario entra a Inicio; tercera vacía y el Propietario cae en `/empezar`.

- [x] **Step 2: Implement index + wrappers + package.json**

- [x] **Step 3: Unit test de assert puro (conteos)**

- [x] **Step 4: Commit**

```bash
git add src/seed/ package.json scripts/dev/seed-local.ts scripts/dev/wipe-local.ts \
  tests/unit/seed-assert.test.ts
git commit -m "feat(seed): orquesta perfiles y entradas seed:local y wipe:local"
```

---

### Task 8: Documentación

**Files:**
- Modify: `docs/tecnica/operacion.md` — sección «Semilla y vaciado locales» (después de scripts de ops o en desarrollo)
- Modify: `docs/tecnica/como-contribuir.md` si habla de cómo preparar datos locales
- Modify: `docs/qa/preparacion.md` — cómo dejar la instalación lista para un caso (`wipe:local` para probar el asistente; `seed:local -- --profile smoke|metrics` para el resto)
- Modify: `docs/tecnica/modulos.md` o `arquitectura.md` — una línea: `src/seed/` es herramienta de entorno, no se importa desde la app
- Run: `pnpm docs:check`

Contenido mínimo:
- Comandos `wipe:local` / `seed:local -- --profile …`
- Perfiles en una tabla
- Flags y `SEED_PASSWORD` / `SEED_OWNER_EMAIL`
- Aviso: staging solo con `--i-know-this-is-staging`; nunca producción
- Tras `wipe:local` el Propietario vuelve al asistente; tras un perfil con datos entra a Inicio
- Fechas relativas; V9 reutilizará `runSeed` para `seed-demo`

- [x] **Step 1: Escribir docs**
- [x] **Step 2: `pnpm docs:check`** Expected: OK
- [x] **Step 3: Commit**

```bash
git add docs/tecnica/ docs/qa/preparacion.md
git commit -m "docs(seed): cómo vaciar y sembrar en desarrollo"
```

---

## Self-review (cobertura del diseño)

| Requisito del diseño | Tarea |
|---|---|
| Local libre / staging con flag / abort else | T1, T7 |
| Perfiles empty/smoke/metrics/full + flags | T1, T7 |
| Sintético + diccionario de nombres | T2 |
| Fechas relativas + densidad temporada | T2, T5 |
| Wipe a instalación recién creada (marcas, zona, políticas, plantillas) | T3 |
| Base con asistente hecho | T4 |
| Historial Prisma + vivo usecases | T5, T6 |
| Caso de Comisiones legible | T6 (full) |
| `seed:local` deja de apuntar a un archivo inexistente | T7 |
| Código en `src/seed/` reutilizable por V9 | Global, T7 |
| Asserts + docs | T7, T8 |
| No import dump | Global |

Placeholders: ninguno intencional. Enums exactos de `CommissionEntry` se leen del schema en T5 (el ejecutor copia los literales del código, no inventa).

---

## Puerta de cierre

Antes de dar la entrega por lista:

1. `pnpm test -- tests/unit/seed-*.test.ts` verde  
2. `pnpm test:db -- tests/db/seed-*.test.ts` verde  
3. Corrida manual `wipe` → `metrics --seed 1` → `wipe` en `citaagil_dev`, entrando como Propietario después de cada paso: `/empezar` tras `wipe`, Inicio con cifras tras `metrics`  
4. `pnpm typecheck` · `pnpm lint` · `pnpm build` (que `src/seed/` compile y no entre al bundle de la app)  
5. `pnpm docs:check`
