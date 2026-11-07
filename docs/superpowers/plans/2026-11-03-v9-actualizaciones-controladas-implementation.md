# V9 — Versiones, actualizaciones controladas, alertas y respaldos — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publicar versiones semver como imágenes en `ghcr.io` y actualizar a cada cliente por separado, con ventana de mantenimiento y vuelta atrás automática si falla antes de reabrir. Las alertas llegan por WhatsApp (Green API), con un vigilante externo en el hosting. Los respaldos se suben cifrados al hosting y la restauración se ensaya cada mes.

**Architecture:**
- **Scripts de bash** en `scripts/ops/`. Los que corren en el VPS se copian a `/opt/citaagil/ops/` con la misma estructura de carpetas del repo. Los de la Mac entran por ssh.
- **Lo que entiende la base** son comandos de `pnpm cli` dentro de la imagen.
- **La app gana un solo comportamiento:** el archivo `MAINTENANCE` en el volumen de archivos hace que `src/proxy.ts` responda 503 a toda escritura.
- **El vigilante externo** es un PHP de un solo archivo.

**Tech Stack:**
- El de V0–V8: Next.js 16 (`proxy.ts`, runtime Node), Prisma 7.10.0, pg-boss, Vitest y Playwright.
- Bash con GNU coreutils en el VPS y en la CI, más `flock`, `curl` y `rclone` (paquete del sistema, no npm).
- GitHub Actions con `docker/build-push-action@v6`.
- PHP ≥ 7.4 en el hosting.
- Sin dependencias npm nuevas y sin migración de Prisma.

**Spec:** `docs/superpowers/specs/2026-11-03-v9-actualizaciones-controladas-design.md`. Spec de producto: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` §10, CA-10, CA-24 y R-10.

## Global Constraints

- **Rama** `cursor/v9-actualizaciones` desde `main` actualizado.
- **Predecesores:**
  - Task 9 necesita la semilla (`src/seed/index.ts` con `runSeed`) en `main`.
  - Task 1 toca `event-price-tab.tsx` y `event-data-tab.tsx`, que el pulido móvil también toca. Si el pulido ya está en `main`, se parte de ahí; si no, se resuelve el cruce al integrar.
- **Sin migración de Prisma.** V9 no cambia el esquema. Las migraciones de prueba de `ci-upgrade.sh` se crean en una copia temporal del repo, nunca en `prisma/migrations/`.
- **Sin dependencias npm nuevas.** `rclone`, `shellcheck` y `php` son del sistema: CI con `apt-get`; el VPS y el hosting los prepara el operador (Task 12).
- **Español** en mensajes al usuario, bitácoras y alertas. Las alertas empiezan con `[Cita Ágil]` y llevan una de estas etiquetas: `FALLA`, `OK`, `ACTUALIZADO`, `URGENTE` o `ENSAYO`.
- **Imagen:** `ghcr.io/parzival2103/citaagil:<X.Y.Z>` para versiones y `ghcr.io/parzival2103/citaagil:main-<sha7>` para staging. Una etiqueta `X.Y.Z` no se reescribe.
- **Semver con regla:** PARCHE sin migración; MENOR con funciones nuevas o cualquier migración; MAYOR si el operador tiene que hacer un paso manual.
- **Rutas del servidor:**
  - clientes en `/srv/citaagil/<cliente>/`; staging en `/docker/staging-citaagil`;
  - scripts en `/opt/citaagil/ops/scripts/ops/`;
  - configuración en `/etc/citaagil/` (`alertas.env`, `rclone.conf`, ambos root 600);
  - estado en `/var/lib/citaagil/estado/` y bitácoras en `/var/log/citaagil/`.

  Todas se pueden cambiar con variables (`CITAAGIL_ROOT`, `CITAAGIL_EXTRA`, `ALERTA_CONF`, `RCLONE_CONFIG`, `CITAAGIL_ESTADO`) para que la CI corra los mismos scripts.
- **Candado:** cada instalación tiene `.ops.lock`. `upgrade-remote.sh` y `backup.sh` diario lo toman con `flock`; nunca corren a la vez sobre la misma instalación.
- **Secretos:** nunca en el repo, en la bitácora ni en una alerta. Los de Green API y `rclone` solo viven en `/etc/citaagil/` y en el `vigia.ini` del hosting.
- **No tocar** `../crmsalones`, `../villanovenasur`, ni los sitios de otros clientes del VPS (agendrea, credikappa, kidslifeupmty, lebytek).
- **Commits:** uno por tarea, `feat|fix|test|chore|docs(ops): …`.
- **Dueños de documentos:** el coordinador edita `docs/status.md`, `docs/decisions.md`, el spec y el plan maestro.

## File Map

| Archivo | Acción | Tarea |
|---|---|---|
| `src/lib/maintenance.ts` | Nuevo: `isMaintenance()` | 1 |
| `src/proxy.ts` | 503 en escrituras durante la ventana; matcher general | 1 |
| `src/app/api/health/route.ts` | Campo `maintenance` | 1 |
| `src/components/maintenance-banner.tsx` | Nuevo: aviso arriba | 1 |
| `src/app/(app)/layout.tsx`, `src/app/(onboarding)/empezar/layout.tsx` | Pintan el aviso | 1 |
| `src/app/(app)/submit-failure.ts` | Nuevo: mensaje de mantenimiento o de conexión | 1 |
| `src/app/(app)/use-submit.ts` y los 7 `catch` con «Revisa tu conexión» | Usan `submitFailureMessage` | 1 |
| `src/app/(app)/eventos/[id]/upload-proof.ts` | 503 → mensaje de mantenimiento | 1 |
| `src/app/(app)/error.tsx`, `src/app/(onboarding)/empezar/error.tsx` | Mensaje de mantenimiento | 1 |
| `src/cli/commands/smoke.ts`, `src/cli/commands/check.ts` | Nuevos | 2 |
| `src/cli/commands/verify-restore.ts` | Migración esperada, `contentHash`, Propietario, evento | 3 |
| `src/cli/commands/post-restore.ts` | Nuevo | 3 |
| `src/cli/index.ts` | Registra `smoke`, `check`, `post-restore`, `seed` y opciones nuevas | 2, 3, 9 |
| `CHANGELOG.md` | Nuevo | 4 |
| `scripts/ops/semver-rule.mjs` (+ `.test.mjs`) | Nuevo: regla del semver | 4 |
| `scripts/ops/release.sh` | Nuevo | 4 |
| `.github/workflows/imagen.yml` | Nuevo: imagen a `ghcr.io` | 4 |
| `scripts/ops/alerta.sh` | Nuevo | 5 |
| `scripts/ops/lib/comun.sh` | Nuevo: `dc`, `envget`, `envset`, `marcar` | 5 |
| `scripts/ops/tests/*.test.sh`, `scripts/ops/tests/run.sh` | Nuevas pruebas de shell | 5, 6, 7 |
| `src/lib/config.ts`, `scripts/ops/.env.template` | Quitar `ALERT_WEBHOOK_URL` | 5 |
| `scripts/ops/backup.sh` | Reescrito: diario con subida cifrada, o modo `--ventana` | 6 |
| `scripts/ops/restore.sh`, `scripts/ops/lib/db-restore.sh` | Restaura desde espejo de archivos; función compartida | 6 |
| `scripts/ops/upgrade-remote.sh` | Nuevo: la ventana en el servidor | 7 |
| `scripts/ops/ci-upgrade.sh` | Nuevo: los tres casos de CA-10/CA-24 | 7 |
| `scripts/ops/healthcheck.sh` | Nuevo | 8 |
| `scripts/ops/hosting/vigia.php`, `vigia.ini.example` | Nuevos | 8 |
| `scripts/ops/ensayo-remote.sh` | Nuevo | 9 |
| `scripts/ops/ci-smoke.sh` | Ampliado: semilla, subida cifrada, ensayo | 9 |
| `src/cli/commands/seed.ts` | Nuevo: `cli seed` llama `runSeed` | 9 |
| `scripts/ops/subir-ops.sh`, `upgrade.sh`, `versiones.sh`, `ensayo-restauracion.sh` | Nuevos (Mac) | 10 |
| `scripts/ops/deploy-staging.sh` | Reescrito sobre `upgrade.sh` | 10 |
| `.github/workflows/ci.yml` | `test:ops`, `shellcheck`, `php`, `ci-upgrade.sh` | 4, 5, 7, 8 |
| `package.json` | Script `test:ops` | 4 |
| `docs/tecnica/operacion.md`, `docs/funciones/operacion.md`, `.github/pull_request_template.md` | Procedimientos y regla de migraciones | 11 |

---

### Task 1: Modo mantenimiento en la app

Spec §2, «La app durante la ventana». CA-24.

**Files:**
- Create: `src/lib/maintenance.ts`, `src/components/maintenance-banner.tsx`, `src/app/(app)/submit-failure.ts`, `src/app/(app)/use-maintenance.ts`
- Modify:
  - `src/proxy.ts` y `src/app/api/health/route.ts`;
  - `src/app/(app)/layout.tsx` y `src/app/(onboarding)/empezar/layout.tsx`;
  - `src/app/(app)/use-submit.ts`;
  - `src/app/(app)/calendario/remove-block-button.tsx`, `src/app/(app)/(v0)/configuracion/salones/archive-venue-button.tsx` y `src/app/(app)/clientes/archive-customer-button.tsx`;
  - `src/app/(app)/eventos/[id]/event-price-tab.tsx`, `src/app/(app)/eventos/[id]/event-data-tab.tsx` y `src/app/(app)/eventos/[id]/upload-proof.ts`;
  - `src/app/(app)/error.tsx` y `src/app/(onboarding)/empezar/error.tsx`.
- Test: `tests/unit/maintenance.test.ts`, `tests/unit/proxy-maintenance.test.ts`, `tests/unit/submit-failure.test.ts`, y modificar `tests/unit/proxy-prototipo.test.ts`.

**Interfaces:**
- Produces:
  - `MAINTENANCE_FILE = 'MAINTENANCE'`;
  - `isMaintenance(now?: number, dir?: string): boolean`;
  - `resetMaintenanceCache(): void`;
  - `MAINTENANCE_MESSAGE` y `CONNECTION_MESSAGE` (strings);
  - `submitFailureMessage(fetchImpl?: typeof fetch): Promise<string>`;
  - `useMaintenance(): boolean`;
  - `/api/health` agrega `maintenance: boolean`.
- Consumes: `process.env.FILES_DIR` (en la imagen, `/app/files`).

- [ ] **Step 1: Write the failing tests**

```ts
// tests/unit/maintenance.test.ts
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { isMaintenance, MAINTENANCE_FILE, resetMaintenanceCache } from '@/lib/maintenance'

describe('isMaintenance', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'mnt-'))
  afterEach(() => {
    rmSync(path.join(dir, MAINTENANCE_FILE), { force: true })
    resetMaintenanceCache()
  })
  it('falso sin archivo, verdadero con archivo', () => {
    expect(isMaintenance(0, dir)).toBe(false)
    resetMaintenanceCache()
    writeFileSync(path.join(dir, MAINTENANCE_FILE), '')
    expect(isMaintenance(0, dir)).toBe(true)
  })
  it('consulta el disco a lo más cada 2 s', () => {
    expect(isMaintenance(1_000, dir)).toBe(false)
    writeFileSync(path.join(dir, MAINTENANCE_FILE), '')
    expect(isMaintenance(2_500, dir)).toBe(false)
    expect(isMaintenance(3_001, dir)).toBe(true)
  })
})
```

```ts
// tests/unit/proxy-maintenance.test.ts
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { NextRequest } from 'next/server'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { resetMaintenanceCache } from '@/lib/maintenance'
import { proxy } from '@/proxy'

describe('proxy en mantenimiento', () => {
  beforeAll(() => {
    const dir = mkdtempSync(path.join(tmpdir(), 'mnt-'))
    writeFileSync(path.join(dir, 'MAINTENANCE'), '')
    process.env.FILES_DIR = dir
  })
  beforeEach(resetMaintenanceCache)
  const withSession = (url: string, method: string) =>
    new NextRequest(url, {
      method,
      headers: { cookie: 'better-auth.session_token=x' },
    })
  it('una escritura recibe 503 MAINTENANCE con Retry-After', async () => {
    const res = proxy(withSession('http://localhost/eventos/abc', 'POST'))
    expect(res.status).toBe(503)
    expect(res.headers.get('retry-after')).toBe('120')
    expect(await res.json()).toMatchObject({ code: 'MAINTENANCE' })
  })
  it('una consulta pasa', () => {
    expect(proxy(withSession('http://localhost/eventos/abc', 'GET')).status).toBe(200)
  })
  it('iniciar sesión también se bloquea', () => {
    expect(proxy(new NextRequest('http://localhost/login', { method: 'POST' })).status).toBe(503)
  })
})
```

```ts
// tests/unit/submit-failure.test.ts
import { describe, expect, it } from 'vitest'
import {
  CONNECTION_MESSAGE,
  MAINTENANCE_MESSAGE,
  submitFailureMessage,
} from '@/app/(app)/submit-failure'

const fakeFetch = (body: unknown, ok = true) =>
  (async () => ({ ok, json: async () => body })) as unknown as typeof fetch

describe('submitFailureMessage', () => {
  it('en mantenimiento avisa que se está actualizando', async () => {
    expect(await submitFailureMessage(fakeFetch({ maintenance: true }))).toBe(MAINTENANCE_MESSAGE)
  })
  it('sin mantenimiento o sin red, el mensaje de conexión', async () => {
    expect(await submitFailureMessage(fakeFetch({ maintenance: false }))).toBe(CONNECTION_MESSAGE)
    const broken = (async () => {
      throw new Error('red')
    }) as unknown as typeof fetch
    expect(await submitFailureMessage(broken)).toBe(CONNECTION_MESSAGE)
  })
})
```

En `tests/unit/proxy-prototipo.test.ts`, cambiar el caso del matcher, porque el matcher pasa a ser general:

```ts
it('fuera de las rutas con sesión, el proxy deja pasar', () => {
  expect(proxy(new NextRequest('http://localhost/login')).status).toBe(200)
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run --project unit tests/unit/maintenance.test.ts tests/unit/proxy-maintenance.test.ts tests/unit/submit-failure.test.ts tests/unit/proxy-prototipo.test.ts`
Expected: FAIL. Los módulos no existen y el proxy no responde 503.

- [ ] **Step 3: Implement `src/lib/maintenance.ts`**

```ts
import { existsSync } from 'node:fs'
import path from 'node:path'

export const MAINTENANCE_FILE = 'MAINTENANCE'

let cache: { at: number; dir: string; on: boolean } | null = null

/** §10 P-20: `upgrade-remote.sh` marca la ventana con un archivo en el volumen de archivos. */
export function isMaintenance(
  now: number = Date.now(),
  dir: string = process.env.FILES_DIR ?? './files',
): boolean {
  if (cache && cache.dir === dir && now - cache.at < 2_000) return cache.on
  const on = existsSync(path.join(dir, MAINTENANCE_FILE))
  cache = { at: now, dir, on }
  return on
}

export function resetMaintenanceCache(): void {
  cache = null
}
```

- [ ] **Step 4: Implement `src/proxy.ts`**

```ts
import { NextResponse, type NextRequest } from 'next/server'
import { isMaintenance } from '@/lib/maintenance'

const SESSION_COOKIES = ['better-auth.session_token', '__Secure-better-auth.session_token']
/** Rutas que, sin sesión, deben responder 307 antes de que Cache Components mande un shell. */
const SESSION_PATHS = [/^\/inicio$/, /^\/configuracion(\/|$)/, /^\/empezar(\/|$)/, /^\/prototipo(\/|$)/]
const READS = new Set(['GET', 'HEAD'])

export function proxy(request: NextRequest) {
  // §10 P-20: durante la ventana de actualización nada escribe; las consultas siguen.
  if (!READS.has(request.method) && isMaintenance()) {
    return NextResponse.json(
      { code: 'MAINTENANCE', message: 'Estamos actualizando Cita Ágil. Inténtalo en unos minutos.' },
      { status: 503, headers: { 'Retry-After': '120' } },
    )
  }
  if (!SESSION_PATHS.some((re) => re.test(request.nextUrl.pathname))) return NextResponse.next()
  const hasSession = SESSION_COOKIES.some((name) => request.cookies.has(name))
  if (hasSession) return NextResponse.next()
  const url = request.nextUrl.clone()
  url.pathname = '/login'
  url.search = ''
  return NextResponse.redirect(url)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icons/|manifest).*)'],
}
```

Revisar `public/` y ajustar el matcher para excluir sus carpetas reales (iconos y manifiesto), sin dejar fuera rutas de la app.

- [ ] **Step 5: `/api/health`.** En `src/app/api/health/route.ts`, importar `isMaintenance` y agregar `maintenance: isMaintenance()` en los dos JSON, el normal y el de `down`.

- [ ] **Step 6: Mensaje del cliente.** Crear `src/app/(app)/submit-failure.ts`:

```ts
export const MAINTENANCE_MESSAGE = 'Estamos actualizando Cita Ágil. Inténtalo en unos minutos.'
export const CONNECTION_MESSAGE = 'No se pudo completar. Revisa tu conexión e inténtalo de nuevo.'

/** Tras un envío fallido: si la instalación está en la ventana de actualización, lo dice. */
export async function submitFailureMessage(fetchImpl: typeof fetch = fetch): Promise<string> {
  try {
    const res = await fetchImpl('/api/health', { cache: 'no-store' })
    const body = (await res.json()) as { maintenance?: boolean }
    return body.maintenance === true ? MAINTENANCE_MESSAGE : CONNECTION_MESSAGE
  } catch {
    return CONNECTION_MESSAGE
  }
}
```

Crear `src/app/(app)/use-maintenance.ts`:

```ts
'use client'
import { useEffect, useState } from 'react'
import { MAINTENANCE_MESSAGE, submitFailureMessage } from './submit-failure'

/** Para las páginas de error: pregunta una vez si la caída es la ventana de actualización. */
export function useMaintenance(): boolean {
  const [on, setOn] = useState(false)
  useEffect(() => {
    void submitFailureMessage().then((m) => setOn(m === MAINTENANCE_MESSAGE))
  }, [])
  return on
}
```

- [ ] **Step 7: Los `catch`.**
  - **`use-submit.ts`:** el `catch` pasa a `setError(await submitFailureMessage())`. Está dentro de `startTransition(async …)`, así que se puede usar `await`.
  - **Los catch de un solo formulario.** En cada `catch` que hoy pone «No se pudo completar. Revisa tu conexión e inténtalo de nuevo.», cambiarlo a `void submitFailureMessage().then(setX)`, usando el setter de error que ya tiene ese componente:
    - `remove-block-button.tsx`, `archive-venue-button.tsx` y `archive-customer-button.tsx`;
    - `event-price-tab.tsx` (dos sitios) y `event-data-tab.tsx`.
  - **Pendientes:** `access-form.tsx` y `document-actions.tsx` tienen otros textos y se quedan igual.
  - **`upload-proof.ts`:** en `onload`, si `request.status === 503`, `fail(MAINTENANCE_MESSAGE)`.
- [ ] **Step 8: Páginas de error.** En `src/app/(app)/error.tsx` y `src/app/(onboarding)/empezar/error.tsx`, `const maintenance = useMaintenance()`. Si es verdadero, el título es «Estamos actualizando Cita Ágil» y debajo `<p>Puedes consultar, pero no guardar cambios. Vuelve en unos minutos.</p>`. El resto de la página no cambia.
- [ ] **Step 9: Aviso.** Crear `src/components/maintenance-banner.tsx`:

```tsx
import { connection } from 'next/server'
import { isMaintenance } from '@/lib/maintenance'

/** Aviso de la ventana de actualización (§10 P-20). Va dentro de un <Suspense>. */
export async function MaintenanceBanner() {
  await connection()
  if (!isMaintenance()) return null
  return (
    <div
      role="status"
      className="border-b border-warning bg-warning/15 px-4 py-2 text-sm font-medium text-foreground"
    >
      Estamos actualizando Cita Ágil. Puedes consultar, pero no guardar cambios. Vuelve en unos
      minutos.
    </div>
  )
}
```

En `src/app/(app)/layout.tsx`, ponerlo como primer hijo de `<ToastProvider>`: `<Suspense fallback={null}><MaintenanceBanner /></Suspense>`. En `src/app/(onboarding)/empezar/layout.tsx`, igual, antes de `{children}`. Antes de escribir, leer `node_modules/next/dist/docs/` sobre `connection()` y Cache Components.

- [ ] **Step 10: Run tests**

Run: `pnpm vitest run --project unit` · `pnpm typecheck` · `pnpm lint` · `pnpm build`
Expected: todo en verde. El build no debe avisar de datos dinámicos fuera de `<Suspense>`.

- [ ] **Step 11: Commit** — `feat(ops): modo mantenimiento durante la ventana de actualización`

---

### Task 2: `cli smoke` y `cli check`

Spec §2 (prueba de humo) y §3 (`cli check`).

**Files:**
- Create: `src/cli/commands/smoke.ts`, `src/cli/commands/check.ts`
- Modify: `src/cli/index.ts`
- Test: `tests/db/cli-ops.test.ts`, `tests/unit/cli-check.test.ts`

**Interfaces:**
- Produces:
  - `smoke(): Promise<{ ok: boolean; problems: string[] }>`;
  - `checkProblems(c: { dlq: number; uncertainOld: number; documentsBad: number }): string[]`;
  - `check(now?: Date): Promise<{ ok: boolean; counts: { dlq: number; uncertainOld: number; documentsBad: number }; problems: string[] }>`;
  - CLI: `cli smoke` y `cli check --json`. Los dos salen con 2 si `ok` es falso.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/unit/cli-check.test.ts
import { describe, expect, it } from 'vitest'
import { checkProblems } from '@/cli/commands/check'

describe('checkProblems', () => {
  it('sin pendientes no hay problemas', () => {
    expect(checkProblems({ dlq: 0, uncertainOld: 0, documentsBad: 0 })).toEqual([])
  })
  it('cada conteo nombra su problema', () => {
    expect(checkProblems({ dlq: 2, uncertainOld: 1, documentsBad: 3 })).toEqual([
      '2 avisos en la cola de fallidos (reminders.dlq)',
      '1 aviso de WhatsApp en «incierto» por más de 24 h',
      '3 documentos en FAILED o MISSING',
    ])
  })
})
```

```ts
// tests/db/cli-ops.test.ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { createOwner } from '@/cli/commands/create-owner'
import { smoke } from '@/cli/commands/smoke'
import { check } from '@/cli/commands/check'
import { truncateAll } from '../helpers/db'

describe('cli smoke y check', () => {
  beforeEach(truncateAll)
  it('smoke falla sin empresa y pasa con Propietario', async () => {
    expect((await smoke()).ok).toBe(false)
    await createOwner({ email: 'p@test.local', name: 'P', password: 'ContraseñaLarga123', operator: 't' })
    expect(await smoke()).toEqual({ ok: true, problems: [] })
  })
  it('check cuenta documentos FAILED/MISSING', async () => {
    await resetScheduling()
    expect((await check()).ok).toBe(true)
    const { doc } = await seedPaidReceipt()
    await prisma.issuedDocument.update({ where: { id: doc.id }, data: { renderStatus: 'MISSING' } })
    const r = await check()
    expect(r.counts.documentsBad).toBe(1)
    expect(r.problems).toEqual(['1 documento en FAILED o MISSING'])
  })
})
```

Importes extra de este archivo: `seedPaidReceipt` de `../helpers/documents-seed` y `resetScheduling` de `../helpers/scheduling-seed`.

- [ ] **Step 2:** `pnpm vitest run --project unit tests/unit/cli-check.test.ts` y `pnpm test:db tests/db/cli-ops.test.ts`. FAIL: los módulos no existen.
- [ ] **Step 3: Implement `check.ts`**

```ts
import { prisma } from '@/lib/db'

const DAY_MS = 24 * 60 * 60 * 1000

export function checkProblems(c: { dlq: number; uncertainOld: number; documentsBad: number }): string[] {
  const out: string[] = []
  if (c.dlq > 0) out.push(`${c.dlq} ${c.dlq === 1 ? 'aviso' : 'avisos'} en la cola de fallidos (reminders.dlq)`)
  if (c.uncertainOld > 0)
    out.push(`${c.uncertainOld} ${c.uncertainOld === 1 ? 'aviso' : 'avisos'} de WhatsApp en «incierto» por más de 24 h`)
  if (c.documentsBad > 0)
    out.push(`${c.documentsBad} ${c.documentsBad === 1 ? 'documento' : 'documentos'} en FAILED o MISSING`)
  return out
}

/** §10 Observabilidad: lo que `healthcheck.sh` no puede ver desde `/api/health`, que es público. */
export async function check(now: Date = new Date()) {
  const [dlqRow] = await prisma.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM pgboss.job
    WHERE name = 'reminders.dlq' AND state IN ('created', 'retry', 'active')
  `
  const counts = {
    dlq: Number(dlqRow?.n ?? 0),
    uncertainOld: await prisma.outboundMessage.count({
      where: { status: 'UNCERTAIN', scheduledFor: { lt: new Date(now.getTime() - DAY_MS) } },
    }),
    documentsBad: await prisma.issuedDocument.count({
      where: { renderStatus: { in: ['FAILED', 'MISSING'] } },
    }),
  }
  const problems = checkProblems(counts)
  return { ok: problems.length === 0, counts, problems }
}
```

Antes de dar por buena la consulta a `pgboss.job`, comprobarla contra la versión de pg-boss del repo (`grep '"pg-boss"' package.json` y su esquema). Si las columnas se llaman distinto, ajustar solo esa consulta.

- [ ] **Step 4: Implement `smoke.ts`**

```ts
import { prisma } from '@/lib/db'

/** Prueba de humo de `upgrade-remote.sh` (§2 del diseño V9): sin cuentas de servicio con login web. */
export async function smoke(): Promise<{ ok: boolean; problems: string[] }> {
  const problems: string[] = []
  const company = await prisma.company.findUnique({ where: { id: 1 } })
  const settings = await prisma.settings.findUnique({ where: { id: 1 } })
  if (!company || !settings) problems.push('Faltan filas de empresa o configuración')
  const owners = await prisma.user.count({ where: { role: 'OWNER' } })
  if (owners === 0) problems.push('No hay Propietario')
  await prisma.account.count()
  await prisma.event.findFirst({ select: { id: true, payments: { select: { id: true } } } })
  return { ok: problems.length === 0, problems }
}
```

- [ ] **Step 5: Registrar los comandos en `src/cli/index.ts`.** Agregar la opción `json: { type: 'boolean', default: false }` y los casos:

```ts
case 'smoke': {
  const r = await smoke()
  console.log(JSON.stringify(r))
  if (!r.ok) process.exit(2)
  break
}
case 'check': {
  const r = await check()
  console.log(values.json ? JSON.stringify(r) : r.problems.join('\n') || 'sin problemas')
  if (!r.ok) process.exit(2)
  break
}
```

Actualizar el texto de «Uso:».

- [ ] **Step 6:** Correr las pruebas de los pasos 1 y 2, más `pnpm typecheck` y `pnpm lint`. PASS.
- [ ] **Step 7: Commit** — `feat(cli): smoke y check para la operación`

---

### Task 3: `verify-restore` completo y `post-restore`

Spec §4 y §10 del spec de producto. CA-10.

**Files:**
- Modify: `src/cli/commands/verify-restore.ts`, `src/cli/index.ts`
- Create: `src/cli/commands/post-restore.ts`
- Test: `tests/db/cli.test.ts` (ampliar) y `tests/db/cli-post-restore.test.ts`

**Interfaces:**
- Consumes: `sha256` de `@/modules/documents/domain/hash`; `FILES_DIR`.
- Produces:
  - `verifyRestore(opts?: { expectMigration?: string; filesDir?: string }): Promise<{ ok: boolean; migration: string; counts: Record<string, number>; documentsChecked: number; problems: string[] }>`;
  - `postRestore(opts: { backupAt: Date; now?: Date; operator: string }): Promise<{ cancelled: number; purgedJobs: number; toReview: { id: string; appointmentId: string; scheduledFor: string; recipientRole: string }[] }>`;
  - CLI: `cli verify-restore [--expect-migration X]` y `cli post-restore --backup-at <ISO>`.

- [ ] **Step 1: Write the failing tests.** En `tests/db/cli.test.ts`, agregar:

```ts
it('verify-restore exige la migración esperada', async () => {
  await createOwner({ email: 'p@test.local', name: 'P', password: 'ContraseñaLarga123', operator: 't' })
  expect((await verifyRestore({ expectMigration: latestMigrationName() })).ok).toBe(true)
  const r = await verifyRestore({ expectMigration: '20990101000000_otra' })
  expect(r.ok).toBe(false)
  expect(r.problems.join()).toMatch(/migración/)
})
it('verify-restore detecta un PDF alterado y uno que falta', async () => {
  await resetScheduling()
  await createOwner({ email: 'p@test.local', name: 'P', password: 'ContraseñaLarga123', operator: 't' })
  const { doc } = await seedPaidReceipt()
  expect(await renderDocument(systemCtx(RENDER_ACTOR), doc.id)).toBe('READY')
  const ready = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })
  const file = path.join(env.FILES_DIR, ready.pdfPath!)
  const ok = await verifyRestore()
  expect(ok.documentsChecked).toBe(1)
  expect(ok.ok).toBe(true)
  await writeFile(file, 'alterado')
  expect((await verifyRestore()).problems.join()).toMatch(/contentHash/)
  await rm(file)
  expect((await verifyRestore()).problems.join()).toMatch(/no existe/)
})
it('verify-restore pide un Propietario con contraseña', async () => {
  const r = await verifyRestore()
  expect(r.problems.join()).toMatch(/Propietario/)
})
```

Importes extra de `tests/db/cli.test.ts`:
- `writeFile` y `rm` de `node:fs/promises`; `path` de `node:path`;
- `systemCtx` de `@/lib/authz`; `env` de `@/lib/config`;
- `RENDER_ACTOR` y `renderDocument` de `@/usecases/render-document`;
- `seedPaidReceipt` de `../helpers/documents-seed`; `resetScheduling` de `../helpers/scheduling-seed`.

`renderDocument` escribe en `env.FILES_DIR`, como en `tests/db/render-document.test.ts`.

```ts
// tests/db/cli-post-restore.test.ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { postRestore } from '@/cli/commands/post-restore'
import { resetScheduling, seedVenue } from '../helpers/scheduling-seed'

async function seedMessages(at: Date[]) {
  const venue = await seedVenue()
  const customer = await prisma.customer.create({ data: { name: 'Ana', phone: '6645550900' } })
  const appt = await prisma.appointment.create({
    data: {
      customerId: customer.id,
      venueId: venue.id,
      sellerId: 'u-seller',
      startsAt: new Date('2030-01-10T18:00:00Z'),
      durationMin: 60,
      kind: 'VISIT',
      timeZone: 'America/Tijuana',
      createdById: 'u-seller',
    },
  })
  for (const [i, scheduledFor] of at.entries()) {
    await prisma.outboundMessage.create({
      data: {
        appointmentId: appt.id,
        templateKey: 'appointment.created',
        recipientRole: 'STAFF',
        scheduleVersion: i + 1,
        scheduledFor,
        dedupeKey: `${appt.id}:appointment.created:STAFF:${i + 1}`,
        providerIdempotencyKey: crypto.randomUUID(),
      },
    })
  }
}

describe('post-restore', () => {
  beforeEach(resetScheduling)
  it('cancela los PENDING que debieron salir y los deja para revisión', async () => {
    const backupAt = new Date('2026-11-01T03:00:00Z')
    const now = new Date('2026-11-01T09:00:00Z')
    await seedMessages([
      new Date('2026-11-01T02:00:00Z'), // a) antes del respaldo
      new Date('2026-11-01T04:00:00Z'), // b) en el intervalo perdido
      new Date('2026-11-02T09:00:00Z'), // c) todavía no toca
    ])
    const r = await postRestore({ backupAt, now, operator: 't' })
    expect(r.cancelled).toBe(2) // a y b ya pasaron
    expect(r.toReview.map((m) => m.scheduledFor)).toEqual(['2026-11-01T04:00:00.000Z']) // solo b
    const c = await prisma.outboundMessage.findFirstOrThrow({ where: { status: 'PENDING' } })
    expect(c.scheduledFor > now).toBe(true)
    const cancelled = await prisma.outboundMessage.findMany({ where: { status: 'CANCELLED' } })
    expect(cancelled.every((m) => m.cancelReason === 'RESTORED')).toBe(true)
  })
})
```

- [ ] **Step 2:** `pnpm test:db tests/db/cli.test.ts tests/db/cli-post-restore.test.ts`. FAIL.
- [ ] **Step 3: Implement `verify-restore.ts`.** Agregar a lo que ya hace:

```ts
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { sha256 } from '@/modules/documents/domain/hash'

export async function verifyRestore(
  opts: { expectMigration?: string; filesDir?: string } = {},
) {
  const filesDir = opts.filesDir ?? process.env.FILES_DIR ?? './files'
  // … lo actual (migraciones pendientes, conteos, empresa/configuración, usuarios) …
  if (opts.expectMigration && mig?.migration_name !== opts.expectMigration) {
    problems.push(`La migración es ${mig?.migration_name ?? 'ninguna'}; se esperaba ${opts.expectMigration}`)
  }
  const docs = await prisma.issuedDocument.findMany({
    where: { renderStatus: 'READY' },
    select: { folio: true, pdfPath: true, contentHash: true },
  })
  for (const d of docs) {
    if (!d.pdfPath || !d.contentHash) {
      problems.push(`${d.folio}: READY sin archivo o sin contentHash`)
      continue
    }
    const file = path.isAbsolute(d.pdfPath) ? d.pdfPath : path.join(filesDir, d.pdfPath)
    try {
      const bytes = await readFile(file)
      if (sha256(bytes) !== d.contentHash) problems.push(`${d.folio}: el contentHash no coincide`)
    } catch {
      problems.push(`${d.folio}: el archivo no existe`)
    }
  }
  const owner = await prisma.user.findFirst({ where: { role: 'OWNER' }, select: { id: true } })
  const credential = owner
    ? await prisma.account.findFirst({
        where: { userId: owner.id, providerId: 'credential', password: { not: null } },
        select: { id: true },
      })
    : null
  if (!credential) problems.push('No hay un Propietario con contraseña')
  await prisma.event.findFirst({ select: { id: true, payments: { select: { amount: true } } } })
  return { ok: problems.length === 0, migration: mig?.migration_name ?? 'ninguna', counts, documentsChecked: docs.length, problems }
}
```

Antes de escribirlo, revisar en `src/modules/documents/service.ts` si `pdfPath` se guarda relativo a `FILES_DIR`. Si se guarda absoluto, `path.isAbsolute` ya lo cubre.

- [ ] **Step 4: Implement `post-restore.ts`**

```ts
import { prisma, withTx } from '@/lib/db'
import { audit } from '@/modules/audit/service'

/** §10: tras restaurar en producción, nada de lo que debió salir en el intervalo perdido sale solo. */
export async function postRestore(opts: { backupAt: Date; now?: Date; operator: string }) {
  const now = opts.now ?? new Date()
  return withTx(async (tx) => {
    const due = await tx.outboundMessage.findMany({
      where: { status: 'PENDING', scheduledFor: { lt: now } },
      select: { id: true, appointmentId: true, scheduledFor: true, recipientRole: true },
    })
    await tx.outboundMessage.updateMany({
      where: { id: { in: due.map((m) => m.id) } },
      data: { status: 'CANCELLED', cancelReason: 'RESTORED' },
    })
    const purged = await tx.$executeRaw`
      DELETE FROM pgboss.job
      WHERE name = 'reminders.send' AND state IN ('created', 'retry') AND created_on < ${opts.backupAt}
    `
    await audit.record(tx, {
      actorId: null,
      actorLabel: `cli:post-restore (${opts.operator})`,
      action: 'restore.post',
      entity: 'Installation',
      entityId: '1',
      before: null,
      after: { backupAt: opts.backupAt.toISOString(), cancelled: due.length, purgedJobs: purged },
    })
    return {
      cancelled: due.length,
      purgedJobs: purged,
      toReview: due
        .filter((m) => m.scheduledFor >= opts.backupAt)
        .map((m) => ({ ...m, scheduledFor: m.scheduledFor.toISOString(), recipientRole: String(m.recipientRole) })),
    }
  })
}
```

Comprobar la firma real de `audit.record` (cómo lo llama `create-owner.ts`) y de `withTx`, y ajustar los nombres de campo sin cambiar el comportamiento.

- [ ] **Step 5: CLI.** En `src/cli/index.ts`, agregar las opciones `'expect-migration': { type: 'string' }` y `'backup-at': { type: 'string' }`.
  - `verify-restore` pasa `{ expectMigration: values['expect-migration'] }`.
  - `post-restore` exige `--backup-at`, que debe ser una fecha ISO válida; si no, lanza `Error('Falta --backup-at <ISO>')`. Imprime el JSON del resultado.
- [ ] **Step 6:** Pruebas del paso 2, más `pnpm test:db` completo, `typecheck` y `lint`. PASS.
- [ ] **Step 7: Commit** — `feat(cli): verify-restore completo y post-restore`

---

### Task 4: Publicar versiones

Spec §1. Criterio 1.

**Files:**
- Create: `CHANGELOG.md`, `scripts/ops/semver-rule.mjs`, `scripts/ops/semver-rule.test.mjs`, `scripts/ops/release.sh`, `.github/workflows/imagen.yml`
- Modify: `package.json` (`"test:ops": "node --test scripts/ops/*.test.mjs && bash scripts/ops/tests/run.sh"`) y `.github/workflows/ci.yml` (en el job `quality`, `- run: node --test scripts/ops/*.test.mjs`)

**Interfaces:**
- Produces:
  - `parseVersion(v: string): [number, number, number] | null`;
  - `compareVersions(a: string, b: string): number`;
  - `releaseProblems(p: { prev: string | null; next: string; newMigration: boolean; newRequiredEnv: boolean; changelog: string }): string[]`;
  - CLI: `node scripts/ops/semver-rule.mjs --prev <v|ninguna> --next <v> --migracion si|no --env-nueva si|no --changelog <ruta>`. Sale con 1 e imprime los problemas.

- [ ] **Step 1: Write the failing test**

```js
// scripts/ops/semver-rule.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compareVersions, parseVersion, releaseProblems } from './semver-rule.mjs'

const log = '# Cambios\n\n## 1.4.0 — 2026-11-10\n\n## 1.3.1 — 2026-11-01\n'

test('parseVersion', () => {
  assert.deepEqual(parseVersion('1.4.0'), [1, 4, 0])
  assert.equal(parseVersion('v1.4.0'), null)
  assert.equal(parseVersion('1.4'), null)
})
test('compareVersions', () => {
  assert.ok(compareVersions('1.10.0', '1.9.9') > 0)
  assert.equal(compareVersions('2.0.0', '2.0.0'), 0)
})
test('una versión válida no tiene problemas', () => {
  assert.deepEqual(
    releaseProblems({ prev: '1.3.1', next: '1.4.0', newMigration: true, newRequiredEnv: false, changelog: log }),
    [],
  )
})
test('un PARCHE con migración se rechaza', () => {
  const p = releaseProblems({ prev: '1.3.0', next: '1.3.1', newMigration: true, newRequiredEnv: false, changelog: log })
  assert.match(p.join(), /migración.*MENOR/)
})
test('una variable obligatoria nueva exige MAYOR', () => {
  const p = releaseProblems({ prev: '1.3.1', next: '1.4.0', newMigration: false, newRequiredEnv: true, changelog: log })
  assert.match(p.join(), /MAYOR/)
})
test('sin sección en CHANGELOG o no mayor que la anterior', () => {
  assert.match(
    releaseProblems({ prev: '1.3.1', next: '1.5.0', newMigration: false, newRequiredEnv: false, changelog: log }).join(),
    /CHANGELOG/,
  )
  assert.match(
    releaseProblems({ prev: '1.4.0', next: '1.3.1', newMigration: false, newRequiredEnv: false, changelog: log }).join(),
    /mayor que 1.4.0/,
  )
})
test('la primera versión no compara con nada', () => {
  assert.deepEqual(
    releaseProblems({ prev: null, next: '1.4.0', newMigration: true, newRequiredEnv: true, changelog: log }),
    [],
  )
})
```

- [ ] **Step 2:** `node --test scripts/ops/semver-rule.test.mjs`. FAIL: el módulo no existe.
- [ ] **Step 3: Implement `semver-rule.mjs`**

```js
#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

/** Semver de Cita Ágil (diseño V9 §1): PARCHE sin migración, MENOR con migración, MAYOR con paso manual. */
export function parseVersion(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

export function compareVersions(a, b) {
  const [x, y] = [parseVersion(a), parseVersion(b)]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]
  return 0
}

export function releaseProblems({ prev, next, newMigration, newRequiredEnv, changelog }) {
  const out = []
  const n = parseVersion(next)
  if (!n) return [`${next} no es X.Y.Z`]
  const escaped = next.replaceAll('.', '\\.')
  if (!new RegExp(`^## ${escaped}( |$)`, 'm').test(changelog)) out.push(`CHANGELOG.md no tiene «## ${next}»`)
  if (prev === null) return out
  if (compareVersions(next, prev) <= 0) return [...out, `${next} no es mayor que ${prev}`]
  const p = parseVersion(prev)
  const kind = n[0] > p[0] ? 'major' : n[1] > p[1] ? 'minor' : 'patch'
  if (newRequiredEnv && kind !== 'major')
    out.push('Hay una variable obligatoria nueva en .env.template: sube el MAYOR')
  if (newMigration && kind === 'patch') out.push('Hay una migración nueva: sube el MENOR, no el PARCHE')
  return out
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({
    options: {
      prev: { type: 'string' },
      next: { type: 'string' },
      migracion: { type: 'string' },
      'env-nueva': { type: 'string' },
      changelog: { type: 'string' },
    },
  })
  const problems = releaseProblems({
    prev: values.prev === 'ninguna' ? null : values.prev,
    next: values.next,
    newMigration: values.migracion === 'si',
    newRequiredEnv: values['env-nueva'] === 'si',
    changelog: readFileSync(values.changelog, 'utf8'),
  })
  for (const p of problems) console.error(`- ${p}`)
  process.exit(problems.length ? 1 : 0)
}
```

- [ ] **Step 4:** `node --test scripts/ops/semver-rule.test.mjs`. PASS.
- [ ] **Step 5: `CHANGELOG.md`**

```markdown
# Cambios de Cita Ágil

Una sección por versión, la más nueva arriba. Regla del número (diseño V9 §1):
PARCHE = arreglos sin migración · MENOR = funciones nuevas o cualquier migración · MAYOR = la actualización pide un paso manual del operador.

## 1.0.0 — AAAA-MM-DD

### Para el operador
- Primera versión publicada en `ghcr.io`. Instalar con `scripts/ops/install.sh`.

### Cambios
- Todo lo entregado hasta V9 (ver `docs/status.md`).
```

La fecha la fija el coordinador el día de la Task 12.

- [ ] **Step 6: `scripts/ops/release.sh`**

```bash
#!/usr/bin/env bash
# Publica una versión de Cita Ágil. Se ejecuta DESDE TU MÁQUINA.
# Uso: scripts/ops/release.sh X.Y.Z
# Crea la etiqueta vX.Y.Z y la sube; GitHub Actions (imagen.yml) construye ghcr.io/parzival2103/citaagil:X.Y.Z.
set -euo pipefail
NEXT="${1:?Uso: release.sh X.Y.Z}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$ROOT"
[[ "$(git branch --show-current)" == main ]] || { echo "tienes que estar en main" >&2; exit 2; }
[[ -z "$(git status --porcelain)" ]] || { echo "hay cambios sin commit" >&2; exit 2; }
git fetch -q origin main --tags
[[ "$(git rev-parse HEAD)" == "$(git rev-parse origin/main)" ]] || { echo "main no está al día con origin/main" >&2; exit 2; }
git rev-parse -q --verify "refs/tags/v$NEXT" >/dev/null && { echo "la etiqueta v$NEXT ya existe" >&2; exit 2; }
PREV_TAG="$(git tag -l 'v*' --sort=-v:refname | head -n 1)"
if [[ -n "$PREV_TAG" ]]; then
  PREV="${PREV_TAG#v}"
  MIG=no; [[ -n "$(git diff --name-only --diff-filter=A "$PREV_TAG"..HEAD -- prisma/migrations)" ]] && MIG=si
  ENVN=no; git diff "$PREV_TAG"..HEAD -- scripts/ops/.env.template | grep -Eq '^\+[A-Z_]+=(__[A-Z_]+__)?$' && ENVN=si
else
  PREV=ninguna; MIG=no; ENVN=no
fi
node scripts/ops/semver-rule.mjs --prev "$PREV" --next "$NEXT" --migracion "$MIG" --env-nueva "$ENVN" --changelog CHANGELOG.md
git tag -a "v$NEXT" -m "Cita Ágil $NEXT"
git push origin "v$NEXT"
echo "v$NEXT publicada. La imagen ghcr.io/parzival2103/citaagil:$NEXT aparece cuando termine el workflow «imagen»."
```

- [ ] **Step 7: `.github/workflows/imagen.yml`**

```yaml
name: imagen
on:
  push:
    tags: ['v*']
  workflow_run:
    workflows: [ci]
    types: [completed]
    branches: [main]
permissions:
  contents: read
  packages: write
jobs:
  publicar:
    if: github.event_name == 'push' || github.event.workflow_run.conclusion == 'success'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.event.workflow_run.head_sha || github.ref }}
      - id: v
        env:
          SHA: ${{ github.event.workflow_run.head_sha }}
        run: |
          if [[ "$GITHUB_EVENT_NAME" == push ]]; then echo "tag=${GITHUB_REF_NAME#v}" >> "$GITHUB_OUTPUT"
          else echo "tag=main-${SHA::7}" >> "$GITHUB_OUTPUT"; fi
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - name: Una versión no se reescribe
        if: github.event_name == 'push'
        run: |
          if docker manifest inspect "ghcr.io/parzival2103/citaagil:${{ steps.v.outputs.tag }}" >/dev/null 2>&1; then
            echo "La imagen ${{ steps.v.outputs.tag }} ya existe en ghcr.io" >&2; exit 1
          fi
      - uses: docker/setup-buildx-action@v3
      - uses: docker/build-push-action@v6
        with:
          context: .
          push: true
          tags: ghcr.io/parzival2103/citaagil:${{ steps.v.outputs.tag }}
          build-args: APP_VERSION=${{ steps.v.outputs.tag }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

Si el nombre real del workflow de CI no es `ci` (ver `name:` en `ci.yml`), usar ese nombre en `workflows:`.

- [ ] **Step 8: Verificar.** Correr `node --test scripts/ops/*.test.mjs` y `bash -n scripts/ops/release.sh`. Validar la sintaxis de `imagen.yml` con `npx --yes @action-validator/cli .github/workflows/imagen.yml` (herramienta de un solo uso, no se agrega a `package.json`).
- [ ] **Step 9: Commit** — `feat(ops): versiones semver e imagen en ghcr.io`

---

### Task 5: Alertas por WhatsApp y biblioteca común

Spec §3 («Cómo se envía una alerta» y «Sin ruido»).

**Files:**
- Create: `scripts/ops/alerta.sh`, `scripts/ops/lib/comun.sh`, `scripts/ops/tests/run.sh`, `scripts/ops/tests/marcar.test.sh`
- Modify:
  - `src/lib/config.ts` (quitar `ALERT_WEBHOOK_URL`);
  - `.github/workflows/ci.yml` (job `quality`: `sudo apt-get install -y shellcheck`, `shellcheck scripts/ops/*.sh scripts/ops/lib/*.sh scripts/ops/tests/*.sh` y `bash scripts/ops/tests/run.sh`).

**Interfaces:**
- Produces (`lib/comun.sh`, con `source`):
  - `dc` (`docker compose --profile prod "$@"`);
  - `envget CLAVE`;
  - `envset CLAVE VALOR`;
  - `sobrantes N`: lee nombres en stdin y escribe los que sobran para quedarse con los N mayores;
  - `marcar CLAVE ok|falla "texto de falla" "texto de recuperación"`.
- `alerta.sh "texto"`. Con `ALERTA_ARCHIVO`, escribe una línea `<UTC>\t[Cita Ágil] texto` en ese archivo.

- [ ] **Step 1: Write the failing tests**

```bash
# scripts/ops/tests/run.sh
#!/usr/bin/env bash
# Corre todas las pruebas de shell de scripts/ops/tests.
set -euo pipefail
cd "$(dirname "$0")"
fail=0
for t in ./*.test.sh; do
  if bash "$t"; then echo "ok  $t"; else echo "FALLA $t"; fail=1; fi
done
exit "$fail"
```

```bash
# scripts/ops/tests/marcar.test.sh
#!/usr/bin/env bash
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export CITAAGIL_ESTADO="$tmp/estado" ALERTA_ARCHIVO="$tmp/alertas.log" CITAAGIL_OPS="$OPS"
# shellcheck source=../lib/comun.sh
source "$OPS/lib/comun.sh"
cuenta() { [[ -f "$ALERTA_ARCHIVO" ]] && wc -l < "$ALERTA_ARCHIVO" | tr -d ' ' || echo 0; }

marcar app ok "FALLA x" "OK x";            [[ "$(cuenta)" == 0 ]]   # ok → ok: nada
marcar app falla "FALLA x" "OK x";         [[ "$(cuenta)" == 1 ]]   # ok → falla: avisa
marcar app falla "FALLA x" "OK x";         [[ "$(cuenta)" == 1 ]]   # sigue, menos de 2 h: nada
read -r estado desde _ < "$CITAAGIL_ESTADO/app"
echo "falla $desde $(( $(date +%s) - 7201 ))" > "$CITAAGIL_ESTADO/app"
marcar app falla "FALLA x" "OK x";         [[ "$(cuenta)" == 2 ]]   # 2 h después: recuerda
grep -q 'sigue desde' "$ALERTA_ARCHIVO"
marcar app ok "FALLA x" "OK x";            [[ "$(cuenta)" == 3 ]]   # se recupera: avisa OK
grep -q '\[Cita Ágil\] OK x' "$ALERTA_ARCHIVO"

[[ "$(printf 'd3\nd1\nd2\nd4\n' | sobrantes 2 | tr '\n' ' ')" == 'd1 d2 ' ]]
[[ -z "$(printf 'd1\n' | sobrantes 2)" ]]
```

- [ ] **Step 2:** `bash scripts/ops/tests/run.sh`. FALLA: `lib/comun.sh` no existe.
- [ ] **Step 3: `scripts/ops/lib/comun.sh`**

```bash
# shellcheck shell=bash
# Funciones comunes de los scripts del servidor. Se carga con `source`; no se ejecuta.
CITAAGIL_OPS="${CITAAGIL_OPS:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
CITAAGIL_ESTADO="${CITAAGIL_ESTADO:-/var/lib/citaagil/estado}"

dc() { docker compose --profile prod "$@"; }
envget() { grep -E "^$1=" .env | tail -n 1 | cut -d= -f2-; }
envset() {
  if grep -qE "^$1=" .env; then sed -i.tmp "s|^$1=.*|$1=$2|" .env && rm -f .env.tmp
  else printf '%s=%s\n' "$1" "$2" >> .env; fi
}
# Nombres en stdin (ordenables por fecha en el nombre); escribe los que sobran para quedarse con los N mayores.
sobrantes() { sort | head -n "-$1"; }

# marcar CLAVE ok|falla "texto de falla" "texto de recuperación"
# Avisa al pasar a falla, recuerda cada 2 h mientras siga y avisa al recuperarse (diseño V9 §3).
marcar() {
  local f="$CITAAGIL_ESTADO/$1" now prev=ok since=0 last=0
  mkdir -p "$CITAAGIL_ESTADO"; now="$(date +%s)"
  [[ -f "$f" ]] && read -r prev since last < "$f"
  if [[ "$2" == falla ]]; then
    if [[ "$prev" != falla ]]; then
      "$CITAAGIL_OPS/alerta.sh" "$3" || true; echo "falla $now $now" > "$f"
    elif (( now - last >= 7200 )); then
      "$CITAAGIL_OPS/alerta.sh" "$3 (sigue desde $(date -u -d "@$since" +%H:%M) UTC)" || true
      echo "falla $since $now" > "$f"
    fi
  else
    [[ "$prev" == falla ]] && { "$CITAAGIL_OPS/alerta.sh" "$4" || true; }
    echo "ok $now $now" > "$f"
  fi
}
```

- [ ] **Step 4: `scripts/ops/alerta.sh`**

```bash
#!/usr/bin/env bash
# Única vía de alerta del operador: WhatsApp por Green API (diseño V9 §3).
# Uso: alerta.sh "texto"   ·   Con ALERTA_ARCHIVO=<ruta> escribe ahí en lugar de enviar (pruebas).
set -uo pipefail
TEXTO="[Cita Ágil] $1"
if [[ -n "${ALERTA_ARCHIVO:-}" ]]; then
  printf '%s\t%s\n' "$(date -u +%FT%TZ)" "$TEXTO" >> "$ALERTA_ARCHIVO"; exit 0
fi
CONF="${ALERTA_CONF:-/etc/citaagil/alertas.env}"
[[ -r "$CONF" ]] || { echo "alerta.sh: no se puede leer $CONF" >&2; exit 1; }
set -a; # shellcheck source=/dev/null
. "$CONF"; set +a
json_texto="$(printf '%s' "$TEXTO" | sed 's/\\/\\\\/g; s/"/\\"/g')"
body="$(printf '{"chatId":"%s","message":"%s"}' "$ALERTA_CHAT_ID" "$json_texto")"
url="$GREEN_API_URL/waInstance$GREEN_API_INSTANCE/sendMessage/$GREEN_API_TOKEN"
for espera in 5 30 120 0; do
  if curl -fsS --max-time 20 -H 'Content-Type: application/json' -d "$body" "$url" >/dev/null; then exit 0; fi
  (( espera > 0 )) && sleep "$espera"
done
mkdir -p /var/log/citaagil
printf '%s\tNO ENVIADA\t%s\n' "$(date -u +%FT%TZ)" "$TEXTO" >> /var/log/citaagil/alertas.log
exit 1
```

`chmod +x scripts/ops/alerta.sh scripts/ops/tests/*.sh`. En la bitácora nunca se escribe la URL, porque lleva el token.

- [ ] **Step 5: Quitar `ALERT_WEBHOOK_URL`.** Borrar la línea en `src/lib/config.ts`. Comprobar con `grep -rn ALERT_WEBHOOK src tests` que nadie la usa. Los docs se actualizan en la Task 11.
- [ ] **Step 6:** `bash scripts/ops/tests/run.sh`, `shellcheck scripts/ops/alerta.sh scripts/ops/lib/comun.sh scripts/ops/tests/*.sh`, `pnpm typecheck` y `pnpm test`. Todo en verde.
- [ ] **Step 7: Commit** — `feat(ops): alertas por WhatsApp sin ruido`

---

### Task 6: Respaldo diario cifrado y restauración desde espejo

Spec §4. Criterio 6.

**Files:**
- Rewrite: `scripts/ops/backup.sh`
- Create: `scripts/ops/lib/db-restore.sh`, `scripts/ops/tests/backup-retencion.test.sh`
- Modify: `scripts/ops/restore.sh`

**Interfaces:**
- `backup.sh <dir>`, diario:
  - toma el candado y hace dump verificado más `files-<TS>.tgz` en `<dir>/backups/diarios/`;
  - retención local de 3;
  - escribe `ULTIMO_LOCAL`;
  - si hay configuración de `rclone`, sube al remoto `cifrado:` y escribe `ULTIMA_SUBIDA`.
- `backup.sh --ventana <destino> <dir>`: sin candado (lo tiene `upgrade-remote.sh`), solo `<destino>/db.dump` verificado.
- `backup.sh --todos`: recorre `$CITAAGIL_ROOT/*` y `$CITAAGIL_EXTRA`, una instalación tras otra.
- `lib/db-restore.sh`: `restaurar_dump <archivo.dump>`. Debe correr en el directorio de la instalación, con `db` arriba y `web`/`worker` detenidos.
- `restore.sh <dir> <origen> [TS]`: acepta `files-<TS>.tgz` o una carpeta `<origen>/archivos/`.
- Remoto: `cifrado:<nombre>/diarios/db-<TS>.dump`, `cifrado:<nombre>/semanales/db-<TS>.dump` y `cifrado:<nombre>/archivos/…`. `<nombre>` es `basename <dir>`.

- [ ] **Step 1: Write the failing test.** Sin Docker: prueba la retención remota contra un remoto `local`.

```bash
# scripts/ops/tests/backup-retencion.test.sh
#!/usr/bin/env bash
# Retención del hosting: 14 diarios y 8 semanales (diseño V9 §4). Usa un remoto rclone local.
set -euo pipefail
command -v rclone >/dev/null || { echo "sin rclone: se omite"; exit 0; }
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export RCLONE_CONFIG="$tmp/rclone.conf"
cat > "$RCLONE_CONFIG" <<EOF
[cifrado]
type = alias
remote = $tmp/hosting
EOF
mkdir -p "$tmp/hosting/c1/diarios" "$tmp/hosting/c1/semanales"
for d in $(seq -w 1 20); do touch "$tmp/hosting/c1/diarios/db-202611${d}T030000Z.dump"; done
for d in $(seq -w 1 10); do touch "$tmp/hosting/c1/semanales/db-2026${d}01T030000Z.dump"; done
# shellcheck source=../backup.sh
BACKUP_SOLO_FUNCIONES=1 source "$OPS/backup.sh"
retencion_remota c1
[[ "$(ls "$tmp/hosting/c1/diarios" | wc -l | tr -d ' ')" == 14 ]]
[[ "$(ls "$tmp/hosting/c1/semanales" | wc -l | tr -d ' ')" == 8 ]]
[[ -f "$tmp/hosting/c1/diarios/db-20261120T030000Z.dump" && ! -f "$tmp/hosting/c1/diarios/db-20261106T030000Z.dump" ]]
```

En la CI, el job `quality` instala `rclone` con `sudo apt-get install -y rclone`.

- [ ] **Step 2:** `bash scripts/ops/tests/run.sh`. FALLA: `retencion_remota` no existe.
- [ ] **Step 3: `scripts/ops/lib/db-restore.sh`**, extraído de `restore.sh` sin cambiar su método:

```bash
# shellcheck shell=bash
# restaurar_dump <archivo.dump>: restaura en una base temporal y la renombra (sin dejar la base a medias).
# Corre en el directorio de la instalación, con `db` arriba y web/worker detenidos. Requiere lib/comun.sh y .env cargado.
restaurar_dump() {
  local dump="$1"
  dc exec -T db psql -U "$POSTGRES_USER" -d postgres \
    -c "DROP DATABASE IF EXISTS ${POSTGRES_DB}_restore" -c "CREATE DATABASE ${POSTGRES_DB}_restore OWNER $POSTGRES_USER" &&
  dc exec -T db pg_restore -U "$POSTGRES_USER" -d "${POSTGRES_DB}_restore" --no-owner --exit-on-error < "$dump" &&
  dc exec -T db psql -U "$POSTGRES_USER" -d postgres \
    -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$POSTGRES_DB' AND pid <> pg_backend_pid()" \
    -c "DROP DATABASE $POSTGRES_DB" -c "ALTER DATABASE ${POSTGRES_DB}_restore RENAME TO $POSTGRES_DB"
}
```

- [ ] **Step 4: Reescribir `scripts/ops/backup.sh`**

```bash
#!/usr/bin/env bash
# Respaldo de una instalación (§10 y diseño V9 §4). Orden: primero la base, después los archivos.
# Uso:
#   backup.sh <dir>                       diario: candado, local (3), subida cifrada al hosting, marcadores
#   backup.sh --ventana <destino> <dir>   dentro de upgrade-remote.sh: sin candado, solo <destino>/db.dump
#   backup.sh --todos                     todas las instalaciones, una tras otra (cron diario)
set -uo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/comun.sh
source "$OPS/lib/comun.sh"
export RCLONE_CONFIG="${RCLONE_CONFIG:-/etc/citaagil/rclone.conf}"

retencion_remota() { # nombre
  local r="cifrado:$1" carpeta n f
  for carpeta in diarios:14 semanales:8; do
    n="${carpeta#*:}"; carpeta="${carpeta%%:*}"
    rclone lsf "$r/$carpeta" 2>/dev/null | sobrantes "$n" | while read -r f; do
      rclone deletefile "$r/$carpeta/$f"
    done
  done
}
[[ -n "${BACKUP_SOLO_FUNCIONES:-}" ]] && return 0

dump_verificado() { # destino
  dc exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "$1" &&
  dc exec -T db pg_restore --list < "$1" > /dev/null
}

subir() { # dir nombre ts
  local dir="$1" nombre="$2" ts="$3" r="cifrado:$2" mp
  rclone copy "$dir/backups/diarios/db-$ts.dump" "$r/diarios/" || return 1
  rclone cryptcheck --one-way --include "db-$ts.dump" "$dir/backups/diarios" "$r/diarios" 2>/dev/null ||
    rclone check --one-way --size-only --include "db-$ts.dump" "$dir/backups/diarios" "$r/diarios" || return 1
  [[ "$(date -u +%u)" == 7 ]] && { rclone copy "$dir/backups/diarios/db-$ts.dump" "$r/semanales/" || return 1; }
  mp="$(docker volume inspect "$(envget COMPOSE_PROJECT_NAME)_files" -f '{{.Mountpoint}}')" || return 1
  rclone copy "$mp" "$r/archivos" --exclude MAINTENANCE || return 1
  retencion_remota "$nombre"
}

diario() { # dir
  local dir="$1" nombre ts d
  nombre="$(basename "$dir")"
  cd "$dir" || return 1
  set -a; # shellcheck source=/dev/null
  . ./.env; set +a
  exec 9>"$dir/.ops.lock"
  flock -w 1800 9 || { "$OPS/alerta.sh" "FALLA $nombre: el respaldo no obtuvo el candado en 30 min"; return 1; }
  ts="$(date -u +%Y%m%dT%H%M%SZ)"; d="$dir/backups/diarios"; mkdir -p "$d"
  if ! dump_verificado "$d/db-$ts.dump" || ! dc exec -T web tar -czf - -C /app files > "$d/files-$ts.tgz"; then
    "$OPS/alerta.sh" "FALLA $nombre: el respaldo local falló"; exec 9>&-; return 1
  fi
  touch "$dir/backups/ULTIMO_LOCAL"
  ls -1 "$d"/db-*.dump | sobrantes 3 | xargs -r rm -f
  ls -1 "$d"/files-*.tgz | sobrantes 3 | xargs -r rm -f
  if [[ -r "$RCLONE_CONFIG" ]]; then
    if subir "$dir" "$nombre" "$ts"; then touch "$dir/backups/ULTIMA_SUBIDA"
    else "$OPS/alerta.sh" "FALLA $nombre: la subida del respaldo al hosting falló"; fi
  fi
  exec 9>&-
  echo "respaldo $ts de $nombre listo"
}

case "${1:-}" in
  --ventana)
    dest="$2"; cd "$3" || exit 1; set -a; # shellcheck source=/dev/null
    . ./.env; set +a; mkdir -p "$dest"; dump_verificado "$dest/db.dump" ;;
  --todos)
    rc=0
    for dir in "${CITAAGIL_ROOT:-/srv/citaagil}"/* ${CITAAGIL_EXTRA:-/docker/staging-citaagil}; do
      [[ -f "$dir/.env" && "$(basename "$dir")" != _ensayo-* ]] || continue
      ( diario "$dir" ) || rc=1
    done
    exit "$rc" ;;
  ''|-*) echo "Uso: backup.sh <dir> | --ventana <destino> <dir> | --todos" >&2; exit 2 ;;
  *) diario "$1" ;;
esac
```

- [ ] **Step 5: Ajustar `scripts/ops/restore.sh`.**
  - La parte de la base pasa a llamar `restaurar_dump "$SRC/db-$TS.dump"`, cargando `lib/comun.sh` y `lib/db-restore.sh`.
  - Si no existe `files-$TS.tgz` pero sí existe `$SRC/archivos/`, copia la carpeta al volumen así:

    ```bash
    tar -C "$SRC/archivos" -czf - . | dc run --rm --no-deps -T web sh -c "rm -rf /app/files/* && tar -xzf - -C /app/files"
    ```

  - El resto no cambia: migraciones, levantar `web` y `worker`, y `verify-restore`.
  - `restore.sh` acepta `--expect-migration X`, que pasa a `cli verify-restore`.
- [ ] **Step 6:** `bash scripts/ops/tests/run.sh` y `shellcheck scripts/ops/*.sh scripts/ops/lib/*.sh`. La prueba con Docker de estos scripts es `ci-smoke.sh` (Task 9).
- [ ] **Step 7: Commit** — `feat(ops): respaldo diario cifrado al hosting y restauración desde espejo`

---

### Task 7: La actualización con ventana (`upgrade-remote.sh`) y su prueba en CI

Spec §2. CA-10 (falla antes y después de reabrir), CA-24, criterios 3 y 4.

**Files:**
- Create: `scripts/ops/upgrade-remote.sh`, `scripts/ops/ci-upgrade.sh`
- Modify: `.github/workflows/ci.yml`. En el job `ops-smoke`, después de `ci-smoke.sh`: `sudo apt-get install -y rclone` y `bash scripts/ops/ci-upgrade.sh`.

**Interfaces:**
- `upgrade-remote.sh <dir> <imagen> <versión> [--forzar]`:
  - corre en el servidor;
  - la última línea de salida es `RESULTADO: …`;
  - códigos de salida: 0 actualizado · 3 sin cambios · 4 falló y volvió · 5 falló después de reabrir · 6 falló y no pudo volver.
- Variables de prueba:
  - `UPGRADE_PAUSA_EN_VENTANA=<s>` duerme con la ventana abierta;
  - `UPGRADE_SIMULAR_FALLA=despues` hace fallar la comprobación tras reabrir.
- Consumes:
  - `lib/comun.sh` (`dc`, `envget`, `envset`, `sobrantes`);
  - `lib/db-restore.sh` (`restaurar_dump`);
  - `backup.sh --ventana`;
  - `alerta.sh`;
  - `cli smoke` y `/api/health` (`version`, `migration`, `db`, `workerHeartbeatAgeSec`, `maintenance`).

- [ ] **Step 1: Write the failing CI test `scripts/ops/ci-upgrade.sh`**

```bash
#!/usr/bin/env bash
# CA-10 / CA-24: actualización buena, falla antes de reabrir y falla después de reabrir.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; WORK="$(mktemp -d)"
export ALERTA_ARCHIVO="$WORK/alertas.log" CITAAGIL_ESTADO="$WORK/estado"
build() { # versión [sql de migración extra]
  local src="$WORK/src-$1"; rm -rf "$src"; mkdir -p "$src"
  git -C "$ROOT" archive HEAD | tar -x -C "$src"
  if [[ -n "${2:-}" ]]; then mkdir -p "$src/prisma/migrations/29990101000000_ci_$1"; echo "$2" > "$src/prisma/migrations/29990101000000_ci_$1/migration.sql"; fi
  docker build -q -t "citaagil:$1" --build-arg "APP_VERSION=$1" "$src" >/dev/null
}
build 1.0.0
build 1.1.0 'CREATE TABLE ci_upgrade_probe (id int);'
build 1.2.0 'SELECT 1/0;'

I="$WORK/inst/cliente"
PLAN=max MAX_VENUES=5 MAX_USERS=20 "$ROOT/scripts/ops/install.sh" "$I" citaagil:1.0.0 http://127.0.0.1:3110 rehearsal
( cd "$I" && docker compose --profile prod run --rm --no-deps -e OPERATOR=ci web pnpm cli create-owner --email ci@test.local --name CI --password ContraseñaLarga123 )
health() { curl -fsS "http://127.0.0.1:3110/api/health"; }
usuarios() { ( cd "$I" && docker compose --profile prod exec -T db psql -U citaagil -d citaagil -tAc 'select count(*) from "user"' ); }
U0="$(usuarios)"

echo "== 1. actualización buena, con la ventana observada"
UPGRADE_PAUSA_EN_VENTANA=15 "$ROOT/scripts/ops/upgrade-remote.sh" "$I" citaagil:1.1.0 1.1.0 > "$WORK/up1.log" 2>&1 &
pid=$!
for _ in $(seq 1 60); do health | grep -q '"maintenance":true' && break; sleep 1; done
[[ "$(curl -s -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:3110/login)" == 503 ]]
[[ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3110/login)" == 200 ]]
wait "$pid"
tail -n 1 "$WORK/up1.log" | grep -q 'RESULTADO: actualizado a 1.1.0'
health | grep -q '"version":"1.1.0"'; health | grep -q '"migration":"29990101000000_ci_1.1.0"'; health | grep -q '"maintenance":false'
[[ "$(usuarios)" == "$U0" ]]
grep -q 'ACTUALIZADO cliente' "$ALERTA_ARCHIVO"

echo "== 2. falla antes de reabrir"
set +e; "$ROOT/scripts/ops/upgrade-remote.sh" "$I" citaagil:1.2.0 1.2.0 > "$WORK/up2.log" 2>&1; rc=$?; set -e
[[ "$rc" == 4 ]]; tail -n 1 "$WORK/up2.log" | grep -q 'de vuelta en 1.1.0'
health | grep -q '"version":"1.1.0"'; health | grep -q '"maintenance":false'
[[ "$(usuarios)" == "$U0" ]]
grep -q 'FALLA cliente' "$ALERTA_ARCHIVO"

echo "== 3. falla después de reabrir"
build 1.3.0 'CREATE TABLE ci_upgrade_probe_2 (id int);'
set +e; UPGRADE_SIMULAR_FALLA=despues "$ROOT/scripts/ops/upgrade-remote.sh" "$I" citaagil:1.3.0 1.3.0 > "$WORK/up3.log" 2>&1; rc=$?; set -e
[[ "$rc" == 5 ]]; health | grep -q '"version":"1.3.0"'
grep -q 'URGENTE cliente' "$ALERTA_ARCHIVO"

( cd "$I" && docker compose --profile prod down -v )
echo "ci-upgrade OK"
```

- [ ] **Step 2:** `bash scripts/ops/ci-upgrade.sh` en una máquina con Docker. FALLA: no existe `upgrade-remote.sh`.
- [ ] **Step 3: `scripts/ops/upgrade-remote.sh`**

```bash
#!/usr/bin/env bash
# Actualización con ventana de mantenimiento (§10 P-20, diseño V9 §2). Corre EN EL SERVIDOR.
# Uso: upgrade-remote.sh <dir_instalación> <imagen> <versión> [--forzar]
# Última línea: RESULTADO: …   Salida: 0 actualizado · 3 sin cambios · 4 falló y volvió · 5 falló tras reabrir · 6 no pudo volver
set -uo pipefail
DIR="$1"; IMAGE="$2"; VERSION="$3"; FORCE="${4:-}"
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/comun.sh
source "$OPS/lib/comun.sh"
# shellcheck source=lib/db-restore.sh
source "$OPS/lib/db-restore.sh"
NAME="$(basename "$DIR")"
cd "$DIR" || { echo "RESULTADO: sin cambios (no existe $DIR)"; exit 3; }
set -a; # shellcheck source=/dev/null
. ./.env; set +a
log() { echo "[$(date -u +%H:%M:%S)] $*"; }
fin() { echo "RESULTADO: $1"; exit "$2"; }
alerta() { "$OPS/alerta.sh" "$1" || true; }
health() { curl -fsS --max-time 5 "http://127.0.0.1:$(envget WEB_PORT)/api/health"; }
mantenimiento() { dc exec -T web sh -c "$1 /app/files/MAINTENANCE"; } # "touch" o "rm -f"

exec 9>"$DIR/.ops.lock"
flock -n 9 || fin "sin cambios (otra operación en curso en $NAME)" 3

OLD_IMAGE="$(envget CITAAGIL_IMAGE)"; OLD_VERSION="$(envget APP_VERSION)"
log "previo: $NAME en $OLD_VERSION → $VERSION"
health > /dev/null || fin "sin cambios (la instalación no responde antes de empezar)" 3
if [[ "$FORCE" != --forzar ]]; then
  [[ "$VERSION" != "$OLD_VERSION" && "$(printf '%s\n%s\n' "$OLD_VERSION" "$VERSION" | sort -V | tail -n 1)" == "$VERSION" ]] ||
    fin "sin cambios ($VERSION no es mayor que $OLD_VERSION)" 3
fi
db_kb="$(dc exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc 'select pg_database_size(current_database())/1024')"
libre_kb="$(df -Pk "$DIR" | awk 'NR==2 {print $4}')"
(( libre_kb > 2 * ${db_kb//[!0-9]/} )) || fin "sin cambios (poco disco: ${libre_kb} KB libres)" 3
if ! docker image inspect "$IMAGE" > /dev/null 2>&1; then
  docker pull -q "$IMAGE" > /dev/null || fin "sin cambios (no se pudo descargar $IMAGE)" 3
fi
MIG_ESPERADA="$(docker run --rm --entrypoint sh "$IMAGE" -c 'ls prisma/migrations | grep -v lock | sort | tail -n 1')"

T0="$(date +%s)"; TS="$(date -u +%Y%m%dT%H%M%SZ)"; BK="$DIR/backups/pre-$TS-$VERSION"

smoke() { # versión migración
  local body="" i age
  for i in $(seq 1 45); do
    body="$(health 2>/dev/null || true)"
    age="$(sed -n 's/.*"workerHeartbeatAgeSec":\([0-9]*\).*/\1/p' <<< "$body")"
    if [[ "$body" == *"\"version\":\"$1\""* && "$body" == *'"db":"ok"'* && -n "$age" && "$age" -lt 90 ]]; then break; fi
    (( i == 45 )) && { log "humo: /api/health no llegó a $1"; return 1; }
    sleep 2
  done
  [[ "$body" == *"\"migration\":\"$2\""* ]] || { log "humo: la migración no es $2"; return 1; }
  curl -fsS -o /dev/null --max-time 5 "http://127.0.0.1:$(envget WEB_PORT)/login" || { log "humo: /login no responde"; return 1; }
  dc exec -T web pnpm -s cli smoke > /dev/null || { log "humo: cli smoke falló"; return 1; }
}

volver() { # paso
  log "FALLA en $1: vuelta a $OLD_VERSION"
  dc stop web worker
  if restaurar_dump "$BK/db.dump" && cp ".env.$OLD_VERSION.bak" .env && dc up -d web worker &&
     smoke "$OLD_VERSION" "$MIG_ANTERIOR"; then
    mantenimiento "rm -f"
    alerta "FALLA $NAME: la $VERSION falló en $1; de vuelta en $OLD_VERSION. Bitácora en $DIR/upgrades"
    fin "falló en $1, de vuelta en $OLD_VERSION" 4
  fi
  alerta "URGENTE $NAME: la $VERSION falló en $1 y NO se pudo volver a $OLD_VERSION. Sigue en mantenimiento. Bitácora en $DIR/upgrades"
  fin "falló en $1 y no se pudo volver; sigue en mantenimiento" 6
}

MIG_ANTERIOR="$(health | sed -n 's/.*"migration":"\([^"]*\)".*/\1/p')"
log "1/7 mantenimiento"; mantenimiento touch || fin "sin cambios (no se pudo activar mantenimiento)" 3
log "2/7 worker en pausa"; dc stop -t 60 worker
log "3/7 respaldo de la ventana"
if ! "$OPS/backup.sh" --ventana "$BK" "$DIR"; then
  dc start worker; mantenimiento "rm -f"; fin "sin cambios (falló el respaldo de la ventana)" 3
fi
cp .env ".env.$OLD_VERSION.bak"
[[ -n "${UPGRADE_PAUSA_EN_VENTANA:-}" ]] && sleep "$UPGRADE_PAUSA_EN_VENTANA"
log "4/7 migraciones con $IMAGE"
CITAAGIL_IMAGE="$IMAGE" dc run --rm --no-deps web pnpm prisma migrate deploy || volver "migraciones"
log "5/7 imagen nueva"
envset CITAAGIL_IMAGE "$IMAGE"; envset APP_VERSION "$VERSION"
dc up -d web worker || volver "arranque"
log "6/7 prueba de humo"; smoke "$VERSION" "$MIG_ESPERADA" || volver "prueba de humo"
log "7/7 reabrir"; mantenimiento "rm -f"
if [[ "${UPGRADE_SIMULAR_FALLA:-}" == despues ]] || ! smoke "$VERSION" "$MIG_ESPERADA"; then
  alerta "URGENTE $NAME: la $VERSION falló después de reabrir. No se restauró: sigue el procedimiento de conciliación (docs/tecnica/operacion.md)"
  fin "falló después de reabrir; no se restauró" 5
fi
ls -1d "$DIR"/backups/pre-* 2>/dev/null | sobrantes 2 | xargs -r rm -rf
ls -1 "$DIR"/.env.*.bak 2>/dev/null | sort -V | head -n -3 | xargs -r rm -f
MIN=$(( ($(date +%s) - T0 + 59) / 60 ))
alerta "ACTUALIZADO $NAME: $OLD_VERSION → $VERSION en $MIN min"
fin "actualizado a $VERSION en $MIN min" 0
```

`OLD_IMAGE` se conserva solo para la bitácora; quitarlo si `shellcheck` lo marca como sin usar.

- [ ] **Step 4: Run** `shellcheck scripts/ops/upgrade-remote.sh scripts/ops/ci-upgrade.sh` y `bash scripts/ops/ci-upgrade.sh`. Esperado: `ci-upgrade OK`. Si se corre en la Mac, el script usa `flock` y `head -n -N`, que son de GNU: correrlo en la CI o en un contenedor Linux.
- [ ] **Step 5: Commit** — `feat(ops): actualización con ventana de mantenimiento y vuelta atrás`

---

### Task 8: Vigilancia (`healthcheck.sh` y `vigia.php`)

Spec §3. Criterio 5.

**Files:**
- Create: `scripts/ops/healthcheck.sh`, `scripts/ops/hosting/vigia.php`, `scripts/ops/hosting/vigia.ini.example`, `scripts/ops/hosting/vigia.test.sh`
- Modify:
  - `scripts/ops/ci-upgrade.sh`: al final, antes de `down -v`, el caso de la vigilancia del paso 1;
  - `.github/workflows/ci.yml`: en `quality`, `php -l scripts/ops/hosting/vigia.php` y `bash scripts/ops/hosting/vigia.test.sh`.

**Interfaces:**
- `healthcheck.sh` (cron cada 5 min). Revisa a fondo cuando el minuto es múltiplo de 15, o con `--profundo`. Variables: `CITAAGIL_ROOT`, `CITAAGIL_EXTRA`, `CITAAGIL_ESTADO`. Lee `VIGIA_URL` y `VIGIA_TOKEN` de `$ALERTA_CONF`, si existen.
- `vigia.php`:
  - en la línea de comandos, `php vigia.php [--prueba]`;
  - por web, `vigia.php?latido=<token>` → 204;
  - archivos junto a él: `vigia.ini`, `vigia-estado.json` y `vigia-latido.txt`.

- [ ] **Step 1: Write the failing test.** Agregar a `ci-upgrade.sh`, antes del `down -v`:

```bash
echo "== 4. vigilancia"
export CITAAGIL_ROOT="$WORK/inst" CITAAGIL_EXTRA=/nonexistent
: > "$ALERTA_ARCHIVO"
"$ROOT/scripts/ops/healthcheck.sh"; [[ ! -s "$ALERTA_ARCHIVO" ]]          # sana: nada
( cd "$I" && docker compose --profile prod stop web )
"$ROOT/scripts/ops/healthcheck.sh"; grep -q 'FALLA cliente' "$ALERTA_ARCHIVO"
"$ROOT/scripts/ops/healthcheck.sh"; [[ "$(grep -c 'FALLA cliente' "$ALERTA_ARCHIVO")" == 1 ]]   # sin ruido
( cd "$I" && docker compose --profile prod start web ); sleep 20
"$ROOT/scripts/ops/healthcheck.sh"; grep -q 'OK cliente' "$ALERTA_ARCHIVO"
```

`scripts/ops/hosting/vigia.test.sh` levanta un servidor PHP falso y corre el vigía en modo prueba:

```bash
#!/usr/bin/env bash
set -euo pipefail
H="$(cd "$(dirname "$0")" && pwd)"; tmp="$(mktemp -d)"; trap 'kill $srv 2>/dev/null; rm -rf "$tmp"' EXIT
mkdir -p "$tmp/sano/api" "$tmp/respaldos/sano/diarios"
echo '{"status":"ok"}' > "$tmp/sano/api/health"
touch "$tmp/respaldos/sano/diarios/db-20990101T000000Z.dump"
php -S 127.0.0.1:8765 -t "$tmp" > /dev/null 2>&1 & srv=$!; sleep 1
cp "$H/vigia.php" "$tmp/"; date +%s > "$tmp/vigia-latido.txt"
cat > "$tmp/vigia.ini" <<EOF
[vigia]
token_latido = t
resumen_hora = 25
[green_api]
url = http://127.0.0.1:1
instancia = x
token = x
chat_id = x
[respaldos]
ruta = $tmp/respaldos
[instalaciones]
sano = http://127.0.0.1:8765/sano
caido = http://127.0.0.1:8765/caido
EOF
php "$tmp/vigia.php" --prueba > "$tmp/1.txt"; ! grep -q 'FALLA' "$tmp/1.txt"   # primera falla: espera la segunda
php "$tmp/vigia.php" --prueba > "$tmp/2.txt"; grep -q 'FALLA caido' "$tmp/2.txt"; ! grep -q 'sano' "$tmp/2.txt"
grep -q 'sin respaldo' "$tmp/2.txt"        # «caido» no tiene respaldos en la carpeta
echo $(( $(date +%s) - 1000 )) > "$tmp/vigia-latido.txt"; touch -d '-20 min' "$tmp/vigia-latido.txt"
php "$tmp/vigia.php" --prueba > "$tmp/3.txt"; grep -q 'latido' "$tmp/3.txt"
```

- [ ] **Step 2:** `bash scripts/ops/hosting/vigia.test.sh`. FALLA: no existe `vigia.php`.
- [ ] **Step 3: `scripts/ops/healthcheck.sh`**

```bash
#!/usr/bin/env bash
# Vigilancia dentro del VPS (diseño V9 §3). Cron cada 5 min. A fondo cada 15 min o con --profundo.
set -uo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/comun.sh
source "$OPS/lib/comun.sh"
PROFUNDO=0; [[ "${1:-}" == --profundo || $(( 10#$(date +%M) % 15 )) -lt 5 ]] && PROFUNDO=1
edad() { echo $(( $(date +%s) - $(stat -c %Y "$1" 2>/dev/null || echo 0) )); }

revisar() { # dir
  local dir="$1" n body age msj
  n="$(basename "$dir")"; [[ "$dir" == "${CITAAGIL_EXTRA:-}" ]] && n="staging"
  cd "$dir" || return
  body="$(curl -fsS --max-time 10 "http://127.0.0.1:$(envget WEB_PORT)/api/health" 2>/dev/null || true)"
  if [[ "$body" != *'"db":"ok"'* ]]; then
    marcar "$n.app" falla "FALLA $n: la app no responde" "OK $n: la app responde otra vez"; return
  fi
  marcar "$n.app" ok "" "OK $n: la app responde otra vez"
  age="$(sed -n 's/.*"workerHeartbeatAgeSec":\([0-9]*\).*/\1/p' <<< "$body")"
  if [[ "$body" == *'"maintenance":true'* ]]; then
    msj="$(dc exec -T web stat -c %Y /app/files/MAINTENANCE 2>/dev/null || date +%s)"
    if (( $(date +%s) - msj > 1800 )); then marcar "$n.mant" falla "FALLA $n: lleva más de 30 min en mantenimiento" "OK $n: salió de mantenimiento"
    else marcar "$n.mant" ok "" "OK $n: salió de mantenimiento"; fi
  else
    marcar "$n.mant" ok "" "OK $n: salió de mantenimiento"
    if [[ -z "$age" || "$age" -gt 300 ]]; then marcar "$n.worker" falla "FALLA $n: el worker no late desde hace más de 5 min" "OK $n: el worker late"
    else marcar "$n.worker" ok "" "OK $n: el worker late"; fi
  fi
  if (( $(df -P "$dir" | awk 'NR==2 {gsub("%","",$5); print 100-$5}') < 15 )); then marcar "$n.disco" falla "FALLA $n: menos de 15 % de disco libre" "OK $n: hay disco"
  else marcar "$n.disco" ok "" "OK $n: hay disco"; fi
  (( PROFUNDO )) || return
  if out="$(dc exec -T web pnpm -s cli check --json 2>&1)"; then marcar "$n.check" ok "" "OK $n: sin pendientes de avisos ni documentos"
  else marcar "$n.check" falla "FALLA $n: $(sed -n 's/.*"problems":\[\(.*\)\].*/\1/p' <<< "$out" | tr -d '"')" "OK $n: sin pendientes de avisos ni documentos"; fi
  if [[ "$n" != staging ]]; then
    if (( $(edad backups/ULTIMO_LOCAL) > 93600 )); then marcar "$n.resp" falla "FALLA $n: el último respaldo local tiene más de 26 h" "OK $n: respaldo local al día"
    else marcar "$n.resp" ok "" "OK $n: respaldo local al día"; fi
    if (( $(edad backups/ULTIMA_SUBIDA) > 93600 )); then marcar "$n.subida" falla "FALLA $n: la última subida al hosting tiene más de 26 h" "OK $n: respaldo en el hosting al día"
    else marcar "$n.subida" ok "" "OK $n: respaldo en el hosting al día"; fi
  fi
}

for dir in "${CITAAGIL_ROOT:-/srv/citaagil}"/* ${CITAAGIL_EXTRA:-/docker/staging-citaagil}; do
  [[ -f "$dir/.env" && "$(basename "$dir")" != _ensayo-* ]] || continue
  ( revisar "$dir" )
done
CONF="${ALERTA_CONF:-/etc/citaagil/alertas.env}"
if [[ -r "$CONF" ]]; then
  # shellcheck source=/dev/null
  . "$CONF"
  [[ -n "${VIGIA_URL:-}" ]] && curl -fsS --max-time 10 -o /dev/null "$VIGIA_URL?latido=${VIGIA_TOKEN:-}" || true
fi
```

Staging no tiene respaldo diario, así que no se le revisan los marcadores. Si el operador decide respaldarlo también, se quita esa condición.

- [ ] **Step 4: `scripts/ops/hosting/vigia.php`**

```php
<?php
// Vigilante externo de Cita Ágil (diseño V9 §3). Vive en el hosting del operador, no en el VPS.
// Cron cada 5 min: php vigia.php        Latido del VPS: GET vigia.php?latido=<token>
// Prueba sin enviar: php vigia.php --prueba  (escribe las alertas en la salida)
declare(strict_types=1);
$dir = __DIR__;
$cfg = parse_ini_file($dir . '/vigia.ini', true, INI_SCANNER_RAW);
if ($cfg === false) { fwrite(STDERR, "falta vigia.ini\n"); exit(1); }
$latidoPath = $dir . '/vigia-latido.txt';

if (PHP_SAPI !== 'cli') {
    if (hash_equals((string) $cfg['vigia']['token_latido'], (string) ($_GET['latido'] ?? ''))) {
        file_put_contents($latidoPath, (string) time(), LOCK_EX);
        http_response_code(204);
    } else {
        http_response_code(404);
    }
    exit;
}

$prueba = in_array('--prueba', $argv, true);
$estadoPath = $dir . '/vigia-estado.json';
$estado = is_file($estadoPath) ? (json_decode((string) file_get_contents($estadoPath), true) ?: []) : [];
$ahora = time();

function alertar(string $texto): void {
    global $cfg, $prueba;
    $texto = '[Cita Ágil] ' . $texto;
    if ($prueba) { echo $texto, "\n"; return; }
    $g = $cfg['green_api'];
    $url = rtrim($g['url'], '/') . '/waInstance' . $g['instancia'] . '/sendMessage/' . $g['token'];
    $ctx = stream_context_create(['http' => [
        'method' => 'POST', 'timeout' => 20, 'ignore_errors' => true,
        'header' => "Content-Type: application/json\r\n",
        'content' => json_encode(['chatId' => $g['chat_id'], 'message' => $texto]),
    ]]);
    for ($i = 0; $i < 3; $i++) {
        if (@file_get_contents($url, false, $ctx) !== false) return;
        sleep(5);
    }
}

/** Avisa al pasar a falla, recuerda cada 2 h y avisa al recuperarse. */
function marcar(string $clave, bool $ok, string $falla, string $recupera): void {
    global $estado, $ahora;
    $prev = $estado['marcas'][$clave] ?? ['falla' => false, 'ultimo' => 0];
    if (!$ok) {
        if (!$prev['falla'] || $ahora - $prev['ultimo'] >= 7200) { alertar($falla); $prev['ultimo'] = $ahora; }
        $prev['falla'] = true;
    } else {
        if ($prev['falla']) alertar($recupera);
        $prev = ['falla' => false, 'ultimo' => 0];
    }
    $estado['marcas'][$clave] = $prev;
}

function salud(string $base): bool {
    $ctx = stream_context_create(['http' => ['timeout' => 15, 'ignore_errors' => true]]);
    $body = @file_get_contents(rtrim($base, '/') . '/api/health', false, $ctx);
    $code = isset($http_response_header[0]) ? (int) explode(' ', $http_response_header[0])[1] : 0;
    return $body !== false && $code === 200 && (json_decode($body, true)['status'] ?? '') === 'ok';
}

function diasCertificado(string $base): ?int {
    $host = parse_url($base, PHP_URL_HOST);
    if (parse_url($base, PHP_URL_SCHEME) !== 'https' || !function_exists('openssl_x509_parse')) return null;
    $ctx = stream_context_create(['ssl' => ['capture_peer_cert' => true, 'SNI_enabled' => true]]);
    $s = @stream_socket_client("ssl://$host:443", $e, $m, 15, STREAM_CLIENT_CONNECT, $ctx);
    if (!$s) return null;
    $cert = openssl_x509_parse(stream_context_get_params($s)['options']['ssl']['peer_certificate']);
    return (int) floor(($cert['validTo_time_t'] - time()) / 86400);
}

$inst = $cfg['instalaciones'] ?? [];
$caidas = [];
foreach ($inst as $nombre => $url) {
    $n = ($estado['seguidas'][$nombre] ?? 0);
    $n = salud($url) ? 0 : $n + 1;
    $estado['seguidas'][$nombre] = $n;
    if ($n >= 2) $caidas[] = $nombre;
}
$todas = count($inst) > 1 && count($caidas) === count($inst);
marcar('vps', !$todas, 'FALLA el VPS no responde: ninguna instalación contesta', 'OK el VPS responde otra vez');
foreach ($inst as $nombre => $url) {
    if (!$todas) marcar("app.$nombre", !in_array($nombre, $caidas, true), "FALLA $nombre no responde desde fuera", "OK $nombre responde desde fuera");
    $dias = diasCertificado($url);
    if ($dias !== null) marcar("tls.$nombre", $dias >= 14, "FALLA el certificado de $nombre vence en $dias días", "OK certificado de $nombre renovado");
    $diarios = glob(rtrim($cfg['respaldos']['ruta'], '/') . "/$nombre/diarios/db-*") ?: [];
    $reciente = $diarios ? max(array_map('filemtime', $diarios)) : 0;
    marcar("resp.$nombre", $ahora - $reciente < 93600, "FALLA $nombre sin respaldo de menos de 26 h en el hosting", "OK $nombre con respaldo al día en el hosting");
}
$latido = is_file($latidoPath) ? (int) filemtime($latidoPath) : 0;
marcar('latido', $ahora - $latido < 900, 'FALLA el vigilante del VPS dejó de correr (sin latido en 15 min)', 'OK el vigilante del VPS volvió a latir');

$hoy = date('Y-m-d');
if ((int) date('G') === (int) $cfg['vigia']['resumen_hora'] && ($estado['resumen'] ?? '') !== $hoy) {
    $malas = array_keys(array_filter($estado['marcas'] ?? [], fn ($m) => $m['falla']));
    alertar($malas ? 'Resumen: con fallas abiertas: ' . implode(', ', $malas)
                   : 'Resumen: ' . count($inst) . ' instalaciones bien y respaldos al día');
    $estado['resumen'] = $hoy;
}
file_put_contents($estadoPath, json_encode($estado), LOCK_EX);
```

`vigia.ini.example`: el mismo formato que el `.ini` de la prueba, con comentarios en español para cada clave. `resumen_hora = 8` está en la zona del hosting; si no es la del operador, poner `date_default_timezone_set('America/Monterrey')` vía `zona =` en `[vigia]` y aplicarlo al inicio del script.

- [ ] **Step 5:** `bash scripts/ops/hosting/vigia.test.sh`, `php -l scripts/ops/hosting/vigia.php`, `shellcheck scripts/ops/healthcheck.sh` y `bash scripts/ops/ci-upgrade.sh`. Todo en verde.
- [ ] **Step 6: Commit** — `feat(ops): vigilancia en el VPS y vigilante externo en el hosting`

---

### Task 9: Ensayo de restauración y `ci-smoke.sh` con datos reales

Spec §4 y §5. CA-10, criterio 7. **Predecesor:** la semilla en `main` (`src/seed/index.ts` con `runSeed`).

**Files:**
- Create: `scripts/ops/ensayo-remote.sh` y `src/cli/commands/seed.ts`
- Modify: `src/cli/index.ts` y `scripts/ops/ci-smoke.sh`

**Interfaces:**
- Consumes: `runSeed(args: SeedArgs)` y `parseSeedArgs(argv: string[])` de `@/seed/index` y `@/seed/cli` (ver el plan de la semilla); `backup.sh`; `restore.sh --expect-migration`; `install.sh`; `alerta.sh`.
- Produces:
  - `cli seed --profile <p> [--i-know-this-is-staging]`, que exige `SEED_PASSWORD`;
  - `ensayo-remote.sh <cliente> | --todos`: sale con 0 si el ensayo pasa, y anota en `${CITAAGIL_LOG:-/var/log/citaagil}/ensayos.log`.

- [ ] **Step 1: Write the failing test.** Ampliar `ci-smoke.sh`, después de `create-owner`:

```bash
( cd "$WORK/a" && docker compose --profile prod run --rm --no-deps -e SEED_PASSWORD=ContraseñaLarga123 -e SEED_OWNER_EMAIL=ci@test.local web pnpm cli seed --profile smoke --i-know-this-is-staging )
( cd "$WORK/a" && docker compose --profile prod run --rm --no-deps web pnpm cli render-pending )
```

Reemplazar el bloque de respaldo y restauración por el camino del hosting, con un remoto local cifrado:

```bash
export RCLONE_CONFIG="$WORK/rclone.conf" ALERTA_ARCHIVO="$WORK/alertas.log" CITAAGIL_ROOT="$WORK" CITAAGIL_EXTRA=/nonexistent CITAAGIL_LOG="$WORK/log"
cat > "$RCLONE_CONFIG" <<EOF
[hosting]
type = local
[cifrado]
type = crypt
remote = hosting:$WORK/hosting
filename_encryption = off
directory_name_encryption = false
password = $(rclone obscure ci-clave-de-prueba)
EOF
sudo "$ROOT/scripts/ops/backup.sh" "$WORK/a"     # sudo: lee el volumen de Docker desde el host
test -f "$WORK/a/backups/ULTIMA_SUBIDA"
! grep -q 'dump' <(head -c 200 "$(ls "$WORK"/hosting/a/diarios/db-*.dump* | head -n 1)")   # cifrado
sudo -E "$ROOT/scripts/ops/ensayo-remote.sh" a
grep -q 'bien' "$WORK/log/ensayos.log"
```

En la CI, `sudo -E` conserva las variables. El ensayo crea `_ensayo-a` dentro de `$WORK` y lo borra al terminar.

- [ ] **Step 2:** `bash scripts/ops/ci-smoke.sh`. FALLA: no existen `cli seed` ni `ensayo-remote.sh`.
- [ ] **Step 3: `src/cli/commands/seed.ts`**

```ts
import { parseSeedArgs } from '@/seed/cli'
import { runSeed } from '@/seed/index'

/** V9: la semilla dentro de la imagen, para la CI y futuras demos. La guardia de `runSeed` sigue mandando. */
export async function seedCommand(argv: string[]): Promise<void> {
  await runSeed(parseSeedArgs(argv))
}
```

En `src/cli/index.ts`, `seed` se resuelve **antes** del `parseArgs` general, porque tiene sus propias opciones:

```ts
if (process.argv[2] === 'seed') {
  await seedCommand(process.argv.slice(3))
  console.log('Semilla aplicada')
  return
}
```

`main()` sigue siendo la función que se exporta y se corre; este bloque va al inicio de su cuerpo.

- [ ] **Step 4: `scripts/ops/ensayo-remote.sh`**

```bash
#!/usr/bin/env bash
# Ensayo de restauración desde el hosting (CA-10, diseño V9 §4). Corre EN EL SERVIDOR.
# Uso: ensayo-remote.sh <cliente> [fecha AAAAMMDD]   |   ensayo-remote.sh --todos
set -uo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/comun.sh
source "$OPS/lib/comun.sh"
export RCLONE_CONFIG="${RCLONE_CONFIG:-/etc/citaagil/rclone.conf}"
ROOTD="${CITAAGIL_ROOT:-/srv/citaagil}"; LOGD="${CITAAGIL_LOG:-/var/log/citaagil}"; mkdir -p "$LOGD"

ensayo() { # cliente [fecha]
  local c="$1" fecha="${2:-}" dir="$ROOTD/$1" t="$ROOTD/_ensayo-$1" tmp t0 dump ts img mig port dur rc=0
  [[ -f "$dir/.env" ]] || { echo "no existe $dir" >&2; return 2; }
  t0="$(date +%s)"; tmp="$(mktemp -d)"
  img="$(cd "$dir" && envget CITAAGIL_IMAGE)"
  mig="$(curl -fsS "http://127.0.0.1:$(cd "$dir" && envget WEB_PORT)/api/health" | sed -n 's/.*"migration":"\([^"]*\)".*/\1/p')"
  dump="$(rclone lsf "cifrado:$c/diarios" | grep "db-${fecha}" | sort | tail -n 1)"
  [[ -n "$dump" ]] || { "$OPS/alerta.sh" "ENSAYO FALLA $c: no hay respaldo en el hosting"; return 1; }
  ts="${dump#db-}"; ts="${ts%.dump}"
  rclone copy "cifrado:$c/diarios/$dump" "$tmp/" && rclone copy "cifrado:$c/archivos" "$tmp/archivos" || rc=1
  port=$(( 3900 + RANDOM % 90 ))
  if (( rc == 0 )); then
    ( set -a; . "$dir/.env"; set +a
      PLAN="$PLAN" MAX_VENUES="$MAX_VENUES" MAX_USERS="$MAX_USERS" "$OPS/install.sh" "$t" "$img" "http://127.0.0.1:$port" rehearsal ) &&
    "$OPS/restore.sh" "$t" "$tmp" "$ts" --expect-migration "$mig" || rc=1
  fi
  dur=$(( ($(date +%s) - t0 + 59) / 60 ))
  ( cd "$t" 2>/dev/null && dc down -v ) ; rm -rf "$t" "$tmp"
  if (( rc == 0 && dur <= 120 )); then
    echo "$(date -u +%FT%TZ) $c bien $dur min respaldo $ts" >> "$LOGD/ensayos.log"
    "$OPS/alerta.sh" "ENSAYO $c: bien, $dur min (meta 2 h), respaldo $ts"
  else
    echo "$(date -u +%FT%TZ) $c FALLA $dur min respaldo $ts" >> "$LOGD/ensayos.log"
    "$OPS/alerta.sh" "ENSAYO FALLA $c: $( (( rc )) && echo 'la restauración no pasó verify-restore' || echo "tardó $dur min, más que la meta de 2 h")"
    return 1
  fi
}

if [[ "${1:-}" == --todos ]]; then
  rc=0; for d in "$ROOTD"/*; do n="$(basename "$d")"; [[ -f "$d/.env" && "$n" != _ensayo-* ]] || continue; ensayo "$n" || rc=1; done; exit "$rc"
fi
ensayo "${1:?Uso: ensayo-remote.sh <cliente> [AAAAMMDD] | --todos}" "${2:-}"
```

`restore.sh` y `install.sh` usan `$REPO_DIR/docker-compose.yml`. En el servidor, `REPO_DIR` es `/opt/citaagil/ops`, porque `subir-ops.sh` (Task 10) conserva la estructura del repo.

- [ ] **Step 5:** `pnpm typecheck`, `shellcheck scripts/ops/*.sh` y `bash scripts/ops/ci-smoke.sh`. Esperado: `ci-smoke OK`.
- [ ] **Step 6: Commit** — `feat(ops): ensayo de restauración desde el hosting y humo con datos`

---

### Task 10: Comandos de la Mac y staging por el camino nuevo

Spec §1 (`versiones.sh`, staging) y §2 (lanzar desde la Mac). Criterios 2, 8 y 9.

**Files:**
- Create: `scripts/ops/subir-ops.sh`, `scripts/ops/upgrade.sh`, `scripts/ops/versiones.sh`, `scripts/ops/ensayo-restauracion.sh`
- Rewrite: `scripts/ops/deploy-staging.sh`

**Interfaces:**
- `subir-ops.sh --host <alias>`: copia a `/opt/citaagil/ops/` `docker-compose.yml`, `scripts/ops/` (sin `hosting/` ni `tests/`) y `scripts/ops/.env.template`, e instala el bloque de cron.
- `upgrade.sh --host <alias> [--dir <ruta>] [--forzar] <cliente> <versión>`, o `upgrade.sh --host <alias> [--dir <ruta>] --seguir <cliente>`.
- `versiones.sh --host <alias>`.
- `ensayo-restauracion.sh --host <alias> <cliente> [AAAAMMDD]`.
- `deploy-staging.sh [--dry-run] [--yes] [--rollback] [ref]`. Conserva las opciones de hoy; `--force` pasa a ser `--forzar` de `upgrade.sh`.
- Variable `CITAAGIL_REGISTRO`, por defecto `ghcr.io/parzival2103/citaagil`.

- [ ] **Step 1: `scripts/ops/subir-ops.sh`**

```bash
#!/usr/bin/env bash
# Copia los scripts del servidor a /opt/citaagil/ops e instala su cron. Se ejecuta DESDE TU MÁQUINA.
# Uso: scripts/ops/subir-ops.sh --host <alias_ssh>
set -euo pipefail
[[ "${1:-}" == --host && -n "${2:-}" ]] || { echo "Uso: subir-ops.sh --host <alias>" >&2; exit 2; }
HOST="$2"; ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
tar -C "$ROOT" -czf - docker-compose.yml --exclude='scripts/ops/hosting' --exclude='scripts/ops/tests' scripts/ops |
  ssh "$HOST" 'mkdir -p /opt/citaagil/ops && tar -xzf - -C /opt/citaagil/ops && mkdir -p /var/log/citaagil /var/lib/citaagil/estado'
ssh "$HOST" 'bash -s' <<'EOF'
set -euo pipefail
O=/opt/citaagil/ops/scripts/ops
bloque="# >>> citaagil (scripts/ops/subir-ops.sh; no editar a mano)
*/5 * * * * $O/healthcheck.sh >> /var/log/citaagil/healthcheck.log 2>&1
15 3 * * * $O/backup.sh --todos >> /var/log/citaagil/backup.log 2>&1
30 4 1 * * $O/ensayo-remote.sh --todos >> /var/log/citaagil/ensayo.log 2>&1
# <<< citaagil"
{ crontab -l 2>/dev/null | sed '/^# >>> citaagil/,/^# <<< citaagil/d'; echo "$bloque"; } | crontab -
echo "scripts y cron de Cita Ágil al día en $(hostname)"
EOF
```

- [ ] **Step 2: `scripts/ops/upgrade.sh`**

```bash
#!/usr/bin/env bash
# Actualiza UNA instalación a una versión, con ventana de mantenimiento. Se ejecuta DESDE TU MÁQUINA.
# Uso:
#   scripts/ops/upgrade.sh --host <alias> [--dir <ruta>] [--forzar] <cliente> <versión>
#   scripts/ops/upgrade.sh --host <alias> [--dir <ruta>] --seguir <cliente>
# La actualización corre en el servidor aunque se corte tu conexión; --seguir vuelve a mostrarla.
set -euo pipefail
HOST="" DIR="" FORZAR="" SEGUIR=0 ARGS=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --host) HOST="$2"; shift 2 ;; --dir) DIR="$2"; shift 2 ;;
    --forzar) FORZAR=--forzar; shift ;; --seguir) SEGUIR=1; shift ;;
    -h|--help) sed -n '2,7p' "$0"; exit 0 ;; *) ARGS+=("$1"); shift ;;
  esac
done
[[ -n "$HOST" && ${#ARGS[@]} -ge 1 ]] || { sed -n '2,7p' "$0" >&2; exit 2; }
CLIENTE="${ARGS[0]}"; DIR="${DIR:-/srv/citaagil/$CLIENTE}"
REG="${CITAAGIL_REGISTRO:-ghcr.io/parzival2103/citaagil}"
O=/opt/citaagil/ops/scripts/ops

seguir() { # log
  ssh "$HOST" "tail -n +1 -F '$1' --pid=\$(cat '$1.pid') 2>/dev/null"
  local r; r="$(ssh "$HOST" "grep '^RESULTADO:' '$1' | tail -n 1")"
  [[ "$r" == 'RESULTADO: actualizado'* ]]
}

if (( SEGUIR )); then
  LOG="$(ssh "$HOST" "ls -1t '$DIR'/upgrades/*.log | head -n 1")"; seguir "$LOG"; exit $?
fi
VERSION="${ARGS[1]:?falta la versión}"
"$(dirname "$0")/subir-ops.sh" --host "$HOST"
LOG="$DIR/upgrades/$(date -u +%Y%m%dT%H%M%SZ)-$VERSION.log"
ssh "$HOST" "mkdir -p '$DIR/upgrades' && { setsid nohup $O/upgrade-remote.sh '$DIR' '$REG:$VERSION' '$VERSION' $FORZAR > '$LOG' 2>&1 < /dev/null & echo \$! > '$LOG.pid'; }"
echo "bitácora: $HOST:$LOG"
seguir "$LOG"
```

- [ ] **Step 3: `scripts/ops/versiones.sh`**

```bash
#!/usr/bin/env bash
# Tabla de instalaciones del VPS: versión, migración, mantenimiento, respaldos y salud. DESDE TU MÁQUINA.
# Uso: scripts/ops/versiones.sh --host <alias>
set -euo pipefail
[[ "${1:-}" == --host && -n "${2:-}" ]] || { echo "Uso: versiones.sh --host <alias>" >&2; exit 2; }
ssh "$2" 'bash -s' <<'EOF'
printf '%-22s %-14s %-40s %-5s %-17s %-17s %s\n' INSTALACIÓN VERSIÓN MIGRACIÓN MANT RESPALDO SUBIDA ESTADO
for dir in /srv/citaagil/* /docker/staging-citaagil; do
  [[ -f "$dir/.env" && "$(basename "$dir")" != _ensayo-* ]] || continue
  port="$(grep -E '^WEB_PORT=' "$dir/.env" | cut -d= -f2)"
  h="$(curl -fsS --max-time 5 "http://127.0.0.1:$port/api/health" 2>/dev/null || echo '{}')"
  v() { sed -n "s/.*\"$1\":\"\\{0,1\\}\\([^\",}]*\\).*/\\1/p" <<< "$h"; }
  f() { [[ -f "$dir/backups/$1" ]] && date -u -r "$dir/backups/$1" '+%Y-%m-%d %H:%M' || echo '—'; }
  printf '%-22s %-14s %-40s %-5s %-17s %-17s %s\n' "$(basename "$dir")" "$(v version)" "$(v migration)" "$(v maintenance)" "$(f ULTIMO_LOCAL)" "$(f ULTIMA_SUBIDA)" "$(v status)"
done
EOF
```

- [ ] **Step 4: `scripts/ops/ensayo-restauracion.sh`.** Valida `--host <alias> <cliente> [AAAAMMDD]`, corre `subir-ops.sh` y luego `ssh "$HOST" "/opt/citaagil/ops/scripts/ops/ensayo-remote.sh '$CLIENTE' '${FECHA:-}'"`. Sale con el código del ensayo.
- [ ] **Step 5: Reescribir `scripts/ops/deploy-staging.sh`.** Se conserva el encabezado de uso, con estos pasos:
  1. `REF` → `SHA7="$(git rev-parse --short=7 "$REF^{commit}")"`.
  2. `--dry-run`: muestra `HOST`, `DIR`, versión actual (`grep APP_VERSION` remoto), versión destino `main-$SHA7`, y si faltan `PLAN`, `MAX_VENUES` o `MAX_USERS` en el `.env` remoto (se conserva esa revisión de hoy). No cambia nada.
  3. Sin `--yes`, pide confirmación.
  4. `--rollback`: versión destino = el sufijo del `.env.*.bak` más reciente del VPS.
  5. Llama `"$(dirname "$0")/upgrade.sh" --host "$HOST" --dir "$DIR" --forzar staging "main-$SHA7"`. La imagen `main-$SHA7` la publica `imagen.yml` cuando la CI de ese commit pasa; si todavía no existe, `upgrade-remote.sh` termina con `sin cambios (no se pudo descargar …)`.
  6. Después, se conservan las comprobaciones de hoy: `sharp` y escritura en `/app/files/proofs`.
  7. Se quitan `git archive`, `docker build`, el rotado de `src/` y el respaldo `backup-pre-<sha>.sql.gz`; esto último ya lo hace la ventana.
- [ ] **Step 6: Verificar** con `shellcheck scripts/ops/*.sh` y `bash -n` en cada uno. Correr `scripts/ops/deploy-staging.sh --dry-run HEAD` contra el VPS: solo lectura. La corrida real queda en la Task 12.
- [ ] **Step 7: Commit** — `feat(ops): actualizar, ver versiones y ensayar desde la Mac; staging por el mismo camino`

---

### Task 11: Documentación

**Files:**
- Modify: `docs/tecnica/operacion.md`, `docs/funciones/operacion.md` y `docs/README.md` (si enlaza la operación)
- Create: `.github/pull_request_template.md`

- [ ] **Step 1: `docs/tecnica/operacion.md`.** La sección «Planeado (V9)» pasa a describir lo hecho, con estos procedimientos:
  - **Preparar el VPS** (una vez):
    - `docker login ghcr.io` con un token de solo lectura (`read:packages`);
    - instalar `rclone` desde el paquete del sistema;
    - crear `/etc/citaagil/alertas.env` con `GREEN_API_URL`, `GREEN_API_INSTANCE`, `GREEN_API_TOKEN`, `ALERTA_CHAT_ID`, `VIGIA_URL` y `VIGIA_TOKEN`;
    - crear `/etc/citaagil/rclone.conf` con `rclone config`: remoto `hosting` SFTP o FTP, remoto `cifrado` de tipo `crypt` con `filename_encryption = off`;
    - **guardar la contraseña de `crypt` en el gestor de contraseñas** (en rojo: sin ella no hay respaldos);
    - correr `subir-ops.sh`.
  - **Preparar el hosting:** subir `vigia.php` y `vigia.ini` a una carpeta servida por web, protegida para todo menos `?latido=`. Agregar el cron `*/5 * * * * php /ruta/vigia.php`. Crear la cuenta SFTP o FTP de los respaldos.
  - **Alta de un cliente:**
    - `install.sh /srv/citaagil/<cliente> ghcr.io/parzival2103/citaagil:X.Y.Z https://<dominio>`, con `PLAN`, `MAX_VENUES` y `MAX_USERS`;
    - `create-owner`;
    - `clpctl site:add:reverse-proxy` y el certificado;
    - agregar la URL al `vigia.ini`.
  - **Publicar una versión:** `CHANGELOG.md`, `release.sh` y la regla del número.
  - **Actualizar un cliente:** `upgrade.sh`, qué dice cada `RESULTADO` y `--seguir`.
  - **Conciliación tras una falla después de reabrir:**
    - regresar la imagen sin bajar la base (`upgrade.sh --forzar <cliente> <anterior>`), solo si la migración nueva es compatible;
    - si no, restaurar el `pre-*` perdiendo las escrituras desde la apertura, avisando al cliente.
  - **Desastre:** instalación nueva, `restore.sh` desde el hosting, `cli post-restore --backup-at` y revisar la lista.
  - **Regla de migraciones:** solo agregar; borrar o renombrar en una versión MENOR posterior. Con un ejemplo de renombrar una columna en dos versiones.
  - **Cron del VPS y del hosting,** tal como los instala `subir-ops.sh`.
  - **Se quita `ALERT_WEBHOOK_URL`** de la tabla de variables.
- [ ] **Step 2: `docs/funciones/operacion.md`:** en lenguaje llano, qué ve el usuario durante una actualización (el aviso y que guardar no funciona por unos minutos) y que los respaldos salen cifrados del servidor cada noche. Cita el spec y no copia fórmulas.
- [ ] **Step 3: `.github/pull_request_template.md`:**

```markdown
## Qué cambia

## Migraciones
- [ ] No hay migración nueva, o solo agrega (la versión anterior sigue funcionando sobre el esquema nuevo).
- [ ] Si borra o renombra algo, lo agregado ya salió en una versión anterior.

## Para la próxima versión
- [ ] Agregué la línea a `CHANGELOG.md` (sección sin publicar).
```

- [ ] **Step 4:** `pnpm docs:check` OK.
- [ ] **Step 5: Commit** — `docs(ops): procedimientos de versiones, actualización, alertas y respaldos`

---

### Task 12: Puerta, primera versión y puesta en marcha

Coordinador, con el usuario. Spec §5, «A mano».

- [x] **Puerta en la rama:** `pnpm check:versions`, `typecheck`, `lint`, `test`, `test:db`, `test:ops`, `build`, `test:e2e` y `docs:check`. Además, `bash scripts/ops/ci-smoke.sh` y `bash scripts/ops/ci-upgrade.sh` en Linux con Docker, o el job `ops-smoke` de la CI con la etiqueta `ops` en el PR. Anotar los conteos. Hecha: DeepSeek en la rama (`test` 633, `test:db` 557, `test:e2e` 71/71, `ci-smoke` y `ci-upgrade` OK); coordinador tras el arreglo de formularios (`test` 637, `test:e2e` 71/71); CI del PR #23 en verde con `ops-smoke` a la cuarta corrida.
- [x] **Revisión renderizada** del aviso de mantenimiento a 390×844 y 1280×800 (D-25). Hecha por el coordinador el 2026-11-04 en Inicio, Clientes, Detalle, abono, nuevo cliente y Políticas; falta mirar `/empezar` y su página de error. Se crea `MAINTENANCE` en una instalación local y se revisa:
  - el aviso en Inicio, Detalle y `/empezar`;
  - guardar un abono dice «Estamos actualizando…»;
  - la página de error del asistente.
- [x] **Aprobación del usuario** del parche al spec (§10 y O-05). El coordinador lo aplica y sube la revisión del spec. Aprobado el 2026-11-04; spec r12.
- [x] **Fusionar en `main`** con `publicar.sh`. Esperar el workflow `imagen` y comprobar que existe `main-<sha7>` en `ghcr.io`. PR #23 → `main` `d0ead10` el 2026-11-04; `main-d0ead10` publicada y desplegada en staging.
- [ ] **Con el usuario,** las siete comprobaciones del spec §5 (2026-11-05/06, coordinador con el usuario en `lebytek-vps`):
  1. [ ] `release.sh 1.0.0`, y la imagen aparece en `ghcr.io`. QA terminó (unos 30 errores menores, que van en la 1.0.1). **Decisión del usuario (2026-11-06):** la 1.0.0 se publica cuando la consola del operador cree una instalación nueva de punta a punta sin tocar el VPS a mano (Task 10 del plan de la consola).
  2. [x] Preparar el VPS: token, `rclone`, `alertas.env`, `rclone.conf` y `subir-ops.sh`. `rclone.conf`: FTP con `explicit_tls` y el host del certificado; `cifrado` sobre `hosting:citaagil-respaldos`, protegida con `.htaccess` (403 comprobado).
  3. [ ] `deploy-staging.sh --yes HEAD` por el camino nuevo: [x] `main-d0ead10` en 2 min, salida 0; [ ] en el teléfono, durante la ventana, el aviso y el mensaje al guardar (próximo despliegue).
  4. [x] Detener el `web` de staging: llegan por WhatsApp `FALLA` y luego `OK`.
  5. [x] `vigia.php` en el hosting (`https://ingbrandonmartinez.com/vigia/`, cron de cPanel cada 5 min):
     - [x] el latido llega (204);
     - [x] cortar el latido del VPS dispara el aviso (se vació `VIGIA_URL`; aviso a los 20 min y `OK` al volver);
     - [x] una URL falsa avisa (app y respaldo; se quitó y se limpió su estado);
     - [x] llega el resumen de las 8:00 (confirmado por el usuario el 2026-11-06).
  6. [x] El primer respaldo llega cifrado al hosting (`db-20261106T012204Z.dump.bin`, 2.4 MB, empieza por `RCLONE`); ensayo de restauración de staging en 58 s con `verify-restore` ok y limpieza completa. Se corrió con `CITAAGIL_ROOT=/docker` porque `ensayo-remote.sh` no veía staging; arreglado en `cursor/v9-cierre-ops`.
  7. [x] La contraseña de `cifrado` está en el gestor de contraseñas (confirmado por el usuario el 2026-11-06).
- [ ] **Registrar el cierre** en `docs/status.md`. Fila V9 del plan maestro: «hecho». Avance registrado el 2026-11-06; «hecho» cuando cierren 1 y 3.

## Self-review

| Requisito del spec | Tarea |
|---|---|
| Decisión 1: demo fuera | Fuera del plan, solo docs: Task 11 |
| Decisión 2: un cliente a la vez, versión fija | Tasks 7 y 10 (`upgrade.sh <cliente> <versión>`) |
| Decisión 3: imagen en GitHub; staging igual | Task 4 (`imagen.yml`) y Task 10 (`deploy-staging.sh`) |
| Decisión 4: semver con regla | Task 4 (`semver-rule.mjs`, `release.sh`) |
| Decisión 5: desde la Mac, en segundo plano | Task 10 (`upgrade.sh`, `setsid nohup`, `--seguir`) |
| Decisión 6: Green API solo para alertas | Task 5 (`alerta.sh`) y Task 8 (`vigia.php`) |
| Decisión 7: respaldos al hosting | Task 6 (`backup.sh`, `rclone crypt`) |
| Decisión 8: humo sin cuenta de operador | Task 2 (`cli smoke`) y Task 7 (`smoke()`) |
| §2: 503 en escrituras, aviso, mensajes | Task 1 |
| §2: vuelta atrás antes de reabrir; nada tras reabrir | Task 7 (casos 2 y 3 de `ci-upgrade.sh`) |
| §3: sin ruido, latido, todas caídas = VPS, TLS, resumen | Tasks 5 y 8 |
| §4: dump → archivos, espejo, 14 + 8, verificación | Task 6 |
| §4: ensayo desde el hosting, RTO, `verify-restore` completo | Tasks 3 y 9 |
| §4: `post-restore` | Task 3 |
| §5: CI y comprobaciones a mano | Tasks 7, 8, 9 y 12 |
| Criterios 1–9 | 1 → Task 4 · 2 → Task 10 · 3 y 4 → Tasks 1 y 7 · 5 → Task 8 · 6 → Task 6 · 7 → Task 9 · 8 y 9 → Task 10 |
| `ALERT_WEBHOOK_URL` fuera | Task 5 (código) y Task 11 (docs) |
