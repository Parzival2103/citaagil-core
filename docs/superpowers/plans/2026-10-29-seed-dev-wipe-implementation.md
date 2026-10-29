# Semilla y vaciado de desarrollo — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un solo camino `pnpm wipe:local` / `pnpm seed:local -- --profile …` que vacíe duro o siembre datos sintéticos creíbles (historial relativo a hoy + capa viva) en desarrollo, y en staging solo con flag explícito.

**Architecture:** CLI en `scripts/dev/seed/` con guardias de entorno, perfiles (`empty` | `smoke` | `metrics` | `full`) y flags. Wipe → base → historial (Prisma + SQL de `tstzrange` para ocupaciones) → vivo (casos de uso). El generador de calendario y nombres es puro y se prueba sin BD. El `seed-local.ts` monolítico se sustituye por un entrypoint delgado.

**Tech Stack:** Node 22+, `tsx`, Prisma 7.10.0, Vitest (unit sin BD; db solo donde haga falta), `sharp` para PNG mínimo. Sin dependencias nuevas. Tiempo solo con `src/lib/time`. Dinero en `bigint` centavos.

**Spec:** `docs/superpowers/specs/2026-10-29-seed-dev-wipe-design.md`

## Global Constraints

- Solo herramientas de entorno. No cambia reglas de negocio, CA, ni V8 onboarding.
- Guardia: `APP_MODE=dev` + base `citaagil_dev` OK; `APP_MODE=rehearsal` exige `--i-know-this-is-staging`; cualquier otra cosa aborta.
- `SEED_PASSWORD` ≥ 10 cuando el perfil crea/resetea usuarios. `SEED_OWNER_EMAIL` opcional.
- Fechas relativas a la corrida (zona de `Company.timeZone`, default `America/Tijuana`). Nunca fechas fijas de calendario.
- Historial: escritura directa (Prisma/SQL). Vivo: casos de uso. No exponer backdate en la app.
- Un solo Propietario conservado; el resto de usuarios `@citaagil.local` se recrean.
- Commits `feat|fix|test|docs(scope): …` solo de la tarea. No secretos. No tocar rama V8.
- No importar el dump legacy; solo el diccionario versionado en repo.
- Densidad orientativa del diseño: alta 22–28, media 14–18, baja 8–12 eventos/mes. Si una corrida `metrics` supera ~3 min en máquina típica, el ejecutor puede bajar un factor `DENSITY_SCALE=0.5` documentado en el código del generador (constante, no flag nuevo salvo que haga falta).

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `scripts/dev/seed/cli.ts` | Parse de args, dispatch de perfil |
| `scripts/dev/seed/guard.ts` | Detección de entorno y abortos |
| `scripts/dev/seed/rng.ts` | RNG con `--seed` |
| `scripts/dev/seed/names.ts` | Pilas, apellidos, conceptos de gasto, teléfonos MX |
| `scripts/dev/seed/calendar.ts` | Meses relativos, curva de densidad, fechas de evento/abono |
| `scripts/dev/seed/wipe.ts` | Truncate + borrar usuarios no-owner + reset catálogo/políticas |
| `scripts/dev/seed/base.ts` | Salones, catálogo, equipo, políticas |
| `scripts/dev/seed/history.ts` | Eventos/abonos/gastos/ocupaciones/comisiones del pasado |
| `scripts/dev/seed/live.ts` | Capa viva vía casos de uso |
| `scripts/dev/seed/assert.ts` | Conteos mínimos al final |
| `scripts/dev/seed/index.ts` | `main()` compartido |
| `scripts/dev/seed-local.ts` | Entrypoint `seed:local` (reexporta) |
| `scripts/dev/wipe-local.ts` | Entrypoint `wipe:local` → perfil `empty` |
| `package.json` | Scripts `seed:local`, `wipe:local` |
| `tests/unit/seed-*.test.ts` | Guard, calendar, names, cli parse |
| `docs/tecnica/operacion.md` | Cómo usar wipe/seed (y aviso staging) |

---

### Task 1: CLI, guardias y RNG

**Files:**
- Create: `scripts/dev/seed/cli.ts`
- Create: `scripts/dev/seed/guard.ts`
- Create: `scripts/dev/seed/rng.ts`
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

- [ ] **Step 1: Write the failing tests**

```ts
// tests/unit/seed-cli.test.ts
import { describe, expect, it } from 'vitest'
import { parseSeedArgs } from '../../scripts/dev/seed/cli'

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
import { assertSeedAllowed, detectSeedEnv } from '../../scripts/dev/seed/guard'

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

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- tests/unit/seed-cli.test.ts tests/unit/seed-guard.test.ts`

Expected: FAIL (módulos ausentes).

- [ ] **Step 3: Implement cli, guard, rng**

`parseSeedArgs`: recorrer `argv`; valores desconocidos → `Error` con el flag. `months` entero ≥ 1. `seed` entero.

`detectSeedEnv`: parsear pathname de `DATABASE_URL`; `appMode === 'dev' && dbName === 'citaagil_dev'` → `dev`; `appMode === 'rehearsal'` → `staging`; resto → `forbidden`.

`createRng`: mulberry32 o xorshift32 a partir de `seed`; `int` inclusivo; `pick` falla si array vacío.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test -- tests/unit/seed-cli.test.ts tests/unit/seed-guard.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/dev/seed/cli.ts scripts/dev/seed/guard.ts scripts/dev/seed/rng.ts \
  tests/unit/seed-cli.test.ts tests/unit/seed-guard.test.ts
git commit -m "feat(seed): CLI, guardias de entorno y RNG"
```

---

### Task 2: Calendario relativo, densidad y nombres

**Files:**
- Create: `scripts/dev/seed/calendar.ts`
- Create: `scripts/dev/seed/names.ts`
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

- [ ] **Step 1: Write the failing tests**

```ts
// tests/unit/seed-calendar.test.ts
import { describe, expect, it } from 'vitest'
import { buildHistoryMonths, densityForMonth, eventsPerMonth, paymentSchedule } from '../../scripts/dev/seed/calendar'
import { createRng } from '../../scripts/dev/seed/rng'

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
import { FAMILY_NAMES, GIVEN_NAMES, mxPhone, personName } from '../../scripts/dev/seed/names'
import { createRng } from '../../scripts/dev/seed/rng'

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

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- tests/unit/seed-calendar.test.ts tests/unit/seed-names.test.ts`

Expected: FAIL.

- [ ] **Step 3: Implement calendar + names**

Curva sugerida (fija en código):  
`high`: 5,6,7,8,11,12 · `mid`: 3,4,9,10 · `low`: 1,2.  
Ajusta solo si un test de banda lo exige.

`mxPhone`: prefijos mexicanos plausibles `55`/`33`/`664`/`686` + dígitos del RNG; reintentar si está en `used`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test -- tests/unit/seed-calendar.test.ts tests/unit/seed-names.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/dev/seed/calendar.ts scripts/dev/seed/names.ts \
  tests/unit/seed-calendar.test.ts tests/unit/seed-names.test.ts
git commit -m "feat(seed): calendario relativo, densidad y diccionario de nombres"
```

---

### Task 3: Wipe duro

**Files:**
- Create: `scripts/dev/seed/wipe.ts`
- Create: `scripts/dev/seed/password.ts` — lee `SEED_PASSWORD`, falla si tiene menos de 10 caracteres
- Modify: (ningún schema)
- Test: `tests/db/seed-wipe.test.ts` (proyecto db)

**Interfaces:**
- Consumes: `prisma` de `@/lib/db`
- Produces:
  - `export async function requireSeedPassword(): Promise<string>`
  - `export async function findKeptOwner(email?: string): Promise<{ id: string; name: string; email: string; role: string }>`
  - `export async function wipeHard(ownerId: string): Promise<void>` — truncate de negocio + `packages` + `services` + usuarios ≠ owner; resetea `settings` a defaults de instalación (holdHours 48, deposit 30 %, etc.) **sin** borrar la fila `company` ni el logo si existe.

Lista mínima de truncate (CASCADE, orden indiferente con TRUNCATE … CASCADE):

```
commission_payment_voids, commission_payments, commission_entries,
expense_voids, expenses, refund_voids, refunds,
payment_reviews, payment_reversals, payment_proofs, payments,
issued_documents, outbound_messages, appointments, occupancies,
event_lines, events, customers, fake_whatsapp_messages,
idempotency_records, user_venue_assignments, packages, services
```

Después: `DELETE FROM users WHERE id <> $ownerId`.  
Salones: `DELETE FROM venues` (el wipe duro del diseño borra catálogo y salones; la base los recrea).  
No truncar `company`, `settings`, `document_templates`, `audit_logs` si existen y no son negocio de prueba — si `audit_logs` crece y estorba, truncarlo también (documentar en el commit).

- [ ] **Step 1: Write the failing db test**

```ts
// tests/db/seed-wipe.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
// helpers existentes del proyecto db para owner/venues si los hay;
// si no, crear owner mínimo en beforeAll y limpiar en afterAll.

describe('wipeHard', () => {
  it('deja company + un owner y cero eventos/clientes/paquetes', async () => {
    // Arrange: insertar un customer + package + segundo user (vía prisma)
    // Act: await wipeHard(ownerId)
    // Assert:
    expect(await prisma.event.count()).toBe(0)
    expect(await prisma.customer.count()).toBe(0)
    expect(await prisma.package.count()).toBe(0)
    expect(await prisma.venue.count()).toBe(0)
    expect(await prisma.user.count()).toBe(1)
    expect(await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).toBeTruthy()
  })
})
```

El ejecutor adapta el arrange al helper de `tests/helpers/` que ya cree un owner (p. ej. patrones de `scheduling-seed`). Si el proyecto db no tiene company, el test se salta con mensaje — pero en `citaagil_test` tras migrate sí hay fila.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- tests/db/seed-wipe.test.ts`

Expected: FAIL (módulo ausente o wipe no borra packages/venues).

- [ ] **Step 3: Implement wipe + password**

Reusar la idea de `scripts/dev/seed-local.ts` (`wipeBusinessData`) y ampliarla. `findKeptOwner`: misma heurística que el seed actual (`SEED_OWNER_EMAIL` o único OWNER no `@citaagil.local`).

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- tests/db/seed-wipe.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/dev/seed/wipe.ts scripts/dev/seed/password.ts tests/db/seed-wipe.test.ts
git commit -m "feat(seed): vaciado duro deja empresa y propietario"
```

---

### Task 4: Capa base (salones, catálogo, equipo)

**Files:**
- Create: `scripts/dev/seed/base.ts`
- Test: `tests/db/seed-base.test.ts`

**Interfaces:**
- Consumes: `wipeHard`, `requireSeedPassword`, `authAccess` / `venuesService` / servicios de catálogo y settings existentes; `Ctx` como el seed actual.
- Produces:
  - `export type SeedBase = { owner: Ctx; admin: Ctx; sellers: Ctx[]; venues: { jardinId: string; terrazaId: string }; packageIds: string[]; serviceIds: string[]; timeZone: string }`
  - `export async function seedBase(opts: { ownerRow: …; password: string }): Promise<SeedBase>`

Comportamiento:
1. Crear/actualizar 2 venues: «Jardín del Lago» (FULL_DAY, capacity 150) y «Terraza Poniente» (TIME_RANGE, capacity 80, buffers 60/30).
2. 2 packages + 2 services con precios `bigint` (p. ej. 8_000_00n … 18_000_00n).
3. Usuarios: `andrea.solis@citaagil.local` SELLER 10 %, `diego.ramos@citaagil.local` SELLER ~5 %, un ADMIN; asignar ambos salones al admin y jardín a vendedores (como el seed actual).
4. Resetear password del owner y de los nuevos con `SEED_PASSWORD`.
5. Políticas: `holdHours` 48, depósito 30 % (`depositRuleValue` 3000 bps), settlement 7 — vía servicio de settings si existe; si no, `prisma.settings.update`.

- [ ] **Step 1: Write the failing db test**

Assert: tras `seedBase`, `venue.count() === 2`, `package.count() >= 2`, `user.count() === 4` (owner+admin+2 sellers), assignments &gt; 0.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db -- tests/db/seed-base.test.ts`

Expected: FAIL.

- [ ] **Step 3: Implement seedBase**

Copiar patrones de `scripts/dev/seed-local.ts` (createUser, updateUserCommission, venuesService). No abrir eventos todavía.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test:db -- tests/db/seed-base.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/dev/seed/base.ts tests/db/seed-base.test.ts
git commit -m "feat(seed): capa base de salones, catálogo y equipo"
```

---

### Task 5: Capa historial (Prisma + ocupaciones SQL)

**Files:**
- Create: `scripts/dev/seed/history.ts`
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

Escala en test db: `monthsBack: 1`, `scale: 0.15` para no hinchar CI.

- [ ] **Step 1: Write failing unit + db tests**

Unit: con `seed=42`, `monthsBack=7`, `today=2026-10-29`, la suma de `eventsPerMonth` planificada está entre 80 y 200 (sin insertar).  
Db: `seedHistory` con 1 mes scale bajo → `payment.count() >= events liquidados`, `expense.count() >= 3`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- tests/unit/seed-history-plan.test.ts` y `pnpm test:db -- tests/db/seed-history.test.ts`

Expected: FAIL.

- [ ] **Step 3: Implement history.ts**

Cuidado: exclusiones GiST de ocupaciones — no solapar dos COMPLETED el mismo día en el mismo salón FULL_DAY; el RNG debe reintentar fecha o cambiar de salón (máx N intentos, si no, saltar ese evento y contar warning en consola).

- [ ] **Step 4: Run tests to verify they pass**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/dev/seed/history.ts tests/unit/seed-history-plan.test.ts tests/db/seed-history.test.ts
git commit -m "feat(seed): historial sintético relativo con abonos y gastos"
```

---

### Task 6: Capa viva (casos de uso)

**Files:**
- Create: `scripts/dev/seed/live.ts`
- Create: `tests/db/seed-live.test.ts`

**Interfaces:**
- Consumes: `SeedBase`; usecases `quickCapture`, `quoteEventLine`, `holdEvent`, `registerPayment`, `stagePaymentProof`, `acceptPayment` (según perfil); appointments si `full`.
- Produces:
  - `export async function seedLive(opts: { base: SeedBase; profile: 'smoke' | 'metrics' | 'full'; password: string }): Promise<void>`

| Perfil | Contenido mínimo vivo |
|---|---|
| `smoke` | 2 eventos futuros (HOLD o CONFIRMED) vía usecases; 1 cita próxima si el módulo está disponible |
| `metrics` | smoke + 1 transferencia `PENDING_REVIEW` con proof PNG + 1 HOLD activo + saldo pendiente visible |
| `full` | metrics + 1 cotizado DRAFT/QUOTED + 1 cita con mensaje fake si aplica + Andrea con comisión legible (caso del seed viejo, montos orientativos) |

Fechas vivas: `daysAhead` relativo (como el seed actual), nunca pasado.

- [ ] **Step 1: Write failing db test**

Tras `seedLive` smoke: `event.count({ where: { status: { in: ['HOLD','CONFIRMED'] }, eventDate: { gte: today } } }) >= 1`.

- [ ] **Step 2: Run to verify fail → Step 3 implement → Step 4 pass**

- [ ] **Step 5: Commit**

```bash
git add scripts/dev/seed/live.ts tests/db/seed-live.test.ts
git commit -m "feat(seed): capa viva con casos de uso"
```

---

### Task 7: Orquestación, asserts, entrypoints y absorción del seed viejo

**Files:**
- Create: `scripts/dev/seed/assert.ts`
- Create: `scripts/dev/seed/index.ts`
- Modify: `scripts/dev/seed-local.ts` → thin wrapper `import './seed/index'` con `process.argv` y perfil obligatorio
- Create: `scripts/dev/wipe-local.ts` → llama `main` con `profile: 'empty'`
- Modify: `package.json` — agregar `"wipe:local": "node --import tsx scripts/dev/wipe-local.ts"`
- Delete or gut: lógica monolítica de comisiones en el viejo `seed-local.ts` (ya no debe abrir eventos a mano fuera de `live`/`history`)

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
| empty | events=0, customers=0, packages=0, venues=0, users=1 |
| smoke | venues=2, users≥4, events≥2 |
| metrics | events≥40 (con months=7 scale=1), payments POSTED≥20, expenses≥10 |
| full | metrics + appointments≥1 o pending review≥1 |

Si `scale` o máquina pequeña hace flaky el ≥40, parametrizar assert con el mismo `scale` usado.

- [ ] **Step 1: Manual/script smoke (documentado en el paso)**

Con BD local:

```bash
SEED_PASSWORD='una frase de prueba larga' pnpm wipe:local
SEED_PASSWORD='una frase de prueba larga' pnpm seed:local -- --profile smoke --seed 1
SEED_PASSWORD='una frase de prueba larga' pnpm seed:local -- --profile empty
```

Expected: sin throw; segunda corrida deja datos; tercera vacía.

- [ ] **Step 2: Implement index + wrappers + package.json**

- [ ] **Step 3: Unit test de assert puro (conteos)**

- [ ] **Step 4: Commit**

```bash
git add scripts/dev/seed/ package.json scripts/dev/seed-local.ts scripts/dev/wipe-local.ts \
  tests/unit/seed-assert.test.ts
git commit -m "feat(seed): orquesta perfiles y sustituye el seed monolítico"
```

---

### Task 8: Documentación

**Files:**
- Modify: `docs/tecnica/operacion.md` — sección «Semilla y vaciado locales» (después de scripts de ops o en desarrollo)
- Modify: `docs/tecnica/como-contribuir.md` si menciona el seed viejo
- Run: `pnpm docs:check`

Contenido mínimo:
- Comandos `wipe:local` / `seed:local -- --profile …`
- Perfiles en una tabla
- Flags y `SEED_PASSWORD` / `SEED_OWNER_EMAIL`
- Aviso: staging solo con `--i-know-this-is-staging`; nunca producción
- Fechas relativas; no es el onboarding V8 ni `seed-demo` de V9

- [ ] **Step 1: Escribir docs**
- [ ] **Step 2: `pnpm docs:check`** Expected: OK
- [ ] **Step 3: Commit**

```bash
git add docs/tecnica/operacion.md docs/tecnica/como-contribuir.md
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
| Wipe duro empresa+owner | T3 |
| Historial Prisma + vivo usecases | T5, T6 |
| Absorber seed Comisiones | T6 (full), T7 |
| Asserts + docs | T7, T8 |
| No import dump / no V8 | Global + T8 |

Placeholders: ninguno intencional. Enums exactos de `CommissionEntry` se leen del schema en T5 (el ejecutor copia los literales del código, no inventa).

---

## Puerta de cierre

Antes de dar la entrega por lista:

1. `pnpm test -- tests/unit/seed-*.test.ts` verde  
2. `pnpm test:db -- tests/db/seed-*.test.ts` verde  
3. Corrida manual `wipe` → `metrics --seed 1` → `wipe` en `citaagil_dev`  
4. `pnpm docs:check`  
5. Confirmar que no queda un segundo script de semilla de Comisiones con otra lógica
