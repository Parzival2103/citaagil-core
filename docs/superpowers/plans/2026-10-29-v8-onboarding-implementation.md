# V8 Onboarding — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el Propietario de una instalación nueva deje lista la empresa en un asistente corto y haga su primera operación real sin ayuda, y cerrar CA-11 de punta a punta en móvil.

**Architecture:** Una migración agrega dos marcas (`Company.onboardingConfirmedAt`, `Settings.policiesConfirmedAt`) y llena las instalaciones que ya tienen un salón activo. El avance se deduce de los datos más esas marcas con una función pura (`buildProgress`); un caso de uso junta los conteos que cada módulo dueño expone en su `queries.ts`. El asistente vive en `src/app/(onboarding)/empezar/*`, fuera del shell, y reutiliza los servicios de Configuración (misma validación, permisos y topes). Inicio muestra una franja plegable con los pendientes; `(app)/layout` desvía al Propietario al asistente mientras falte lo obligatorio.

**Tech Stack:** El de V0–V7. Next 16.4.2 (App Router, Cache Components), Prisma 7.10.0 exacto, Better Auth, Vitest, Playwright. Sin dependencias nuevas.

**Spec:** Diseño `docs/superpowers/specs/2026-10-29-v8-onboarding-design.md` (manda sobre este plan en producto). Contrato `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` §7.2 (Onboarding), R-11, CA-11, D-22, D-23, D-24, D-25. Planes por instalación: `docs/superpowers/specs/2026-10-28-planes-por-instalacion-design.md`. Si el plan y el diseño discrepan, manda el diseño; si el diseño y el spec discrepan, manda el spec.

## Global Constraints

- Una sola entrega, una rama `v8-onboarding`, **una migración**, una puerta. Prisma 7.10.0 exacto; no se editan migraciones aplicadas.
- Antes de escribir código de Next, lee `node_modules/next/dist/docs/01-app/01-getting-started/03-layouts-and-pages.md` y `07-mutating-data.md` (esta versión tiene cambios incompatibles). Cada página que lee `cookies()` o sesión lleva `export const instant = false`, como el resto de `(app)`.
- Patrón: Server Action = `requireCtx()` → caso de uso o `service.ts` del módulo → `Result<T>`; errores con `formError(e)` (re-lanza `redirect`). Lecturas: Server Component → `requireCtx()` → `queries.ts`. `src/modules/<m>` no importa el `service.ts` de otro módulo ni lee tablas ajenas: los conteos viven en el `queries.ts` de cada módulo dueño y `src/usecases/onboarding-progress.ts` los junta.
- `authorize(ctx, action)` en cada vía. El asistente es solo del Propietario; Administrador y Vendedor reciben `Forbidden` al confirmar y van a Inicio si abren `/empezar`.
- Progreso guardado en el servidor al confirmar cada paso. «Continuar» avanza solo cuando el servidor confirma (la acción termina en `redirect`); si falla, el error aparece en el campo y el paso no avanza. Nunca éxito antes de confirmar.
- Sin datos de ejemplo en instalaciones reales (D-22). La zona horaria se fija al crear la primera ocupación (D-23): el paso Empresa avisa «Se fija al apartar la primera fecha» y, si ya está fija, la muestra como texto.
- Plan por instalación (D-24): Starter = Empresa → Salón → Políticas (horas de apartado) → Listo. Plus y Max = Empresa → Salón → Políticas → Catálogo → Equipo → Listo. Se decide con `currentPlan().name`; `showSales` de Políticas es `areaOn(plan, 'catalog')`.
- No hay «No lo necesito» ni «Ocultar guía»: ningún pendiente se descarta. Catálogo y Equipo llevan «Hacerlo después» y vuelven a la lista.
- UI (D-25): primitivas actuales (`Button`, `Field`, `Surface`, `PageHeader`…), tokens semánticos (sin hex de marca; lo vigila `tests/unit/no-brand-hex.test.ts`), español, táctil ≥ 44 px (`min-h-11`), etiqueta además del color, `motion-reduce` en transiciones.
- Dinero: `bigint` centavos con `parseMoney`/`formatMoney` (solo el precio del catálogo lo usa). Tiempo: solo `src/lib/time`.
- No tocar `../crmsalones` ni `../villanovenasur`. No pegar contraseñas, tokens ni `.env` en documentación.
- Los commits por tarea (`feat|fix|test|docs(scope): …`, solo de los archivos de la tarea, sin secretos) se hacen únicamente si el usuario autorizó ejecutar el plan con commits. Un subagente no edita `AGENTS.md`, `docs/status.md`, `docs/decisions.md`, el plan maestro ni este plan; el coordinador escribe el cierre en `docs/status.md`.
- Dos pausas del coordinador: después de la Task 4 (antes de pantallas) y después de la Task 13 (antes de E2E y documentación). El ejecutor no las salta.
- Terminado de una tarea de código = prueba del riesgo presente y verde + `pnpm typecheck` + `pnpm lint` (+ `pnpm build` cuando la tarea toca rutas).

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `prisma/schema.prisma`, `prisma/migrations/<ts>_v8_onboarding_marks/` | Las dos marcas y el relleno de instalaciones en uso |
| `src/modules/onboarding/domain.ts` | `buildProgress`, orden de pasos por plan, rutas. Puro, sin BD |
| `src/modules/onboarding/links.ts` | Etiquetas, botones y destinos de cada pendiente. Puro |
| `src/modules/settings/service.ts` / `queries.ts` | Opción `confirmOnboarding` y lectura de las marcas |
| `src/modules/{venues,catalog,auth-access,customers,events,payments}/queries.ts` | Un conteo chico cada uno |
| `src/usecases/onboarding-progress.ts` | `loadOnboarding(ctx)` y `needsOnboarding(ctx)` |
| `src/usecases/confirm-company-step.ts` | Apariencia + zona + marca del paso Empresa |
| `src/app/(onboarding)/empezar/` | Layout, marco, pasos y acciones del asistente |
| `src/components/onboarding/checklist.tsx` | Lista de pendientes (compartida por Listo y la franja) |
| `src/app/(app)/(v0)/inicio/onboarding-strip.tsx` | Franja plegable |
| `src/app/(app)/layout.tsx`, `src/proxy.ts` | Desvío del Propietario y sesión en `/empezar` |
| `tests/unit/onboarding-*.test.ts`, `tests/db/onboarding-*.test.ts`, `tests/e2e/onboarding/` | Pruebas |

---

### Task 1: Migración y marcas

**Cita:** R-11, D-22 (las instalaciones en uso no caen en el asistente), D-23.

**Files:**
- Modify: `prisma/schema.prisma` (modelos `Company` y `Settings`)
- Create: `prisma/migrations/<timestamp>_v8_onboarding_marks/migration.sql` (lo genera Prisma; se le añade el relleno)
- Test: `tests/db/onboarding-schema.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: `Company.onboardingConfirmedAt: Date | null`, `Settings.policiesConfirmedAt: Date | null`. Ambas columnas `TIMESTAMP(3)` como el resto del esquema (el diseño decía `timestamptz`; el repo no usa `@db.Timestamptz` en ningún campo, y se sigue esa convención. Se anota como desviación menor en el cierre).

- [x] **Step 1: Agregar los campos al esquema**

En `model Company`, después de `timeZoneLockedAt`:

```prisma
  onboardingConfirmedAt DateTime? @map("onboarding_confirmed_at")
```

En `model Settings`, después de `autoIssueContract`:

```prisma
  policiesConfirmedAt DateTime? @map("policies_confirmed_at")
```

- [x] **Step 2: Generar la migración sin aplicarla**

Run: `pnpm db:migrate -- --create-only --name v8_onboarding_marks`
Expected: crea `prisma/migrations/<timestamp>_v8_onboarding_marks/migration.sql` con dos `ALTER TABLE … ADD COLUMN`.

- [x] **Step 3: Añadir el relleno al final del SQL generado**

```sql
-- Las instalaciones que ya operan (hay un salón activo) no deben caer en el asistente.
UPDATE "company" SET "onboarding_confirmed_at" = NOW()
  WHERE EXISTS (SELECT 1 FROM "venues" WHERE "archived_at" IS NULL);
UPDATE "settings" SET "policies_confirmed_at" = NOW()
  WHERE EXISTS (SELECT 1 FROM "venues" WHERE "archived_at" IS NULL);
```

- [x] **Step 4: Escribir la prueba (falla antes de aplicar)**

```ts
// tests/db/onboarding-schema.test.ts
import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { truncateAll } from '../helpers/db'

function backfillStatements(): string[] {
  const dir = fs.readdirSync(path.resolve('prisma/migrations')).find((n) => n.endsWith('_v8_onboarding_marks'))
  if (!dir) throw new Error('falta la migración v8_onboarding_marks')
  const sql = fs.readFileSync(path.resolve('prisma/migrations', dir, 'migration.sql'), 'utf8')
  return sql.match(/UPDATE[\s\S]*?;/g) ?? []
}

async function runBackfill() {
  for (const statement of backfillStatements()) await prisma.$executeRawUnsafe(statement)
}

describe('marcas de onboarding', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('nacen nulas', async () => {
    const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    expect(company.onboardingConfirmedAt).toBeNull()
    expect(settings.policiesConfirmedAt).toBeNull()
  })

  it('el relleno marca las dos donde hay un salón activo', async () => {
    await prisma.venue.create({ data: { name: 'Salón en uso' } })
    await runBackfill()
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).onboardingConfirmedAt).not.toBeNull()
    expect((await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })).policiesConfirmedAt).not.toBeNull()
  })

  it('el relleno no marca sin salón ni con solo salones archivados', async () => {
    await runBackfill()
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).onboardingConfirmedAt).toBeNull()
    await prisma.venue.create({ data: { name: 'Archivado', archivedAt: new Date() } })
    await runBackfill()
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).onboardingConfirmedAt).toBeNull()
    expect((await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })).policiesConfirmedAt).toBeNull()
  })
})
```

- [x] **Step 5: Aplicar la migración y regenerar el cliente**

Run: `pnpm db:migrate && pnpm db:generate`
Expected: migración aplicada; cliente con los dos campos.

- [x] **Step 6: Correr la prueba**

Run: `pnpm test:db -- tests/db/onboarding-schema.test.ts`
Expected: 3 pruebas PASS. Después `pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` no debe reportar diferencia (misma comprobación que usaron V4–V7 al cerrar).

- [x] **Step 7: Commit**

```bash
git add prisma/schema.prisma prisma/migrations tests/db/onboarding-schema.test.ts
git commit -m "feat(onboarding): marcas de empresa y políticas con relleno de instalaciones en uso"
```

---

### Task 2: Dominio del avance

**Cita:** R-11, D-24 (pasos por plan), CA-11.

**Files:**
- Create: `src/modules/onboarding/domain.ts`
- Create: `src/modules/onboarding/links.ts`
- Test: `tests/unit/onboarding-progress.test.ts`

**Interfaces:**
- Consumes: `PlanName` de `@/lib/plan`, `Role` de `@/lib/authz`.
- Produces (en `domain.ts`):
  - `type StepId = 'empresa' | 'salon' | 'politicas' | 'catalogo' | 'equipo'`
  - `type MilestoneId = 'cliente' | 'apartado' | 'abono'`
  - `type ItemId = StepId | MilestoneId`
  - `type OnboardingFacts = { companyConfirmed: boolean; policiesConfirmed: boolean; activeVenues: number; everHadVenue: boolean; catalogItems: number; teamMembers: number; customers: number; bookings: number; payments: number }`
  - `type ProgressItem = { id: ItemId; kind: 'step' | 'milestone'; required: boolean; done: boolean; blocked: boolean }`
  - `type Progress = { items: ProgressItem[]; doneCount: number; total: number; next: ItemId | null; requiredDone: boolean; allDone: boolean }`
  - `wizardSteps(plan: PlanName): StepId[]`
  - `requiredDone(f: Pick<OnboardingFacts, 'companyConfirmed' | 'policiesConfirmed' | 'everHadVenue'>): boolean`
  - `buildProgress(plan: PlanName, f: OnboardingFacts): Progress`
  - `firstRequiredPending(f: OnboardingFacts): StepId | null`
  - `type WizardId = StepId | 'listo'`
  - `stepHref(id: WizardId): string` → `/empezar/<id>`
  - `neighbours(plan: PlanName, id: WizardId): { prev: string | null; next: string }` — `prev` es `null` en el primero; `next` del último (`listo`) es `/inicio`.
  - `needsWizard(role: Role, requiredDone: boolean): boolean`
- Produces (en `links.ts`):
  - `ITEM_LABEL: Record<ItemId, string>`, `ITEM_CTA: Record<ItemId, string>`
  - `type ChecklistRow = { id: ItemId; label: string; done: boolean; cta: string; href: string | null; hint: string | null }`
  - `checklistRows(progress: Progress, latestBookingId: string | null): ChecklistRow[]`

- [x] **Step 1: Escribir la prueba**

```ts
// tests/unit/onboarding-progress.test.ts
import { describe, expect, it } from 'vitest'
import {
  buildProgress,
  firstRequiredPending,
  neighbours,
  needsWizard,
  stepHref,
  wizardSteps,
  type OnboardingFacts,
} from '@/modules/onboarding/domain'
import { checklistRows } from '@/modules/onboarding/links'

const EMPTY: OnboardingFacts = {
  companyConfirmed: false,
  policiesConfirmed: false,
  activeVenues: 0,
  everHadVenue: false,
  catalogItems: 0,
  teamMembers: 0,
  customers: 0,
  bookings: 0,
  payments: 0,
}
const facts = (over: Partial<OnboardingFacts>): OnboardingFacts => ({ ...EMPTY, ...over })
const REQUIRED_DONE = { companyConfirmed: true, policiesConfirmed: true, activeVenues: 1, everHadVenue: true }

describe('wizardSteps', () => {
  it('Starter tiene tres pasos antes de Listo; Plus y Max cinco', () => {
    expect(wizardSteps('starter')).toEqual(['empresa', 'salon', 'politicas'])
    expect(wizardSteps('plus')).toEqual(['empresa', 'salon', 'politicas', 'catalogo', 'equipo'])
    expect(wizardSteps('max')).toEqual(wizardSteps('plus'))
  })
})

describe('buildProgress', () => {
  it('instalación nueva: nada hecho, lo obligatorio pendiente, siguiente = Empresa', () => {
    const p = buildProgress('max', EMPTY)
    expect(p.requiredDone).toBe(false)
    expect(p.allDone).toBe(false)
    expect(p.doneCount).toBe(0)
    expect(p.total).toBe(8)
    expect(p.next).toBe('empresa')
  })

  it('Starter no lista Catálogo ni Equipo', () => {
    const ids = buildProgress('starter', EMPTY).items.map((i) => i.id)
    expect(ids).toEqual(['empresa', 'salon', 'politicas', 'cliente', 'apartado', 'abono'])
  })

  it('a medias: Empresa y Salón hechos, Políticas no', () => {
    const p = buildProgress('plus', facts({ companyConfirmed: true, activeVenues: 1, everHadVenue: true }))
    expect(p.requiredDone).toBe(false)
    expect(p.next).toBe('politicas')
    expect(firstRequiredPending(facts({ companyConfirmed: true, activeVenues: 1, everHadVenue: true }))).toBe('politicas')
  })

  it('lo obligatorio hecho: ya no desvía y el siguiente es Catálogo en Plus', () => {
    const p = buildProgress('plus', facts(REQUIRED_DONE))
    expect(p.requiredDone).toBe(true)
    expect(p.next).toBe('catalogo')
    expect(firstRequiredPending(facts(REQUIRED_DONE))).toBeNull()
  })

  it('Abono queda bloqueado mientras no haya un apartado, y el siguiente lo salta', () => {
    const p = buildProgress('starter', facts({ ...REQUIRED_DONE, customers: 1 }))
    const abono = p.items.find((i) => i.id === 'abono')
    expect(abono).toMatchObject({ done: false, blocked: true })
    expect(p.next).toBe('apartado')
    const q = buildProgress('starter', facts({ ...REQUIRED_DONE, customers: 1, bookings: 1 }))
    expect(q.items.find((i) => i.id === 'abono')).toMatchObject({ blocked: false })
    expect(q.next).toBe('abono')
  })

  it('salón archivado: lo obligatorio cuenta como hecho pero Salón vuelve a estar pendiente', () => {
    const p = buildProgress('max', facts({ ...REQUIRED_DONE, activeVenues: 0 }))
    expect(p.requiredDone).toBe(true)
    expect(p.items.find((i) => i.id === 'salon')?.done).toBe(false)
    expect(p.allDone).toBe(false)
    expect(p.next).toBe('salon')
  })

  it('todo hecho en Max', () => {
    const p = buildProgress(
      'max',
      facts({ ...REQUIRED_DONE, catalogItems: 2, teamMembers: 1, customers: 1, bookings: 1, payments: 1 }),
    )
    expect(p).toMatchObject({ allDone: true, doneCount: 8, total: 8, next: null })
  })

  it('un abono ya registrado cuenta aunque el conteo de apartados sea cero', () => {
    const p = buildProgress('starter', facts({ ...REQUIRED_DONE, payments: 1 }))
    expect(p.items.find((i) => i.id === 'abono')?.done).toBe(true)
  })
})

describe('rutas del asistente', () => {
  it('Starter: Empresa no tiene Atrás; Políticas sigue a Listo; Listo va a Inicio', () => {
    expect(neighbours('starter', 'empresa')).toEqual({ prev: null, next: '/empezar/salon' })
    expect(neighbours('starter', 'politicas')).toEqual({ prev: '/empezar/salon', next: '/empezar/listo' })
    expect(neighbours('starter', 'listo')).toEqual({ prev: '/empezar/politicas', next: '/inicio' })
  })
  it('Max: Políticas sigue a Catálogo y Equipo a Listo', () => {
    expect(neighbours('max', 'politicas').next).toBe('/empezar/catalogo')
    expect(neighbours('max', 'equipo')).toEqual({ prev: '/empezar/catalogo', next: '/empezar/listo' })
    expect(stepHref('salon')).toBe('/empezar/salon')
  })
})

describe('needsWizard', () => {
  it('solo el Propietario con lo obligatorio pendiente', () => {
    expect(needsWizard('OWNER', false)).toBe(true)
    expect(needsWizard('OWNER', true)).toBe(false)
    expect(needsWizard('ADMIN', false)).toBe(false)
    expect(needsWizard('SELLER', false)).toBe(false)
  })
})

describe('checklistRows', () => {
  it('Abono sin apartado dice «Tras apartar» y no tiene enlace; con apartado abre el evento', () => {
    const none = checklistRows(buildProgress('starter', facts(REQUIRED_DONE)), null)
    expect(none.find((r) => r.id === 'abono')).toMatchObject({ href: null, hint: 'Tras apartar' })
    const some = checklistRows(buildProgress('starter', facts({ ...REQUIRED_DONE, bookings: 1 })), 'ev-1')
    expect(some.find((r) => r.id === 'abono')?.href).toBe('/eventos/ev-1?tab=pagos')
  })
  it('Catálogo y Equipo abren su paso y regresan a Inicio; cliente y apartado van a su alta', () => {
    const rows = checklistRows(buildProgress('max', facts(REQUIRED_DONE)), null)
    const href = (id: string) => rows.find((r) => r.id === id)?.href
    expect(href('catalogo')).toBe('/empezar/catalogo?volver=inicio')
    expect(href('equipo')).toBe('/empezar/equipo?volver=inicio')
    expect(href('cliente')).toBe('/clientes?nuevo=1')
    expect(href('apartado')).toBe('/calendario?reserva=1')
  })
})
```

- [x] **Step 2: Verificar que falla**

Run: `pnpm test -- tests/unit/onboarding-progress.test.ts`
Expected: FAIL (módulo `@/modules/onboarding/domain` no existe).

- [x] **Step 3: Implementar `domain.ts`**

```ts
// src/modules/onboarding/domain.ts
import type { Role } from '@/lib/authz'
import type { PlanName } from '@/lib/plan'

export type StepId = 'empresa' | 'salon' | 'politicas' | 'catalogo' | 'equipo'
export type MilestoneId = 'cliente' | 'apartado' | 'abono'
export type ItemId = StepId | MilestoneId
export type WizardId = StepId | 'listo'

export type OnboardingFacts = {
  companyConfirmed: boolean
  policiesConfirmed: boolean
  activeVenues: number
  /** Existe o existió un salón, aunque esté archivado. */
  everHadVenue: boolean
  catalogItems: number
  /** Usuarios activos que no son Propietario. */
  teamMembers: number
  customers: number
  /** Eventos en HOLD, CONFIRMED, COMPLETED o EXPIRED. */
  bookings: number
  payments: number
}

export type ProgressItem = {
  id: ItemId
  kind: 'step' | 'milestone'
  required: boolean
  done: boolean
  blocked: boolean
}

export type Progress = {
  items: ProgressItem[]
  doneCount: number
  total: number
  next: ItemId | null
  requiredDone: boolean
  allDone: boolean
}

const REQUIRED: readonly StepId[] = ['empresa', 'salon', 'politicas']

export function wizardSteps(plan: PlanName): StepId[] {
  return plan === 'starter' ? [...REQUIRED] : [...REQUIRED, 'catalogo', 'equipo']
}

export function requiredDone(
  f: Pick<OnboardingFacts, 'companyConfirmed' | 'policiesConfirmed' | 'everHadVenue'>,
): boolean {
  return f.companyConfirmed && f.policiesConfirmed && f.everHadVenue
}

function stepDone(id: StepId, f: OnboardingFacts): boolean {
  switch (id) {
    case 'empresa':
      return f.companyConfirmed
    case 'salon':
      return f.activeVenues > 0
    case 'politicas':
      return f.policiesConfirmed
    case 'catalogo':
      return f.catalogItems > 0
    case 'equipo':
      return f.teamMembers > 0
  }
}

export function buildProgress(plan: PlanName, f: OnboardingFacts): Progress {
  const steps: ProgressItem[] = wizardSteps(plan).map((id) => ({
    id,
    kind: 'step',
    required: REQUIRED.includes(id),
    done: stepDone(id, f),
    blocked: false,
  }))
  const milestones: ProgressItem[] = [
    { id: 'cliente', kind: 'milestone', required: false, done: f.customers > 0, blocked: false },
    { id: 'apartado', kind: 'milestone', required: false, done: f.bookings > 0, blocked: false },
    {
      id: 'abono',
      kind: 'milestone',
      required: false,
      done: f.payments > 0,
      blocked: f.payments === 0 && f.bookings === 0,
    },
  ]
  const items = [...steps, ...milestones]
  const doneCount = items.filter((i) => i.done).length
  return {
    items,
    doneCount,
    total: items.length,
    next: items.find((i) => !i.done && !i.blocked)?.id ?? null,
    requiredDone: requiredDone(f),
    allDone: doneCount === items.length,
  }
}

/** Primer paso obligatorio sin hacer, o `null` si ya no falta ninguno. */
export function firstRequiredPending(f: OnboardingFacts): StepId | null {
  return REQUIRED.find((id) => !stepDone(id, f)) ?? null
}

export function stepHref(id: WizardId): string {
  return `/empezar/${id}`
}

export function neighbours(plan: PlanName, id: WizardId): { prev: string | null; next: string } {
  const order: WizardId[] = [...wizardSteps(plan), 'listo']
  const index = order.indexOf(id)
  const prev = order[index - 1]
  const next = order[index + 1]
  return { prev: prev ? stepHref(prev) : null, next: next ? stepHref(next) : '/inicio' }
}

export function needsWizard(role: Role, requiredDoneNow: boolean): boolean {
  return role === 'OWNER' && !requiredDoneNow
}
```

- [x] **Step 4: Implementar `links.ts`**

```ts
// src/modules/onboarding/links.ts
import type { ItemId, Progress } from './domain'

export const ITEM_LABEL: Record<ItemId, string> = {
  empresa: 'Datos de tu empresa',
  salon: 'Tu primer salón',
  politicas: 'Políticas de apartado',
  catalogo: 'Paquetes y servicios',
  equipo: 'Tu equipo',
  cliente: 'Registra a tu primer cliente',
  apartado: 'Aparta una fecha',
  abono: 'Registra un abono',
}

export const ITEM_CTA: Record<ItemId, string> = {
  empresa: 'Completar',
  salon: 'Completar',
  politicas: 'Completar',
  catalogo: 'Agregar',
  equipo: 'Agregar',
  cliente: 'Registrar',
  apartado: 'Apartar',
  abono: 'Abonar',
}

export type ChecklistRow = {
  id: ItemId
  label: string
  done: boolean
  cta: string
  href: string | null
  hint: string | null
}

function hrefOf(id: ItemId, latestBookingId: string | null): string | null {
  switch (id) {
    case 'empresa':
    case 'salon':
    case 'politicas':
      return `/empezar/${id}`
    case 'catalogo':
    case 'equipo':
      return `/empezar/${id}?volver=inicio`
    case 'cliente':
      return '/clientes?nuevo=1'
    case 'apartado':
      return '/calendario?reserva=1'
    case 'abono':
      return latestBookingId ? `/eventos/${latestBookingId}?tab=pagos` : null
  }
}

export function checklistRows(progress: Progress, latestBookingId: string | null): ChecklistRow[] {
  return progress.items.map((item) => {
    const href = item.blocked ? null : hrefOf(item.id, latestBookingId)
    return {
      id: item.id,
      label: ITEM_LABEL[item.id],
      done: item.done,
      cta: ITEM_CTA[item.id],
      href,
      hint: item.blocked ? 'Tras apartar' : null,
    }
  })
}
```

- [x] **Step 5: Correr la prueba**

Run: `pnpm test -- tests/unit/onboarding-progress.test.ts`
Expected: PASS. Luego `pnpm typecheck` y `pnpm lint`.

- [x] **Step 6: Commit**

```bash
git add src/modules/onboarding tests/unit/onboarding-progress.test.ts
git commit -m "feat(onboarding): dominio del avance por plan y destinos de la lista"
```

---

### Task 3: Marcas en los servicios de settings

**Cita:** R-11, D-23 (el rechazo `TIMEZONE_LOCKED` sigue igual), §4.3 (solo el Propietario).

**Files:**
- Modify: `src/modules/settings/service.ts` (`updateCompany`, `updateSettings`)
- Test: `tests/db/onboarding-marks.test.ts`

**Interfaces:**
- Consumes: campos nuevos de la Task 1.
- Produces:
  - `settingsService.updateCompany(ctx: Ctx, raw: CompanyInput, opts?: { confirmOnboarding?: boolean }): Promise<void>`
  - `settingsService.updateSettings(ctx: Ctx, raw: SettingsInput, opts?: { confirmOnboarding?: boolean }): Promise<void>`
  - Con `confirmOnboarding: true` se fija `onboardingConfirmedAt` / `policiesConfirmedAt` **en la misma transacción** y solo si estaban nulos (la primera confirmación conserva su fecha). Si el guardado falla, la marca no queda.

- [x] **Step 1: Escribir la prueba**

```ts
// tests/db/onboarding-marks.test.ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const admin: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: ['v'] }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: ['v'] }

const companyMark = async () =>
  (await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).onboardingConfirmedAt
const policiesMark = async () =>
  (await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })).policiesConfirmedAt

describe('confirmOnboarding', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('sin la opción, guardar no marca', async () => {
    await settingsService.updateCompany(owner, { name: 'Villa' })
    await settingsService.updateSettings(owner, { holdHours: 24 })
    expect(await companyMark()).toBeNull()
    expect(await policiesMark()).toBeNull()
  })

  it('con la opción marca en el mismo guardado y conserva la primera fecha', async () => {
    await settingsService.updateCompany(owner, { name: 'Villa' }, { confirmOnboarding: true })
    await settingsService.updateSettings(owner, { holdHours: 24 }, { confirmOnboarding: true })
    const first = await companyMark()
    expect(first).not.toBeNull()
    expect(await policiesMark()).not.toBeNull()
    expect((await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })).holdHours).toBe(24)
    await settingsService.updateCompany(owner, { name: 'Villa 2' }, { confirmOnboarding: true })
    expect((await companyMark())?.getTime()).toBe(first?.getTime())
  })

  it('si el guardado falla, la marca no queda', async () => {
    await prisma.company.update({ where: { id: 1 }, data: { timeZoneLockedAt: new Date() } })
    await expect(
      settingsService.updateCompany(owner, { timeZone: 'America/Mexico_City' }, { confirmOnboarding: true }),
    ).rejects.toMatchObject({ code: 'TIMEZONE_LOCKED' })
    expect(await companyMark()).toBeNull()
    await expect(
      settingsService.updateSettings(owner, { depositRuleType: 'PERCENT', depositRuleValue: '20000' }, { confirmOnboarding: true }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    expect(await policiesMark()).toBeNull()
  })

  it('Administrador y Vendedor reciben Forbidden y no marcan', async () => {
    for (const ctx of [admin, seller]) {
      await expect(settingsService.updateCompany(ctx, { name: 'X' }, { confirmOnboarding: true })).rejects.toMatchObject({ code: 'FORBIDDEN' })
      await expect(settingsService.updateSettings(ctx, { holdHours: 12 }, { confirmOnboarding: true })).rejects.toMatchObject({ code: 'FORBIDDEN' })
    }
    expect(await companyMark()).toBeNull()
    expect(await policiesMark()).toBeNull()
  })
})
```

- [x] **Step 2: Verificar que falla**

Run: `pnpm test:db -- tests/db/onboarding-marks.test.ts`
Expected: FAIL (la opción no existe; la marca queda nula).

- [x] **Step 3: Implementar en `service.ts`**

Antes de `export const settingsService`, agrega el tipo:

```ts
type ConfirmOptions = { confirmOnboarding?: boolean }
```

En `updateCompany`, cambia la firma a `async updateCompany(ctx: Ctx, raw: CompanyInput, opts: ConfirmOptions = {}): Promise<void>` y la línea del `update`:

```ts
      const mark =
        opts.confirmOnboarding && !before.onboardingConfirmedAt
          ? { onboardingConfirmedAt: new Date() }
          : {}
      const after = await tx.company.update({
        where: { id: 1 },
        data: { ...definedFields(input), ...mark },
      })
```

En `updateSettings`, firma `async updateSettings(ctx: Ctx, raw: SettingsInput, opts: ConfirmOptions = {}): Promise<void>` y:

```ts
      const mark =
        opts.confirmOnboarding && !before.policiesConfirmedAt
          ? { policiesConfirmedAt: new Date() }
          : {}
      const after = await tx.settings.update({
        where: { id: 1 },
        data: { ...definedFields(parsed.data), ...mark },
      })
```

- [x] **Step 4: Correr las pruebas**

Run: `pnpm test:db -- tests/db/onboarding-marks.test.ts tests/db/settings.test.ts`
Expected: PASS ambas (las existentes de settings no cambian).

- [x] **Step 5: Commit**

```bash
git add src/modules/settings/service.ts tests/db/onboarding-marks.test.ts
git commit -m "feat(onboarding): confirmar empresa y políticas en la misma transacción del guardado"
```

---

### Task 4: Hechos y carga del avance

**Cita:** R-11, D-24 (solo cuenta lo que el plan incluye), §4.3.

**Files:**
- Modify: `src/modules/settings/queries.ts`, `src/modules/venues/queries.ts`, `src/modules/catalog/queries.ts`, `src/modules/auth-access/queries.ts`, `src/modules/customers/queries.ts`, `src/modules/events/queries.ts`, `src/modules/payments/queries.ts`
- Create: `src/usecases/onboarding-progress.ts`
- Test: `tests/db/onboarding-progress.test.ts`

**Interfaces:**
- Consumes: `OnboardingFacts`, `Progress`, `buildProgress`, `requiredDone` de la Task 2.
- Produces (todas con `authorize(ctx, 'settings.manage')` salvo donde se indica):
  - `settingsQueries.onboardingMarks(ctx): Promise<{ companyConfirmed: boolean; policiesConfirmed: boolean }>`
  - `venuesQueries.countForOnboarding(ctx): Promise<{ active: number; ever: boolean }>` (`authorize 'venue.manage'`)
  - `catalogQueries.countActive(ctx): Promise<number>` (paquetes + servicios sin archivar)
  - `authAccessQueries.countActive(ctx): Promise<{ total: number; nonOwners: number }>` (`authorize 'user.manage'`)
  - `customersQueries.countAll(ctx): Promise<number>` (todas las filas)
  - `eventsQueries.bookingSummary(ctx): Promise<{ count: number; latestId: string | null }>` (estados HOLD, CONFIRMED, COMPLETED, EXPIRED; el más reciente por `createdAt`)
  - `paymentsQueries.countAll(ctx): Promise<number>`
  - `type OnboardingView = { plan: PlanName; progress: Progress; latestBookingId: string | null; activeUsers: number }`
  - `loadOnboarding(ctx: Ctx): Promise<OnboardingView | null>` — `null` si el actor no es un Propietario.
  - `needsOnboarding(ctx: Ctx): Promise<boolean>` — barato (marcas + salones): `true` solo para el Propietario con lo obligatorio pendiente.

- [x] **Step 1: Escribir la prueba**

```ts
// tests/db/onboarding-progress.test.ts
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { loadOnboarding, needsOnboarding } from '@/usecases/onboarding-progress'
import { registerPayment } from '@/usecases/register-payment'
import { truncateAll } from '../helpers/db'
import {
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
} from '../helpers/scheduling-seed'

const hour = () => new Date(Date.now() + 3_600_000)

describe('loadOnboarding', () => {
  describe('instalación nueva (solo el Propietario)', () => {
    beforeEach(async () => {
      await truncateAll()
      await settingsService.ensureDefaults()
      await prisma.user.create({
        data: { id: 'u-owner', name: 'Dueña', email: 'owner@x.test', role: 'OWNER' },
      })
    })

    it('todo pendiente y el asistente es obligatorio', async () => {
      const view = await loadOnboarding(owner)
      expect(view?.progress.doneCount).toBe(0)
      expect(view?.progress.requiredDone).toBe(false)
      expect(view?.activeUsers).toBe(1)
      expect(await needsOnboarding(owner)).toBe(true)
    })

    it('Administrador y Vendedor no ven el asistente', async () => {
      expect(await loadOnboarding(adminOf('v'))).toBeNull()
      expect(await needsOnboarding(adminOf('v'))).toBe(false)
    })

    it('confirmar empresa y políticas y crear un salón cierra lo obligatorio', async () => {
      await settingsService.updateCompany(owner, { name: 'Villa' }, { confirmOnboarding: true })
      await settingsService.updateSettings(owner, { holdHours: 24 }, { confirmOnboarding: true })
      expect(await needsOnboarding(owner)).toBe(true)
      await seedVenue()
      expect(await needsOnboarding(owner)).toBe(false)
    })

    it('un salón archivado cuenta como existido: no desvía, pero Salón vuelve a pedirse', async () => {
      await settingsService.updateCompany(owner, { name: 'Villa' }, { confirmOnboarding: true })
      await settingsService.updateSettings(owner, { holdHours: 24 }, { confirmOnboarding: true })
      await prisma.venue.create({ data: { name: 'Antiguo', archivedAt: new Date() } })
      expect(await needsOnboarding(owner)).toBe(false)
      const salon = (await loadOnboarding(owner))?.progress.items.find((i) => i.id === 'salon')
      expect(salon?.done).toBe(false)
    })
  })

  describe('con operación', () => {
    beforeEach(resetScheduling)

    it('cuenta equipo, cliente, apartado y abono, y da el apartado más reciente', async () => {
      const venue = await seedVenue()
      const event = await seedHeldEvent(venue.id, { holdExpiresAt: hour() })
      await prisma.eventLine.create({
        data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
      })
      let view = await loadOnboarding(owner)
      const done = (id: string) => view?.progress.items.find((i) => i.id === id)?.done
      expect(done('equipo')).toBe(true) // u-admin y u-seller
      expect(done('cliente')).toBe(true)
      expect(done('apartado')).toBe(true)
      expect(done('abono')).toBe(false)
      expect(view?.latestBookingId).toBe(event.id)

      await registerPayment(owner, event.id, { idempotencyKey: randomUUID(), amount: '1000.00', method: 'CASH' })
      view = await loadOnboarding(owner)
      expect(done('abono')).toBe(true)
    })

    it('un borrador no cuenta como apartado', async () => {
      const venue = await seedVenue()
      await seedEvent(venue.id, { status: 'DRAFT' })
      const view = await loadOnboarding(owner)
      expect(view?.progress.items.find((i) => i.id === 'apartado')?.done).toBe(false)
      expect(view?.latestBookingId).toBeNull()
    })
  })
})
```

- [x] **Step 2: Verificar que falla**

Run: `pnpm test:db -- tests/db/onboarding-progress.test.ts`
Expected: FAIL (el caso de uso no existe).

- [x] **Step 3: Agregar los conteos a cada `queries.ts`**

`src/modules/settings/queries.ts`, dentro de `settingsQueries`:

```ts
  async onboardingMarks(ctx: Ctx) {
    authorize(ctx, 'settings.manage')
    const [company, settings] = await Promise.all([
      prisma.company.findUniqueOrThrow({ where: { id: 1 }, select: { onboardingConfirmedAt: true } }),
      prisma.settings.findUniqueOrThrow({ where: { id: 1 }, select: { policiesConfirmedAt: true } }),
    ])
    return {
      companyConfirmed: company.onboardingConfirmedAt !== null,
      policiesConfirmed: settings.policiesConfirmedAt !== null,
    }
  },
```

`src/modules/venues/queries.ts`, dentro de `venuesQueries`:

```ts
  async countForOnboarding(ctx: Ctx): Promise<{ active: number; ever: boolean }> {
    authorize(ctx, 'venue.manage')
    const [active, all] = await Promise.all([
      prisma.venue.count({ where: { archivedAt: null } }),
      prisma.venue.count(),
    ])
    return { active, ever: all > 0 }
  },
```

`src/modules/catalog/queries.ts`, dentro de `catalogQueries`:

```ts
  async countActive(ctx: Ctx): Promise<number> {
    authorize(ctx, 'settings.manage')
    const [packages, services] = await Promise.all([
      prisma.package.count({ where: { archivedAt: null } }),
      prisma.service.count({ where: { archivedAt: null } }),
    ])
    return packages + services
  },
```

`src/modules/auth-access/queries.ts`, dentro de `authAccessQueries`:

```ts
  async countActive(ctx: Ctx): Promise<{ total: number; nonOwners: number }> {
    authorize(ctx, 'user.manage')
    const [total, nonOwners] = await Promise.all([
      prisma.user.count({ where: { archivedAt: null } }),
      prisma.user.count({ where: { archivedAt: null, role: { not: 'OWNER' } } }),
    ])
    return { total, nonOwners }
  },
```

`src/modules/customers/queries.ts`, dentro de `customersQueries`:

```ts
  countAll(ctx: Ctx): Promise<number> {
    authorize(ctx, 'settings.manage')
    return prisma.customer.count()
  },
```

`src/modules/events/queries.ts`, dentro de `eventsQueries` (`EventStatus` ya está importado arriba; agrega `authorize` e `prisma` a los imports si faltan):

```ts
  async bookingSummary(ctx: Ctx): Promise<{ count: number; latestId: string | null }> {
    authorize(ctx, 'settings.manage')
    const statuses: EventStatus[] = ['HOLD', 'CONFIRMED', 'COMPLETED', 'EXPIRED']
    const where = { status: { in: statuses } }
    const [count, latest] = await Promise.all([
      prisma.event.count({ where }),
      prisma.event.findFirst({ where, orderBy: { createdAt: 'desc' }, select: { id: true } }),
    ])
    return { count, latestId: latest?.id ?? null }
  },
```

`src/modules/payments/queries.ts`, dentro de `paymentsQueries`:

```ts
  countAll(ctx: Ctx): Promise<number> {
    authorize(ctx, 'settings.manage')
    return prisma.payment.count()
  },
```

Si algún archivo no importa `authorize`, `Ctx` o `prisma`, agrega el import (`import { authorize, type Ctx } from '@/lib/authz'`, `import { prisma } from '@/lib/db'`).

- [x] **Step 4: Implementar el caso de uso**

```ts
// src/usecases/onboarding-progress.ts
import type { Ctx } from '@/lib/authz'
import { currentPlan, type PlanName } from '@/lib/plan'
import { authAccessQueries } from '@/modules/auth-access/queries'
import { catalogQueries } from '@/modules/catalog/queries'
import { customersQueries } from '@/modules/customers/queries'
import { eventsQueries } from '@/modules/events/queries'
import {
  buildProgress,
  needsWizard,
  requiredDone,
  type OnboardingFacts,
  type Progress,
} from '@/modules/onboarding/domain'
import { paymentsQueries } from '@/modules/payments/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'

export type OnboardingView = {
  plan: PlanName
  progress: Progress
  latestBookingId: string | null
  activeUsers: number
}

function isOwner(ctx: Ctx): boolean {
  return ctx.actor.kind === 'user' && ctx.actor.role === 'OWNER'
}

/** Avance completo para el asistente y la franja. Solo el Propietario lo recibe. */
export async function loadOnboarding(ctx: Ctx): Promise<OnboardingView | null> {
  if (!isOwner(ctx)) return null
  const [marks, venues, catalogItems, users, customers, bookings, payments] = await Promise.all([
    settingsQueries.onboardingMarks(ctx),
    venuesQueries.countForOnboarding(ctx),
    catalogQueries.countActive(ctx),
    authAccessQueries.countActive(ctx),
    customersQueries.countAll(ctx),
    eventsQueries.bookingSummary(ctx),
    paymentsQueries.countAll(ctx),
  ])
  const facts: OnboardingFacts = {
    companyConfirmed: marks.companyConfirmed,
    policiesConfirmed: marks.policiesConfirmed,
    activeVenues: venues.active,
    everHadVenue: venues.ever,
    catalogItems,
    teamMembers: users.nonOwners,
    customers,
    bookings: bookings.count,
    payments,
  }
  const plan = currentPlan().name
  return {
    plan,
    progress: buildProgress(plan, facts),
    latestBookingId: bookings.latestId,
    activeUsers: users.total,
  }
}

/** Consulta corta del layout: ¿falta algo obligatorio para el Propietario? */
export async function needsOnboarding(ctx: Ctx): Promise<boolean> {
  if (!isOwner(ctx) || ctx.actor.kind !== 'user') return false
  const [marks, venues] = await Promise.all([
    settingsQueries.onboardingMarks(ctx),
    venuesQueries.countForOnboarding(ctx),
  ])
  return needsWizard(
    ctx.actor.role,
    requiredDone({ ...marks, everHadVenue: venues.ever }),
  )
}
```

- [x] **Step 5: Correr las pruebas y la puerta**

Run: `pnpm test:db -- tests/db/onboarding-progress.test.ts`
Expected: PASS. Luego `pnpm typecheck && pnpm lint`.

- [x] **Step 6: Commit**

```bash
git add src/modules src/usecases/onboarding-progress.ts tests/db/onboarding-progress.test.ts
git commit -m "feat(onboarding): hechos por módulo y caso de uso del avance"
```

**Pausa del coordinador:** revisar Tasks 1–4 (esquema, marcas, avance) antes de pantallas.

---

### Task 5: Marco del asistente

**Cita:** R-11, D-25 (pantalla completa, un paso por pantalla, Atrás y Continuar fijos abajo, barra segmentada), CA-11 (accesible por teclado).

**Files:**
- Create: `src/app/(onboarding)/empezar/layout.tsx`
- Create: `src/app/(onboarding)/empezar/page.tsx`
- Create: `src/app/(onboarding)/empezar/wizard-bar.ts`
- Create: `src/app/(onboarding)/empezar/wizard.ts`
- Create: `src/app/(onboarding)/empezar/wizard-frame.tsx`
- Create: `src/app/(onboarding)/empezar/wizard-footer.tsx`
- Modify: `src/proxy.ts` (matcher)
- Test: `tests/unit/wizard-nav.test.ts`

**Interfaces:**
- Consumes: `loadOnboarding`, `OnboardingView` (Task 4); `wizardSteps`, `neighbours`, `firstRequiredPending`, `stepHref`, `WizardId` (Task 2).
- Produces:
  - En `wizard-bar.ts` (puro, sin imports de servidor): `STEP_TITLE: Record<WizardId, string>`, `type BarSegment = { id: WizardId; label: string; state: 'done' | 'current' | 'todo' }` y `wizardBar(plan: PlanName, current: WizardId): BarSegment[]`.
  - `loadWizard(current: WizardId): Promise<{ ctx: Ctx; view: OnboardingView; bar: ReturnType<typeof wizardBar>; position: number; total: number; prev: string | null; next: string }>` — `notFound()` si `current` no es un paso del plan; `redirect('/inicio')` si no es Propietario.
  - `<WizardFrame title description bar position total>{children}</WizardFrame>` (server).
  - `<WizardFooter backHref={string | null}>{primary}</WizardFooter>` — barra fija inferior con Atrás (enlace) y el botón principal que se le pasa.

- [x] **Step 1: Escribir la prueba de la barra**

```ts
// tests/unit/wizard-nav.test.ts
import { describe, expect, it } from 'vitest'
import { STEP_TITLE, wizardBar } from '@/app/(onboarding)/empezar/wizard-bar'

describe('wizardBar', () => {
  it('marca hechos los anteriores, el actual y por hacer los siguientes', () => {
    const bar = wizardBar('max', 'salon')
    expect(bar.map((b) => b.state)).toEqual(['done', 'current', 'todo', 'todo', 'todo', 'todo'])
    expect(bar.map((b) => b.id)).toEqual(['empresa', 'salon', 'politicas', 'catalogo', 'equipo', 'listo'])
    expect(bar[1]?.label).toBe(STEP_TITLE.salon)
  })
  it('Starter tiene cuatro segmentos', () => {
    expect(wizardBar('starter', 'empresa')).toHaveLength(4)
  })
})
```


- [x] **Step 2: Verificar que falla**

Run: `pnpm test -- tests/unit/wizard-nav.test.ts`
Expected: FAIL (módulo inexistente).

- [x] **Step 3: `wizard-bar.ts`**

```ts
// src/app/(onboarding)/empezar/wizard-bar.ts
import type { PlanName } from '@/lib/plan'
import { wizardSteps, type WizardId } from '@/modules/onboarding/domain'

export const STEP_TITLE: Record<WizardId, string> = {
  empresa: 'Tu empresa',
  salon: 'Tu primer salón',
  politicas: 'Políticas',
  catalogo: 'Paquetes y servicios',
  equipo: 'Tu equipo',
  listo: 'Listo',
}

export type BarSegment = { id: WizardId; label: string; state: 'done' | 'current' | 'todo' }

export function wizardBar(plan: PlanName, current: WizardId): BarSegment[] {
  const order: WizardId[] = [...wizardSteps(plan), 'listo']
  const index = order.indexOf(current)
  return order.map((id, i) => ({
    id,
    label: STEP_TITLE[id],
    state: i < index ? 'done' : i === index ? 'current' : 'todo',
  }))
}
```

- [x] **Step 4: `wizard.ts`**

```ts
// src/app/(onboarding)/empezar/wizard.ts
import { notFound, redirect } from 'next/navigation'
import { requireCtx } from '@/lib/authz/server'
import { neighbours, type WizardId } from '@/modules/onboarding/domain'
import { loadOnboarding } from '@/usecases/onboarding-progress'
import { wizardBar } from './wizard-bar'

export async function loadWizard(current: WizardId) {
  const ctx = await requireCtx()
  const view = await loadOnboarding(ctx)
  if (!view) redirect('/inicio')
  const bar = wizardBar(view.plan, current)
  if (!bar.some((b) => b.id === current)) notFound()
  return {
    ctx,
    view,
    bar,
    position: bar.findIndex((b) => b.id === current) + 1,
    total: bar.length,
    ...neighbours(view.plan, current),
  }
}
```

- [x] **Step 5: `layout.tsx` y `page.tsx`**

```tsx
// src/app/(onboarding)/empezar/layout.tsx
import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { ToastProvider } from '@/components/toast'
import { requireCtx } from '@/lib/authz/server'
import { prisma } from '@/lib/db'

export const instant = false

export default async function OnboardingLayout({ children }: { children: ReactNode }) {
  const ctx = await requireCtx()
  if (ctx.actor.kind !== 'user' || ctx.actor.role !== 'OWNER') redirect('/inicio')
  const pending = await prisma.user.findUnique({
    where: { id: ctx.actor.id },
    select: { mustChangePassword: true },
  })
  if (pending?.mustChangePassword) redirect('/cambiar-contrasena')
  return <ToastProvider>{children}</ToastProvider>
}
```

```tsx
// src/app/(onboarding)/empezar/page.tsx
import { redirect } from 'next/navigation'
import { requireCtx } from '@/lib/authz/server'
import { stepHref } from '@/modules/onboarding/domain'
import { loadOnboarding } from '@/usecases/onboarding-progress'

export const instant = false

/** Entra al primer obligatorio pendiente; si no falta ninguno, el dueño va a Inicio. */
export default async function StartPage() {
  const ctx = await requireCtx()
  const view = await loadOnboarding(ctx)
  if (!view) redirect('/inicio')
  const pending = view.progress.items.find((i) => i.required && !i.done)
  redirect(pending ? stepHref(pending.id as 'empresa' | 'salon' | 'politicas') : '/inicio')
}
```

- [x] **Step 6: `wizard-frame.tsx` y `wizard-footer.tsx`**

```tsx
// src/app/(onboarding)/empezar/wizard-frame.tsx
import type { ReactNode } from 'react'
import { cn } from 'cn'
import type { BarSegment } from './wizard-bar'

export function WizardFrame({
  title,
  description,
  bar,
  position,
  total,
  children,
}: {
  title: string
  description: string
  bar: BarSegment[]
  position: number
  total: number
  children: ReactNode
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-6 px-4 pb-32 pt-6">
      <header className="grid gap-3">
        <p className="text-sm font-medium text-muted-foreground">
          Paso {position} de {total}
        </p>
        <ol aria-label="Avance" className="grid auto-cols-fr grid-flow-col gap-1.5">
          {bar.map((segment) => (
            <li
              key={segment.id}
              aria-current={segment.state === 'current' ? 'step' : undefined}
              className={cn(
                'h-1.5 rounded-full',
                segment.state === 'todo' ? 'bg-muted' : 'bg-primary',
              )}
            >
              <span className="sr-only">
                {segment.label}
                {segment.state === 'done' ? ' (hecho)' : segment.state === 'current' ? ' (actual)' : ''}
              </span>
            </li>
          ))}
        </ol>
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </header>
      {children}
    </main>
  )
}
```

```tsx
// src/app/(onboarding)/empezar/wizard-footer.tsx
import type { ReactNode } from 'react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from 'cn'

/** Barra fija abajo. Va dentro del `<form>` del paso, así que el botón principal lo envía. */
export function WizardFooter({
  backHref,
  children,
}: {
  backHref: string | null
  children: ReactNode
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
      <div className="mx-auto flex w-full max-w-lg items-center gap-3">
        {backHref ? (
          <Link href={backHref} className={cn(buttonVariants({ variant: 'outline' }), 'px-5')}>
            Atrás
          </Link>
        ) : null}
        <div className="flex min-w-0 flex-1 justify-end gap-3">{children}</div>
      </div>
    </div>
  )
}
```

- [x] **Step 7: Sesión en `/empezar`**

En `src/proxy.ts` cambia el matcher:

```ts
  matcher: ['/inicio', '/configuracion/:path*', '/empezar/:path*', '/prototipo/:path*'],
```

- [x] **Step 8: Correr pruebas y puerta**

Run: `pnpm test -- tests/unit/wizard-nav.test.ts tests/unit/no-brand-hex.test.ts && pnpm typecheck && pnpm lint`
Expected: PASS. (`pnpm build` se corre al terminar la Task 6, cuando ya hay una página en el grupo.)

- [x] **Step 9: Commit**

```bash
git add "src/app/(onboarding)" src/proxy.ts tests/unit/wizard-nav.test.ts
git commit -m "feat(onboarding): marco del asistente a pantalla completa"
```

---

### Task 6: Paso Empresa

**Cita:** R-11, D-23 (aviso y texto fijo de la zona), D-25 (nombre, logo, color, claro/oscuro con vista previa), §4.3.

**Files:**
- Create: `src/usecases/confirm-company-step.ts`
- Create: `src/app/(onboarding)/empezar/empresa/page.tsx`
- Create: `src/app/(onboarding)/empezar/empresa/company-step-form.tsx`
- Create: `src/app/(onboarding)/empezar/empresa/actions.ts`
- Create: `src/app/(onboarding)/empezar/empresa/time-zones.ts`
- Test: `tests/db/confirm-company-step.test.ts`, `tests/unit/time-zones.test.ts`

**Interfaces:**
- Consumes: `appearanceService.save(ctx, {name, primaryColor, menuScheme}, logo?)`, `settingsService.updateCompany(ctx, raw, opts)` (Task 3), `loadWizard` (Task 5), `previewAppearanceAction` de `@/app/(app)/(v0)/configuracion/apariencia/actions` (reutilizada tal cual: escribe la cookie de vista previa que pinta `RootLayout`).
- Produces:
  - `confirmCompanyStep(ctx: Ctx, input: { name: string; primaryColor: string; menuScheme: 'LIGHT' | 'DARK'; timeZone: string }, logo?: { type: string; size: number; bytes: Uint8Array }): Promise<void>` — guarda apariencia y luego `updateCompany({ timeZone }, { confirmOnboarding: true })`. Si la zona está fija y se manda otra, `TIMEZONE_LOCKED` y la marca no queda.
  - `saveCompanyStepAction(prev: Result<null> | null, fd: FormData): Promise<Result<null>>` — termina en `redirect(neighbours(plan,'empresa').next)`.
  - `zoneOptions(current: string): { value: string; label: string }[]` — zonas de México más la actual si no está en la lista.

- [x] **Step 1: Pruebas**

```ts
// tests/unit/time-zones.test.ts
import { describe, expect, it } from 'vitest'
import { zoneOptions } from '@/app/(onboarding)/empezar/empresa/time-zones'

describe('zoneOptions', () => {
  it('incluye Tijuana y deja la actual aunque no esté en la lista', () => {
    expect(zoneOptions('America/Tijuana').some((z) => z.value === 'America/Tijuana')).toBe(true)
    const custom = zoneOptions('Europe/Madrid')
    expect(custom[0]?.value).toBe('Europe/Madrid')
    expect(custom.filter((z) => z.value === 'Europe/Madrid')).toHaveLength(1)
  })
})
```

```ts
// tests/db/confirm-company-step.test.ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { confirmCompanyStep } from '@/usecases/confirm-company-step'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: ['v'] }
const input = {
  name: 'Villa Aurora',
  primaryColor: '#1F4D3A',
  menuScheme: 'LIGHT' as const,
  timeZone: 'America/Mexico_City',
}
const company = () => prisma.company.findUniqueOrThrow({ where: { id: 1 } })

describe('confirmCompanyStep', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('guarda nombre, color, esquema y zona, y marca el paso', async () => {
    await confirmCompanyStep(owner, input)
    const c = await company()
    expect(c).toMatchObject({ name: 'Villa Aurora', menuScheme: 'LIGHT', timeZone: 'America/Mexico_City' })
    expect(c.onboardingConfirmedAt).not.toBeNull()
  })

  it('con la zona fija, otra zona se rechaza y el paso no queda marcado', async () => {
    await prisma.company.update({ where: { id: 1 }, data: { timeZoneLockedAt: new Date() } })
    await expect(confirmCompanyStep(owner, input)).rejects.toMatchObject({ code: 'TIMEZONE_LOCKED' })
    expect((await company()).onboardingConfirmedAt).toBeNull()
  })

  it('con la zona fija, mandar la misma zona sí confirma', async () => {
    await prisma.company.update({ where: { id: 1 }, data: { timeZoneLockedAt: new Date() } })
    await confirmCompanyStep(owner, { ...input, timeZone: 'America/Tijuana' })
    expect((await company()).onboardingConfirmedAt).not.toBeNull()
  })

  it('un nombre corto o un color inválido se rechazan sin marcar', async () => {
    await expect(confirmCompanyStep(owner, { ...input, name: 'A' })).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(confirmCompanyStep(owner, { ...input, primaryColor: 'rojo' })).rejects.toMatchObject({ code: 'VALIDATION' })
    expect((await company()).onboardingConfirmedAt).toBeNull()
  })

  it('el Vendedor recibe Forbidden', async () => {
    await expect(confirmCompanyStep(seller, input)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
```

- [x] **Step 2: Verificar que fallan**

Run: `pnpm test -- tests/unit/time-zones.test.ts && pnpm test:db -- tests/db/confirm-company-step.test.ts`
Expected: FAIL (módulos inexistentes).

- [x] **Step 3: `time-zones.ts` y el caso de uso**

```ts
// src/app/(onboarding)/empezar/empresa/time-zones.ts
const MX_ZONES: { value: string; label: string }[] = [
  { value: 'America/Tijuana', label: 'Tijuana (Baja California)' },
  { value: 'America/Hermosillo', label: 'Hermosillo (Sonora)' },
  { value: 'America/Mazatlan', label: 'Mazatlán (Pacífico)' },
  { value: 'America/Chihuahua', label: 'Chihuahua' },
  { value: 'America/Mexico_City', label: 'Ciudad de México (Centro)' },
  { value: 'America/Monterrey', label: 'Monterrey' },
  { value: 'America/Merida', label: 'Mérida' },
  { value: 'America/Cancun', label: 'Cancún (Sureste)' },
]

export function zoneOptions(current: string): { value: string; label: string }[] {
  return MX_ZONES.some((z) => z.value === current)
    ? MX_ZONES
    : [{ value: current, label: current }, ...MX_ZONES]
}
```

```ts
// src/usecases/confirm-company-step.ts
import type { Ctx } from '@/lib/authz'
import { appearanceService } from '@/modules/appearance/service'
import { settingsService } from '@/modules/settings/service'

/**
 * Paso Empresa del asistente. La apariencia y el archivo del logo tienen su propia
 * transacción; la zona y la marca van juntas en la de `updateCompany`. Si la zona falla,
 * la apariencia ya guardada no estorba: el dueño reintenta con la zona corregida.
 */
export async function confirmCompanyStep(
  ctx: Ctx,
  input: {
    name: string
    primaryColor: string
    menuScheme: 'LIGHT' | 'DARK'
    timeZone: string
  },
  logo?: { type: string; size: number; bytes: Uint8Array },
): Promise<void> {
  const { timeZone, ...appearance } = input
  await appearanceService.save(ctx, appearance, logo)
  await settingsService.updateCompany(ctx, { timeZone }, { confirmOnboarding: true })
}
```

- [x] **Step 4: La acción**

```ts
// src/app/(onboarding)/empezar/empresa/actions.ts
'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { formError } from '@/app/(app)/form-error'
import { requireCtx } from '@/lib/authz/server'
import { ValidationError } from '@/lib/errors'
import { currentPlan } from '@/lib/plan'
import { ok, type Result } from '@/lib/result'
import { PREVIEW_COOKIE } from '@/lib/theme/preview'
import { assertLogo } from '@/modules/appearance/logo'
import { neighbours } from '@/modules/onboarding/domain'
import { confirmCompanyStep } from '@/usecases/confirm-company-step'

export async function saveCompanyStepAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    const menuScheme = String(fd.get('menuScheme') ?? '')
    if (menuScheme !== 'LIGHT' && menuScheme !== 'DARK') {
      throw new ValidationError('Elige claro u oscuro.', 'menuScheme')
    }
    const file = fd.get('logo')
    const logo =
      file instanceof File && file.size > 0
        ? { type: file.type, size: file.size, bytes: new Uint8Array(await file.arrayBuffer()) }
        : undefined
    if (logo) assertLogo(logo)
    await confirmCompanyStep(
      ctx,
      {
        name: String(fd.get('name') ?? ''),
        primaryColor: String(fd.get('primaryColor') ?? ''),
        menuScheme,
        timeZone: String(fd.get('timeZone') ?? ''),
      },
      logo,
    )
    // Lo guardado ya es lo real: la vista previa deja de pintar encima.
    ;(await cookies()).delete({ name: PREVIEW_COOKIE, path: '/', httpOnly: true, sameSite: 'lax' })
    revalidatePath('/', 'layout')
    redirect(neighbours(currentPlan().name, 'empresa').next)
  } catch (e) {
    return formError(e)
  }
  return ok(null)
}
```

(El `return ok(null)` final nunca se alcanza porque `redirect` lanza; lo exige el tipo de retorno.)

- [x] **Step 5: La página y el formulario**

```tsx
// src/app/(onboarding)/empezar/empresa/page.tsx
import { logoDataUrl } from '@/modules/appearance/logo-src'
import { appearanceQueries } from '@/modules/appearance/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { loadWizard } from '../wizard'
import { WizardFrame } from '../wizard-frame'
import { CompanyStepForm } from './company-step-form'
import { zoneOptions } from './time-zones'

export const instant = false
export const metadata = { title: 'Tu empresa' }

export default async function CompanyStepPage() {
  const { ctx, bar, position, total, prev } = await loadWizard('empresa')
  const [appearance, company] = await Promise.all([
    appearanceQueries.getAppearance(),
    settingsQueries.getCompanyPrivate(ctx),
  ])
  return (
    <WizardFrame
      title="Tu empresa"
      description="Cómo se llama tu negocio y cómo quieres que se vea la aplicación."
      bar={bar}
      position={position}
      total={total}
    >
      <CompanyStepForm
        backHref={prev}
        appearance={{
          name: appearance.name === 'Mi empresa' ? '' : appearance.name,
          primaryColor: appearance.primaryColor,
          menuScheme: appearance.menuScheme,
          logoSrc: await logoDataUrl(appearance.logoPath),
        }}
        timeZone={company.timeZone}
        timeZoneLocked={company.timeZoneLockedAt !== null}
        zones={zoneOptions(company.timeZone)}
      />
    </WizardFrame>
  )
}
```

```tsx
// src/app/(onboarding)/empezar/empresa/company-step-form.tsx
'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { previewAppearanceAction } from '@/app/(app)/(v0)/configuracion/apariencia/actions'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { saveCompanyStepAction } from './actions'
import { WizardFooter } from '../wizard-footer'

type Props = {
  backHref: string | null
  appearance: {
    name: string
    primaryColor: string
    menuScheme: 'LIGHT' | 'DARK'
    logoSrc: string | null
  }
  timeZone: string
  timeZoneLocked: boolean
  zones: { value: string; label: string }[]
}

export function CompanyStepForm({ backHref, appearance, timeZone, timeZoneLocked, zones }: Props) {
  const [state, action, pending] = useActionState(saveCompanyStepAction, null)
  const [color, setColor] = useState(appearance.primaryColor.toLowerCase())
  const [scheme, setScheme] = useState(appearance.menuScheme)
  const [, previewAction] = useActionState(previewAppearanceAction, null)
  const previewForm = useRef<HTMLFormElement>(null)
  const first = useRef(true)

  // Vista previa viva: cada cambio de color o esquema pinta la pantalla con la cookie de vista previa.
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    previewForm.current?.requestSubmit()
  }, [color, scheme])

  const error = state && !state.ok ? state.error : null
  const fieldError = (field: string) => (error?.field === field ? error.message : null)

  return (
    <>
      <form ref={previewForm} action={previewAction} hidden>
        <input type="hidden" name="primaryColor" value={color} />
        <input type="hidden" name="menuScheme" value={scheme} />
      </form>
      <form action={action} className="grid gap-5">
        <Field label="Nombre comercial" htmlFor="name" error={fieldError('name')}>
          <input name="name" defaultValue={appearance.name} autoComplete="organization" className={controlClass} />
        </Field>

        <Field
          label="Zona horaria"
          htmlFor="timeZone"
          error={fieldError('timeZone')}
          hint={
            timeZoneLocked
              ? 'Fija desde la primera reserva.'
              : 'Se fija al apartar la primera fecha.'
          }
        >
          {timeZoneLocked ? (
            <>
              <input type="hidden" name="timeZone" value={timeZone} />
              <p className="min-h-11 content-center text-base">{timeZone}</p>
            </>
          ) : (
            <select name="timeZone" defaultValue={timeZone} className={controlClass}>
              {zones.map((zone) => (
                <option key={zone.value} value={zone.value}>
                  {zone.label}
                </option>
              ))}
            </select>
          )}
        </Field>

        <div className="grid gap-1.5">
          <label htmlFor="primaryColor" className="text-sm font-medium">
            Color principal
          </label>
          <input
            id="primaryColor"
            name="primaryColor"
            type="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            className="h-11 w-20 cursor-pointer rounded-control border-[1.5px] border-border-control bg-card p-1"
          />
          {fieldError('primaryColor') ? (
            <p className="text-sm text-destructive">{fieldError('primaryColor')}</p>
          ) : null}
        </div>

        <fieldset className="grid gap-1">
          <legend className="text-sm font-medium">Esquema</legend>
          {(['LIGHT', 'DARK'] as const).map((value) => (
            <label key={value} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="menuScheme"
                value={value}
                checked={scheme === value}
                onChange={() => setScheme(value)}
                className="size-5"
              />
              {value === 'LIGHT' ? 'Claro' : 'Oscuro'}
            </label>
          ))}
        </fieldset>

        <div className="grid gap-1.5">
          <label htmlFor="logo" className="text-sm font-medium">
            Logo (opcional)
          </label>
          {appearance.logoSrc ? (
            <Image
              src={appearance.logoSrc}
              alt="Logo actual"
              width={256}
              height={64}
              unoptimized
              className="h-16 w-auto max-w-full object-contain"
            />
          ) : null}
          <input
            id="logo"
            name="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className={`${controlClass} cursor-pointer py-0 file:mr-3 file:min-h-11 file:cursor-pointer file:border-0 file:bg-muted file:px-3 file:text-foreground`}
          />
          <p className="text-sm text-muted-foreground">
            Usa PNG o JPEG para que salga en recibos y contratos.
          </p>
        </div>

        <FormError message={error && !error.field ? error.message : null} />
        <WizardFooter backHref={backHref}>
          <Button type="submit" loading={pending} className="min-w-32">
            {pending ? 'Guardando…' : 'Continuar'}
          </Button>
        </WizardFooter>
      </form>
    </>
  )
}
```

Nota: `Field` clona su único hijo para ponerle `id`. En la zona fija el hijo es un fragmento, que `cloneElement` no usa como control; el hint y el texto igual se ven. Si `Field` rechaza un fragmento, envuelve el texto en `<div>` en vez del fragmento.

- [x] **Step 6: Correr pruebas, puerta y build**

Run: `pnpm test -- tests/unit/time-zones.test.ts && pnpm test:db -- tests/db/confirm-company-step.test.ts && pnpm typecheck && pnpm lint && pnpm build`
Expected: PASS y build exit 0 (primera vez con el grupo `(onboarding)`; confirma que `/empezar/empresa` compila).

- [x] **Step 7: Commit**

```bash
git add src/usecases/confirm-company-step.ts "src/app/(onboarding)" tests/unit/time-zones.test.ts tests/db/confirm-company-step.test.ts
git commit -m "feat(onboarding): paso Empresa con vista previa y zona horaria"
```

---

### Task 7: Paso Salón

**Cita:** R-11, D-24 (tope `MAX_VENUES` del plan), CA-9 (modos de ocupación).

**Files:**
- Create: `src/app/(onboarding)/empezar/salon/parse.ts`
- Create: `src/app/(onboarding)/empezar/salon/save-venue.ts`
- Modify: `src/modules/venues/queries.ts` (agrega `firstActive`)
- Create: `src/app/(onboarding)/empezar/salon/page.tsx`
- Create: `src/app/(onboarding)/empezar/salon/venue-step-form.tsx`
- Create: `src/app/(onboarding)/empezar/salon/actions.ts`
- Test: `tests/unit/wizard-venue-parse.test.ts`, `tests/db/wizard-venue.test.ts`

**Interfaces:**
- Consumes: `venuesService.create/update`, `venuesQueries.listForCtx`, `shiftsFromForm` de `@/app/(app)/(v0)/configuracion/salones/parse`, `VenueInput` de `@/modules/venues/schemas`.
- Produces:
  - `venueStepFromForm(fd: FormData): VenueInput` — nombre, capacidad, `occupancyMode`, turnos (solo si `SHIFTS`), `bufferBeforeMin`, `bufferAfterMin`. **No incluye campos de anticipo**: en alta nacen en `null` y en edición se conservan (`venuesService.update` mantiene el valor cuando llega `undefined`).
  - `saveVenueStepAction(prev: Result<null> | null, fd: FormData): Promise<Result<null>>` — si hay un salón activo (el más antiguo) lo actualiza; si no, lo crea. Termina en `redirect` al siguiente paso.

- [x] **Step 1: Pruebas**

```ts
// tests/unit/wizard-venue-parse.test.ts
import { describe, expect, it } from 'vitest'
import { venueStepFromForm } from '@/app/(onboarding)/empezar/salon/parse'

function form(entries: [string, string][]): FormData {
  const fd = new FormData()
  for (const [k, v] of entries) fd.append(k, v)
  return fd
}

describe('venueStepFromForm', () => {
  it('día completo: sin turnos y sin campos de anticipo', () => {
    const v = venueStepFromForm(
      form([['name', 'Jardín'], ['capacity', '150'], ['occupancyMode', 'FULL_DAY'], ['bufferBeforeMin', '0'], ['bufferAfterMin', '0']]),
    )
    expect(v).toEqual({
      name: 'Jardín', capacity: 150, occupancyMode: 'FULL_DAY', shifts: [], bufferBeforeMin: 0, bufferAfterMin: 0,
    })
    expect('depositRuleType' in v).toBe(false)
  })
  it('por turnos: lee los turnos', () => {
    const v = venueStepFromForm(
      form([
        ['name', 'Jardín'], ['capacity', '80'], ['occupancyMode', 'SHIFTS'],
        ['shiftName', 'Tarde'], ['shiftStart', '14:00'], ['shiftEnd', '20:00'],
        ['bufferBeforeMin', '60'], ['bufferAfterMin', '30'],
      ]),
    )
    expect(v.shifts).toEqual([{ name: 'Tarde', start: '14:00', end: '20:00', endsNextDay: false }])
    expect(v.bufferBeforeMin).toBe(60)
  })
  it('capacidad vacía vale 0', () => {
    expect(venueStepFromForm(form([['name', 'X'], ['occupancyMode', 'FULL_DAY']])).capacity).toBe(0)
  })
})
```

```ts
// tests/db/wizard-venue.test.ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { venuesService } from '@/modules/venues/service'
import { saveVenueStep } from '@/app/(onboarding)/empezar/salon/save-venue'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const input = { name: 'Jardín', capacity: 100, occupancyMode: 'FULL_DAY' as const, shifts: [], bufferBeforeMin: 0, bufferAfterMin: 0 }

describe('saveVenueStep', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('sin salón crea uno', async () => {
    await saveVenueStep(owner, input)
    expect(await prisma.venue.count({ where: { archivedAt: null } })).toBe(1)
  })

  it('con un salón activo lo edita sin duplicar y conserva su anticipo propio', async () => {
    const { id } = await venuesService.create(owner, { ...input, depositRuleType: 'FIXED', depositRuleValue: '500000' })
    await saveVenueStep(owner, { ...input, name: 'Jardín Real', capacity: 200 })
    const rows = await prisma.venue.findMany({ where: { archivedAt: null } })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id, name: 'Jardín Real', capacity: 200, depositRuleType: 'FIXED', depositRuleValue: 500000n })
  })

  it('un salón archivado no se reutiliza', async () => {
    await prisma.venue.create({ data: { name: 'Viejo', archivedAt: new Date() } })
    await saveVenueStep(owner, input)
    expect(await prisma.venue.count({ where: { archivedAt: null } })).toBe(1)
    expect(await prisma.venue.count()).toBe(2)
  })
})
```

- [x] **Step 2: Verificar que fallan**

Run: `pnpm test -- tests/unit/wizard-venue-parse.test.ts && pnpm test:db -- tests/db/wizard-venue.test.ts`
Expected: FAIL.

- [x] **Step 3: `parse.ts` y `save-venue.ts`**

```ts
// src/app/(onboarding)/empezar/salon/parse.ts
import { shiftsFromForm } from '@/app/(app)/(v0)/configuracion/salones/parse'
import type { VenueInput } from '@/modules/venues/schemas'

export function venueStepFromForm(fd: FormData): VenueInput {
  const occupancyMode = String(fd.get('occupancyMode') ?? 'FULL_DAY') as
    | 'FULL_DAY'
    | 'SHIFTS'
    | 'TIME_RANGE'
  return {
    name: String(fd.get('name') ?? ''),
    capacity: Number(fd.get('capacity') || 0),
    occupancyMode,
    shifts: occupancyMode === 'SHIFTS' ? shiftsFromForm(fd) : [],
    bufferBeforeMin: Number(fd.get('bufferBeforeMin') || 0),
    bufferAfterMin: Number(fd.get('bufferAfterMin') || 0),
  }
}
```

```ts
// src/app/(onboarding)/empezar/salon/save-venue.ts
import type { Ctx } from '@/lib/authz'
import type { VenueInput } from '@/modules/venues/schemas'
import { venuesQueries } from '@/modules/venues/queries'
import { venuesService } from '@/modules/venues/service'

/** Crea el primer salón o edita el activo más antiguo; nunca duplica al volver con «Atrás». */
export async function saveVenueStep(ctx: Ctx, input: VenueInput): Promise<void> {
  const [existing] = await venuesQueries.listForCtx(ctx)
  if (existing) await venuesService.update(ctx, existing.id, input)
  else await venuesService.create(ctx, input)
}
```

`listForCtx` ordena por nombre; para "el más antiguo" agrega en `src/modules/venues/queries.ts` (junto a `listForCtx`) la opción que el asistente necesita, sin tocar a los demás llamadores:

```ts
  async firstActive(ctx: Ctx) {
    authorize(ctx, 'venue.read')
    return prisma.venue.findFirst({ where: { archivedAt: null }, orderBy: { createdAt: 'asc' } })
  },
```

y en `save-venue.ts` usa `const existing = await venuesQueries.firstActive(ctx)`.

- [x] **Step 4: La acción, la página y el formulario**

```ts
// src/app/(onboarding)/empezar/salon/actions.ts
'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { formError } from '@/app/(app)/form-error'
import { requireCtx } from '@/lib/authz/server'
import { currentPlan } from '@/lib/plan'
import { ok, type Result } from '@/lib/result'
import { neighbours } from '@/modules/onboarding/domain'
import { venueStepFromForm } from './parse'
import { saveVenueStep } from './save-venue'

export async function saveVenueStepAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await saveVenueStep(ctx, venueStepFromForm(fd))
    revalidatePath('/configuracion/salones')
    redirect(neighbours(currentPlan().name, 'salon').next)
  } catch (e) {
    return formError(e)
  }
  return ok(null)
}
```

```tsx
// src/app/(onboarding)/empezar/salon/page.tsx
import { venuesQueries } from '@/modules/venues/queries'
import { loadWizard } from '../wizard'
import { WizardFrame } from '../wizard-frame'
import { VenueStepForm } from './venue-step-form'

export const instant = false
export const metadata = { title: 'Tu primer salón' }

type Shift = { name: string; start: string; end: string; endsNextDay: boolean }

export default async function VenueStepPage() {
  const { ctx, bar, position, total, prev } = await loadWizard('salon')
  const venue = await venuesQueries.firstActive(ctx)
  return (
    <WizardFrame
      title="Tu primer salón"
      description="Con esto ya puedes apartar fechas. El anticipo propio y más salones se ven en Configuración."
      bar={bar}
      position={position}
      total={total}
    >
      <VenueStepForm
        backHref={prev}
        venue={{
          name: venue?.name ?? '',
          capacity: venue?.capacity ?? 0,
          occupancyMode: venue?.occupancyMode ?? 'FULL_DAY',
          shifts: (venue?.shifts as Shift[] | undefined) ?? [],
          bufferBeforeMin: venue?.bufferBeforeMin ?? 0,
          bufferAfterMin: venue?.bufferAfterMin ?? 0,
        }}
      />
    </WizardFrame>
  )
}
```

```tsx
// src/app/(onboarding)/empezar/salon/venue-step-form.tsx
'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { saveVenueStepAction } from './actions'
import { WizardFooter } from '../wizard-footer'

type Shift = { name: string; start: string; end: string; endsNextDay: boolean }
type Venue = {
  name: string
  capacity: number
  occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
  shifts: Shift[]
  bufferBeforeMin: number
  bufferAfterMin: number
}

const MODES = [
  { value: 'FULL_DAY', label: 'Día completo' },
  { value: 'TIME_RANGE', label: 'Por horario' },
  { value: 'SHIFTS', label: 'Por turnos' },
] as const

export function VenueStepForm({ backHref, venue }: { backHref: string | null; venue: Venue }) {
  const [state, action, pending] = useActionState(saveVenueStepAction, null)
  const [mode, setMode] = useState(venue.occupancyMode)
  const [shifts, setShifts] = useState<Shift[]>(
    venue.shifts.length ? venue.shifts : [{ name: '', start: '14:00', end: '22:00', endsNextDay: false }],
  )
  const error = state && !state.ok ? state.error : null
  const fieldError = (field: string) => (error?.field === field ? error.message : null)

  return (
    <form action={action} className="grid gap-5">
      <Field label="Nombre del salón" htmlFor="name" error={fieldError('name')}>
        <input name="name" defaultValue={venue.name} className={controlClass} />
      </Field>
      <Field label="Capacidad (personas)" htmlFor="capacity" error={fieldError('capacity')}>
        <input name="capacity" type="number" inputMode="numeric" min={0} defaultValue={venue.capacity} className={controlClass} />
      </Field>
      <Field label="Cómo se renta" htmlFor="occupancyMode" error={fieldError('occupancyMode')}>
        <select
          name="occupancyMode"
          value={mode}
          onChange={(event) => setMode(event.target.value as Venue['occupancyMode'])}
          className={controlClass}
        >
          {MODES.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </Field>

      {mode === 'SHIFTS' ? (
        <fieldset className="grid gap-3">
          <legend className="text-sm font-medium">Turnos</legend>
          {shifts.map((shift, i) => (
            <div key={i} className="grid gap-2 rounded-card bg-muted/40 p-3">
              <Field label={`Nombre del turno ${i + 1}`} htmlFor={`shiftName-${i}`}>
                <input name="shiftName" defaultValue={shift.name} className={controlClass} />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Inicio" htmlFor={`shiftStart-${i}`}>
                  <input name="shiftStart" type="time" defaultValue={shift.start} className={controlClass} />
                </Field>
                <Field label="Fin" htmlFor={`shiftEnd-${i}`}>
                  <input name="shiftEnd" type="time" defaultValue={shift.end} className={controlClass} />
                </Field>
              </div>
              <label className="flex min-h-11 items-center gap-3">
                <input type="checkbox" name="shiftNext" value={i} defaultChecked={shift.endsNextDay} className="size-5" />
                Termina al día siguiente
              </label>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            onClick={() => setShifts([...shifts, { name: '', start: '14:00', end: '22:00', endsNextDay: false }])}
          >
            Agregar turno
          </Button>
          {fieldError('shifts') ? <p className="text-sm text-destructive">{fieldError('shifts')}</p> : null}
        </fieldset>
      ) : null}

      <details className="rounded-card border border-border px-3">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">
          Montaje y limpieza
        </summary>
        <div className="grid gap-3 pb-3">
          <Field label="Montaje (min antes)" htmlFor="bufferBeforeMin" error={fieldError('bufferBeforeMin')}>
            <input name="bufferBeforeMin" type="number" inputMode="numeric" min={0} defaultValue={venue.bufferBeforeMin} className={controlClass} />
          </Field>
          <Field label="Limpieza (min después)" htmlFor="bufferAfterMin" error={fieldError('bufferAfterMin')}>
            <input name="bufferAfterMin" type="number" inputMode="numeric" min={0} defaultValue={venue.bufferAfterMin} className={controlClass} />
          </Field>
        </div>
      </details>

      <FormError message={error && !error.field ? error.message : null} />
      <WizardFooter backHref={backHref}>
        <Button type="submit" loading={pending} className="min-w-32">
          {pending ? 'Guardando…' : 'Continuar'}
        </Button>
      </WizardFooter>
    </form>
  )
}
```

- [x] **Step 5: Correr pruebas y puerta**

Run: `pnpm test -- tests/unit/wizard-venue-parse.test.ts && pnpm test:db -- tests/db/wizard-venue.test.ts tests/db/plan-caps.test.ts && pnpm typecheck && pnpm lint`
Expected: PASS (el tope de salones del plan sigue protegido por el servicio).

- [x] **Step 6: Commit**

```bash
git add "src/app/(onboarding)/empezar/salon" src/modules/venues/queries.ts tests/unit/wizard-venue-parse.test.ts tests/db/wizard-venue.test.ts
git commit -m "feat(onboarding): paso Salón (alta o edición del primer salón)"
```

---

### Task 8: Paso Políticas

**Cita:** R-11, D-24 (Starter solo horas de apartado; Plus y Max anticipo, días para liquidar y descuento).

**Files:**
- Create: `src/app/(onboarding)/empezar/politicas/page.tsx`
- Create: `src/app/(onboarding)/empezar/politicas/policies-step-form.tsx`
- Create: `src/app/(onboarding)/empezar/politicas/actions.ts`
- Test: `tests/db/wizard-policies.test.ts`

**Interfaces:**
- Consumes: `policiesFromForm(fd, showSales)` de `@/app/(app)/(v0)/configuracion/politicas/parse`; `settingsService.updateSettings(ctx, raw, { confirmOnboarding: true })` (Task 3); `settingsQueries.getSettings`.
- Produces: `savePoliciesStepAction(prev, fd)` — `showSales = areaOn(currentPlan().name, 'catalog')`; confirma `policiesConfirmedAt` en la misma transacción y redirige al siguiente paso.

- [x] **Step 1: Prueba**

```ts
// tests/db/wizard-policies.test.ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { policiesFromForm } from '@/app/(app)/(v0)/configuracion/politicas/parse'
import { settingsService } from '@/modules/settings/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const admin: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: ['v'] }

function form(entries: Record<string, string>): FormData {
  const fd = new FormData()
  for (const [k, v] of Object.entries(entries)) fd.set(k, v)
  return fd
}
const mark = async () => (await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })).policiesConfirmedAt

describe('paso Políticas', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('Starter: solo horas de apartado; deja el resto como estaba y marca', async () => {
    await settingsService.updateSettings(owner, policiesFromForm(form({ holdHours: '24' }), false), { confirmOnboarding: true })
    const s = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    expect(s.holdHours).toBe(24)
    expect(s.depositRuleValue).toBe(3000n)
    expect(s.policiesConfirmedAt).not.toBeNull()
  })

  it('Plus y Max: anticipo, liquidación y descuento', async () => {
    const policies = policiesFromForm(
      form({ holdHours: '72', settlementDaysBefore: '10', sellerDiscountPercent: '5', depositRuleType: 'PERCENT', depositPercent: '40' }),
      true,
    )
    await settingsService.updateSettings(owner, policies, { confirmOnboarding: true })
    const s = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    expect(s).toMatchObject({ holdHours: 72, settlementDaysBefore: 10, sellerMaxDiscountBps: 500, depositRuleValue: 4000n })
  })

  it('horas vacías se rechazan en el campo y no marcan', async () => {
    expect(() => policiesFromForm(form({ holdHours: '' }), false)).toThrow(/horas de apartado/i)
    expect(await mark()).toBeNull()
  })

  it('el Administrador recibe Forbidden', async () => {
    await expect(
      settingsService.updateSettings(admin, { holdHours: 24 }, { confirmOnboarding: true }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
```

- [x] **Step 2: Verificar el estado**

Run: `pnpm test:db -- tests/db/wizard-policies.test.ts`
Expected: PASS (reutiliza lo ya construido; la prueba fija el contrato que usa la acción). Si falla algo, corrige el servicio, no la prueba.

- [x] **Step 3: Acción, página y formulario**

```ts
// src/app/(onboarding)/empezar/politicas/actions.ts
'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { formError } from '@/app/(app)/form-error'
import { policiesFromForm } from '@/app/(app)/(v0)/configuracion/politicas/parse'
import { requireCtx } from '@/lib/authz/server'
import { areaOn, currentPlan } from '@/lib/plan'
import { ok, type Result } from '@/lib/result'
import { neighbours } from '@/modules/onboarding/domain'
import { settingsService } from '@/modules/settings/service'

export async function savePoliciesStepAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    const plan = currentPlan().name
    await settingsService.updateSettings(ctx, policiesFromForm(fd, areaOn(plan, 'catalog')), {
      confirmOnboarding: true,
    })
    revalidatePath('/configuracion/politicas')
    redirect(neighbours(plan, 'politicas').next)
  } catch (e) {
    return formError(e)
  }
  return ok(null)
}
```

```tsx
// src/app/(onboarding)/empezar/politicas/page.tsx
import { areaOn, currentPlan } from '@/lib/plan'
import { formatMoney } from '@/lib/money'
import { settingsQueries } from '@/modules/settings/queries'
import { loadWizard } from '../wizard'
import { WizardFrame } from '../wizard-frame'
import { PoliciesStepForm } from './policies-step-form'

export const instant = false
export const metadata = { title: 'Políticas' }

export default async function PoliciesStepPage() {
  const { ctx, bar, position, total, prev } = await loadWizard('politicas')
  const settings = await settingsQueries.getSettings(ctx)
  const showSales = areaOn(currentPlan().name, 'catalog')
  return (
    <WizardFrame
      title="Políticas"
      description={
        showSales
          ? 'Cuánto dura un apartado, el anticipo mínimo y el descuento del vendedor. Ya vienen con valores comunes.'
          : 'Cuántas horas dura un apartado antes de liberarse. Ya viene con un valor común.'
      }
      bar={bar}
      position={position}
      total={total}
    >
      <PoliciesStepForm
        backHref={prev}
        showSales={showSales}
        policies={{
          holdHours: settings.holdHours,
          settlementDaysBefore: settings.settlementDaysBefore,
          sellerDiscountPercent: settings.sellerMaxDiscountBps / 100,
          depositRuleType: settings.depositRuleType,
          depositPercent:
            settings.depositRuleType === 'PERCENT' ? String(Number(settings.depositRuleValue) / 100) : '30',
          depositAmount:
            settings.depositRuleType === 'FIXED' ? formatMoney(settings.depositRuleValue) : '',
        }}
      />
    </WizardFrame>
  )
}
```

```tsx
// src/app/(onboarding)/empezar/politicas/policies-step-form.tsx
'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { savePoliciesStepAction } from './actions'
import { WizardFooter } from '../wizard-footer'

type Policies = {
  holdHours: number
  settlementDaysBefore: number
  sellerDiscountPercent: number
  depositRuleType: 'PERCENT' | 'FIXED'
  depositPercent: string
  depositAmount: string
}

export function PoliciesStepForm({
  backHref,
  showSales,
  policies,
}: {
  backHref: string | null
  showSales: boolean
  policies: Policies
}) {
  const [state, action, pending] = useActionState(savePoliciesStepAction, null)
  const [depositType, setDepositType] = useState(policies.depositRuleType)
  const error = state && !state.ok ? state.error : null
  const fieldError = (field: string) => (error?.field === field ? error.message : null)

  return (
    <form action={action} className="grid gap-5">
      <Field label="Horas de apartado" htmlFor="holdHours" error={fieldError('holdHours')}>
        <input name="holdHours" type="number" inputMode="numeric" min={1} max={720} step={1} defaultValue={policies.holdHours} className={controlClass} />
      </Field>

      {showSales ? (
        <>
          <Field label="Tipo de anticipo mínimo" htmlFor="depositRuleType">
            <select
              name="depositRuleType"
              value={depositType}
              onChange={(event) => setDepositType(event.target.value as Policies['depositRuleType'])}
              className={controlClass}
            >
              <option value="PERCENT">Porcentaje</option>
              <option value="FIXED">Importe fijo</option>
            </select>
          </Field>
          {depositType === 'PERCENT' ? (
            <Field label="Porcentaje del anticipo (%)" htmlFor="depositPercent" error={fieldError('depositRuleValue')}>
              <input name="depositPercent" type="number" inputMode="numeric" min={0} max={100} step={1} defaultValue={policies.depositPercent} className={controlClass} />
            </Field>
          ) : (
            <Field label="Importe del anticipo (MXN)" htmlFor="depositAmount" error={fieldError('depositRuleValue')}>
              <input name="depositAmount" type="text" inputMode="decimal" defaultValue={policies.depositAmount} className={controlClass} />
            </Field>
          )}
          <Field label="Días para liquidar" htmlFor="settlementDaysBefore" error={fieldError('settlementDaysBefore')}>
            <input name="settlementDaysBefore" type="number" inputMode="numeric" min={0} max={365} step={1} defaultValue={policies.settlementDaysBefore} className={controlClass} />
          </Field>
          <Field label="Descuento máximo del vendedor (%)" htmlFor="sellerDiscountPercent" error={fieldError('sellerMaxDiscountBps')}>
            <input name="sellerDiscountPercent" type="number" inputMode="numeric" min={0} max={100} step={1} defaultValue={policies.sellerDiscountPercent} className={controlClass} />
          </Field>
        </>
      ) : null}

      <FormError message={error && !error.field ? error.message : null} />
      <WizardFooter backHref={backHref}>
        <Button type="submit" loading={pending} className="min-w-32">
          {pending ? 'Guardando…' : 'Continuar'}
        </Button>
      </WizardFooter>
    </form>
  )
}
```

- [x] **Step 4: Puerta**

Run: `pnpm typecheck && pnpm lint && pnpm test:db -- tests/db/wizard-policies.test.ts`
Expected: exit 0 y PASS.

- [x] **Step 5: Commit**

```bash
git add "src/app/(onboarding)/empezar/politicas" tests/db/wizard-policies.test.ts
git commit -m "feat(onboarding): paso Políticas según el plan"
```

---

### Task 9: Paso Catálogo (Plus y Max)

**Cita:** R-11, D-24 (el Catálogo solo existe en Plus y Max), dinero en centavos.

**Files:**
- Create: `src/app/(onboarding)/empezar/catalogo/parse.ts`
- Create: `src/app/(onboarding)/empezar/catalogo/save-rows.ts`
- Create: `src/app/(onboarding)/empezar/catalogo/page.tsx`
- Create: `src/app/(onboarding)/empezar/catalogo/catalog-step-form.tsx`
- Create: `src/app/(onboarding)/empezar/catalogo/actions.ts`
- Test: `tests/unit/wizard-catalog-parse.test.ts`, `tests/db/wizard-catalog.test.ts`

**Interfaces:**
- Consumes: `catalogItemSchema` de `@/modules/catalog/schemas`, `catalogService.createPackage/createService`, `catalogQueries.countActive` (Task 4).
- Produces:
  - `catalogRowsFromForm(fd: FormData): { kind: 'package' | 'service'; name: string; price: string }[]` — ignora renglones vacíos; **valida todos antes de que la acción escriba nada**; el error lleva «Renglón N: …» con `field = 'itemName'`.
  - `saveCatalogStepAction(prev, fd)` — crea cada renglón; si no hay renglones y el catálogo está vacío, error «Agrega al menos un renglón o elige «Hacerlo después».»; con `volver=inicio` redirige a `/inicio`, si no, al siguiente paso. La acción rechaza el paso si el plan no incluye el catálogo (`assertArea(plan, 'catalog')`).

- [x] **Step 1: Pruebas**

```ts
// tests/unit/wizard-catalog-parse.test.ts
import { describe, expect, it } from 'vitest'
import { catalogRowsFromForm } from '@/app/(onboarding)/empezar/catalogo/parse'

function form(rows: [string, string, string][]): FormData {
  const fd = new FormData()
  for (const [kind, name, price] of rows) {
    fd.append('itemKind', kind)
    fd.append('itemName', name)
    fd.append('itemPrice', price)
  }
  return fd
}

describe('catalogRowsFromForm', () => {
  it('ignora renglones vacíos y conserva el orden', () => {
    expect(
      catalogRowsFromForm(form([['package', 'Boda', '25000.00'], ['package', '', ''], ['service', 'DJ', '3000']])),
    ).toEqual([
      { kind: 'package', name: 'Boda', price: '25000.00' },
      { kind: 'service', name: 'DJ', price: '3000' },
    ])
  })
  it('un renglón a medias avisa su número y el campo', () => {
    expect(() => catalogRowsFromForm(form([['package', 'Boda', '25000'], ['package', 'X', 'abc']]))).toThrow(/Renglón 2/)
    expect(() => catalogRowsFromForm(form([['package', 'Solo nombre', '']]))).toThrow(/Renglón 1/)
  })
  it('sin renglones devuelve lista vacía', () => {
    expect(catalogRowsFromForm(form([['package', '', '']]))).toEqual([])
  })
})
```

```ts
// tests/db/wizard-catalog.test.ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { catalogQueries } from '@/modules/catalog/queries'
import { catalogService } from '@/modules/catalog/service'
import { settingsService } from '@/modules/settings/service'
import { saveCatalogRows } from '@/app/(onboarding)/empezar/catalogo/save-rows'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: ['v'] }

describe('saveCatalogRows', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('crea paquetes y servicios con el precio en centavos', async () => {
    await saveCatalogRows(owner, [
      { kind: 'package', name: 'Boda', price: '25000.00' },
      { kind: 'service', name: 'DJ', price: '3000' },
    ])
    expect((await prisma.package.findFirstOrThrow()).price).toBe(2_500_000n)
    expect((await prisma.service.findFirstOrThrow()).price).toBe(300_000n)
    expect(await catalogQueries.countActive(owner)).toBe(2)
  })

  it('con el catálogo vacío y sin renglones se rechaza; con catálogo existente pasa', async () => {
    await expect(saveCatalogRows(owner, [])).rejects.toMatchObject({ code: 'VALIDATION' })
    await catalogService.createPackage(owner, { name: 'Previo', price: '100.00' })
    await expect(saveCatalogRows(owner, [])).resolves.toBeUndefined()
  })

  it('el Vendedor recibe Forbidden y no crea nada', async () => {
    await expect(saveCatalogRows(seller, [{ kind: 'package', name: 'Boda', price: '1.00' }])).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(await prisma.package.count()).toBe(0)
  })
})
```

- [x] **Step 2: Verificar que fallan**

Run: `pnpm test -- tests/unit/wizard-catalog-parse.test.ts && pnpm test:db -- tests/db/wizard-catalog.test.ts`
Expected: FAIL.

- [x] **Step 3: `parse.ts` y `save-rows.ts`**

```ts
// src/app/(onboarding)/empezar/catalogo/parse.ts
import { ValidationError } from '@/lib/errors'
import { catalogItemSchema } from '@/modules/catalog/schemas'

export type CatalogRow = { kind: 'package' | 'service'; name: string; price: string }

export function catalogRowsFromForm(fd: FormData): CatalogRow[] {
  const kinds = fd.getAll('itemKind').map(String)
  const names = fd.getAll('itemName').map((v) => String(v).trim())
  const prices = fd.getAll('itemPrice').map((v) => String(v).trim())
  const rows: CatalogRow[] = []
  names.forEach((name, i) => {
    const price = prices[i] ?? ''
    if (name === '' && price === '') return
    const kind = kinds[i] === 'service' ? 'service' : 'package'
    try {
      catalogItemSchema.parse({ name, price })
    } catch (e) {
      const reason = e instanceof Error && e.message ? e.message : 'Revisa el nombre y el precio'
      throw new ValidationError(`Renglón ${rows.length + 1}: ${reason}`, 'itemName')
    }
    rows.push({ kind, name, price })
  })
  return rows
}
```

El `parse` de zod con `price` inválido lanza `ZodError` o el `ValidationError` de `parseMoney`; ambos se envuelven con el número de renglón. Un renglón con precio sin nombre falla en `name.min(2)`.

```ts
// src/app/(onboarding)/empezar/catalogo/save-rows.ts
import type { Ctx } from '@/lib/authz'
import { ValidationError } from '@/lib/errors'
import { catalogQueries } from '@/modules/catalog/queries'
import { catalogService } from '@/modules/catalog/service'
import type { CatalogRow } from './parse'

/** Escribe los renglones ya validados. Sin renglones solo pasa si el catálogo ya tiene algo. */
export async function saveCatalogRows(ctx: Ctx, rows: CatalogRow[]): Promise<void> {
  if (rows.length === 0) {
    if ((await catalogQueries.countActive(ctx)) === 0) {
      throw new ValidationError('Agrega al menos un renglón o elige «Hacerlo después».', 'itemName')
    }
    return
  }
  for (const row of rows) {
    const input = { name: row.name, price: row.price }
    if (row.kind === 'package') await catalogService.createPackage(ctx, input)
    else await catalogService.createService(ctx, input)
  }
}
```

- [x] **Step 4: Acción, página y formulario**

```ts
// src/app/(onboarding)/empezar/catalogo/actions.ts
'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { formError } from '@/app/(app)/form-error'
import { requireCtx } from '@/lib/authz/server'
import { assertArea, currentPlan } from '@/lib/plan'
import { ok, type Result } from '@/lib/result'
import { neighbours } from '@/modules/onboarding/domain'
import { catalogRowsFromForm } from './parse'
import { saveCatalogRows } from './save-rows'

export async function saveCatalogStepAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    const plan = currentPlan().name
    assertArea(plan, 'catalog')
    await saveCatalogRows(ctx, catalogRowsFromForm(fd))
    revalidatePath('/configuracion/catalogo')
    redirect(fd.get('volver') === 'inicio' ? '/inicio' : neighbours(plan, 'catalogo').next)
  } catch (e) {
    return formError(e)
  }
  return ok(null)
}
```

```tsx
// src/app/(onboarding)/empezar/catalogo/page.tsx
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { areaOn, currentPlan } from '@/lib/plan'
import { catalogQueries } from '@/modules/catalog/queries'
import { cn } from 'cn'
import { loadWizard } from '../wizard'
import { WizardFrame } from '../wizard-frame'
import { CatalogStepForm } from './catalog-step-form'

export const instant = false
export const metadata = { title: 'Paquetes y servicios' }

export default async function CatalogStepPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  if (!areaOn(currentPlan().name, 'catalog')) notFound()
  const q = await searchParams
  const volver = q.volver === 'inicio'
  const { ctx, bar, position, total, prev, next } = await loadWizard('catalogo')
  const existing = await catalogQueries.countActive(ctx)
  const skipHref = volver ? '/inicio' : next
  return (
    <WizardFrame
      title="Paquetes y servicios"
      description="Lo que vendes, con su precio. Puedes cambiarlo cuando quieras en Configuración."
      bar={bar}
      position={position}
      total={total}
    >
      {existing > 0 ? (
        <p className="text-sm text-muted-foreground">
          Ya tienes {existing} {existing === 1 ? 'renglón' : 'renglones'}. Aquí solo agregas nuevos; para
          editarlos o archivarlos usa Configuración.
        </p>
      ) : null}
      <CatalogStepForm backHref={volver ? '/inicio' : prev} volver={volver}>
        <Link href={skipHref} className={cn(buttonVariants({ variant: 'ghost' }))}>
          Hacerlo después
        </Link>
      </CatalogStepForm>
    </WizardFrame>
  )
}
```

```tsx
// src/app/(onboarding)/empezar/catalogo/catalog-step-form.tsx
'use client'

import { useActionState, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { saveCatalogStepAction } from './actions'
import { WizardFooter } from '../wizard-footer'

export function CatalogStepForm({
  backHref,
  volver,
  children,
}: {
  backHref: string | null
  volver: boolean
  children: ReactNode
}) {
  const [state, action, pending] = useActionState(saveCatalogStepAction, null)
  const [count, setCount] = useState(1)
  const error = state && !state.ok ? state.error : null

  return (
    <form action={action} className="grid gap-5">
      {volver ? <input type="hidden" name="volver" value="inicio" /> : null}
      {Array.from({ length: count }, (_, i) => (
        <fieldset key={i} className="grid gap-3 rounded-card bg-muted/40 p-3">
          <legend className="px-1 text-sm font-medium">Renglón {i + 1}</legend>
          <Field label="Tipo" htmlFor={`itemKind-${i}`}>
            <select name="itemKind" defaultValue="package" className={controlClass}>
              <option value="package">Paquete</option>
              <option value="service">Servicio</option>
            </select>
          </Field>
          <Field label="Nombre" htmlFor={`itemName-${i}`}>
            <input name="itemName" className={controlClass} />
          </Field>
          <Field label="Precio (MXN)" htmlFor={`itemPrice-${i}`}>
            <input name="itemPrice" type="text" inputMode="decimal" placeholder="0.00" className={controlClass} />
          </Field>
        </fieldset>
      ))}
      <Button type="button" variant="outline" onClick={() => setCount((n) => n + 1)}>
        Agregar otro renglón
      </Button>
      <FormError message={error ? error.message : null} />
      <WizardFooter backHref={backHref}>
        {children}
        <Button type="submit" loading={pending} className="min-w-32">
          {pending ? 'Guardando…' : volver ? 'Guardar' : 'Continuar'}
        </Button>
      </WizardFooter>
    </form>
  )
}
```

- [x] **Step 5: Puerta**

Run: `pnpm test -- tests/unit/wizard-catalog-parse.test.ts && pnpm test:db -- tests/db/wizard-catalog.test.ts && pnpm typecheck && pnpm lint`
Expected: PASS y exit 0.

- [x] **Step 6: Commit**

```bash
git add "src/app/(onboarding)/empezar/catalogo" tests/unit/wizard-catalog-parse.test.ts tests/db/wizard-catalog.test.ts
git commit -m "feat(onboarding): paso Catálogo con validación previa de todos los renglones"
```

---

### Task 10: Paso Equipo (Plus y Max)

**Cita:** R-11, D-24 (tope `MAX_USERS`), §4.3 (solo el Propietario da altas), contraseña temporal con cambio obligatorio.

**Files:**
- Create: `src/app/(onboarding)/empezar/equipo/add-member.ts`
- Create: `src/app/(onboarding)/empezar/equipo/page.tsx`
- Create: `src/app/(onboarding)/empezar/equipo/team-step-form.tsx`
- Create: `src/app/(onboarding)/empezar/equipo/actions.ts`
- Test: `tests/db/wizard-team.test.ts`

**Interfaces:**
- Consumes: `authAccess.createUser`, `authAccessQueries.countActive` y `listUsers`, `venuesQueries.listForCtx`, `userCapMessage`/`currentPlan` de `@/lib/plan`.
- Produces: `addTeamMemberAction(prev: Result<{ id: string }> | null, fd: FormData): Promise<Result<{ id: string }>>` — crea un Administrador o Vendedor (`OWNER` se rechaza con «El rol no es válido.»), con `mustChangePassword` verdadero (valor por defecto del esquema). **No avanza de paso**: el usuario ve la lista y pulsa «Continuar» (un enlace). No hay acción de guardado en «Continuar».

- [x] **Step 1: Prueba**

```ts
// tests/db/wizard-team.test.ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { authAccessQueries } from '@/modules/auth-access/queries'
import { settingsService } from '@/modules/settings/service'
import { addTeamMember } from '@/app/(onboarding)/empezar/equipo/add-member'
import { truncateAll } from '../helpers/db'
import { owner, seedVenue } from '../helpers/scheduling-seed'

describe('addTeamMember', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
    await prisma.user.create({ data: { id: 'u-owner', name: 'Dueña', email: 'owner@x.test', role: 'OWNER' } })
  })

  it('crea un vendedor asignado al salón, con cambio de contraseña obligatorio', async () => {
    const venue = await seedVenue()
    const { id } = await addTeamMember(owner, {
      name: 'Ana', email: 'Ana@Ejemplo.com', role: 'SELLER', venueId: venue.id, password: 'una-clave-larga-1',
    })
    const user = await prisma.user.findUniqueOrThrow({ where: { id }, include: { venueAssignments: true } })
    expect(user).toMatchObject({ role: 'SELLER', email: 'ana@ejemplo.com', mustChangePassword: true })
    expect(user.venueAssignments.map((a) => a.venueId)).toEqual([venue.id])
    expect((await authAccessQueries.countActive(owner)).nonOwners).toBe(1)
  })

  it('no permite crear otro Propietario ni una contraseña corta', async () => {
    const venue = await seedVenue()
    await expect(
      addTeamMember(owner, { name: 'X', email: 'x@x.com', role: 'OWNER', venueId: venue.id, password: 'una-clave-larga-1' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(
      addTeamMember(owner, { name: 'X', email: 'x@x.com', role: 'ADMIN', venueId: venue.id, password: 'corta' }),
    ).rejects.toBeTruthy()
    expect(await prisma.user.count()).toBe(1)
  })
})
```

- [x] **Step 2: Verificar que falla**

Run: `pnpm test:db -- tests/db/wizard-team.test.ts`
Expected: FAIL (módulo inexistente).

- [x] **Step 3: `add-member.ts` y la acción**

```ts
// src/app/(onboarding)/empezar/equipo/add-member.ts
import type { Ctx } from '@/lib/authz'
import { ValidationError } from '@/lib/errors'
import { authAccess } from '@/modules/auth-access/service'

export async function addTeamMember(
  ctx: Ctx,
  input: {
    name: string
    email: string
    role: string
    venueId: string
    password: string
  },
): Promise<{ id: string }> {
  if (input.role !== 'ADMIN' && input.role !== 'SELLER') {
    throw new ValidationError('El rol no es válido.', 'role')
  }
  return authAccess.createUser(ctx, {
    name: input.name,
    email: input.email,
    password: input.password,
    role: input.role,
    venueIds: input.venueId ? [input.venueId] : [],
  })
}
```

```ts
// src/app/(onboarding)/empezar/equipo/actions.ts
'use server'

import { revalidatePath } from 'next/cache'
import { formError } from '@/app/(app)/form-error'
import { requireCtx } from '@/lib/authz/server'
import { assertArea, currentPlan } from '@/lib/plan'
import { ok, type Result } from '@/lib/result'
import { addTeamMember } from './add-member'

export async function addTeamMemberAction(
  _prev: Result<{ id: string }> | null,
  fd: FormData,
): Promise<Result<{ id: string }>> {
  try {
    const ctx = await requireCtx()
    assertArea(currentPlan().name, 'catalog')
    const created = await addTeamMember(ctx, {
      name: String(fd.get('name') ?? ''),
      email: String(fd.get('email') ?? ''),
      role: String(fd.get('role') ?? ''),
      venueId: String(fd.get('venueId') ?? ''),
      password: String(fd.get('password') ?? ''),
    })
    revalidatePath('/configuracion/equipo')
    revalidatePath('/empezar/equipo')
    return ok(created)
  } catch (e) {
    return formError(e)
  }
}
```

(`assertArea(plan, 'catalog')` reutiliza la frontera Plus/Max: el paso Equipo existe en los mismos planes que el Catálogo.)

- [x] **Step 4: Página y formulario**

```tsx
// src/app/(onboarding)/empezar/equipo/page.tsx
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { areaOn, currentPlan } from '@/lib/plan'
import { authAccessQueries } from '@/modules/auth-access/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { cn } from 'cn'
import { loadWizard } from '../wizard'
import { WizardFooter } from '../wizard-footer'
import { WizardFrame } from '../wizard-frame'
import { TeamStepForm } from './team-step-form'

export const instant = false
export const metadata = { title: 'Tu equipo' }

const ROLE_LABEL = { ADMIN: 'Administrador', SELLER: 'Vendedor', OWNER: 'Propietario' } as const

export default async function TeamStepPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const plan = currentPlan()
  if (!areaOn(plan.name, 'catalog')) notFound()
  const q = await searchParams
  const volver = q.volver === 'inicio'
  const { ctx, bar, position, total, prev, next } = await loadWizard('equipo')
  const [users, venues] = await Promise.all([
    authAccessQueries.listUsers(ctx),
    venuesQueries.listForCtx(ctx),
  ])
  const members = users.filter((u) => u.role !== 'OWNER')
  const full = users.length >= plan.maxUsers
  const forward = volver ? '/inicio' : next
  return (
    <WizardFrame
      title="Tu equipo"
      description="Da de alta a quien te ayuda a vender. Entran con una contraseña temporal y eligen la suya al primer acceso."
      bar={bar}
      position={position}
      total={total}
    >
      <p className="text-sm font-medium">
        {users.length} de {plan.maxUsers} usuarios
      </p>
      {members.length > 0 ? (
        <ul className="grid gap-2" aria-label="Usuarios agregados">
          {members.map((m) => (
            <li key={m.id} className="rounded-card bg-card px-3 py-2 ring-1 ring-foreground/10">
              <span className="block text-sm font-medium">{m.name}</span>
              <span className="block text-sm text-muted-foreground">
                {ROLE_LABEL[m.role]} · {m.email}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <TeamStepForm venues={venues.map((v) => ({ id: v.id, name: v.name }))} disabled={full} />
      <WizardFooter backHref={volver ? '/inicio' : prev}>
        <Link href={forward} className={cn(buttonVariants({ variant: members.length ? 'default' : 'ghost' }), 'min-w-32')}>
          {members.length ? 'Continuar' : 'Hacerlo después'}
        </Link>
      </WizardFooter>
    </WizardFrame>
  )
}
```

```tsx
// src/app/(onboarding)/empezar/equipo/team-step-form.tsx
'use client'

import { useActionState } from 'react'
import { useToast, withToast } from '@/components/toast'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { addTeamMemberAction } from './actions'

export function TeamStepForm({
  venues,
  disabled,
}: {
  venues: { id: string; name: string }[]
  disabled: boolean
}) {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(addTeamMemberAction, toast, 'Usuario agregado'),
    null,
  )
  const error = state && !state.ok ? state.error : null
  const fieldError = (field: string) => (error?.field === field ? error.message : null)

  if (disabled) {
    return (
      <p className="rounded-card bg-muted/40 p-3 text-sm">
        Llegaste al tope de usuarios de tu plan. Archiva uno en Configuración para agregar otro.
      </p>
    )
  }

  return (
    // La clave cambia con cada alta: el formulario queda limpio para la siguiente persona.
    <form key={state?.ok ? state.data.id : 'nuevo'} action={action} className="grid gap-4">
      <Field label="Nombre" htmlFor="name" error={fieldError('name')}>
        <input name="name" autoComplete="off" className={controlClass} />
      </Field>
      <Field label="Correo" htmlFor="email" error={fieldError('email')}>
        <input name="email" type="email" autoComplete="off" className={controlClass} />
      </Field>
      <Field label="Rol" htmlFor="role" error={fieldError('role')}>
        <select name="role" defaultValue="SELLER" className={controlClass}>
          <option value="SELLER">Vendedor</option>
          <option value="ADMIN">Administrador</option>
        </select>
      </Field>
      <Field label="Salón" htmlFor="venueId">
        <select name="venueId" defaultValue={venues[0]?.id ?? ''} className={controlClass}>
          {venues.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Contraseña temporal (mínimo 10)" htmlFor="password" error={fieldError('password')}>
        <input name="password" type="text" autoComplete="off" className={controlClass} />
      </Field>
      <FormError message={error && !error.field ? error.message : null} />
      <Button type="submit" variant="outline" loading={pending}>
        {pending ? 'Agregando…' : 'Agregar usuario'}
      </Button>
    </form>
  )
}
```

- [x] **Step 5: Puerta**

Run: `pnpm test:db -- tests/db/wizard-team.test.ts tests/db/plan-caps.test.ts && pnpm typecheck && pnpm lint`
Expected: PASS y exit 0.

- [x] **Step 6: Commit**

```bash
git add "src/app/(onboarding)/empezar/equipo" tests/db/wizard-team.test.ts
git commit -m "feat(onboarding): paso Equipo con el conteo del plan"
```

---

### Task 11: Paso Listo y lista de pendientes compartida

**Cita:** R-11, CA-11 («sin pasos ocultos»), D-22 (los hitos son datos reales, no un tour).

**Files:**
- Create: `src/components/onboarding/checklist.tsx`
- Create: `src/app/(onboarding)/empezar/listo/page.tsx`
- Test: `tests/unit/onboarding-checklist.test.tsx` (si el proyecto unitario no corre `.tsx`, usa `renderToStaticMarkup` en un `.test.ts` con `createElement`)

**Interfaces:**
- Consumes: `ChecklistRow`, `checklistRows` (Task 2); `loadWizard` (Task 5).
- Produces: `<OnboardingChecklist rows={ChecklistRow[]} />` (servidor o cliente, sin hooks): lista con estado hecho/pendiente por texto, y un botón por pendiente con enlace; una fila sin enlace muestra su pista («Tras apartar»).

- [x] **Step 1: Prueba**

```ts
// tests/unit/onboarding-checklist.test.ts
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { OnboardingChecklist } from '@/components/onboarding/checklist'
import type { ChecklistRow } from '@/modules/onboarding/links'

const rows: ChecklistRow[] = [
  { id: 'empresa', label: 'Datos de tu empresa', done: true, cta: 'Completar', href: '/empezar/empresa', hint: null },
  { id: 'cliente', label: 'Registra a tu primer cliente', done: false, cta: 'Registrar', href: '/clientes?nuevo=1', hint: null },
  { id: 'abono', label: 'Registra un abono', done: false, cta: 'Abonar', href: null, hint: 'Tras apartar' },
]

describe('OnboardingChecklist', () => {
  const html = renderToStaticMarkup(createElement(OnboardingChecklist, { rows }))

  it('lo hecho dice «Hecho» y no lleva botón', () => {
    expect(html).toContain('Hecho')
    expect(html).not.toContain('href="/empezar/empresa"')
  })
  it('cada pendiente con destino lleva su botón', () => {
    expect(html).toContain('href="/clientes?nuevo=1"')
    expect(html).toContain('>Registrar<')
  })
  it('sin destino muestra la pista y no es un enlace', () => {
    expect(html).toContain('Tras apartar')
    expect(html).not.toContain('>Abonar<')
  })
})
```

- [x] **Step 2: Verificar que falla**

Run: `pnpm test -- tests/unit/onboarding-checklist.test.ts`
Expected: FAIL.

- [x] **Step 3: El componente**

```tsx
// src/components/onboarding/checklist.tsx
import Link from 'next/link'
import { Check } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import type { ChecklistRow } from '@/modules/onboarding/links'
import { cn } from 'cn'

export function OnboardingChecklist({ rows }: { rows: ChecklistRow[] }) {
  return (
    <ul className="divide-y divide-border">
      {rows.map((row) => (
        <li key={row.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
          <span
            aria-hidden="true"
            className={cn(
              'grid size-6 shrink-0 place-items-center rounded-full ring-2',
              row.done ? 'text-success ring-success' : 'ring-border',
            )}
          >
            {row.done ? <Check className="size-4" /> : null}
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn('block text-sm font-medium', row.done && 'text-muted-foreground')}>
              {row.label}
            </span>
            <span className="block text-xs text-muted-foreground">
              {row.done ? 'Hecho' : (row.hint ?? 'Pendiente')}
            </span>
          </span>
          {!row.done && row.href ? (
            <Link href={row.href} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              {row.cta}
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
```

- [x] **Step 4: La página Listo**

```tsx
// src/app/(onboarding)/empezar/listo/page.tsx
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { OnboardingChecklist } from '@/components/onboarding/checklist'
import { checklistRows } from '@/modules/onboarding/links'
import { loadWizard } from '../wizard'
import { WizardFooter } from '../wizard-footer'
import { WizardFrame } from '../wizard-frame'

export const instant = false
export const metadata = { title: 'Listo' }

export default async function ReadyStepPage() {
  const { view, bar, position, total, prev } = await loadWizard('listo')
  const rows = checklistRows(view.progress, view.latestBookingId)
  return (
    <WizardFrame
      title="Listo para operar"
      description="Tu salón ya está configurado. Lo que sigue son operaciones reales: se marcan solas cuando las haces."
      bar={bar}
      position={position}
      total={total}
    >
      <div className="overflow-hidden rounded-card bg-card shadow-sm ring-1 ring-foreground/10">
        <OnboardingChecklist rows={rows} />
      </div>
      <WizardFooter backHref={prev}>
        <Link href="/inicio" className={`${buttonVariants()} min-w-32`}>
          Ir a Inicio
        </Link>
      </WizardFooter>
    </WizardFrame>
  )
}
```

- [x] **Step 5: Puerta y build**

Run: `pnpm test -- tests/unit/onboarding-checklist.test.ts tests/unit/no-brand-hex.test.ts && pnpm typecheck && pnpm lint && pnpm build`
Expected: PASS, exit 0 y build exit 0 con las seis rutas `/empezar/*`.

- [x] **Step 6: Commit**

```bash
git add src/components/onboarding "src/app/(onboarding)/empezar/listo" tests/unit/onboarding-checklist.test.ts
git commit -m "feat(onboarding): paso Listo y lista de pendientes compartida"
```

---

### Task 12: Franja en Inicio

**Cita:** R-11, D-25 (móvil: plegada ocupa una línea; táctil ≥ 44 px), diseño decisiones 6 y 7 (arranca plegada, solo el Propietario, desaparece al terminar, sin descartar).

**Files:**
- Create: `src/app/(app)/(v0)/inicio/onboarding-strip.tsx`
- Modify: `src/app/(app)/(v0)/inicio/page.tsx`
- Test: `tests/unit/onboarding-strip.test.ts`

**Interfaces:**
- Consumes: `OnboardingChecklist` (Task 11), `checklistRows`, `ITEM_LABEL` (Task 2), `loadOnboarding` (Task 4).
- Produces: `<OnboardingStrip rows doneCount total nextLabel />` (cliente). Plegada muestra «Primeros pasos · N de M» y «Sigue: <siguiente>»; el botón tiene `aria-expanded` y `aria-controls`; el panel desplegado es la lista completa. Estado local, no se guarda.

- [x] **Step 1: Prueba**

```ts
// tests/unit/onboarding-strip.test.ts
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { OnboardingStrip } from '@/app/(app)/(v0)/inicio/onboarding-strip'
import type { ChecklistRow } from '@/modules/onboarding/links'

const rows: ChecklistRow[] = [
  { id: 'catalogo', label: 'Paquetes y servicios', done: false, cta: 'Agregar', href: '/empezar/catalogo?volver=inicio', hint: null },
]

describe('OnboardingStrip', () => {
  const html = renderToStaticMarkup(
    createElement(OnboardingStrip, { rows, doneCount: 5, total: 8, nextLabel: 'Paquetes y servicios' }),
  )

  it('arranca plegada con el avance y el siguiente pendiente', () => {
    expect(html).toContain('Primeros pasos')
    expect(html).toContain('5 de 8')
    expect(html).toContain('Sigue: Paquetes y servicios')
    expect(html).toContain('aria-expanded="false"')
  })
  it('el panel existe pero oculto hasta que se pulse', () => {
    expect(html).toMatch(/<div id="[^"]+" hidden=""/)
  })
})
```

- [x] **Step 2: Verificar que falla**

Run: `pnpm test -- tests/unit/onboarding-strip.test.ts`
Expected: FAIL.

- [x] **Step 3: La franja**

```tsx
// src/app/(app)/(v0)/inicio/onboarding-strip.tsx
'use client'

import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { OnboardingChecklist } from '@/components/onboarding/checklist'
import type { ChecklistRow } from '@/modules/onboarding/links'
import { cn } from 'cn'

export function OnboardingStrip({
  rows,
  doneCount,
  total,
  nextLabel,
}: {
  rows: ChecklistRow[]
  doneCount: number
  total: number
  nextLabel: string | null
}) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  return (
    <section
      aria-label="Primeros pasos"
      className="mb-section rounded-card bg-card shadow-sm ring-1 ring-foreground/10"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-14 w-full items-center gap-3 px-4 text-left"
      >
        <span className="grid min-w-0 flex-1">
          <span className="text-sm font-semibold">
            Primeros pasos · {doneCount} de {total}
          </span>
          {nextLabel ? (
            <span className="truncate text-sm text-muted-foreground">Sigue: {nextLabel}</span>
          ) : null}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn('size-5 shrink-0 transition-transform motion-reduce:transition-none', open && 'rotate-180')}
        />
      </button>
      <div id={panelId} hidden={!open} className="border-t border-border">
        <OnboardingChecklist rows={rows} />
      </div>
    </section>
  )
}
```

- [x] **Step 4: Montarla en Inicio**

En `src/app/(app)/(v0)/inicio/page.tsx` agrega los imports:

```tsx
import { ITEM_LABEL, checklistRows } from '@/modules/onboarding/links'
import { loadOnboarding } from '@/usecases/onboarding-progress'
import { OnboardingStrip } from './onboarding-strip'
```

Entre el `Suspense` de `HomeHeader` y el de `HomeKpisSection` agrega:

```tsx
      <Suspense fallback={null}>
        <OnboardingSection ctx={ctx} />
      </Suspense>
```

y al final del archivo la sección de servidor:

```tsx
async function OnboardingSection({ ctx }: { ctx: Ctx }) {
  const view = await loadOnboarding(ctx)
  if (!view || view.progress.allDone) return null
  const { progress } = view
  return (
    <OnboardingStrip
      rows={checklistRows(progress, view.latestBookingId)}
      doneCount={progress.doneCount}
      total={progress.total}
      nextLabel={progress.next ? ITEM_LABEL[progress.next] : null}
    />
  )
}
```

- [x] **Step 5: Puerta**

Run: `pnpm test -- tests/unit/onboarding-strip.test.ts && pnpm typecheck && pnpm lint && pnpm test -- tests/unit/home-kpis.test.ts tests/unit/home-pending.test.ts`
Expected: PASS y exit 0 (Inicio no cambia sus cifras).

- [x] **Step 6: Commit**

```bash
git add "src/app/(app)/(v0)/inicio" tests/unit/onboarding-strip.test.ts
git commit -m "feat(onboarding): franja plegable de pendientes en Inicio"
```

---

### Task 13: Desvío al asistente y siembras de las instalaciones existentes

**Cita:** R-11 (lo obligatorio antes de operar), D-22 (las instalaciones en uso y las de desarrollo no caen en el asistente).

**Files:**
- Modify: `src/app/(app)/layout.tsx`
- Modify: `tests/e2e/global-setup.ts`
- Modify: `scripts/dev/seed-local.ts`
- Test: `tests/db/onboarding-redirect.test.ts`

**Interfaces:**
- Consumes: `needsOnboarding(ctx)` (Task 4).
- Produces: el layout manda al Propietario a `/empezar` cuando `needsOnboarding` es verdadero, **después** del desvío de `mustChangePassword`. La siembra de e2e y la de desarrollo ponen las dos marcas para no quedar atrapadas.

- [x] **Step 1: Prueba del contrato del desvío**

```ts
// tests/db/onboarding-redirect.test.ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { needsOnboarding } from '@/usecases/onboarding-progress'
import { truncateAll } from '../helpers/db'
import { adminOf, owner, sellerOf } from '../helpers/scheduling-seed'

describe('desvío al asistente', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('la instalación nueva desvía solo al Propietario', async () => {
    expect(await needsOnboarding(owner)).toBe(true)
    expect(await needsOnboarding(adminOf('v'))).toBe(false)
    expect(await needsOnboarding(sellerOf('v'))).toBe(false)
  })

  it('las dos marcas y un salón en uso dejan de desviar', async () => {
    await prisma.venue.create({ data: { name: 'En uso' } })
    await settingsService.updateCompany(owner, { name: 'Villa' }, { confirmOnboarding: true })
    await settingsService.updateSettings(owner, { holdHours: 48 }, { confirmOnboarding: true })
    expect(await needsOnboarding(owner)).toBe(false)
  })
})
```

- [x] **Step 2: Correr la prueba**

Run: `pnpm test:db -- tests/db/onboarding-redirect.test.ts`
Expected: PASS (el contrato ya existe desde la Task 4; esta prueba lo fija para el layout).

- [x] **Step 3: El desvío en `(app)/layout.tsx`**

Importa `needsOnboarding` (`import { needsOnboarding } from '@/usecases/onboarding-progress'`) y, justo después del bloque de `mustChangePassword`, dentro del mismo `if (ctx.actor.kind === 'user')`:

```tsx
    if (pending?.mustChangePassword) redirect('/cambiar-contrasena')
    if (await needsOnboarding(ctx)) redirect('/empezar')
```

- [x] **Step 4: Siembras**

En `tests/e2e/global-setup.ts`, después de insertar el salón «Salón E2E» (en el mismo `withPgClient`), agrega:

```ts
    await c.query('UPDATE company SET onboarding_confirmed_at = NOW() WHERE id = 1')
    await c.query('UPDATE settings SET policies_confirmed_at = NOW() WHERE id = 1')
```

Extrae además lo reutilizable por la Task 14: exporta una función `seedOwnerOnly()` con el `execSync` de `create-owner` y deja `globalSetup` llamándola, para que el reinicio de la instalación del E2E de onboarding use la misma línea:

```ts
export function seedOwnerOnly(env: NodeJS.ProcessEnv): void {
  execSync(
    `OPERATOR=e2e node --import tsx src/cli/index.ts create-owner --email ${E2E_EMAIL} --name "E2E" --password "${E2E_PASSWORD}"`,
    { stdio: 'inherit', env },
  )
}
```

En `scripts/dev/seed-local.ts`, al final de `main()` (después de crear los salones de la siembra), agrega:

```ts
  await prisma.company.update({ where: { id: 1 }, data: { onboardingConfirmedAt: new Date() } })
  await prisma.settings.update({ where: { id: 1 }, data: { policiesConfirmedAt: new Date() } })
```

(Si el script ya usa `settingsService`, el `prisma.company.update` directo es válido: es un script, no un módulo de producto.)

- [x] **Step 5: Puerta**

Run: `pnpm typecheck && pnpm lint && pnpm test:db -- tests/db/onboarding-redirect.test.ts && pnpm build`
Expected: PASS y build exit 0. Comprueba a mano en `pnpm dev` con una base nueva (`pnpm db:reset`, `pnpm cli create-owner …`) que `/inicio` manda a `/empezar/empresa` y que un Administrador entra a Inicio.

- [x] **Step 6: Commit**

```bash
git add "src/app/(app)/layout.tsx" tests/e2e/global-setup.ts scripts/dev/seed-local.ts tests/db/onboarding-redirect.test.ts
git commit -m "feat(onboarding): desvío del Propietario al asistente y siembras al día"
```

**Pausa del coordinador:** revisar Tasks 5–13 (pantallas) y correr `pnpm test:e2e` actual (debe seguir verde: las siembras ya traen las marcas) antes de E2E nuevo y documentación.

---

### Task 14: E2E CA-11 completo y variante Starter

**Cita:** CA-11 (390×844: onboarding → cliente → captura rápida → apartar → abono → confirmación automática → contrato PDF `READY`, sin pasos ocultos y todo accesible por teclado), R-11, D-24.

**Files:**
- Modify: `playwright.config.ts`
- Modify: `tests/e2e/dates.ts` (un uso nuevo en `E2E_SLOTS`)
- Create: `tests/e2e/onboarding/fresh-install.ts`
- Create: `tests/e2e/onboarding/ca11-onboarding.spec.ts`
- Create: `tests/e2e/onboarding/starter-onboarding.spec.ts`

**Interfaces:**
- Consumes: `seedOwnerOnly`, `E2E_EMAIL`, `E2E_PASSWORD` de `tests/e2e/global-setup.ts` (Task 13); `createDraftAndOpen`, `addFreeLine`, `eventStatus`, `renderPendingDocuments` de `tests/e2e/helpers.ts`; `truncateAll`, `withPgClient` de `tests/helpers/db`.
- Produces: `resetToFreshInstall(): Promise<void>` — vacía la base, recrea solo al Propietario y el latido del worker (sin salón y sin marcas).

- [x] **Step 1: Un día libre para el E2E**

En `tests/e2e/dates.ts` agrega a `E2E_SLOTS` un uso nuevo con un `{ month, day }` que **no** esté en la tabla (`month` de 1 a 5, `day` ≤ 28):

```ts
  /** onboarding CA-11: la primera fecha apartada de la instalación nueva. */
  onboardingCa11: { month: 4, day: 27 },
```

Run: `pnpm test -- tests/unit/e2e-dates.test.ts`
Expected: PASS. Si falla por colisión, cambia el par hasta que pase.

- [x] **Step 2: Helper de instalación nueva**

```ts
// tests/e2e/onboarding/fresh-install.ts
import { truncateAll, withPgClient } from '../../helpers/db'
import { seedOwnerOnly } from '../global-setup'

/** Instalación vacía: solo el Propietario, sin salón y sin marcas. Los E2E de onboarding parten de aquí. */
export async function resetToFreshInstall(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL
  if (!url) throw new Error('TEST_DATABASE_URL no definida')
  await truncateAll()
  seedOwnerOnly({ ...process.env, DATABASE_URL: url })
  await withPgClient(async (c) => {
    await c.query(
      `INSERT INTO worker_heartbeats (name, last_run_at, last_ok)
       VALUES ('worker.heartbeat', NOW(), true)
       ON CONFLICT (name) DO UPDATE SET last_run_at = NOW(), last_ok = EXCLUDED.last_ok`,
    )
  })
}
```

- [x] **Step 3: Proyectos y segundo servidor en `playwright.config.ts`**

Agrega a `defineConfig` los proyectos y el servidor Starter (el puerto 3101 usa el mismo build y la misma base; espera a que el servidor principal responda antes de arrancar):

```ts
  projects: [
    { name: 'app', testIgnore: '**/onboarding/**' },
    { name: 'onboarding', testMatch: '**/onboarding/*.spec.ts', dependencies: ['app'] },
  ],
```

y convierte `webServer` en arreglo con el original como primer elemento y:

```ts
    {
      command: `until curl -sf ${baseURL}/api/health >/dev/null; do sleep 1; done && pnpm start -p 3101`,
      url: 'http://127.0.0.1:3101/api/health',
      reuseExistingServer: false,
      timeout: 240_000,
      env: {
        DATABASE_URL: process.env.TEST_DATABASE_URL ?? '',
        APP_MODE: 'dev',
        PLAN: 'starter',
        MAX_VENUES: '1',
        MAX_USERS: '1',
        APP_URL: 'http://127.0.0.1:3101',
        BETTER_AUTH_URL: 'http://127.0.0.1:3101',
      },
    },
```

Verifica con `pnpm test:e2e -- --list` que aparecen ambos proyectos y que `app` sigue listando los specs de siempre.

- [x] **Step 4: El E2E CA-11 (Max, 390×844)**

```ts
// tests/e2e/onboarding/ca11-onboarding.spec.ts
import { expect, test } from '@playwright/test'
import { e2eDate } from '../dates'
import { E2E_EMAIL, E2E_PASSWORD } from '../global-setup'
import { addFreeLine, createDraftAndOpen, eventStatus, renderPendingDocuments } from '../helpers'
import { resetToFreshInstall } from './fresh-install'

test.beforeAll(resetToFreshInstall)

test('CA-11: instalación nueva → asistente → cliente → captura rápida → apartar → abono → contrato READY', async ({ page }) => {
  // Entrar: la instalación vacía manda al asistente.
  await page.goto('/inicio')
  await page.getByLabel('Correo').fill(E2E_EMAIL)
  await page.getByLabel('Contraseña').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/empezar\/empresa/)

  // Un dueño sin terminar no sale por la URL: Configuración lo regresa al asistente.
  await page.goto('/configuracion/politicas')
  await expect(page).toHaveURL(/\/empezar\/empresa/)

  // 1 Empresa
  await expect(page.getByText('Paso 1 de 6')).toBeVisible()
  await expect(page.getByText('Se fija al apartar la primera fecha.')).toBeVisible()
  await page.getByLabel('Nombre de empresa').fill('Villa Aurora')
  await page.getByRole('button', { name: 'Continuar' }).click()

  // 2 Salón
  await expect(page).toHaveURL(/\/empezar\/salon/)
  await page.getByLabel('Nombre del salón').fill('Salón Jardín')
  await page.getByLabel('Capacidad (personas)').fill('150')
  await page.getByRole('button', { name: 'Continuar' }).click()

  // 3 Políticas (valores de fábrica)
  await expect(page).toHaveURL(/\/empezar\/politicas/)
  await expect(page.getByLabel('Horas de apartado')).toHaveValue('48')
  await page.getByRole('button', { name: 'Continuar' }).click()

  // 4 Catálogo
  await expect(page).toHaveURL(/\/empezar\/catalogo/)
  await page.getByLabel('Nombre').fill('Paquete boda')
  await page.getByLabel('Precio (MXN)').fill('15000.00')
  await page.getByRole('button', { name: 'Continuar' }).click()

  // 5 Equipo
  await expect(page).toHaveURL(/\/empezar\/equipo/)
  await page.getByLabel('Nombre').fill('Vendedora Uno')
  await page.getByLabel('Correo').fill('vendedora.uno@citaagil.local')
  await page.getByLabel('Contraseña temporal (mínimo 10)').fill('clave-temporal-12')
  await page.getByRole('button', { name: 'Agregar usuario' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Usuario agregado' })).toBeVisible()
  await page.getByRole('link', { name: 'Continuar' }).click()

  // 6 Listo
  await expect(page).toHaveURL(/\/empezar\/listo/)
  await expect(page.getByText('Tras apartar')).toBeVisible()
  await page.getByRole('link', { name: 'Ir a Inicio' }).click()

  // Inicio: franja plegada con 5 de 8
  await expect(page).toHaveURL(/\/inicio/)
  const strip = page.getByRole('button', { name: /Primeros pasos/ })
  await expect(strip).toContainText('5 de 8')
  await expect(strip).toHaveAttribute('aria-expanded', 'false')
  await strip.click()
  await expect(strip).toHaveAttribute('aria-expanded', 'true')

  // Primer cliente desde la lista
  await page.getByRole('link', { name: 'Registrar' }).click()
  await expect(page).toHaveURL(/\/clientes\?nuevo=1/)
  await page.getByLabel('Nombre').fill('Cliente Primero')
  await page.getByLabel('Teléfono').fill('6645550911')
  await page.getByRole('button', { name: 'Crear cliente' }).click()
  await expect(page.getByText('Cliente Primero').first()).toBeVisible()

  // Captura rápida → apartar y abonar → confirmación automática
  await createDraftAndOpen(page, {
    name: 'Cliente Boda',
    phone: '6645550912',
    date: e2eDate('onboardingCa11'),
  })
  await addFreeLine(page, 'Paquete boda', '15000.00')
  await page.getByRole('tab', { name: 'Datos' }).click()
  await page.getByLabel('Registrar abono ahora').check()
  await page.getByLabel('Importe').fill('4500.00')
  await page.getByRole('button', { name: 'Apartar y abonar' }).click()
  await expect(eventStatus(page, 'Confirmado')).toBeVisible()

  // Contrato PDF READY
  await page.getByRole('tab', { name: 'Documentos' }).click()
  await expect(page.getByText(/^Contrato C-\d{6} · versión 1$/)).toBeVisible()
  renderPendingDocuments()
  const contract = page.getByRole('listitem').filter({ hasText: /^Contrato C-\d{6} · versión 1/ })
  const download = contract.getByRole('link', { name: 'Descargar' })
  await expect(download).toBeVisible({ timeout: 15_000 })
  const res = await page.request.get(String(await download.getAttribute('href')))
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('application/pdf')
  expect((await res.body()).subarray(0, 4).toString()).toBe('%PDF')

  // Todo hecho: la franja desaparece
  await page.goto('/inicio')
  await expect(page.getByRole('heading', { name: 'Inicio' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Primeros pasos/ })).toHaveCount(0)
})

test('el asistente se recorre con teclado', async ({ page }) => {
  await resetToFreshInstall()
  await page.goto('/inicio')
  await page.getByLabel('Correo').fill(E2E_EMAIL)
  await page.getByLabel('Contraseña').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/empezar\/empresa/)
  await page.getByLabel('Nombre de empresa').focus()
  await page.keyboard.type('Villa Teclado')
  await page.getByRole('button', { name: 'Continuar' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/empezar\/salon/)
  await expect(page.getByRole('link', { name: 'Atrás' })).toBeVisible()
})
```

Notas para quien ejecute: los textos de las etiquetas salen de los formularios de este plan y de los specs vigentes (`Nombre`, `Teléfono`, `Crear cliente`, `Registrar abono ahora`, `Apartar y abonar`). En el paso Equipo y Catálogo `getByLabel('Nombre')` puede coincidir con más de un campo si hay renglones adicionales; con un solo renglón vacío es único. Si Playwright marca ambigüedad, usa `.first()` o `exact: true`.

- [x] **Step 5: La variante Starter (puerto 3101)**

```ts
// tests/e2e/onboarding/starter-onboarding.spec.ts
import { expect, test } from '@playwright/test'
import { E2E_EMAIL, E2E_PASSWORD } from '../global-setup'
import { resetToFreshInstall } from './fresh-install'

test.use({ baseURL: 'http://127.0.0.1:3101' })
test.beforeAll(resetToFreshInstall)

test('Starter: cuatro pasos, Políticas solo pide horas y la lista no ofrece Catálogo ni Equipo', async ({ page }) => {
  await page.goto('/inicio')
  await page.getByLabel('Correo').fill(E2E_EMAIL)
  await page.getByLabel('Contraseña').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/empezar\/empresa/)
  await expect(page.getByText('Paso 1 de 4')).toBeVisible()
  await page.getByLabel('Nombre de empresa').fill('Estudio Starter')
  await page.getByRole('button', { name: 'Continuar' }).click()

  await page.getByLabel('Nombre del salón').fill('Salón único')
  await page.getByRole('button', { name: 'Continuar' }).click()

  await expect(page).toHaveURL(/\/empezar\/politicas/)
  await expect(page.getByLabel('Horas de apartado')).toBeVisible()
  await expect(page.getByLabel('Días para liquidar')).toHaveCount(0)
  await page.getByRole('button', { name: 'Continuar' }).click()

  await expect(page).toHaveURL(/\/empezar\/listo/)
  await expect(page.getByText('Paquetes y servicios')).toHaveCount(0)
  await expect(page.getByText('Tu equipo')).toHaveCount(0)
  await page.getByRole('link', { name: 'Ir a Inicio' }).click()

  await expect(page.getByRole('button', { name: /Primeros pasos/ })).toContainText('3 de 6')
  await page.goto('/empezar/catalogo')
  await expect(page.getByText('No encontrado')).toBeVisible()
})
```

(`No encontrado` es el texto de `not-found.tsx`; confírmalo con `src/app/(app)/not-found.tsx` — si el grupo `(onboarding)` no tiene su propio `not-found`, Next usa el raíz: añade a la aserción el texto que realmente se vea, o crea `src/app/(onboarding)/empezar/not-found.tsx` con un mensaje y un enlace a Inicio.)

- [x] **Step 6: Correr los E2E**

Run: `pnpm test:e2e`
Expected: `app` verde como antes más `onboarding` verde (3 pruebas). Si el segundo servidor no arranca a tiempo, sube `timeout`; si el build compartido se reescribe, deja el segundo servidor esperando al primero como arriba.

- [x] **Step 7: Commit**

```bash
git add playwright.config.ts tests/e2e
git commit -m "test(onboarding): CA-11 completo a 390x844 y variante Starter"
```

---

### Task 15: Documentación del área

**Cita:** AGENTS.md (cierre de cada entrega), `docs/agent/playbook.md` → «Documentar una entrega»; D-25.

**Files:**
- Modify: `docs/funciones/configuracion.md`, `docs/funciones/panel-y-reportes.md` (REP-RN-11), `docs/funciones/README.md`
- Modify: `docs/manual/propietario.md`
- Create: `docs/qa/casos/onboarding.md`; Modify: `docs/qa/README.md`, `docs/qa/casos/configuracion.md`, `docs/qa/casos/panel-y-reportes.md`
- Modify: `docs/tecnica/screen-guidelines.md`, `docs/tecnica/datos.md`, `docs/tecnica/modulos.md`
- Modify: `docs/producto/modulos.md` **solo si el usuario lo aprueba** (cambia lo que el producto hace para el cliente)

**Interfaces:** no hay código. Cada regla nueva lleva ID `CFG-RN-23…` (el último vigente es `CFG-RN-20`–`22`; confirma con `grep -o "CFG-RN-[0-9]*" docs/funciones/configuracion.md | sort -u | tail -1`) y cita el spec.

- [ ] **Step 1: Catálogo de funciones**

En `docs/funciones/configuracion.md`: sustituye el párrafo «Planeado (V8)» por reglas Disponibles (V8), cada una con fuente (spec §7.2, R-11, D-22, D-23, D-24, diseño V8):
- **CFG-RN-23** Propietario sin terminar lo obligatorio (empresa, salón, políticas): toda pantalla de la app lo manda a `/empezar`. Administrador y Vendedor no ven el asistente.
- **CFG-RN-24** Pasos por plan: Starter 4 (Empresa, Salón, Políticas con horas, Listo); Plus y Max 6.
- **CFG-RN-25** Cada paso se guarda al «Continuar» y solo avanza si el servidor confirma; si el dueño se desconecta, retoma donde iba. Atrás vuelve a un paso hecho y deja editarlo.
- **CFG-RN-26** Catálogo y Equipo llevan «Hacerlo después» y no bloquean; ningún pendiente se descarta.
- **CFG-RN-27** Salón archivado: no se fuerza el asistente, pero la lista vuelve a pedir Salón.
- **CFG-RN-28** La zona horaria se elige en el asistente con el aviso «Se fija al apartar la primera fecha» y queda fija como en CFG-RN-04.
- **CFG-RN-29** Las instalaciones que ya tenían un salón activo al actualizar quedan marcadas como hechas.

En `docs/funciones/panel-y-reportes.md` reescribe **REP-RN-11** como Disponible (V8): franja plegada «Primeros pasos · N de M», se despliega en la lista con un botón por pendiente, solo la ve el Propietario y desaparece al terminar; los hitos son datos reales (primer cliente, apartado, abono). Quita los dos «Planeado (V8)» restantes del archivo. En `docs/funciones/README.md` cambia la fila de Configuración a «Disponible (V0, V0.5, V6.5, V8)» sin «Onboarding: Planeado».

- [ ] **Step 2: Manual y QA**

En `docs/manual/propietario.md` reemplaza el encabezado «onboarding: Planeado (V8)» y la línea 333 por una tarea «Dejar lista la instalación» con los pasos del asistente, cómo retomar y la franja de Inicio (sin la palabra «Planeado»). En `docs/qa/casos/onboarding.md` escribe los casos `QA-ONB-01` a `QA-ONB-08` con encabezados `### QA-ONB-nn — título` (formato que exige `pnpm docs:check`), cada uno con Preparación, Pasos y Resultado esperado observable y el enlace a su regla: nueva instalación desvía; Administrador y Vendedor no ven `/empezar`; Starter 4 pasos; Políticas Plus/Max; Catálogo «Hacerlo después»; Equipo con tope; zona fija en el paso Empresa; franja plegar/desplegar y botones por pendiente (incluye «Tras apartar»); el asistente a 390 y 1280. Registra la fila en `docs/qa/README.md` (8 casos `QA-ONB`) y cambia los encabezados que dicen «Planeado (V8)» en `docs/qa/casos/configuracion.md` y `panel-y-reportes.md`.

- [ ] **Step 3: Técnica**

En `docs/tecnica/screen-guidelines.md` agrega la sección «Asistente de arranque» (pantalla completa, barra segmentada, pie fijo, un paso por URL). En `docs/tecnica/datos.md` documenta `Company.onboardingConfirmedAt` y `Settings.policiesConfirmedAt` y cuándo un paso cuenta como hecho. En `docs/tecnica/modulos.md` agrega `src/modules/onboarding` y `src/usecases/onboarding-progress.ts`.

- [ ] **Step 4: Verificar y commit**

Run: `pnpm docs:check && node --test scripts/docs/*.mjs`
Expected: `docs:check` OK y las pruebas del verificador en verde. Corrige enlaces rotos o IDs duplicados que reporte antes de seguir.

```bash
git add docs
git commit -m "docs(onboarding): catálogo, manual, QA y guía técnica de V8"
```

---

### Task 16: Revisión renderizada y cierre

**Cita:** D-25, CA-25 (revisión renderizada móvil y escritorio: carga, error, vacío, contenido extenso), AGENTS.md → Cierre de cada tarea.

**Files:** ninguno de código. El resultado se anota en `docs/status.md` **por el coordinador**.

- [ ] **Step 1: Puerta completa**

Run: `pnpm check:versions && pnpm typecheck && pnpm lint && pnpm test && pnpm test:db && pnpm build && pnpm test:e2e && pnpm docs:check`
Expected: todo verde. Anota el comando y el resultado de cada uno en el cierre; no escribas «debería pasar».

- [ ] **Step 2: Revisión renderizada a 390 y 1280**

Con `pnpm dev`, una base nueva (`pnpm db:reset` y `pnpm cli create-owner …`) y la herramienta del navegador integrado, recorre y captura en 390×844 y 1280×800:
1. Cada paso (`/empezar/empresa` … `/empezar/listo`) en Max, y los tres de Starter con `PLAN=starter`.
2. **Carga:** con la red lenta, la barra y el título no saltan; el pie fijo no tapa el último campo (se puede hacer scroll hasta él).
3. **Error:** nombre de una letra, capacidad negativa, horas vacías, precio «abc» y correo repetido muestran el mensaje en el campo, el paso no avanza y el botón vuelve a «Continuar».
4. **Vacío:** Equipo sin usuarios («Hacerlo después») y Catálogo sin renglones.
5. **Contenido extenso:** nombre comercial y de salón de 120 caracteres, 5 turnos, 10 renglones de catálogo, 20 usuarios en la lista; sin desbordes horizontales.
6. Franja de Inicio plegada y desplegada, con nombres largos; una línea plegada en 390; botones ≥ 44 px.
7. Vista previa de color/esquema claro y oscuro: contraste legible en ambos.
8. Teclado: Tab recorre campos → Atrás → Continuar en orden, foco visible, Enter envía.

- [ ] **Step 3: Hallazgos**

Cada Crítico o Importante se corrige en su tarea y se vuelve a revisar. Los Menores se anotan en el cierre. Declara «verificado» solo lo que se corrió en esta sesión.

- [ ] **Step 4: Cierre para el coordinador**

Entrega al coordinador: archivos tocados, comandos corridos con su resultado, capturas revisadas, la desviación de `timestamptz` → `TIMESTAMP(3)` y los pendientes. El coordinador escribe la fila en `docs/status.md`, actualiza `docs/agent/compilacion.md` y propone el parche del spec §7.2 (pasos según el plan, orden libre después de lo obligatorio, hitos reales) para aprobación del usuario; el ejecutor no edita el spec ni este plan.

---

## Autorrevisión contra el diseño

| Sección del diseño | Tarea |
|---|---|
| Decisión 1 mínimo obligatorio; 3 paso corto | 5–8, 13 |
| Decisión 2 pantalla completa, barra segmentada, Atrás/Continuar fijos | 5 |
| Decisión 4 pasos por plan | 2, 8, 9, 10, 14 (variante Starter) |
| Decisión 5 hitos reales sin tour ni datos de ejemplo | 2, 4, 11 |
| Decisión 6 franja → tarjeta, plegada, solo Propietario, desaparece | 12 |
| Decisión 7 nada se descarta, «Hacerlo después» | 9, 10, 11 |
| Decisión 8 deducido + dos marcas, guardado en servidor | 1, 3, 4 |
| Tabla de campos por paso | 6 (Empresa), 7 (Salón), 8 (Políticas), 9 (Catálogo), 10 (Equipo), 11 (Listo) |
| Flujo: desvío, URLs por paso, Continuar tras confirmar, Atrás, rol, botones de la lista | 5, 6–11, 12, 13 |
| Salón archivado | 2, 4, 15 (CFG-RN-27) |
| Datos: migración única con relleno, reglas de hecho | 1, 4 |
| Piezas (`domain.ts`, caso de uso, opción `confirmOnboarding`, `(onboarding)/empezar`, `OnboardingStrip`) | 2, 3, 4, 5–11, 12 |
| Zona horaria D-23 | 6 |
| Pruebas: unitarias, BD, E2E CA-11 + Starter, revisión renderizada | 2, 3, 4, 6–10, 14, 16 |
| Documentación | 15 |
| Fuera de alcance (pulido móvil, `change-timezone`, correos, tours) | no se toca |

Parche del spec §7.2: lo prepara el coordinador al cierre (Task 16, Step 4); no es una tarea de código.
