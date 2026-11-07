# Consola del operador — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: usa `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para ejecutar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`). Lee primero `AGENTS.md`.

**Goal:** Una página en el VPS, abierta por túnel ssh, que muestra el estado de todas las instalaciones y lanza el alta, la actualización, el enlace del Propietario y el cambio de dominio. Guarda además la ficha comercial de cada cliente.

**Architecture:**
- **Un programa Node sin dependencias:** `scripts/ops/consola.mjs`, más sus módulos en `scripts/ops/consola/`. Corre en el VPS como servicio `citaagil-consola`, como root, solo en `127.0.0.1:3099`.
- **La consola no reimplementa nada.** Lee lo que ya existe (`/api/health`, `cli check --json`, el `.env` por lista cerrada, el estado de `healthcheck.sh`, las marcas de respaldo, `ensayos.log`). Ejecuta los scripts de `scripts/ops/` con argumentos validados.
- **La app gana un solo comando de lectura:** `pnpm cli stats --json`, que da conteos y fechas, sin datos de los clientes del salón.

**Tech Stack:**
- Node ≥ 18 del host del VPS (hay 22): `node:http`, `node:child_process`, `node:fs`, `fetch`, `node:test`.
- Bash 5 y `lib/comun.sh` para la lista de instalaciones y `dc`.
- systemd.
- Sin dependencias npm nuevas y sin migración de Prisma.

**Spec:** `docs/superpowers/specs/2026-11-06-consola-operador-design.md`. Spec de producto: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` §2.3 y §10, R-10, CA-10 y CA-24. D-29 y la r13 del spec quedaron aplicadas en la Task 1 (aprobadas por el usuario el 2026-11-06).

## Global Constraints

- **Predecesores** (PR #24 ya está en `main`, `501fc40`):
  - **Tasks 2 a 5** solo necesitan `main`. Pueden ir a la par del plan de alta (`docs/superpowers/plans/2026-11-06-alta-cliente-implementation.md`).
  - **Tasks 6 a 10** necesitan el plan de alta **fusionado en `main`**: `alta-remote.sh`, `dominio-remote.sh`, `enlace-propietario.sh` y `lib/alta.sh`. La Task 6 copia sus validadores y sus códigos de salida, y la Task 10 los corre de verdad. Antes de la Task 6 se integra `main` en la rama de la consola.
  - **Cruces con el plan de alta:** los dos tocan `docs/tecnica/operacion.md`, en secciones distintas. La Task 2 solo agrega una fila a la tabla de `pnpm cli`, y la Task 9 se escribe después de integrar el alta. `docs/decisions.md` ya tiene D-29; el alta agrega D-28 **antes** de esa fila.
- **Ramas** desde `main` actualizado:
  - `cursor/cli-stats` para la Task 2;
  - `cursor/consola` para las Tasks 3 a 10.

  ```bash
  git fetch origin && git worktree add .worktrees/consola-impl -b cursor/consola origin/main
  ```
- **Sin dependencias npm nuevas.** Solo módulos `node:`. Sin migración de Prisma.
- **Español** en la página, las bitácoras y las alertas. Las alertas usan `alerta.sh` y una de sus etiquetas (`FALLA`, `OK`).
- **Seguridad, sin excepción:**
  - escucha solo en loopback;
  - `Host` en lista cerrada;
  - todo `POST` con token y `Origin` propio;
  - argumentos como arreglo a `spawn`, nunca dentro de una cadena de shell;
  - todo valor escapado al pintarse;
  - del `.env` solo las claves de `CLAVES`;
  - el enlace del Propietario nunca en disco.
- **Privacidad:** de la app solo se leen conteos y fechas. Ningún módulo de la consola consulta tablas de la app ni lee datos de los clientes del salón.
- **Rutas del servidor:**
  - scripts en `/opt/citaagil/ops/scripts/ops/`;
  - ficha en `/etc/citaagil/consola/clientes.json` (root, 600);
  - trabajo en curso en `/var/lib/citaagil/consola/trabajo.json`;
  - bitácoras en `/var/log/citaagil/consola/`.

  Todas se cambian con variables (`CITAAGIL_*`, `CONSOLA_*`) para las pruebas.
- **No tocar** `../crmsalones`, `../villanovenasur`, ni los sitios de otros clientes del VPS.
- **Commits:** uno por tarea, locales, `feat|fix|test|docs(ops|cli): …`, terminados en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. **Push, PR y cualquier paso que cambie el VPS** (`subir-ops.sh`, la Task 10) solo cuando el usuario lo pida en la sesión del ejecutor.
- **Dueños de documentos:** el coordinador edita el spec, `docs/decisions.md`, `docs/status.md` y el plan maestro. El ejecutor marca casillas de este plan y edita `docs/tecnica/operacion.md`.

## File Map

| Archivo | Acción | Tarea |
|---|---|---|
| `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`, `docs/decisions.md` | r13, D-29 | 1 |
| `src/cli/commands/stats.ts` | Nuevo | 2 |
| `src/cli/index.ts` | Caso `stats` | 2 |
| `tests/db/cli-stats.test.ts` | Nuevo | 2 |
| `scripts/ops/consola/config.mjs`, `envfile.mjs`, `html.mjs` | Nuevos | 3 |
| `scripts/ops/consola-base.test.mjs` | Nuevo | 3 |
| `scripts/ops/consola/metricas.mjs` | Nuevo | 4 |
| `scripts/ops/consola-metricas.test.mjs` | Nuevo | 4 |
| `scripts/ops/consola/fichas.mjs` | Nuevo | 5 |
| `scripts/ops/consola-fichas.test.mjs` | Nuevo | 5 |
| `scripts/ops/consola/acciones.mjs`, `trabajos.mjs` | Nuevos | 6 |
| `scripts/ops/consola-acciones.test.mjs` | Nuevo | 6 |
| `scripts/ops/consola/servidor.mjs`, `paginas.mjs`, `scripts/ops/consola.mjs` | Nuevos | 7 |
| `scripts/ops/consola-servidor.test.mjs` | Nuevo | 7 |
| `scripts/ops/consola/citaagil-consola.service` | Nuevo | 8 |
| `scripts/ops/subir-ops.sh` | Instala y reinicia el servicio | 8 |
| `scripts/ops/backup.sh` | Sube la ficha cifrada | 8 |
| `docs/tecnica/operacion.md` | Sección «Consola del operador» | 9 |

`pnpm test:ops` ya corre `node --test scripts/ops/*.test.mjs`, así que los archivos `scripts/ops/consola-*.test.mjs` entran solos.

---

### Task 1: Contrato (coordinador)

**Requisito:** que el usuario apruebe el texto del «Parche al spec» del diseño. Hasta entonces no se edita el spec.

**Files:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`, `docs/decisions.md`, `docs/superpowers/specs/2026-11-06-consola-operador-design.md`.

- [x] **Step 1:** aplicar los puntos 1 a 4 del «Parche al spec» tal como los aprobó el usuario: D-29 en §1.3, §2.3, la viñeta de §10 y la fila r13 del historial. Cambiar el encabezado `Estado:` a `r13`.
- [x] **Step 2:** fila D-29 en `docs/decisions.md`, con la misma forma que las demás y apuntando a §1.3, §2.3 y §10.
- [x] **Step 3:** en el diseño, cambiar el título de la sección a «Parche al spec (aprobado por el usuario el <fecha>; aplicado en r13)».
- [ ] **Step 4:** `pnpm docs:check` en verde. Commit `docs(spec): consola del operador (D-29, r13)`.

---

### Task 2: `pnpm cli stats --json`

Diseño §4. Criterio 9.

**Files:**
- Create: `src/cli/commands/stats.ts`, `tests/db/cli-stats.test.ts`
- Modify: `src/cli/index.ts`

**Interfaces:**
- Produces: `stats(now?: Date): Promise<Stats>`, con `Stats` como en el diseño §4 (`v: 1`).
- CLI: `cli stats [--json]` imprime una línea de JSON y sale 0. `--json` se acepta por simetría con `check`; la salida es JSON siempre.

- [ ] **Step 1: prueba que falla** (`tests/db/cli-stats.test.ts`). Usa `truncateAll`, `createOwner` y los ayudantes de `tests/helpers/` (`resetScheduling`, `seedPaidReceipt` o los que ya creen salones, eventos, mensajes y documentos). Fija `now` y prepara:
  - un Propietario, más un usuario archivado y un salón archivado;
  - `Company.onboardingConfirmedAt` puesto;
  - dos sesiones con distinto `createdAt`;
  - un evento `HOLD` de mañana y uno `CONFIRMED` de hoy (cuentan como próximos), uno `CONFIRMED` de ayer y uno `CANCELLED` de mañana (no cuentan);
  - un evento creado hace 31 días (no cuenta en `creados30d`);
  - mensajes `SENT`, `ACCEPTED`, `FAILED`, `FAILED_PROVIDER` y `PENDING` de los últimos 30 días, y un `SENT` de hace 40 días;
  - un documento emitido hace 2 días y otro hace 35;
  - un cliente del salón con nombre `Zacarías Únicoapellido` y teléfono `6641234567`.

  Aserciones:

  ```ts
  const r = await stats(now)
  expect(r.v).toBe(1)
  expect(r.usuarios).toEqual({ activos: 1, archivados: 1 })
  expect(r.salones.archivados).toBe(1)
  expect(r.alta).toBe(company.onboardingConfirmedAt!.toISOString())
  expect(r.ultimoInicioSesion).toBe(sesionNueva.createdAt.toISOString())
  expect(r.eventos.proximos).toBe(2)
  expect(r.mensajes30d).toEqual({ enviados: 2, fallidos: 2 })
  expect(r.documentos30d).toBe(1)
  const texto = JSON.stringify(r)
  expect(texto).not.toContain('Zacarías')
  expect(texto).not.toContain('6641234567')
  ```

  Más un caso con la base vacía (sin empresa): `alta` y `ultimoInicioSesion` en `null`, todo en 0 y sin lanzar.

  Correr `pnpm test:db -- cli-stats`. Esperado: falla porque no existe `@/cli/commands/stats`.

- [ ] **Step 2: `src/cli/commands/stats.ts`**

  ```ts
  import { prisma } from '@/lib/db'
  import { instantToLocal } from '@/lib/time'

  /** Diseño de la consola del operador §4. Solo conteos y fechas: nunca datos de los clientes del salón. */
  export type Stats = {
    v: 1
    usuarios: { activos: number; archivados: number }
    salones: { activos: number; archivados: number }
    alta: string | null
    ultimoInicioSesion: string | null
    eventos: { proximos: number; creados30d: number }
    citas30d: number
    mensajes30d: { enviados: number; fallidos: number }
    documentos30d: number
  }

  const DIA_MS = 86_400_000

  export async function stats(now: Date = new Date()): Promise<Stats> {
    const company = await prisma.company.findFirst({
      select: { timeZone: true, onboardingConfirmedAt: true },
    })
    // Sin empresa todavía no hay eventos; la zona solo decide qué es «hoy».
    const hoy = instantToLocal(now, company?.timeZone ?? 'America/Tijuana').date
    const desde = new Date(now.getTime() - 30 * DIA_MS)
    const [ua, ux, va, vx, sesion, proximos, creados, citas, enviados, fallidos, documentos] =
      await Promise.all([
        prisma.user.count({ where: { archivedAt: null } }),
        prisma.user.count({ where: { archivedAt: { not: null } } }),
        prisma.venue.count({ where: { archivedAt: null } }),
        prisma.venue.count({ where: { archivedAt: { not: null } } }),
        prisma.session.findFirst({ orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
        prisma.event.count({ where: { status: { in: ['HOLD', 'CONFIRMED'] }, eventDate: { gte: hoy } } }),
        prisma.event.count({ where: { createdAt: { gte: desde } } }),
        prisma.appointment.count({ where: { createdAt: { gte: desde } } }),
        prisma.outboundMessage.count({
          where: { status: { in: ['SENT', 'ACCEPTED'] }, createdAt: { gte: desde } },
        }),
        prisma.outboundMessage.count({
          where: { status: { in: ['FAILED', 'FAILED_PROVIDER'] }, createdAt: { gte: desde } },
        }),
        prisma.issuedDocument.count({ where: { issuedAt: { gte: desde } } }),
      ])
    return {
      v: 1,
      usuarios: { activos: ua, archivados: ux },
      salones: { activos: va, archivados: vx },
      alta: company?.onboardingConfirmedAt?.toISOString() ?? null,
      ultimoInicioSesion: sesion?.createdAt.toISOString() ?? null,
      eventos: { proximos, creados30d: creados },
      citas30d: citas,
      mensajes30d: { enviados, fallidos },
      documentos30d: documentos,
    }
  }
  ```

  Si un campo del schema se llama distinto (`createdAt` de `Event` o `Appointment`, `archivedAt` de `Venue`), usar el del schema y anotarlo en el reporte. No agregar otros campos al JSON.

- [ ] **Step 3: `src/cli/index.ts`.** Importar `stats`. Agregar el caso antes de `default`:

  ```ts
  case 'stats': {
    console.log(JSON.stringify(await stats()))
    break
  }
  ```

  Agregar `stats` a la lista del mensaje `Uso:`.
- [ ] **Step 4:** la prueba pasa. `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm test:db` en verde.
- [ ] **Step 5:** `docs/tecnica/operacion.md`, en la tabla de comandos de `pnpm cli`: una fila para `stats` («conteos y fechas para la consola del operador; sin datos de los clientes del salón»). `pnpm docs:check`.
- [ ] **Step 6:** commit `feat(cli): stats con conteos para la consola del operador`. En `CHANGELOG.md`, bajo la versión sin publicar, en «Para el operador»: «`pnpm cli stats --json`: conteos para la consola del operador». Regla de semver: MENOR (función nueva, sin migración).

---

### Task 3: Base de la consola: configuración, `.env` y HTML

Diseño §1 y §6.

**Files:**
- Create: `scripts/ops/consola/config.mjs`, `scripts/ops/consola/envfile.mjs`, `scripts/ops/consola/html.mjs`
- Test: `scripts/ops/consola-base.test.mjs`

**Interfaces:**
- `config(env?) → Config`: lanza un error si la dirección no es de loopback o el puerto es inválido.
- `leerEnv(texto) → objeto` con las claves de `CLAVES`, y solo esas.
- `esc(valor) → string` para escapar HTML.
- `hostPermitido(host, puerto) → boolean`.
- `origenPermitido(origin, puerto) → boolean`.

- [ ] **Step 1: prueba que falla**

  ```js
  // scripts/ops/consola-base.test.mjs
  import { test } from 'node:test'
  import assert from 'node:assert/strict'
  import { config } from './consola/config.mjs'
  import { leerEnv, CLAVES } from './consola/envfile.mjs'
  import { esc, hostPermitido, origenPermitido } from './consola/html.mjs'

  test('config: loopback y puerto', () => {
    assert.equal(config({}).puerto, 3099)
    assert.equal(config({}).direccion, '127.0.0.1')
    assert.throws(() => config({ CONSOLA_DIRECCION: '0.0.0.0' }), /loopback/)
    assert.throws(() => config({ CONSOLA_DIRECCION: '2.24.197.198' }), /loopback/)
    assert.throws(() => config({ CONSOLA_DIRECCION: '::1' }), /loopback/)
    assert.throws(() => config({ CONSOLA_PUERTO: '80' }), /CONSOLA_PUERTO/)
    assert.throws(() => config({ CONSOLA_CADA_MS: 'x' }), /CONSOLA_CADA_MS/)
    assert.throws(() => config({ CONSOLA_CADA_MS: '500' }), /CONSOLA_CADA_MS/)
  })

  test('leerEnv: solo la lista cerrada, sin comillas', () => {
    const env = leerEnv(
      [
        'APP_URL="https://salonpedro.com"',
        'WEB_PORT=3101',
        'PLAN=max',
        'POSTGRES_PASSWORD=secreto',
        'BETTER_AUTH_SECRET=otro',
        '# comentario',
        'MAX_USERS = 20',
      ].join('\n'),
    )
    assert.deepEqual(env, { APP_URL: 'https://salonpedro.com', WEB_PORT: '3101', PLAN: 'max', MAX_USERS: '20' })
    assert.ok(!CLAVES.some((c) => /PASSWORD|SECRET|TOKEN|KEY/.test(c)))
  })

  test('esc', () => {
    assert.equal(esc('<a href="x">\'&'), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;')
    assert.equal(esc(null), '')
  })

  test('host y origen', () => {
    assert.ok(hostPermitido('localhost:3099', 3099))
    assert.ok(hostPermitido('127.0.0.1:3099', 3099))
    assert.ok(!hostPermitido('evil.com', 3099))
    assert.ok(!hostPermitido('localhost:3098', 3099))
    assert.ok(!hostPermitido(undefined, 3099))
    assert.ok(origenPermitido('http://localhost:3099', 3099))
    assert.ok(!origenPermitido('https://evil.com', 3099))
    assert.ok(!origenPermitido(undefined, 3099))
    assert.ok(!origenPermitido('null', 3099))
  })
  ```

  Correr `node --test scripts/ops/consola-base.test.mjs`. Esperado: falla al importar.

- [ ] **Step 2: los tres módulos**

  ```js
  // scripts/ops/consola/config.mjs
  import { fileURLToPath } from 'node:url'
  // Sin ::1: `hostPermitido` solo acepta localhost y 127.0.0.1 (revisión 2026-11-06).
  const LOOPBACK = ['127.0.0.1', 'localhost']
  // Un valor malo daría NaN, y setInterval con NaN corre cada ~1 ms.
  const cadaMs = (v) => {
    const n = Number(v ?? 300_000)
    if (!Number.isInteger(n) || n < 10_000) throw new Error(`CONSOLA_CADA_MS inválido: ${v}`)
    return n
  }
  /** Rutas y puerto de la consola (diseño §1). Todo se puede cambiar por variable para las pruebas. */
  export function config(env = process.env) {
    const direccion = env.CONSOLA_DIRECCION ?? '127.0.0.1'
    if (!LOOPBACK.includes(direccion)) throw new Error(`la consola solo escucha en loopback, no en ${direccion}`)
    const puerto = Number(env.CONSOLA_PUERTO ?? 3099)
    if (!Number.isInteger(puerto) || puerto < 1024 || puerto > 65535) throw new Error(`CONSOLA_PUERTO inválido: ${env.CONSOLA_PUERTO}`)
    return {
      direccion,
      puerto,
      ops: env.CITAAGIL_OPS ?? fileURLToPath(new URL('..', import.meta.url)),
      estado: env.CITAAGIL_ESTADO ?? '/var/lib/citaagil/estado',
      logs: env.CITAAGIL_LOGS ?? '/var/log/citaagil',
      fichas: env.CONSOLA_FICHAS ?? '/etc/citaagil/consola/clientes.json',
      trabajo: env.CONSOLA_TRABAJO ?? '/var/lib/citaagil/consola/trabajo.json',
      registro: env.CITAAGIL_REGISTRO ?? 'ghcr.io/parzival2103/citaagil',
      zona: 'America/Monterrey',
      cadaMs: cadaMs(env.CONSOLA_CADA_MS),
    }
  }
  ```

  ```js
  // scripts/ops/consola/envfile.mjs
  /** Las únicas claves del .env que la consola lee (diseño §6). Nunca agregar secretos. */
  export const CLAVES = ['APP_URL', 'WEB_PORT', 'APP_VERSION', 'APP_MODE', 'PLAN', 'MAX_VENUES', 'MAX_USERS']
  export function leerEnv(texto) {
    const out = {}
    for (const linea of texto.split('\n')) {
      const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(linea)
      if (!m || !CLAVES.includes(m[1])) continue
      out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
    }
    return out
  }
  ```

  ```js
  // scripts/ops/consola/html.mjs
  const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
  export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ENT[c])
  export const hostPermitido = (host, p) => host === `localhost:${p}` || host === `127.0.0.1:${p}`
  export const origenPermitido = (o, p) => o === `http://localhost:${p}` || o === `http://127.0.0.1:${p}`
  ```

- [ ] **Step 3:** la prueba pasa. `pnpm test:ops` en verde.
- [ ] **Step 4:** commit `feat(ops): base de la consola del operador`.

---

### Task 4: Métricas por instalación

Diseño §2. Criterios 1 y 6.

**Files:**
- Create: `scripts/ops/consola/metricas.mjs`
- Test: `scripts/ops/consola-metricas.test.mjs`

**Interfaces:**
- `listarInstalaciones(deps) → Promise<{ dir, etiqueta }[]>`. Corre `bash -c 'source "$1/lib/comun.sh"; mapfile -t ds < <(instalaciones); for d in "${ds[@]}"; do printf "%s\t%s\n" "$d" "$(etiqueta "$d")"; done' _ <ops>` con el `CITAAGIL_ROOT` y el `CITAAGIL_EXTRA` del entorno. No se reimplementa la lista.
- `fila(datos, ahora) → Fila` es **pura**. `datos` trae `{ dir, etiqueta, env, health, check, stats, estados, respaldo, ensayo, ramMb }`, y cualquiera de ellos puede ser `{ error: '…' }`. La `Fila` trae:
  - columnas listas para pintar;
  - `problemas: string[]`, que van a Avisos.
- `recolectar(inst, deps) → Promise<datos>`: cada fuente con su propio tope y su propio `try`. Una fuente que falla deja `{ error }` y nunca rechaza la promesa.
- `deps = { ejecutar(cmd, args, { timeoutMs, env }) → { code, stdout, stderr }, leer(ruta), listar(dir), mtimeMs(ruta), http(url, timeoutMs) → { status, json } }`. Así las pruebas no tocan Docker.

Fuentes de `recolectar`:

| Dato | Cómo |
|---|---|
| `env` | `leerEnv(leer(dir + '/.env'))` |
| `health` | `http('http://127.0.0.1:' + env.WEB_PORT + '/api/health', 3000)`. El cuerpo vale también con 503. |
| `check`, `stats` | `ejecutar('bash', ['-c', 'source "$1/lib/comun.sh"; cd "$2" && dc exec -T web sh -c "pnpm -s cli $3 --json"', '_', ops, dir, 'check'\|'stats'], { timeoutMs: 20000 })`. Se toma la última línea de stdout que parsee como JSON, con salida 0 o 2. Si ninguna parsea, por ejemplo con una versión sin `stats`: `{ error: 'sin dato' }`. |
| `estados` | archivos de `estado/` que empiezan con `<etiqueta>.`. Su contenido es `falla <desde> <último>` u `ok …`; quedan los que dicen `falla`, con su sufijo (`web`, `resp`, `subida`, …) y `desde`. |
| `respaldo` | `mtimeMs` de `<dir>/backups/ULTIMO_LOCAL` y de `<dir>/backups/ULTIMA_SUBIDA`. Si no existen, `null`. |
| `ensayo` | la última línea de `<logs>/ensayos.log` cuyo segundo campo es la etiqueta o el nombre de la carpeta (las líneas viejas usan la carpeta): `{ fecha, resultado: 'bien'\|'FALLA', min }` |
| `ramMb` | `dc ps -q` en la carpeta, después `docker stats --no-stream --format '{{.MemUsage}}' <ids…>`. Suma la parte antes de `/` en MiB (`GiB` × 1024, `KiB` / 1024). |

Reglas de `fila` para `problemas`:
- `health` con error o `status` distinto de `ok` → `«<etiqueta>: caída»` o `«<etiqueta>: degradada»`.
- Cada estado en falla → `«<etiqueta>: falla abierta <sufijo> desde <hora>»`.
- Respaldo local o subida con más de 26 h (93 600 000 ms, el mismo umbral que `healthcheck.sh`), o sin marca → `«<etiqueta>: respaldo local atrasado»` o `«… subida atrasada»`.
- `check.problems` → uno por elemento, con la etiqueta delante.
- `ensayo.resultado === 'FALLA'` → `«<etiqueta>: el último ensayo falló (<fecha>)»`.
- `stats` con `v` distinta de 1 → las columnas de `stats` en «—», **sin problema**: es lo esperado mientras no llegue la versión.

- [ ] **Step 1: prueba que falla** (`scripts/ops/consola-metricas.test.mjs`):
  - `fila` con todo bien: `problemas` vacío. Usuarios `4 / 20`, salones `2 / 5` (de `stats` y `env`), versión de `health`.
  - `fila` con `stats: { error: 'sin dato' }`: columnas de stats en `—`, sin problemas por eso, y el resto de la fila completo.
  - `fila` con `health` 503 `degraded`, estado `resp` en falla, subida de hace 27 h y ensayo `FALLA`: cuatro problemas con la etiqueta.
  - `recolectar` con `deps` dobles en el que `ejecutar` lanza un error para `check`: `check` queda `{ error }`, `stats` y `health` se llenan, y la promesa resuelve.
  - `recolectar` con un `.env` que trae `POSTGRES_PASSWORD`: `JSON.stringify(datos)` no contiene el valor.
  - `listarInstalaciones` real contra un `CITAAGIL_ROOT` temporal con `c1/.env`, `_ensayo-c1/.env` y un `CITAAGIL_EXTRA` con `.env`. Devuelve `c1` y `staging`, sin `_ensayo-c1`. Necesita bash ≥ 4; en macOS se salta con `test.skip` si `bash --version` es 3.x, igual que la suite de shell.

  Correr `node --test scripts/ops/consola-metricas.test.mjs`. Esperado: falla al importar.

- [ ] **Step 2:** implementar `metricas.mjs` según las tablas. `fila` no hace E/S y recibe `ahora` (ms).
- [ ] **Step 3:** la prueba pasa. `pnpm test:ops` en verde.
- [ ] **Step 4:** commit `feat(ops): métricas de cada instalación para la consola`.

---

### Task 5: Ficha del cliente y avisos

Diseño §5. Criterios 7 y 8.

**Files:**
- Create: `scripts/ops/consola/fichas.mjs`
- Test: `scripts/ops/consola-fichas.test.mjs`

**Interfaces:**
- `validarFicha(campos) → { ok: true, ficha } | { ok: false, error }`. `campos` es el formulario plano: `nombre`, `telefono`, `correo`, `plan`, `precio`, `pruebaHasta`, `dia`, `pagadoHasta`, `notas`.
- `hoyEn(zona, ahora = new Date()) → 'AAAA-MM-DD'`, con `Intl.DateTimeFormat('en-CA', { timeZone: zona, … })`.
- `diasEntre(a, b) → número`, con fechas `AAAA-MM-DD` y `Date.UTC`.
- `avisosFicha(cliente, ficha, hoy) → string[]`.
- `leerFichas(ruta) → objeto`: `{}` si no existe; lanza un error si el JSON está roto, y no lo pisa.
- `guardarFichas(ruta, todas)`: crea la carpeta con modo 700, escribe `<ruta>.tmp-<pid>` con modo 600 y lo renombra.

Reglas de `validarFicha`:
- Recorta espacios.
- Topes de largo: `nombre` 120, `telefono` 30, `correo` 200, `plan` 40, `precio` 60, `notas` 5000.
- `correo` vacío o con forma `algo@algo.algo`.
- `pruebaHasta` y `pagadoHasta` vacías o fechas válidas: `2026-02-30` es inválida.
- `dia` vacío o un entero de 1 a 28.
- Devuelve `{ contacto: { nombre, telefono, correo }, trato: { plan, precio }, pruebaHasta, cobro: { dia, pagadoHasta }, notas }`. Los campos vacíos quedan como `''`, y `dia` como `null`.

`avisosFicha`:
- `pruebaHasta` < hoy → «La prueba de <c> venció el <fecha>».
- Si es hoy → «La prueba de <c> vence hoy».
- Si faltan de 1 a 7 días → «La prueba de <c> vence en N día(s) (<fecha>)».
- `cobro.pagadoHasta` < hoy → «Cobro de <c> vencido desde el <fecha>».

- [ ] **Step 1: prueba que falla:**
  - validaciones de cada regla, incluida `2026-02-30`;
  - `avisosFicha` con hoy fijo `2026-11-06` y prueba al `2026-11-06`, `2026-11-07`, `2026-11-13`, `2026-11-14` y `2026-11-05`;
  - cobro al `2026-11-05`;
  - `hoyEn('America/Monterrey', new Date('2026-11-07T05:30:00Z'))` es `2026-11-06`;
  - `guardarFichas` y `leerFichas` de ida y vuelta en un temporal, con el modo del archivo igual a `0o600`;
  - `leerFichas` de un JSON roto lanza un error y el archivo sigue igual.
- [ ] **Step 2:** implementar `fichas.mjs`.
- [ ] **Step 3:** la prueba pasa. `pnpm test:ops` en verde.
- [ ] **Step 4:** commit `feat(ops): ficha de clientes de la consola`.

---

### Task 6: Acciones y trabajos

Diseño §3. Criterios 4 y 5.

**Files:**
- Create: `scripts/ops/consola/acciones.mjs`, `scripts/ops/consola/trabajos.mjs`
- Test: `scripts/ops/consola-acciones.test.mjs`

**Interfaces de `acciones.mjs`:**
- Validadores, copiados de `scripts/ops/lib/alta.sh`. Si difieren, manda `alta.sh`, y se anota en el reporte:
  - `CLIENTE = /^[a-z0-9][a-z0-9-]{0,22}[a-z0-9]$/`, sin `citaagil*` ni `staging*` para el alta;
  - `DOMINIO = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/`;
  - `VERSION = /^(\d+\.\d+\.\d+|main-[0-9a-f]{7})$/`;
  - `PLAN = /^(starter|plus|max)$/`;
  - `SALONES = /^\d{1,2}$/` o vacío;
  - `CORREO` como en la ficha;
  - `NOMBRE`: de 1 a 120 caracteres, sin saltos de línea.
- `armar(accion, campos, ctx) → { ok: true, pasos: Paso[] } | { ok: false, error }`, con `Paso = { script, args, largo: boolean, secreto: boolean }` y `ctx = { ops, registro, instalaciones }`. Para acciones sobre una instalación que ya existe, `ctx.instalaciones` da su `dir` por etiqueta. **El `dir` nunca sale del formulario.**

  | `accion` | Pasos |
  |---|---|
  | `alta-simular` | `alta-remote.sh --dry-run --operador consola [--alias d]… <cliente> <dominio> <registro>:<versión> <plan> <salones\|-> <correo> <nombre>`, con `largo: false` |
  | `alta` | el mismo sin `--dry-run`, con `largo: true`; después `enlace-propietario.sh <cliente> <correo> consola`, con `secreto: true` |
  | `actualizar` | `upgrade-remote.sh <dir> <registro>:<versión> <versión>`, con `largo: true` |
  | `enlace` | `enlace-propietario.sh <cliente> <correo> consola`, con `secreto: true` |
  | `dominio` | `dominio-remote.sh [--alias] --operador consola <cliente> <dominio>`, con `largo: true` |

  Los alias del alta llegan en un campo de texto, uno por línea, y cada uno se valida con `DOMINIO`. El script es la ruta absoluta `<ops>/<script>`.
- `comoTexto(paso) → string`: el comando para la pantalla de revisión, con cada argumento entre comillas simples si hace falta. Es **solo para mostrar**; nunca se ejecuta.
- `significado(script, code) → string`, según la cabecera de cada script:
  - `alta-remote.sh`: 0 lista · 2 uso · 3 se detuvo sin cambiar nada · 4 falló a medias, volver a correr;
  - `upgrade-remote.sh`: 0 actualizado · 3 sin cambios · 4 falló y volvió · 5 falló tras reabrir · 6 no pudo volver o no pudo cerrar el mantenimiento;
  - `dominio-remote.sh`: 0 listo · 2 uso · 3 sin cambios · 4 falló a medias · 5 se volvió al `.env` anterior;
  - `enlace-propietario.sh`: 0 listo · 2 no existe la instalación;
  - cualquier otro código: «código N».

**Interfaces de `trabajos.mjs`:**
- `class Trabajos` con `{ rutaEstado, dirLogs, spawn = child_process.spawn, alerta, ahora }`.
  - `enCurso() → Trabajo | null`. Lee `trabajo.json` y comprueba que el pid siga vivo con `process.kill(pid, 0)`. Si el pid ya no existe, lee el código de salida de la bitácora (última línea `SALIDA <n>`), archiva el trabajo en `historial` y devuelve `null`.
  - `lanzar(accion, cliente, pasos) → Trabajo`. Lanza un error `'ocupado'` si hay uno en curso. Los pasos se corren en orden, y si uno sale con un código distinto de 0 no corre el siguiente.
    - Un paso `largo` se lanza así:

      ```js
      spawn('bash', ['-c', '"$@"; echo "SALIDA $?"', '_', script, ...args], {
        detached: true,
        stdio: ['ignore', fd, fd],
        env: { ...process.env, OPERATOR: 'consola' },
      })
      ```

      Después `unref()`. `fd` es la bitácora abierta en modo append. Así el trabajo sobrevive al reinicio de la consola, y la bitácora termina con `SALIDA <n>`.
    - Un paso `secreto` se corre al terminar bien el anterior, con `stdio: ['ignore', 'pipe', 'pipe']`. Su salida se guarda **solo en memoria**, en `trabajo.secreto`, y en la bitácora se escribe `enlace generado (no se guarda)` o `enlace: falló (código N)`, sin la salida.
  - `trabajo.json` = `{ id, accion, cliente, pid, bitacora, inicio, pendientes }`, donde `pendientes` son los pasos que faltan. Se escribe con temporal y renombre. El paso que sigue a uno `largo` lo lanza quien detecta que el pid terminó con `SALIDA 0`: `enCurso()`, llamado por la página y por el ciclo de cada minuto. Así, si la consola se reinició en medio de un alta, la consola nueva genera el enlace al terminar el alta.
  - `simular(paso, timeoutMs = 120_000) → { code, salida }`: corre un paso no `largo` (la simulación del alta) con la salida en memoria. No toma el turno de trabajo, pero lanza `'ocupado'` si hay uno en curso: la simulación lee el mismo estado que el alta cambiaría.
  - `historial(n = 20)`: lee los nombres de `dirLogs` (`<AAAAMMDDTHHMMSSZ>-<accion>-<cliente>.log`) y la última línea `SALIDA` de cada uno.
  - `vigilarTope(ms = 30 * 60_000)`: si el trabajo en curso pasa el tope, una sola vez llama `alerta('FALLA consola: <accion> <cliente> lleva más de 30 min')` y lo marca `tarde: true`. **No lo mata.**

- [x] **Step 1: prueba que falla** (`scripts/ops/consola-acciones.test.mjs`), con scripts dobles en un temporal (`alta-remote.sh`, `enlace-propietario.sh`, …) que anotan sus argumentos e imprimen algo. El doble de `enlace-propietario.sh` imprime `Enlace de un solo uso (30 min): https://x/restablecer?token=SECRETO123`. Casos:
  - `armar('alta-simular', …)` da exactamente los argumentos de la tabla, con `--alias` por cada línea.
  - Nombre `staging-x`, `Salon`, dominio `https://x.com` o `x.com/`, versión `1.0` y un plan inválido → `{ ok: false }` con el motivo.
  - Un nombre con `; rm -rf /` es rechazado, y `comoTexto` de un argumento con espacio lo pone entre comillas.
  - `armar('actualizar', { cliente: 'nadie' })` → `{ ok: false }`. Con `cliente: 'c1'` toma el `dir` de `ctx.instalaciones`, aunque el formulario traiga un `dir`.
  - `lanzar('alta', …)`: corren los dos pasos, `trabajo.secreto` contiene `SECRETO123`, la bitácora **no** contiene `SECRETO123` y termina en `SALIDA 0`.
  - Con un trabajo largo en curso (un doble que duerme 2 s), un segundo `lanzar` lanza `'ocupado'`.
  - Un objeto `Trabajos` **nuevo**, que simula el reinicio, sobre el mismo `trabajo.json` también ve el trabajo en curso. Al terminar el doble, `enCurso()` da `null` y `historial()` lo muestra con su código.
  - Un paso largo que sale 4 no corre el paso secreto, y `significado('alta-remote.sh', 4)` dice «falló a medias, volver a correr».
  - `vigilarTope` con `ahora` adelantado llama `alerta` una vez y no mata el proceso.
- [x] **Step 2:** implementar los dos módulos.
- [x] **Step 3:** la prueba pasa. `pnpm test:ops` en verde.
- [x] **Step 4:** commit `feat(ops): acciones y trabajos de la consola`.

---

### Task 7: Servidor y páginas

Diseño §2, §3 y §6. Criterios 1, 3, 4 y 5.

**Files:**
- Create: `scripts/ops/consola/servidor.mjs`, `scripts/ops/consola/paginas.mjs`, `scripts/ops/consola.mjs`
- Test: `scripts/ops/consola-servidor.test.mjs`

**Interfaces:**
- `crearServidor({ cfg, metricas, fichas, trabajos, acciones, token }) → http.Server`. Cada dependencia se puede inyectar para las pruebas. `token` = `randomBytes(32).toString('hex')` al arrancar.
- `scripts/ops/consola.mjs` arranca así:
  1. `config()`;
  2. el ciclo de métricas: `listarInstalaciones`, luego `recolectar` de 2 en 2 y `fila`, cada `cfg.cadaMs` y con «Actualizar ahora»;
  3. `trabajos.vigilarTope` cada minuto;
  4. `listen(cfg.puerto, cfg.direccion)`.

  Escribe a stdout `consola en http://<dirección>:<puerto>`, y en un error de arranque sale con 1.

Rutas:

| Método y ruta | Hace |
|---|---|
| `GET /` | Avisos (de las filas y de las fichas), tabla, trabajo en curso, últimos trabajos, formulario de alta. Por instalación, un `<details>` con su ficha, su formulario y las acciones. |
| `POST /actualizar` | Pide una toma nueva de métricas y redirige a `/` (303). |
| `POST /revisar` | `armar` la acción. Para `alta`, corre antes `alta-simular` en memoria y muestra su salida. Pinta la pantalla de revisión: comandos con `comoTexto`, campos repetidos como `hidden`, botón «Ejecutar». Con error, vuelve al formulario con el motivo. |
| `POST /ejecutar` | Vuelve a validar con `armar` (no confía en la revisión), `trabajos.lanzar` y redirige a `/trabajo/<id>` (303). Si está ocupado, la página dice cuál y enlaza a él. |
| `GET /trabajo/<id>` | La bitácora escapada, en `<pre>`, y el significado del código. Mientras corre, `<meta http-equiv="refresh" content="2">`. Si hay `secreto` y es el trabajo recién terminado, lo muestra **una vez** con «Cópialo ahora: no se guarda» y lo borra de memoria. |
| `POST /ficha/<cliente>` | `validarFicha`, mezcla, `guardarFichas` y redirige a `/`. `<cliente>` pasa antes por `CLIENTE` (Task 6) y debe ser la etiqueta de una instalación de la lista, o el cliente que crea el alta; si no, 404 sin tocar el archivo. Las fichas se guardan con `Object.hasOwn` y nunca con una clave que no pasó esa regla, para que un nombre como `__proto__` no altere el objeto. |
| Cualquier otra | 404 |

Antes de cualquier ruta:
1. `hostPermitido(req.headers.host)`; si no, 403.
2. En `POST`: `origenPermitido(req.headers.origin)` y el campo `token` igual al del servidor, con `crypto.timingSafeEqual`. Si no, 403 **sin leer más ni ejecutar nada**.
3. El cuerpo es `application/x-www-form-urlencoded`, con un tope de 64 KB (si se pasa, 413).
4. Encabezados en toda respuesta:
   - `Cache-Control: no-store`
   - `X-Frame-Options: DENY`
   - `Content-Security-Policy: default-src 'none'; form-action 'self'; frame-ancestors 'none'`
   - `Content-Type: text/html; charset=utf-8`

`paginas.mjs`:
- Solo funciones que devuelven texto HTML, sin CSS, sin JavaScript y sin atributos `style`.
- Todo valor pasa por `esc`.
- Cada `<form method="post">` lleva `<input type="hidden" name="token">`.
- La tabla usa `<table>`, `<th>` y `<td>`; la ficha y las acciones, `<details>` y `<summary>`.
- `<html lang="es">`, `<meta charset="utf-8">` y `<title>Consola Cita Ágil</title>`.

- [ ] **Step 1: prueba que falla** (`scripts/ops/consola-servidor.test.mjs`). Levanta `crearServidor` en el puerto 0 con métricas fijas, fichas en un temporal y los `Trabajos` de la Task 6 con scripts dobles. Hace peticiones con `fetch` y fija los encabezados `Host` y `Origin` con un `http.request` propio, porque `fetch` no deja cambiar `Host`. Casos:
  - `GET /` con `Host: localhost:<p>` → 200, contiene la etiqueta de cada fila y la hora de la toma, trae los cuatro encabezados de seguridad y **no** contiene `<style`, `<script` ni `style=`.
  - `GET /` con `Host: evil.com` → 403.
  - `POST /ejecutar` sin token, con un token malo, sin `Origin` o con `Origin: https://evil.com` → 403, y el doble no se llamó.
  - `POST /revisar` de un alta válida → 200, contiene la salida del doble de la simulación y el comando, y el doble de alta real **no** se llamó.
  - `POST /ejecutar` de esa alta → 303 a `/trabajo/<id>`. Al terminar, `GET /trabajo/<id>` muestra `SECRETO123` una vez, y un segundo `GET` ya no. La bitácora en disco no lo contiene.
  - Un segundo `POST /ejecutar` mientras corre otro → la página dice que hay un trabajo en curso, y el doble no se llamó otra vez.
  - `POST /ficha/c1` con `pruebaHasta` dentro de 3 días → 303, y `GET /` muestra el aviso en Avisos.
  - `POST /ficha/__proto__`, `POST /ficha/nadie` y `POST /ficha/C1` → 404, y el archivo de fichas queda igual byte por byte.
  - Un valor con `<script>` en la ficha se pinta escapado.
  - Un cuerpo de 70 KB → 413.
- [ ] **Step 2:** implementar `servidor.mjs`, `paginas.mjs` y `consola.mjs`.
- [ ] **Step 3:** la prueba pasa. `pnpm test:ops` en verde.
- [ ] **Step 4: revisión a mano en local.** Levantar la consola con todo apuntando a temporales y scripts dobles:

  ```bash
  CITAAGIL_ROOT=<tmp>/srv CITAAGIL_EXTRA=<tmp>/staging CITAAGIL_ESTADO=<tmp>/estado CITAAGIL_LOGS=<tmp>/log CONSOLA_FICHAS=<tmp>/clientes.json CONSOLA_TRABAJO=<tmp>/trabajo.json node scripts/ops/consola.mjs
  ```

  Abrirla en el navegador integrado: la página se lee sin estilos, y el alta, la revisión, el trabajo y la ficha funcionan. Anotar en el reporte lo que se vio.
- [ ] **Step 5:** commit `feat(ops): servidor y páginas de la consola`.

---

### Task 8: Servicio, `subir-ops.sh` y respaldo de la ficha

Diseño §1, §3 y §5. Criterios 2, 5 y 7.

**Files:**
- Create: `scripts/ops/consola/citaagil-consola.service`
- Modify: `scripts/ops/subir-ops.sh`, `scripts/ops/backup.sh`
- Test: `scripts/ops/tests/` (una prueba nueva o una ampliación de la de `backup.sh`, si existe)

- [ ] **Step 1: la unidad.** `@NODE@` se reemplaza al instalar:

  ```ini
  # scripts/ops/consola/citaagil-consola.service — la instala subir-ops.sh; no editar en el servidor.
  [Unit]
  Description=Consola del operador de Cita Ágil (127.0.0.1:3099)
  After=network-online.target docker.service

  [Service]
  ExecStart=@NODE@ /opt/citaagil/ops/scripts/ops/consola.mjs
  Restart=on-failure
  # Los trabajos largos (alta, actualización) siguen si la consola se reinicia: no matar el grupo.
  KillMode=process
  Environment=CONSOLA_DIRECCION=127.0.0.1 CONSOLA_PUERTO=3099

  [Install]
  WantedBy=multi-user.target
  ```

- [ ] **Step 2: `subir-ops.sh`.** Después de copiar los scripts y el cron, en el mismo `ssh`:

  ```bash
  n="$(command -v node)" || { echo "falta node en el servidor: la consola no se instala" >&2; exit 1; }
  sed "s|@NODE@|$n|" /opt/citaagil/ops/scripts/ops/consola/citaagil-consola.service > /etc/systemd/system/citaagil-consola.service
  mkdir -p /etc/citaagil/consola /var/lib/citaagil/consola /var/log/citaagil/consola
  chmod 700 /etc/citaagil/consola
  systemctl daemon-reload && systemctl enable citaagil-consola >/dev/null && systemctl restart citaagil-consola
  ```

  Ajustar las comillas del `ssh` remoto al estilo que ya tiene el script. La salida final agrega `consola en 127.0.0.1:3099`. Si `node` falta, el script avisa y sale con un código distinto de 0, pero los scripts y el cron ya quedaron copiados.
- [ ] **Step 3: `backup.sh --todos`.** Al final del recorrido, si existe `${CONSOLA_FICHAS:-/etc/citaagil/consola/clientes.json}`:

  ```bash
  if rclone copyto "$F" "cifrado:_consola/clientes.json"; then marcar _consola.ficha ok "" "OK consola: ficha de clientes en el hosting"
  else marcar _consola.ficha falla "FALLA consola: no se pudo subir la ficha de clientes" ""; rc=1; fi
  ```

  Usar la misma configuración de `rclone` que las demás subidas del script. Prueba en `bash:5` con un doble de `rclone`: con el archivo presente se llama `copyto` con esos argumentos; sin él no se llama; si el doble falla, queda el estado `_consola.ficha` en `falla`. El nombre empieza con `_` porque ningún cliente puede llamarse así (`validar_cliente`): con `consola.ficha`, un cliente llamado `consola` mostraría esa falla como suya en la tabla.
- [ ] **Step 4:** `shellcheck` sin avisos y `bash scripts/ops/tests/run.sh` en `bash:5` en verde.
- [ ] **Step 5:** commit `feat(ops): servicio de la consola y respaldo de la ficha`.

---

### Task 9: Documentación

**Files:** `docs/tecnica/operacion.md`.

- [ ] **Step 1:** sección «Consola del operador», con:
  - para qué sirve;
  - cómo abrirla (`ssh -L 3099:localhost:3099 lebytek-vps`, luego `http://localhost:3099`);
  - qué muestra cada columna y de dónde sale;
  - las cuatro acciones con su paso de revisión;
  - que el enlace del Propietario se ve una vez;
  - dónde quedan las bitácoras, la ficha y su respaldo (`cifrado:_consola/clientes.json`);
  - que reiniciar la consola no corta un trabajo;
  - qué hacer si `node` falta o el servicio no arranca (`systemctl status citaagil-consola`, `journalctl -u citaagil-consola`).
- [ ] **Step 2:** en la tabla de scripts, una fila para `consola.mjs`, más la nota de que `subir-ops.sh` ahora instala el servicio.
- [ ] **Step 3:** `pnpm docs:check` y `prettier --check` del archivo en verde. Commit `docs(ops): consola del operador`.

---

### Task 10: Puerta y prueba real en el VPS

Todos los criterios. La corre el ejecutor con el usuario.

- [ ] **Step 1: puerta local.** `pnpm typecheck`, `pnpm lint`, `pnpm test:ops`, `pnpm docs:check` y `shellcheck scripts/ops/*.sh` en verde. Abrir el PR con la etiqueta `ops`; esperar CI en verde y la fusión del usuario.
- [ ] **Step 2: subir.** Desde `main` actualizado, `scripts/ops/subir-ops.sh --host lebytek-vps`. Comprobar:
  - `systemctl is-active citaagil-consola` da `active`;
  - `ss -ltn | grep 3099` muestra solo `127.0.0.1:3099`;
  - desde la Mac, `curl -m 5 http://2.24.197.198:3099` no conecta (criterio 2).
- [ ] **Step 3: vista.** Abrir el túnel y la página. Hay una fila por instalación, con staging. Si staging corre una imagen sin `stats`, sus columnas dicen «—» y la fila está completa (criterio 6). Anotar la hora de la toma.
- [ ] **Step 4: seguridad.** Con el túnel abierto, `curl -X POST -H 'Origin: https://evil.com' -d token=x http://localhost:3099/ejecutar` da 403, igual que con `-H 'Host: evil.com'` (criterio 3).
- [ ] **Step 5: alta de prueba.**
  1. Alta de `prueba-consola` en `prueba-consola.citaagil.com`, plan `starter`, con el correo del usuario.
  2. La revisión muestra la simulación con su puerto.
  3. «Ejecutar» crea la instalación, y la página del trabajo muestra el enlace una vez.
  4. `grep -c restablecer /var/log/citaagil/consola/*prueba-consola*` da 0.
  5. El usuario abre el enlace y entra (criterio 4).
- [ ] **Step 6: un trabajo a la vez.** Mientras corre la actualización del paso 7, intentar otra acción: la página la rechaza. Reiniciar el servicio en medio (`systemctl restart citaagil-consola`): la actualización sigue, termina, y la consola la muestra con su resultado (criterio 5).
- [ ] **Step 7: actualizar** `prueba-consola` a otra versión publicada (o a la misma `main-<sha7>` de staging, que debe dar «sin cambios»). Anotar el código y su significado.
- [ ] **Step 8: dominio.** Agregar el alias `prueba-consola2.citaagil.com`, que debe redirigir con 301 al canónico.
- [ ] **Step 9: ficha.**
  1. Llenar la ficha de `prueba-consola` con una prueba que vence en 3 días y un cobro vencido. Los dos avisos aparecen (criterio 8).
  2. Reiniciar el servicio: la ficha sigue.
  3. Correr `backup.sh --todos` en el VPS: `rclone ls cifrado:_consola` muestra `clientes.json` (criterio 7).
- [ ] **Step 10: limpieza (baja manual).** Con el usuario:
  1. `docker compose --profile prod down -v` en `/srv/citaagil/prueba-consola`;
  2. borrar la carpeta;
  3. `clpctl site:delete` de los dos dominios;
  4. quitar la línea de `vigia.ini`;
  5. quitar la entrada de la ficha.

  Anotar en el reporte cada comando corrido.
- [ ] **Step 11:** el coordinador registra el cierre en `docs/status.md` con lo **verificado** en esta sesión.
