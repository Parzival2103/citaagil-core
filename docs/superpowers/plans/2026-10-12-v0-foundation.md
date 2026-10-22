# V0 Fundamentos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar un repositorio ejecutable, probado contra PostgreSQL real y desplegable como instalación vacía, con autenticación, permisos por salón, librerías de dinero/tiempo, esquema base con exclusión de rangos, idempotencia, auditoría, worker pg-boss transaccional, CLI de operación y CI; sin funcionalidad de negocio todavía (clientes, eventos y pagos llegan en V1–V3).

**Architecture:** Next.js 16 App Router (`src/app`) como única aplicación web; librerías transversales en `src/lib`; módulos de dominio en `src/modules`; casos de uso en `src/usecases`; worker pg-boss y CLI en `src/jobs` y `src/cli` ejecutados con `tsx` desde el mismo código e imagen. Las invariantes críticas se declaran en SQL versionado por Prisma Migrate. Las pruebas de base de datos corren contra un PostgreSQL de Docker Compose, el mismo que usa CI.

**Tech Stack:** Node 24 · pnpm 12.11.2 · TypeScript 5.9.3 · Next.js 16.4.2 · React 19.3.0 · Prisma 7.10.0 (`prisma`, `@prisma/client`, `@prisma/adapter-pg`) · pg 8.23.1 · PostgreSQL 16 + btree_gist · Better Auth 1.7.7 + `@better-auth/prisma-adapter` 1.7.7 · pg-boss 12.37.1 · Zod 4.6.7 · date-fns 4.4.0 + @date-fns/tz 1.5.0 · Tailwind 4.3.3 + shadcn 4.21.4 · Vitest 5.0.4 · tsx.  
(Nota: V0 se andamió con `create-next-app@16.4.0`; el pin actual tras la subida de seguridad 2026-10-22 es **16.4.2**.)

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r4). Secciones que gobiernan V0: §4, §5.2–5.6, §6, §8.3, §10. `AGENTS.md` y el protocolo de continuidad **ya existen**; Task 21 no los recrea. La entrega visual es V0.5 (no esta).

## Global Constraints

Copiadas de `docs/superpowers/plans/2026-10-12-cita-agil-master-plan.md` → "Global Constraints". Además, específicas de V0:

- **Repositorio nuevo**: hay documentación (`AGENTS.md`, `docs/**`, `.cursor/rules/`) y aún no hay git ni código de aplicación; la Tarea 1 inicializa git e incluye esos docs en el primer commit. Nunca tocar `../crmsalones` ni `../villanovenasur`.
- **Cierre de tarea:** citar Req/CA abajo; el coordinador anota en `docs/status.md` cambios, pruebas **ejecutadas**, implementado vs verificado. El ejecutor no edita `docs/status.md` ni `docs/decisions.md`.
- **UI de V0 (Task 15):** solo scaffold. Usar variables CSS semánticas (`background`, `foreground`, `primary`, …). Prohibido hex de marca en componentes. Apariencia, contraste y prototipos son V0.5.
- Versiones exactas (`.npmrc` con `save-exact=true`); `prisma`, `@prisma/client`, `@prisma/adapter-pg` = `7.10.0`. Para los pocos paquetes sin versión fijada en el spec (`@hookform/resolvers`, `tsx`, `pino`, `vite-tsconfig-paths`, `@types/*`, `prettier`) se instala con `-E` la versión publicada en el momento y queda registrada en el lockfile (cierra O-06 para ESLint/Prettier: las versiones que instale `create-next-app@16.4.0` + `prettier` exacto).
- **Decisión de empaquetado (desviación documentada de §6.1)**: la imagen ejecuta `next start` con `node_modules` de producción completos y corre worker y CLI con `node --import tsx src/...`. Razón: el `standalone` de Next solo traza lo que importan las rutas y bundlear el cliente Prisma 7 (WASM) con tsup es frágil; la intención del spec —que la imagen contenga el worker con sus dependencias— se cumple. Si en V9 el tamaño de la imagen fuera un problema, se revisa.
- Registro público deshabilitado: los usuarios se crean solo desde CLI o por el propietario (servidor). Un hook de Better Auth rechaza `/sign-up/email` cuando llega por HTTP.
- `Occupancy` nace en V0 con `event_id` **sin** FK (la tabla `events` llega en V1; la FK compuesta se añade en V2 vía migración expand/contract). En V0 solo se insertan bloqueos `ADMIN_BLOCK` para probar la exclusión.
- Ninguna tarea declara "listo" sin: prueba del riesgo presente y verde, `pnpm typecheck`, `pnpm lint`, `pnpm build` (cuando aplique), commit.

---

## File Structure (lo que V0 crea)

| Ruta | Responsabilidad |
|---|---|
| `package.json`, `.npmrc`, `.nvmrc`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `prettier.config.mjs`, `vitest.config.ts`, `postcss.config.mjs` | Configuración del proyecto |
| `docker-compose.yml` | Perfil `dev` (postgres para desarrollo/pruebas) y perfil `prod` (web, worker, postgres) |
| `Dockerfile` | Imagen única web+worker+cli |
| `scripts/db/init-test-db.sql` | Crea `citaagil_test` en el postgres de desarrollo |
| `scripts/check-versions.mjs` | Falla si hay rangos o Prisma ≥ 8 |
| `scripts/ops/{.env.template,install.sh,backup.sh,restore.sh,ci-smoke.sh}` | Operación de instalación vacía |
| `prisma.config.ts`, `prisma/schema.prisma`, `prisma/migrations/*` | Esquema y migraciones |
| `src/lib/errors.ts`, `src/lib/result.ts` | Errores tipados y `Result` |
| `src/lib/money.ts` | `Cents`, `parseMoney`, `formatMoney`, `applyBps`, `roundHalfUpDiv` |
| `src/lib/time.ts` | Conversión local↔instante con reglas DST, `computePeriod` |
| `src/lib/config.ts` | `env` validado con Zod |
| `src/lib/logger.ts` | pino JSON sin secretos |
| `src/lib/db.ts` | `prisma`, tipo `Tx`, `withTx` |
| `src/lib/idempotency.ts` | `withIdempotency`, `hashRequest` |
| `src/lib/auth.ts`, `src/lib/auth-client.ts`, `src/lib/reset-link-sink.ts` | Better Auth servidor, cliente y entrega de enlaces de restablecimiento |
| `src/lib/authz.ts`, `src/lib/authz/server.ts` | `Ctx`, `can`, `inScope`, `authorize`, `scopeFilter`, `systemCtx`, `requireCtx`, `buildUserCtx` |
| `src/modules/audit/service.ts` | `audit.record(tx, …)` |
| `src/modules/settings/{schemas.ts,service.ts,queries.ts}` | `Company` y `Settings` (fila única) |
| `src/modules/venues/{schemas.ts,service.ts,queries.ts}` | Salones |
| `src/modules/auth-access/{schemas.ts,service.ts,queries.ts}` | Usuarios, roles, asignaciones |
| `src/app/(auth)/login/page.tsx`, `src/app/(auth)/restablecer/page.tsx` | Acceso |
| `src/app/(app)/layout.tsx`, `src/app/(app)/page.tsx`, `src/app/(app)/configuracion/{empresa,salones,equipo}/{page.tsx,actions.ts}` | Shell y configuración mínima |
| `src/app/api/auth/[...all]/route.ts`, `src/app/api/health/route.ts` | Route handlers |
| `src/jobs/{boss.ts,queues.ts,worker.ts}`, `src/jobs/handlers/heartbeat.ts` | pg-boss |
| `src/cli/index.ts`, `src/cli/commands/{create-owner.ts,reset-access.ts,verify-restore.ts}` | CLI |
| `tests/helpers/{global-setup.ts,db.ts,sync.ts}` | Infraestructura de pruebas de BD y carreras |
| `tests/unit/*.test.ts`, `tests/db/*.test.ts` | Pruebas |
| `.github/workflows/ci.yml` | CI |
| `AGENTS.md`, `.cursor/rules/citaagil.mdc` | Ya existen; Task 21 actualiza comandos si cambiaron |
| `docs/{decisions,status}.md` | Continuidad; solo el coordinador |
| `README.md` | Task 21 lo crea |

---

### Task 1: Inicializar repositorio y scaffold de Next.js con versiones exactas

**Req/CA:** R-10 (reproducibilidad). Sin CA de producto; verificación = `typecheck`/`lint`/`check:versions` cuando existan.

**Files:**
- Create: `.gitignore`, `.npmrc`, `.nvmrc`, `package.json`, `tsconfig.json`, `next.config.ts`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `eslint.config.mjs`, `prettier.config.mjs`, `postcss.config.mjs`
- Commit: `docs/superpowers/{specs,plans}/*`, `docs/decisions.md`, `docs/status.md`, `AGENTS.md`, `.cursor/rules/citaagil.mdc`

**Interfaces:**
- Produces: scripts `pnpm dev|build|start|lint|typecheck|format|check:versions`; alias `@/*` → `src/*`.

- [ ] **Step 1: Inicializar git y fijar herramientas**

```bash
cd /Users/ingbrandonmtz/Documents/citaagil-single
git init -b main
corepack enable && corepack prepare pnpm@12.11.2 --activate
printf '24\n' > .nvmrc
printf 'save-exact=true\nengine-strict=true\n' > .npmrc
node --version   # debe ser >= 22.12; se espera v24.x
pnpm --version   # 12.11.2
```

- [ ] **Step 2: Generar el scaffold en un directorio temporal y traerlo al repo**

```bash
rm -rf /tmp/citaagil-scaffold
pnpm dlx create-next-app@16.4.0 /tmp/citaagil-scaffold --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-pnpm --disable-git --skip-install --yes
rsync -a --exclude node_modules --exclude .git /tmp/citaagil-scaffold/ ./
cat package.json   # revisar dependencias que trajo el scaffold
```

- [ ] **Step 3: Fijar versiones exactas e instalar el conjunto de V0**

```bash
pnpm add -E next@16.4.0 react@19.3.0 react-dom@19.3.0 \
  @prisma/client@7.10.0 @prisma/adapter-pg@7.10.0 prisma@7.10.0 pg@8.23.1 \
  better-auth@1.7.7 @better-auth/prisma-adapter@1.7.7 \
  pg-boss@12.37.1 zod@4.6.7 react-hook-form@7.90.0 \
  date-fns@4.4.0 @date-fns/tz@1.5.0 lucide-react@1.55.0 \
  dotenv tsx pino @hookform/resolvers
pnpm add -D -E typescript@5.9.3 vitest@5.0.4 vite-tsconfig-paths prettier @types/pg @types/node@24 tailwindcss@4.3.3 @tailwindcss/postcss@4.3.3
pnpm install
```

Verifica que `package.json` no contenga `^` ni `~` en `dependencies`/`devDependencies`; si `create-next-app` dejó rangos en `eslint`/`eslint-config-next`, re-instálalos con `pnpm add -D -E eslint@<versión instalada> eslint-config-next@16.4.0` (la versión instalada aparece en `pnpm list eslint`).

- [ ] **Step 4: Escribir `tsconfig.json` estricto**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": false,
    "skipLibCheck": true,
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./src/*"] },
    "types": ["node"]
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts", "prisma.config.ts", "vitest.config.ts"],
  "exclude": ["node_modules", "src/generated"]
}
```

- [ ] **Step 5: Scripts, `.gitignore`, Prettier y verificador de versiones**

Añade a `package.json`:

```json
"scripts": {
  "dev": "next dev",
  "build": "prisma generate && next build",
  "start": "next start -p 3000",
  "lint": "eslint .",
  "typecheck": "prisma generate && tsc --noEmit",
  "format": "prettier --check .",
  "format:write": "prettier --write .",
  "check:versions": "node scripts/check-versions.mjs",
  "test": "vitest run --project unit",
  "test:db": "vitest run --project db",
  "test:all": "vitest run",
  "db:up": "docker compose --profile dev up -d postgres",
  "db:down": "docker compose --profile dev down",
  "db:migrate": "prisma migrate dev",
  "db:deploy": "prisma migrate deploy",
  "db:reset": "prisma migrate reset --force",
  "db:generate": "prisma generate",
  "worker": "node --import tsx src/jobs/worker.ts",
  "cli": "node --import tsx src/cli/index.ts"
},
"engines": { "node": ">=22.12.0", "pnpm": ">=12" },
"packageManager": "pnpm@12.11.2"
```

`prettier.config.mjs`:

```js
export default { semi: false, singleQuote: true, trailingComma: 'all', printWidth: 100 }
```

Añade al `.gitignore` generado:

```
src/generated/
.env
.env.*
!.env.example
/files
/backups
```

`scripts/check-versions.mjs`:

```js
import { readFileSync } from 'node:fs'
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const all = { ...pkg.dependencies, ...pkg.devDependencies }
const problems = []
for (const [name, version] of Object.entries(all)) {
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) problems.push(`${name}@${version} no es una versión exacta`)
}
for (const name of ['prisma', '@prisma/client', '@prisma/adapter-pg']) {
  const v = all[name]
  if (!v || !v.startsWith('7.')) problems.push(`${name} debe ser 7.x (es ${v ?? 'ausente'})`)
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1) }
console.log('versiones OK')
```

- [ ] **Step 6: Verificar**

```bash
pnpm check:versions   # versiones OK
pnpm tsc --noEmit     # sin errores (aún no hay prisma generate: usar tsc directo)
pnpm lint
```

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: scaffold Next.js 16 con versiones exactas, spec r3.1 y planes"
```

---

### Task 2: Docker Compose de desarrollo, Vitest con proyectos `unit` y `db`, helpers de BD

**Req/CA:** R-10. Base para CA-2/CA-14/CA-21 (aún no se verifican aquí).

**Files:**
- Create: `docker-compose.yml`, `scripts/db/init-test-db.sql`, `.env.example`, `vitest.config.ts`, `tests/helpers/global-setup.ts`, `tests/helpers/db.ts`, `tests/db/smoke.test.ts`, `tests/unit/smoke.test.ts`

**Interfaces:**
- Produces: `tests/helpers/db.ts` → `export const testDatabaseUrl: string`, `export async function withPgClient<T>(fn: (c: pg.Client) => Promise<T>): Promise<T>`, `export async function truncateAll(): Promise<void>`.

- [ ] **Step 1: Compose (perfil `dev`) y script de BD de prueba**

`docker-compose.yml`:

```yaml
name: citaagil
services:
  postgres:
    image: postgres:16
    profiles: ["dev"]
    environment:
      POSTGRES_USER: citaagil
      POSTGRES_PASSWORD: citaagil
      POSTGRES_DB: citaagil_dev
    ports:
      - "127.0.0.1:5433:5432"
    volumes:
      - pgdata_dev:/var/lib/postgresql/data
      - ./scripts/db/init-test-db.sql:/docker-entrypoint-initdb.d/10-test-db.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U citaagil -d citaagil_dev"]
      interval: 3s
      timeout: 3s
      retries: 20
volumes:
  pgdata_dev:
```

`scripts/db/init-test-db.sql`:

```sql
CREATE DATABASE citaagil_test OWNER citaagil;
```

`.env.example`:

```
DATABASE_URL=postgresql://citaagil:citaagil@127.0.0.1:5433/citaagil_dev
TEST_DATABASE_URL=postgresql://citaagil:citaagil@127.0.0.1:5433/citaagil_test
BETTER_AUTH_SECRET=cambia-esto-por-32-bytes-aleatorios-base64
BETTER_AUTH_URL=http://localhost:3000
APP_URL=http://localhost:3000
APP_MODE=dev
FILES_DIR=./files
WHATSAPP_PROVIDER=fake
LOG_LEVEL=info
```

```bash
cp .env.example .env
pnpm db:up
docker compose --profile dev ps   # postgres healthy
```

- [ ] **Step 2: Vitest con dos proyectos**

`vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    projects: [
      {
        extends: true,
        test: { name: 'unit', environment: 'node', include: ['tests/unit/**/*.test.ts', 'src/**/*.test.ts'] },
      },
      {
        extends: true,
        test: {
          name: 'db',
          environment: 'node',
          include: ['tests/db/**/*.test.ts'],
          globalSetup: ['tests/helpers/global-setup.ts'],
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
})
```

`tests/helpers/global-setup.ts`:

```ts
import 'dotenv/config'
import { execSync } from 'node:child_process'

export default function globalSetup() {
  const url = process.env.TEST_DATABASE_URL
  if (!url) throw new Error('TEST_DATABASE_URL no definida')
  process.env.DATABASE_URL = url
  execSync('pnpm prisma migrate deploy', { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url } })
}
```

`tests/helpers/db.ts`:

```ts
import 'dotenv/config'
import pg from 'pg'

export const testDatabaseUrl = process.env.TEST_DATABASE_URL ?? ''
if (!testDatabaseUrl) throw new Error('TEST_DATABASE_URL no definida')
process.env.DATABASE_URL = testDatabaseUrl

export async function withPgClient<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: testDatabaseUrl })
  await client.connect()
  try {
    return await fn(client)
  } finally {
    await client.end()
  }
}

export async function truncateAll(): Promise<void> {
  await withPgClient(async (c) => {
    const { rows } = await c.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
    )
    if (rows.length === 0) return
    const list = rows.map((r) => `"${r.tablename}"`).join(', ')
    await c.query(`TRUNCATE ${list} RESTART IDENTITY CASCADE`)
  })
}
```

- [ ] **Step 3: Pruebas de humo**

`tests/unit/smoke.test.ts`:

```ts
import { expect, test } from 'vitest'
test('vitest unit funciona', () => { expect(1 + 1).toBe(2) })
```

`tests/db/smoke.test.ts`:

```ts
import { expect, test } from 'vitest'
import { withPgClient } from '../helpers/db'
test('conecta a PostgreSQL de prueba', async () => {
  const v = await withPgClient(async (c) => (await c.query<{ one: number }>('SELECT 1 AS one')).rows[0]?.one)
  expect(v).toBe(1)
})
```

- [ ] **Step 4: Ejecutar (el proyecto `db` fallará en `migrate deploy` hasta que exista `prisma.config.ts`; se completa en Tarea 7)**

```bash
pnpm test        # unit: 1 passed
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "chore: compose de desarrollo y vitest con proyectos unit/db"
```

---

### Task 3: `lib/errors` y `lib/result`

**Req/CA:** infraestructura de `Result`; sin CA de producto.

**Files:**
- Create: `src/lib/errors.ts`, `src/lib/result.ts`, `tests/unit/errors.test.ts`

**Interfaces:**
- Produces: `AppError(code, message, status, field?)`, subclases `ForbiddenError`, `NotFoundError`, `ConflictError`, `ValidationError`, `IdempotencyMismatchError`; `type Result<T>`; `ok(data)`, `fail(error)`, `toResult(e: unknown): Result<never>`.

- [ ] **Step 1: Prueba**

```ts
import { describe, expect, it } from 'vitest'
import { ConflictError, ForbiddenError } from '@/lib/errors'
import { ok, toResult } from '@/lib/result'

describe('errors/result', () => {
  it('convierte AppError en Result con código', () => {
    const r = toResult(new ConflictError('OCCUPANCY_CONFLICT', 'Fecha ocupada'))
    expect(r).toEqual({ ok: false, error: { code: 'OCCUPANCY_CONFLICT', message: 'Fecha ocupada' } })
  })
  it('oculta errores desconocidos', () => {
    const r = toResult(new Error('stack interno con secreto'))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toEqual({ code: 'INTERNAL', message: 'Ocurrió un error inesperado' })
  })
  it('ok envuelve datos', () => { expect(ok(1)).toEqual({ ok: true, data: 1 }) })
  it('ForbiddenError tiene status 403', () => { expect(new ForbiddenError().status).toBe(403) })
})
```

- [ ] **Step 2: Correr y ver fallar**: `pnpm test -- errors` → FAIL (módulos no existen).

- [ ] **Step 3: Implementar**

`src/lib/errors.ts`:

```ts
export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number = 400,
    public readonly field?: string,
  ) {
    super(message)
    this.name = new.target.name
  }
}
export class ValidationError extends AppError {
  constructor(message: string, field?: string) { super('VALIDATION', message, 422, field) }
}
export class ForbiddenError extends AppError {
  constructor(message = 'No tienes permiso para esta acción') { super('FORBIDDEN', message, 403) }
}
export class NotFoundError extends AppError {
  constructor(entity: string) { super('NOT_FOUND', `${entity} no encontrado`, 404) }
}
export class ConflictError extends AppError {
  constructor(code: string, message: string) { super(code, message, 409) }
}
export class IdempotencyMismatchError extends ConflictError {
  constructor() { super('IDEMPOTENCY_MISMATCH', 'La misma clave ya se usó con datos distintos') }
}
export function isAppError(e: unknown): e is AppError { return e instanceof AppError }
```

`src/lib/result.ts`:

```ts
import { isAppError } from './errors'

export type ResultError = { code: string; message: string; field?: string }
export type Result<T> = { ok: true; data: T } | { ok: false; error: ResultError }

export const ok = <T>(data: T): Result<T> => ({ ok: true, data })
export const fail = (error: ResultError): Result<never> => ({ ok: false, error })

export function toResult(e: unknown): Result<never> {
  if (isAppError(e)) {
    return fail(e.field ? { code: e.code, message: e.message, field: e.field } : { code: e.code, message: e.message })
  }
  return fail({ code: 'INTERNAL', message: 'Ocurrió un error inesperado' })
}
```

- [ ] **Step 4: Verde**: `pnpm test -- errors` → 4 passed.
- [ ] **Step 5: Commit**: `git add -A && git commit -m "feat(lib): errores tipados y Result"`

---

### Task 4: `lib/money` (D-11, §5.6, CA-9 dinero)

**Req/CA:** R-09, CA-9 (dinero).

**Files:**
- Create: `src/lib/money.ts`, `tests/unit/money.test.ts`

**Interfaces:**
- Produces: `type Cents = bigint`; `type Bps = number`; `MAX_ABS_CENTS`; `parseMoney(text: string, opts?: { maxDecimals?: number; allowNegative?: boolean }): Cents`; `formatMoney(cents: Cents, opts?: { currency?: string; locale?: string }): string`; `roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint`; `applyBps(amount: Cents, bps: Bps): Cents`; `assertSafeInteger(cents: Cents): number`; `centsToJson(c: Cents): string`; `centsFromJson(s: string): Cents`; `assertBps(n: number): Bps`.

- [ ] **Step 1: Prueba (casos exactos de CA-9)**

```ts
import { describe, expect, it } from 'vitest'
import { applyBps, assertSafeInteger, centsFromJson, centsToJson, formatMoney, parseMoney, roundHalfUpDiv } from '@/lib/money'

describe('parseMoney', () => {
  it('acepta coma de miles y punto decimal', () => { expect(parseMoney('12,500.00')).toBe(1250000n) })
  it('suma exacta', () => { expect(parseMoney('0.1') + parseMoney('0.2')).toBe(30n) })
  it('acepta enteros y un decimal', () => { expect(parseMoney('12500')).toBe(1250000n); expect(parseMoney('12500.5')).toBe(1250050n) })
  it('rechaza más de 2 decimales', () => { expect(() => parseMoney('10.005')).toThrow() })
  it('rechaza vacío, texto y negativos por defecto', () => {
    expect(() => parseMoney('')).toThrow(); expect(() => parseMoney('abc')).toThrow(); expect(() => parseMoney('-5')).toThrow()
  })
  it('permite negativos si se pide', () => { expect(parseMoney('-5.25', { allowNegative: true })).toBe(-525n) })
  it('acepta el techo inclusive y rechaza un centavo más', () => {
    expect(parseMoney('100000000000.00')).toBe(10n ** 13n)
    expect(() => parseMoney('100000000000.01')).toThrow()
  })
})

describe('applyBps (half-up simétrico)', () => {
  it('333333 × 12.50 % = 41667', () => { expect(applyBps(333333n, 1250)).toBe(41667n) })
  it('0.5 centavo sube', () => { expect(applyBps(100n, 50)).toBe(1n) })
  it('simétrico en negativos', () => { expect(applyBps(-100n, 50)).toBe(-1n) })
  it('por debajo de la frontera baja', () => { expect(applyBps(100n, 49)).toBe(0n) })
  it('descuento 10 % de 1 250 000', () => { expect(-applyBps(1250000n, 1000)).toBe(-125000n) })
  it('rechaza bps fuera de 0..10000', () => { expect(() => applyBps(1n, 10001)).toThrow(); expect(() => applyBps(1n, -1)).toThrow() })
})

describe('roundHalfUpDiv', () => {
  it('frontera exacta', () => { expect(roundHalfUpDiv(5n, 10n)).toBe(1n); expect(roundHalfUpDiv(4n, 10n)).toBe(0n); expect(roundHalfUpDiv(-5n, 10n)).toBe(-1n) })
})

describe('json y formato', () => {
  it('ida y vuelta por cadena', () => { expect(centsFromJson(centsToJson(1250000n))).toBe(1250000n); expect(centsToJson(-5n)).toBe('-5') })
  it('rechaza cadenas no enteras', () => { expect(() => centsFromJson('12.5')).toThrow(); expect(() => centsFromJson('')).toThrow() })
  it('formatea MXN es-MX', () => { expect(formatMoney(1250000n)).toBe('$12,500.00'); expect(formatMoney(-525n)).toBe('-$5.25') })
  it('assertSafeInteger acota', () => { expect(assertSafeInteger(10n)).toBe(10); expect(() => assertSafeInteger(2n ** 53n)).toThrow() })
})
```

- [ ] **Step 2: Fallar**: `pnpm test -- money` → FAIL.

- [ ] **Step 3: Implementar `src/lib/money.ts`**

```ts
import { ValidationError } from './errors'

export type Cents = bigint
export type Bps = number
export const MAX_ABS_CENTS: Cents = 10n ** 13n // 100 000 000 000.00

export function assertBps(n: number): Bps {
  if (!Number.isInteger(n) || n < 0 || n > 10_000) throw new ValidationError('Porcentaje inválido (0–10000 bps)')
  return n
}

export function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new ValidationError('Denominador inválido')
  const sign = numerator < 0n ? -1n : 1n
  const abs = numerator < 0n ? -numerator : numerator
  return sign * ((abs * 2n + denominator) / (2n * denominator))
}

export function applyBps(amount: Cents, bps: Bps): Cents {
  assertBps(bps)
  return roundHalfUpDiv(amount * BigInt(bps), 10_000n)
}

const MONEY_RE = /^(-)?(\d{1,3}(,\d{3})*|\d+)(\.(\d+))?$/

export function parseMoney(text: string, opts: { maxDecimals?: number; allowNegative?: boolean } = {}): Cents {
  const maxDecimals = opts.maxDecimals ?? 2
  const trimmed = text.trim().replace(/^\$/, '')
  const m = MONEY_RE.exec(trimmed)
  if (!m) throw new ValidationError('Importe inválido', 'amount')
  const negative = m[1] === '-'
  if (negative && !opts.allowNegative) throw new ValidationError('El importe no puede ser negativo', 'amount')
  const intPart = (m[2] ?? '0').replace(/,/g, '')
  const decPart = m[5] ?? ''
  if (decPart.length > maxDecimals) throw new ValidationError(`Máximo ${maxDecimals} decimales`, 'amount')
  const cents = BigInt(intPart) * 100n + BigInt(decPart.padEnd(2, '0').slice(0, 2))
  const signed = negative ? -cents : cents
  if (signed > MAX_ABS_CENTS || signed < -MAX_ABS_CENTS) throw new ValidationError('Importe fuera de límite', 'amount')
  return signed
}

export function centsToJson(c: Cents): string { return c.toString() }

export function centsFromJson(s: string): Cents {
  if (!/^-?\d+$/.test(s)) throw new ValidationError('Importe JSON inválido')
  const v = BigInt(s)
  if (v > MAX_ABS_CENTS || v < -MAX_ABS_CENTS) throw new ValidationError('Importe fuera de límite')
  return v
}

export function assertSafeInteger(cents: Cents): number {
  if (cents > BigInt(Number.MAX_SAFE_INTEGER) || cents < -BigInt(Number.MAX_SAFE_INTEGER)) throw new ValidationError('Importe no representable')
  return Number(cents)
}

export function formatMoney(cents: Cents, opts: { currency?: string; locale?: string } = {}): string {
  const negative = cents < 0n
  const abs = negative ? -cents : cents
  const whole = abs / 100n
  const frac = (abs % 100n).toString().padStart(2, '0')
  const wholeStr = new Intl.NumberFormat(opts.locale ?? 'es-MX', { maximumFractionDigits: 0 }).format(whole)
  const symbol = (opts.currency ?? 'MXN') === 'MXN' ? '$' : `${opts.currency} `
  return `${negative ? '-' : ''}${symbol}${wholeStr}.${frac}`
}
```

- [ ] **Step 4: Verde**: `pnpm test -- money`.
- [ ] **Step 5: Commit**: `git commit -am "feat(lib): dinero exacto en centavos bigint con half-up simétrico"` (tras `git add -A`).

---

### Task 5: `lib/time` (§5.3, CA-9 tiempo)

**Req/CA:** R-09, CA-9 (tiempo).

**Files:**
- Create: `src/lib/time.ts`, `tests/unit/time.test.ts`

**Interfaces:**
- Produces: `type LocalDate = string` (`YYYY-MM-DD`); `type LocalTime = string` (`HH:mm`); `localToInstant(date: LocalDate, time: LocalTime, timeZone: string): Date` (hora inexistente → primer instante válido posterior; ambigua → primera ocurrencia); `instantToLocal(d: Date, timeZone: string): { date: LocalDate; time: LocalTime }`; `addLocalDays(date: LocalDate, n: number): LocalDate`; `startOfLocalDay(date, timeZone): Date`; `computePeriod(input: PeriodInput): { start: Date; end: Date }` con `PeriodInput = { mode: 'FULL_DAY' | 'TIME_RANGE'; eventDate: LocalDate; startLocal?: LocalTime; endLocal?: LocalTime; endsNextDay?: boolean; timeZone: string; bufferBeforeMin: number; bufferAfterMin: number }`; `isValidTimeZone(tz: string): boolean`.

- [ ] **Step 1: Prueba**

```ts
import { describe, expect, it } from 'vitest'
import { addLocalDays, computePeriod, instantToLocal, isValidTimeZone, localToInstant } from '@/lib/time'

const TJ = 'America/Tijuana'
const hours = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 3_600_000

describe('localToInstant', () => {
  it('Tijuana en invierno es UTC-8', () => {
    expect(localToInstant('2026-01-15', '10:00', TJ).toISOString()).toBe('2026-01-15T18:00:00.000Z')
  })
  it('Tijuana en verano es UTC-7 (observa DST de EE. UU.)', () => {
    expect(localToInstant('2026-07-15', '10:00', TJ).toISOString()).toBe('2026-07-15T17:00:00.000Z')
  })
  it('hora inexistente 02:30 del 8-mar-2026 se desplaza a 03:00', () => {
    const d = localToInstant('2026-03-08', '02:30', TJ)
    expect(instantToLocal(d, TJ)).toEqual({ date: '2026-03-08', time: '03:00' })
  })
  it('hora ambigua 01:30 del 1-nov-2026 toma la primera ocurrencia (UTC-7)', () => {
    expect(localToInstant('2026-11-01', '01:30', TJ).toISOString()).toBe('2026-11-01T08:30:00.000Z')
  })
  it('Mexico_City sin DST desde 2022', () => {
    expect(localToInstant('2026-07-15', '10:00', 'America/Mexico_City').toISOString()).toBe('2026-07-15T16:00:00.000Z')
  })
})

describe('computePeriod', () => {
  const base = { timeZone: TJ, bufferBeforeMin: 0, bufferAfterMin: 0 }
  it('FULL_DAY normal dura 24 h y con buffer termina a las 02:00 del día siguiente', () => {
    const p = computePeriod({ ...base, mode: 'FULL_DAY', eventDate: '2026-11-14' })
    expect(hours(p.start, p.end)).toBe(24)
    const q = computePeriod({ ...base, mode: 'FULL_DAY', eventDate: '2026-11-14', bufferAfterMin: 120 })
    expect(instantToLocal(q.end, TJ)).toEqual({ date: '2026-11-15', time: '02:00' })
  })
  it('FULL_DAY en cambio de horario dura 23 o 25 h', () => {
    expect(hours(...Object.values(computePeriod({ ...base, mode: 'FULL_DAY', eventDate: '2026-03-08' })) as [Date, Date])).toBe(23)
    expect(hours(...Object.values(computePeriod({ ...base, mode: 'FULL_DAY', eventDate: '2026-11-01' })) as [Date, Date])).toBe(25)
  })
  it('TIME_RANGE 20:00–02:00 cruza medianoche', () => {
    const p = computePeriod({ ...base, mode: 'TIME_RANGE', eventDate: '2026-11-14', startLocal: '20:00', endLocal: '02:00', endsNextDay: true })
    expect(hours(p.start, p.end)).toBe(6)
    expect(instantToLocal(p.end, TJ)).toEqual({ date: '2026-11-15', time: '02:00' })
  })
  it('buffers amplían el intervalo', () => {
    const p = computePeriod({ ...base, mode: 'TIME_RANGE', eventDate: '2026-11-14', startLocal: '20:00', endLocal: '23:00', bufferBeforeMin: 60, bufferAfterMin: 30 })
    expect(instantToLocal(p.start, TJ).time).toBe('19:00'); expect(instantToLocal(p.end, TJ).time).toBe('23:30')
  })
  it('rechaza fin ≤ inicio sin endsNextDay y duración > 7 días', () => {
    expect(() => computePeriod({ ...base, mode: 'TIME_RANGE', eventDate: '2026-11-14', startLocal: '20:00', endLocal: '18:00' })).toThrow()
  })
})

describe('utilidades', () => {
  it('addLocalDays cruza mes', () => { expect(addLocalDays('2026-01-31', 1)).toBe('2026-02-01') })
  it('valida zonas', () => { expect(isValidTimeZone(TJ)).toBe(true); expect(isValidTimeZone('Marte/Base')).toBe(false) })
})
```

- [ ] **Step 2: Fallar**: `pnpm test -- time`.

- [ ] **Step 3: Implementar `src/lib/time.ts`**

```ts
import { tzOffset } from '@date-fns/tz'
import { ValidationError } from './errors'

export type LocalDate = string
export type LocalTime = string

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_RE = /^(\d{2}):(\d{2})$/
const MINUTE = 60_000

export function isValidTimeZone(tz: string): boolean {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true } catch { return false }
}

function parseDate(d: LocalDate): [number, number, number] {
  const m = DATE_RE.exec(d)
  if (!m) throw new ValidationError('Fecha inválida (YYYY-MM-DD)', 'date')
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}
function parseTime(t: LocalTime): [number, number] {
  const m = TIME_RE.exec(t)
  if (!m) throw new ValidationError('Hora inválida (HH:mm)', 'time')
  const h = Number(m[1]), mi = Number(m[2])
  if (h > 23 || mi > 59) throw new ValidationError('Hora inválida', 'time')
  return [h, mi]
}
const pad = (n: number) => String(n).padStart(2, '0')

export function instantToLocal(d: Date, timeZone: string): { date: LocalDate; time: LocalTime } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` }
}

/** Hora inexistente → primer instante válido posterior; ambigua → primera ocurrencia. */
export function localToInstant(date: LocalDate, time: LocalTime, timeZone: string): Date {
  if (!isValidTimeZone(timeZone)) throw new ValidationError('Zona horaria inválida', 'timeZone')
  const [y, mo, d] = parseDate(date)
  const [h, mi] = parseTime(time)
  const wallUtc = Date.UTC(y, mo - 1, d, h, mi)
  const off1 = tzOffset(timeZone, new Date(wallUtc))
  const off2 = tzOffset(timeZone, new Date(wallUtc - off1 * MINUTE))
  const candidates = [...new Set([off1, off2])].map((off) => new Date(wallUtc - off * MINUTE))
  const valid = candidates.filter((c) => { const l = instantToLocal(c, timeZone); return l.date === date && l.time === time })
  if (valid.length > 0) return new Date(Math.min(...valid.map((v) => v.getTime())))
  // Hueco de DST: buscar el primer minuto posterior cuyo offset ya sea el nuevo.
  let lo = Math.min(...candidates.map((c) => c.getTime()))
  let hi = Math.max(...candidates.map((c) => c.getTime()))
  const offAfter = tzOffset(timeZone, new Date(hi))
  while (hi - lo > MINUTE) {
    const mid = lo + Math.floor((hi - lo) / 2 / MINUTE) * MINUTE
    if (tzOffset(timeZone, new Date(mid)) === offAfter) hi = mid; else lo = mid
  }
  return new Date(hi)
}

export function addLocalDays(date: LocalDate, n: number): LocalDate {
  const [y, m, d] = parseDate(date)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
}

export function startOfLocalDay(date: LocalDate, timeZone: string): Date { return localToInstant(date, '00:00', timeZone) }

export type PeriodInput = {
  mode: 'FULL_DAY' | 'TIME_RANGE'
  eventDate: LocalDate
  startLocal?: LocalTime
  endLocal?: LocalTime
  endsNextDay?: boolean
  timeZone: string
  bufferBeforeMin: number
  bufferAfterMin: number
}

const MIN_DURATION_MIN = 15
const MAX_DURATION_MIN = 7 * 24 * 60

export function computePeriod(input: PeriodInput): { start: Date; end: Date } {
  let start: Date, end: Date
  if (input.mode === 'FULL_DAY') {
    start = startOfLocalDay(input.eventDate, input.timeZone)
    end = startOfLocalDay(addLocalDays(input.eventDate, 1), input.timeZone)
  } else {
    if (!input.startLocal || !input.endLocal) throw new ValidationError('Horario requerido', 'startLocal')
    start = localToInstant(input.eventDate, input.startLocal, input.timeZone)
    const endDate = input.endsNextDay ? addLocalDays(input.eventDate, 1) : input.eventDate
    end = localToInstant(endDate, input.endLocal, input.timeZone)
  }
  start = new Date(start.getTime() - input.bufferBeforeMin * MINUTE)
  end = new Date(end.getTime() + input.bufferAfterMin * MINUTE)
  const minutes = (end.getTime() - start.getTime()) / MINUTE
  if (minutes < MIN_DURATION_MIN) throw new ValidationError('El fin debe ser posterior al inicio (mínimo 15 min)', 'endLocal')
  if (minutes > MAX_DURATION_MIN) throw new ValidationError('La ocupación no puede exceder 7 días', 'endLocal')
  return { start, end }
}
```

- [ ] **Step 4: Verde**: `pnpm test -- time`. Si `tzOffset` devolviera signo invertido respecto a lo esperado (la librería devuelve minutos **a sumar** a UTC para obtener local, p. ej. −480 para Tijuana en invierno), la prueba de invierno lo detecta; ajusta solo el signo en `wallUtc - off * MINUTE` y vuelve a correr todas.
- [ ] **Step 5: Commit**: `git add -A && git commit -m "feat(lib): conversión horaria con reglas DST y computePeriod"`

---

### Task 6: `lib/config` y `lib/logger`

**Req/CA:** R-10; `APP_MODE` incluye `rehearsal` (D-22).

**Files:**
- Create: `src/lib/config.ts`, `src/lib/logger.ts`, `tests/unit/config.test.ts`

**Interfaces:**
- Produces: `parseEnv(raw: Record<string, string | undefined>): Env`; `env: Env` (evaluado al importar); `type Env = { NODE_ENV; DATABASE_URL; BETTER_AUTH_SECRET; BETTER_AUTH_URL; APP_URL; APP_MODE: 'production'|'rehearsal'|'dev'; FILES_DIR; WHATSAPP_PROVIDER: 'fake'|'lebytek'; LEBYTEK_API_URL?; LEBYTEK_API_TOKEN?; LEBYTEK_INSTANCE_ID?; SMTP_URL?; ALERT_WEBHOOK_URL?; LOG_LEVEL; APP_VERSION }`; `logger` (pino) con redacción de secretos.

- [ ] **Step 1: Prueba**

```ts
import { describe, expect, it } from 'vitest'
import { parseEnv } from '@/lib/config'

const base = {
  DATABASE_URL: 'postgresql://u:p@h/db', BETTER_AUTH_SECRET: 'x'.repeat(32), BETTER_AUTH_URL: 'http://localhost:3000',
  APP_URL: 'http://localhost:3000', APP_MODE: 'dev', FILES_DIR: './files', WHATSAPP_PROVIDER: 'fake',
}
describe('parseEnv', () => {
  it('acepta configuración mínima con defaults', () => {
    const e = parseEnv(base)
    expect(e.LOG_LEVEL).toBe('info'); expect(e.APP_VERSION).toBe('dev')
  })
  it('falla rápido si falta una variable', () => { expect(() => parseEnv({ ...base, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/) })
  it('lebytek exige sus credenciales', () => { expect(() => parseEnv({ ...base, WHATSAPP_PROVIDER: 'lebytek' })).toThrow(/LEBYTEK/) })
  it('rehearsal fuerza proveedor fake y apaga SMTP', () => {
    const e = parseEnv({ ...base, APP_MODE: 'rehearsal', WHATSAPP_PROVIDER: 'lebytek', LEBYTEK_API_URL: 'https://x', LEBYTEK_API_TOKEN: 't', LEBYTEK_INSTANCE_ID: 'i', SMTP_URL: 'smtp://x' })
    expect(e.WHATSAPP_PROVIDER).toBe('fake'); expect(e.SMTP_URL).toBeUndefined()
  })
  it('secreto corto se rechaza', () => { expect(() => parseEnv({ ...base, BETTER_AUTH_SECRET: 'corto' })).toThrow(/BETTER_AUTH_SECRET/) })
})
```

- [ ] **Step 2: Fallar**: `pnpm test -- config`.

- [ ] **Step 3: Implementar**

`src/lib/config.ts`:

```ts
import 'dotenv/config'
import { z } from 'zod'

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),
  APP_URL: z.string().url(),
  APP_MODE: z.enum(['production', 'rehearsal', 'dev']),
  FILES_DIR: z.string().min(1),
  WHATSAPP_PROVIDER: z.enum(['fake', 'lebytek']),
  LEBYTEK_API_URL: z.string().url().optional(),
  LEBYTEK_API_TOKEN: z.string().min(1).optional(),
  LEBYTEK_INSTANCE_ID: z.string().min(1).optional(),
  SMTP_URL: z.string().min(1).optional(),
  ALERT_WEBHOOK_URL: z.string().url().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  APP_VERSION: z.string().default('dev'),
})
export type Env = z.infer<typeof schema>

export function parseEnv(raw: Record<string, string | undefined>): Env {
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
    throw new Error(`Configuración inválida: ${detail}`)
  }
  const e = parsed.data
  if (e.APP_MODE === 'rehearsal') {
    return { ...e, WHATSAPP_PROVIDER: 'fake', SMTP_URL: undefined }
  }
  if (e.WHATSAPP_PROVIDER === 'lebytek' && !(e.LEBYTEK_API_URL && e.LEBYTEK_API_TOKEN && e.LEBYTEK_INSTANCE_ID)) {
    throw new Error('Configuración inválida: WHATSAPP_PROVIDER=lebytek requiere LEBYTEK_API_URL, LEBYTEK_API_TOKEN y LEBYTEK_INSTANCE_ID')
  }
  return e
}

export const env: Env = parseEnv(process.env)
```

`src/lib/logger.ts`:

```ts
import pino from 'pino'
import { env } from './config'

export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: 'citaagil', version: env.APP_VERSION },
  redact: { paths: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.token', '*.secret', 'DATABASE_URL'], censor: '[redactado]' },
})
```

- [ ] **Step 4: Verde**: `pnpm test -- config`.
- [ ] **Step 5: Commit**: `git add -A && git commit -m "feat(lib): configuración validada y logger JSON"`

---

### Task 7: Prisma 7 + esquema base + migración inicial con `btree_gist` y exclusión

**Req/CA:** R-02, R-09; prepara CA-2 y CA-14. `primaryColor`/`enabledModules` no van aquí (V0.5).

**Files:**
- Create: `prisma.config.ts`, `prisma/schema.prisma`, `prisma/migrations/<timestamp>_init/migration.sql`, `src/lib/db.ts`, `tests/db/schema.test.ts`
- Modify: `.env` (ya tiene `DATABASE_URL`)

**Interfaces:**
- Produces: `prisma: PrismaClient`; `type Tx = Prisma.TransactionClient`; `withTx<T>(fn: (tx: Tx) => Promise<T>, opts?: { timeoutMs?: number }): Promise<T>` (`isolationLevel: ReadCommitted`); tablas `user, session, account, verification, company, settings, venues, user_venue_assignments, occupancies, idempotency_records, audit_log, worker_heartbeats`.

- [ ] **Step 1: `prisma.config.ts` y esquema**

`prisma.config.ts`:

```ts
import 'dotenv/config'
import { defineConfig, env } from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: env('DATABASE_URL') },
})
```

`prisma/schema.prisma`:

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

// ---------- Better Auth (modelos estándar + campos propios) ----------
model User {
  id                   String    @id
  name                 String
  email                String
  emailVerified        Boolean   @default(false)
  image                String?
  createdAt            DateTime  @default(now())
  updatedAt            DateTime  @updatedAt
  role                 String    @default("SELLER")
  phone                String?
  defaultCommissionBps Int       @default(0)
  archivedAt           DateTime?
  sessions             Session[]
  accounts             Account[]
  venueAssignments     UserVenueAssignment[]

  @@unique([email])
  @@map("user")
}

model Session {
  id        String   @id
  expiresAt DateTime
  token     String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  ipAddress String?
  userAgent String?
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([token])
  @@index([userId])
  @@map("session")
}

model Account {
  id                    String    @id
  accountId             String
  providerId            String
  userId                String
  user                  User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  accessToken           String?
  refreshToken          String?
  idToken               String?
  accessTokenExpiresAt  DateTime?
  refreshTokenExpiresAt DateTime?
  scope                 String?
  password              String?
  createdAt             DateTime  @default(now())
  updatedAt             DateTime  @updatedAt

  @@index([userId])
  @@map("account")
}

model Verification {
  id         String   @id
  identifier String
  value      String
  expiresAt  DateTime
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  @@index([identifier])
  @@map("verification")
}

// ---------- Empresa y configuración (una sola fila cada una) ----------
model Company {
  id               Int       @id @default(1)
  name             String
  legalName        String?   @map("legal_name")
  taxId            String?   @map("tax_id")
  address          String?
  phone            String?
  email            String?
  logoPath         String?   @map("logo_path")
  timeZone         String    @default("America/Tijuana") @map("time_zone")
  timeZoneLockedAt DateTime? @map("time_zone_locked_at")
  currency         String    @default("MXN")
  locale           String    @default("es-MX")
  createdAt        DateTime  @default(now()) @map("created_at")
  updatedAt        DateTime  @updatedAt @map("updated_at")

  @@map("company")
}

enum DepositRuleType {
  PERCENT
  FIXED
}

model Settings {
  id                            Int             @id @default(1)
  holdHours                     Int             @default(48) @map("hold_hours")
  depositRuleType               DepositRuleType @default(PERCENT) @map("deposit_rule_type")
  depositRuleValue              BigInt          @default(3000) @map("deposit_rule_value") // bps si PERCENT, centavos si FIXED
  settlementDaysBefore          Int             @default(7) @map("settlement_days_before")
  sellerMaxDiscountBps          Int             @default(0) @map("seller_max_discount_bps")
  reminderLateToleranceMin      Int             @default(15) @map("reminder_late_tolerance_min")
  appointmentDefaultDurationMin Int             @default(60) @map("appointment_default_duration_min")
  autoIssueContract             Boolean         @default(false) @map("auto_issue_contract")
  updatedAt                     DateTime        @updatedAt @map("updated_at")

  @@map("settings")
}

// ---------- Salones ----------
enum OccupancyMode {
  FULL_DAY
  SHIFTS
  TIME_RANGE
}

model Venue {
  id               String           @id @default(uuid(7))
  name             String
  capacity         Int              @default(0)
  occupancyMode    OccupancyMode    @default(FULL_DAY) @map("occupancy_mode")
  shifts           Json             @default("[]") // [{ name, start: 'HH:mm', end: 'HH:mm', endsNextDay }]
  bufferBeforeMin  Int              @default(0) @map("buffer_before_min")
  bufferAfterMin   Int              @default(0) @map("buffer_after_min")
  depositRuleType  DepositRuleType? @map("deposit_rule_type")
  depositRuleValue BigInt?          @map("deposit_rule_value")
  archivedAt       DateTime?        @map("archived_at")
  createdAt        DateTime         @default(now()) @map("created_at")
  updatedAt        DateTime         @updatedAt @map("updated_at")
  assignments      UserVenueAssignment[]
  occupancies      Occupancy[]

  @@map("venues")
}

model UserVenueAssignment {
  userId    String   @map("user_id")
  venueId   String   @map("venue_id")
  createdAt DateTime @default(now()) @map("created_at")
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  venue     Venue    @relation(fields: [venueId], references: [id], onDelete: Cascade)

  @@id([userId, venueId])
  @@map("user_venue_assignments")
}

// ---------- Ocupación (I-01, I-01b, I-02 parcial; FK a events en V2) ----------
enum OccupancyKind {
  EVENT
  ADMIN_BLOCK
}

model Occupancy {
  id          String                   @id @default(uuid(7))
  venueId     String                   @map("venue_id")
  period      Unsupported("tstzrange")
  kind        OccupancyKind
  eventId     String?                  @unique @map("event_id")
  reason      String?
  createdById String?                  @map("created_by_id")
  createdAt   DateTime                 @default(now()) @map("created_at")
  venue       Venue                    @relation(fields: [venueId], references: [id])

  @@index([venueId])
  @@map("occupancies")
}

// ---------- Transversales ----------
model IdempotencyRecord {
  id           String   @id @default(uuid(7))
  scope        String
  key          String
  requestHash  String   @map("request_hash")
  actorId      String?  @map("actor_id")
  responseJson Json?    @map("response_json")
  createdAt    DateTime @default(now()) @map("created_at")

  @@unique([scope, key])
  @@index([createdAt])
  @@map("idempotency_records")
}

model AuditLog {
  id         String   @id @default(uuid(7))
  actorId    String?  @map("actor_id")
  actorLabel String   @map("actor_label")
  action     String
  entity     String
  entityId   String   @map("entity_id")
  before     Json?
  after      Json?
  reason     String?
  at         DateTime @default(now())

  @@index([entity, entityId, at])
  @@map("audit_log")
}

model WorkerHeartbeat {
  name      String   @id
  lastRunAt DateTime @map("last_run_at")
  lastOk    Boolean  @default(true) @map("last_ok")
  detail    String?

  @@map("worker_heartbeats")
}
```

- [ ] **Step 2: Crear la migración sin aplicarla y añadir el SQL que Prisma no expresa**

```bash
pnpm prisma migrate dev --create-only --name init
ls prisma/migrations/   # <timestamp>_init/migration.sql
```

Edita `prisma/migrations/<timestamp>_init/migration.sql`: **inserta al inicio**

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
```

y **añade al final**:

```sql
-- I-01b: intervalos no vacíos, finitos, [inicio, fin)
ALTER TABLE "occupancies" ADD CONSTRAINT "occupancies_period_valid"
  CHECK (NOT isempty(period) AND NOT lower_inf(period) AND NOT upper_inf(period) AND lower_inc(period) AND NOT upper_inc(period));
-- I-02: kind EVENT <=> event_id presente
ALTER TABLE "occupancies" ADD CONSTRAINT "occupancies_kind_event"
  CHECK ((kind = 'EVENT') = (event_id IS NOT NULL));
-- I-01: sin solapamiento por salón
ALTER TABLE "occupancies" ADD CONSTRAINT "occupancies_no_overlap"
  EXCLUDE USING gist (venue_id WITH =, period WITH &&);
-- Filas únicas de empresa y configuración
ALTER TABLE "company" ADD CONSTRAINT "company_single_row" CHECK (id = 1);
ALTER TABLE "settings" ADD CONSTRAINT "settings_single_row" CHECK (id = 1);
```

```bash
pnpm prisma migrate dev          # aplica en citaagil_dev y genera el cliente
pnpm prisma migrate status       # Database schema is up to date
```

- [ ] **Step 3: `src/lib/db.ts`**

```ts
import { PrismaClient, Prisma } from '@/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { env } from './config'

export type Tx = Prisma.TransactionClient

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

function create(): PrismaClient {
  const adapter = new PrismaPg({ connectionString: env.DATABASE_URL })
  return new PrismaClient({ adapter, log: env.LOG_LEVEL === 'debug' ? ['query', 'warn', 'error'] : ['warn', 'error'] })
}

export const prisma: PrismaClient = globalForPrisma.prisma ?? create()
if (env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

export function withTx<T>(fn: (tx: Tx) => Promise<T>, opts: { timeoutMs?: number } = {}): Promise<T> {
  return prisma.$transaction(fn, {
    isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    timeout: opts.timeoutMs ?? 15_000,
    maxWait: 5_000,
  })
}

export { Prisma }
```

- [ ] **Step 4: Prueba de esquema (`tests/db/schema.test.ts`)**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { truncateAll, withPgClient } from '../helpers/db'

describe('esquema base', () => {
  beforeEach(truncateAll)
  it('btree_gist instalado y restricciones presentes', async () => {
    await withPgClient(async (c) => {
      const ext = await c.query(`SELECT 1 FROM pg_extension WHERE extname = 'btree_gist'`)
      expect(ext.rowCount).toBe(1)
      const cons = await c.query<{ conname: string }>(`SELECT conname FROM pg_constraint WHERE conrelid = 'occupancies'::regclass`)
      const names = cons.rows.map((r) => r.conname)
      expect(names).toEqual(expect.arrayContaining(['occupancies_period_valid', 'occupancies_kind_event', 'occupancies_no_overlap']))
    })
  })
  it('company y settings solo admiten id = 1', async () => {
    await withPgClient(async (c) => {
      await expect(c.query(`INSERT INTO company (id, name, updated_at) VALUES (2, 'x', now())`)).rejects.toThrow(/company_single_row/)
    })
  })
})
```

```bash
pnpm test:db     # smoke + schema en verde (global-setup aplica migraciones en citaagil_test)
pnpm typecheck
```

- [ ] **Step 5: Commit**: `git add -A && git commit -m "feat(db): prisma 7, esquema base y migración inicial con exclusión de rangos"`

---

### Task 8: Prueba temprana de exclusión concurrente (CA-2 básico) y checks (CA-14 parcial)

**Req/CA:** R-02, CA-2 (básico), CA-14 (checks).

**Files:**
- Create: `tests/helpers/sync.ts`, `tests/db/occupancy-exclusion.test.ts`

**Interfaces:**
- Produces: `tests/helpers/sync.ts` → `createBarrier(): { arrive(): Promise<void>; release(): void }` y `insertBlock(c: pg.Client, venueId: string, startIso: string, endIso: string): Promise<void>` (SQL crudo para `ADMIN_BLOCK`).

- [ ] **Step 1: Helper de sincronización**

```ts
import type pg from 'pg'

export function createBarrier() {
  let release!: () => void
  const gate = new Promise<void>((res) => { release = res })
  return { arrive: () => gate, release }
}

export async function insertBlock(c: pg.Client, venueId: string, startIso: string, endIso: string, reason = 'test'): Promise<void> {
  await c.query(
    `INSERT INTO occupancies (id, venue_id, period, kind, reason, created_at)
     VALUES (gen_random_uuid()::text, $1, tstzrange($2::timestamptz, $3::timestamptz, '[)'), 'ADMIN_BLOCK', $4, now())`,
    [venueId, startIso, endIso, reason],
  )
}

export async function createVenue(c: pg.Client, name = 'Salón A'): Promise<string> {
  const r = await c.query<{ id: string }>(
    `INSERT INTO venues (id, name, shifts, created_at, updated_at) VALUES (gen_random_uuid()::text, $1, '[]'::jsonb, now(), now()) RETURNING id`,
    [name],
  )
  return r.rows[0]!.id
}
```

- [ ] **Step 2: Prueba (dos conexiones, sincronización explícita)**

```ts
import pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { testDatabaseUrl, truncateAll, withPgClient } from '../helpers/db'
import { createBarrier, createVenue, insertBlock } from '../helpers/sync'

describe('exclusión de ocupación (CA-2 básico, CA-14 checks)', () => {
  let a: pg.Client, b: pg.Client
  beforeAll(async () => { a = new pg.Client({ connectionString: testDatabaseUrl }); b = new pg.Client({ connectionString: testDatabaseUrl }); await a.connect(); await b.connect() })
  afterAll(async () => { await a.end(); await b.end() })
  beforeEach(truncateAll)

  it('dos transacciones solapadas: exactamente una commitea, la otra recibe 23P01', async () => {
    const venueId = await withPgClient((c) => createVenue(c))
    const barrier = createBarrier()
    await a.query('BEGIN'); await b.query('BEGIN')
    await insertBlock(a, venueId, '2026-11-14T08:00Z', '2026-11-15T08:00Z')      // A inserta y mantiene la tx abierta
    const bAttempt = (async () => {
      await barrier.arrive()
      try { await insertBlock(b, venueId, '2026-11-14T20:00Z', '2026-11-15T02:00Z'); return 'ok' as const }
      catch (e) { return (e as { code?: string }).code ?? 'err' }
    })()
    barrier.release()
    await new Promise((r) => setTimeout(r, 200))        // B queda bloqueada esperando a A
    await a.query('COMMIT')
    const result = await bAttempt
    expect(result).toBe('23P01')
    await b.query('ROLLBACK')
    const { rows } = await withPgClient((c) => c.query('SELECT count(*)::int AS n FROM occupancies'))
    expect(rows[0].n).toBe(1)
  })

  it('adyacentes [a,b) y [b,c) no chocan; otro salón no choca', async () => {
    const v1 = await withPgClient((c) => createVenue(c, 'A'))
    const v2 = await withPgClient((c) => createVenue(c, 'B'))
    await withPgClient(async (c) => {
      await insertBlock(c, v1, '2026-11-14T08:00Z', '2026-11-14T12:00Z')
      await insertBlock(c, v1, '2026-11-14T12:00Z', '2026-11-14T16:00Z')
      await insertBlock(c, v2, '2026-11-14T08:00Z', '2026-11-14T16:00Z')
    })
  })

  it('UPDATE en sitio no choca consigo mismo pero sí con otra fila', async () => {
    const v = await withPgClient((c) => createVenue(c))
    await withPgClient(async (c) => {
      await insertBlock(c, v, '2026-11-14T08:00Z', '2026-11-14T12:00Z', 'uno')
      await insertBlock(c, v, '2026-11-14T14:00Z', '2026-11-14T16:00Z', 'dos')
      await c.query(`UPDATE occupancies SET period = tstzrange('2026-11-14T10:00Z','2026-11-14T13:00Z','[)') WHERE reason = 'uno'`) // solapa su propio intervalo original
      await expect(c.query(`UPDATE occupancies SET period = tstzrange('2026-11-14T13:00Z','2026-11-14T15:00Z','[)') WHERE reason = 'uno'`)).rejects.toMatchObject({ code: '23P01' })
    })
  })

  it('rechaza intervalos vacíos, infinitos o cerrados por la derecha', async () => {
    const v = await withPgClient((c) => createVenue(c))
    await withPgClient(async (c) => {
      await expect(insertBlock(c, v, '2026-11-14T08:00Z', '2026-11-14T08:00Z')).rejects.toMatchObject({ code: '23514' })
      await expect(c.query(`INSERT INTO occupancies (id, venue_id, period, kind, created_at) VALUES ('x', $1, tstzrange(NULL, '2026-11-14T08:00Z', '[)'), 'ADMIN_BLOCK', now())`, [v])).rejects.toMatchObject({ code: '23514' })
      await expect(c.query(`INSERT INTO occupancies (id, venue_id, period, kind, created_at) VALUES ('y', $1, tstzrange('2026-11-14T08:00Z', '2026-11-14T09:00Z', '[]'), 'ADMIN_BLOCK', now())`, [v])).rejects.toMatchObject({ code: '23514' })
    })
  })

  it('kind EVENT exige event_id y ADMIN_BLOCK lo prohíbe', async () => {
    const v = await withPgClient((c) => createVenue(c))
    await withPgClient(async (c) => {
      await expect(c.query(`INSERT INTO occupancies (id, venue_id, period, kind, created_at) VALUES ('e', $1, tstzrange('2026-11-14T08:00Z','2026-11-14T09:00Z','[)'), 'EVENT', now())`, [v])).rejects.toMatchObject({ code: '23514' })
      await expect(c.query(`INSERT INTO occupancies (id, venue_id, period, kind, event_id, created_at) VALUES ('f', $1, tstzrange('2026-11-14T08:00Z','2026-11-14T09:00Z','[)'), 'ADMIN_BLOCK', 'ev1', now())`, [v])).rejects.toMatchObject({ code: '23514' })
    })
  })
})
```

- [ ] **Step 3: Correr**: `pnpm test:db -- occupancy` → 5 passed. Nota: `tstzrange` con límites iguales produce rango vacío → `23514` por `occupancies_period_valid`.
- [ ] **Step 4: Commit**: `git add -A && git commit -m "test(db): exclusión de rangos concurrente y checks de ocupación"`

---

### Task 9: `withIdempotency` y `audit.record` (§5.5, I-09, I-11)

**Req/CA:** R-04, I-09, I-11; prepara CA-4 / CA-16.

**Files:**
- Create: `src/lib/idempotency.ts`, `src/modules/audit/service.ts`, `tests/unit/idempotency-hash.test.ts`, `tests/db/idempotency.test.ts`

**Interfaces:**
- Produces: `hashRequest(request: unknown): string` (SHA-256 de JSON canónico: claves ordenadas, `bigint` → cadena, `Date` → ISO); `withIdempotency<T>(tx: Tx, p: { scope: string; key: string; actorId: string | null; request: unknown }, run: () => Promise<T>): Promise<{ replayed: boolean; data: T }>` (lanza `IdempotencyMismatchError`); `audit.record(tx: Tx, e: { actorId: string | null; actorLabel: string; action: string; entity: string; entityId: string; before?: unknown; after?: unknown; reason?: string }): Promise<void>`; `actorLabelOf(actor: Actor): string` vive en `lib/authz` (Tarea 11); aquí `audit.record` recibe la etiqueta ya resuelta.

- [ ] **Step 1: Pruebas**

`tests/unit/idempotency-hash.test.ts`:

```ts
import { expect, test } from 'vitest'
import { hashRequest } from '@/lib/idempotency'
test('hash estable ante orden de claves y bigint', () => {
  expect(hashRequest({ b: 1n, a: 'x' })).toBe(hashRequest({ a: 'x', b: 1n }))
  expect(hashRequest({ amount: 100n })).not.toBe(hashRequest({ amount: 101n }))
  expect(hashRequest({ d: new Date('2026-01-01T00:00:00Z') })).toBe(hashRequest({ d: '2026-01-01T00:00:00.000Z' }))
})
```

`tests/db/idempotency.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { IdempotencyMismatchError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { truncateAll } from '../helpers/db'

describe('withIdempotency', () => {
  beforeEach(truncateAll)
  const p = { scope: 'test.op', key: 'k1', actorId: null, request: { amount: 100n } }

  it('ejecuta una vez y repite la respuesta', async () => {
    let runs = 0
    const first = await withTx((tx) => withIdempotency(tx, p, async () => { runs++; return { id: 'r1' } }))
    const second = await withTx((tx) => withIdempotency(tx, p, async () => { runs++; return { id: 'r2' } }))
    expect(runs).toBe(1); expect(first).toEqual({ replayed: false, data: { id: 'r1' } }); expect(second).toEqual({ replayed: true, data: { id: 'r1' } })
  })
  it('misma clave con payload distinto → IDEMPOTENCY_MISMATCH', async () => {
    await withTx((tx) => withIdempotency(tx, p, async () => 1))
    await expect(withTx((tx) => withIdempotency(tx, { ...p, request: { amount: 101n } }, async () => 2))).rejects.toBeInstanceOf(IdempotencyMismatchError)
  })
  it('si la operación falla no queda registro', async () => {
    await expect(withTx((tx) => withIdempotency(tx, p, async () => { throw new Error('boom') }))).rejects.toThrow('boom')
    expect(await prisma.idempotencyRecord.count()).toBe(0)
  })
  it('audit.record escribe en la misma transacción', async () => {
    await expect(withTx(async (tx) => {
      await audit.record(tx, { actorId: null, actorLabel: 'test', action: 'x', entity: 'y', entityId: '1' })
      throw new Error('rollback')
    })).rejects.toThrow('rollback')
    expect(await prisma.auditLog.count()).toBe(0)
    await withTx((tx) => audit.record(tx, { actorId: null, actorLabel: 'test', action: 'x', entity: 'y', entityId: '1', after: { v: 1n } }))
    const row = await prisma.auditLog.findFirstOrThrow()
    expect(row.after).toEqual({ v: '1' })
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test -- idempotency-hash && pnpm test:db -- idempotency`.

- [ ] **Step 3: Implementar**

`src/lib/idempotency.ts`:

```ts
import { createHash } from 'node:crypto'
import type { Tx } from './db'
import { IdempotencyMismatchError } from './errors'

export function toJsonSafe(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString()
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map(toJsonSafe)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value as Record<string, unknown>).sort().map((k) => [k, toJsonSafe((value as Record<string, unknown>)[k])]))
  }
  return value
}

export function hashRequest(request: unknown): string {
  return createHash('sha256').update(JSON.stringify(toJsonSafe(request))).digest('hex')
}

export async function withIdempotency<T>(
  tx: Tx,
  p: { scope: string; key: string; actorId: string | null; request: unknown },
  run: () => Promise<T>,
): Promise<{ replayed: boolean; data: T }> {
  const requestHash = hashRequest(p.request)
  const inserted = await tx.$queryRaw<{ id: string }[]>`
    INSERT INTO idempotency_records (id, scope, key, request_hash, actor_id, created_at)
    VALUES (gen_random_uuid()::text, ${p.scope}, ${p.key}, ${requestHash}, ${p.actorId}, now())
    ON CONFLICT (scope, key) DO NOTHING
    RETURNING id`
  if (inserted.length === 0) {
    const existing = await tx.idempotencyRecord.findUniqueOrThrow({ where: { scope_key: { scope: p.scope, key: p.key } } })
    if (existing.requestHash !== requestHash) throw new IdempotencyMismatchError()
    return { replayed: true, data: existing.responseJson as T }
  }
  const data = await run()
  await tx.idempotencyRecord.update({ where: { id: inserted[0]!.id }, data: { responseJson: toJsonSafe(data) as object } })
  return { replayed: false, data }
}
```

`src/modules/audit/service.ts`:

```ts
import type { Tx } from '@/lib/db'
import { toJsonSafe } from '@/lib/idempotency'

export type AuditEntry = {
  actorId: string | null
  actorLabel: string
  action: string
  entity: string
  entityId: string
  before?: unknown
  after?: unknown
  reason?: string
}

export const audit = {
  async record(tx: Tx, e: AuditEntry): Promise<void> {
    await tx.auditLog.create({
      data: {
        actorId: e.actorId, actorLabel: e.actorLabel, action: e.action, entity: e.entity, entityId: e.entityId,
        before: e.before === undefined ? undefined : (toJsonSafe(e.before) as object),
        after: e.after === undefined ? undefined : (toJsonSafe(e.after) as object),
        reason: e.reason,
      },
    })
  },
}
```

Nota: la respuesta repetida viene de `responseJson`, por lo que los `bigint` regresan como cadenas; los casos de uso de V3 serializan sus respuestas con `centsToJson` antes de devolverlas (no devuelven `bigint` crudos).

- [ ] **Step 4: Verde**: ambos comandos del paso 2.
- [ ] **Step 5: Commit**: `git add -A && git commit -m "feat(lib): idempotencia con hash de solicitud y auditoría transaccional"`

---

### Task 10: Better Auth (servidor, cliente, route handler, enlaces de restablecimiento)

**Req/CA:** R-15; prepara CA-22.

**Files:**
- Create: `src/lib/auth.ts`, `src/lib/auth-client.ts`, `src/lib/reset-link-sink.ts`, `src/app/api/auth/[...all]/route.ts`, `tests/db/auth.test.ts`

**Interfaces:**
- Produces: `auth` (instancia Better Auth) con `auth.api.signUpEmail`, `signInEmail`, `getSession`, `requestPasswordReset`, `resetPassword`; `authClient` (`signIn`, `signOut`, `useSession`, `resetPassword`); `resetLinkSink.deliver(email, url)`, `setResetLinkHandler(fn | null)`; sesiones 7 días; `revokeSessionsOnPasswordReset: true`; token de restablecimiento 30 min; registro público bloqueado.

- [ ] **Step 1: Prueba**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { setResetLinkHandler } from '@/lib/reset-link-sink'
import { truncateAll } from '../helpers/db'

const creds = { email: 'ana@test.local', password: 'ContraseñaLarga123', name: 'Ana' }

describe('Better Auth', () => {
  beforeEach(truncateAll)

  it('crea usuario desde servidor y rechaza registro público por HTTP', async () => {
    const r = await auth.api.signUpEmail({ body: creds })
    expect(r.user.email).toBe(creds.email)
    const res = await auth.handler(new Request('http://localhost:3000/api/auth/sign-up/email', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
      body: JSON.stringify({ email: 'otro@test.local', password: 'ContraseñaLarga123', name: 'Otro' }),
    }))
    expect(res.status).toBe(403)
    expect(await prisma.user.count()).toBe(1)
  })

  it('inicia sesión, restablece contraseña con enlace de un solo uso y revoca sesiones (CA-22)', async () => {
    await auth.api.signUpEmail({ body: creds })
    await auth.api.signInEmail({ body: { email: creds.email, password: creds.password } })
    expect(await prisma.session.count()).toBe(1)

    let captured = ''
    setResetLinkHandler(async (_email, url) => { captured = url })
    await auth.api.requestPasswordReset({ body: { email: creds.email, redirectTo: 'http://localhost:3000/restablecer' } })
    setResetLinkHandler(null)
    const token = new URL(captured).searchParams.get('token')!
    expect(token).toBeTruthy()

    await auth.api.resetPassword({ body: { newPassword: 'OtraContraseña456', token } })
    expect(await prisma.session.count()).toBe(0)
    await expect(auth.api.resetPassword({ body: { newPassword: 'TerceraContraseña789', token } })).rejects.toThrow()
    const ok = await auth.api.signInEmail({ body: { email: creds.email, password: 'OtraContraseña456' } })
    expect(ok.user.email).toBe(creds.email)
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test:db -- auth`.

- [ ] **Step 3: Implementar**

`src/lib/reset-link-sink.ts`:

```ts
import { env } from './config'
import { logger } from './logger'

export type ResetLinkHandler = (email: string, url: string) => Promise<void>
let override: ResetLinkHandler | null = null

export function setResetLinkHandler(fn: ResetLinkHandler | null): void { override = fn }

export const resetLinkSink = {
  async deliver(email: string, url: string): Promise<void> {
    if (override) return override(email, url)
    if (env.SMTP_URL) {
      // V8/V9: envío SMTP real. En V0 se deja constancia de que SMTP está configurado pero no implementado.
      logger.warn({ email }, 'SMTP configurado pero el envío de correo se implementa en una entrega posterior')
      return
    }
    logger.warn({ email }, 'Solicitud de restablecimiento sin canal de entrega: usar cli reset-access o enlace del propietario')
  },
}
```

`src/lib/auth.ts`:

```ts
import { betterAuth } from 'better-auth'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { nextCookies } from 'better-auth/next-js'
import { prismaAdapter } from '@better-auth/prisma-adapter'
import { env } from './config'
import { prisma } from './db'
import { resetLinkSink } from './reset-link-sink'

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.APP_URL],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    resetPasswordTokenExpiresIn: 30 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => { await resetLinkSink.deliver(user.email, url) },
  },
  user: {
    additionalFields: {
      role: { type: 'string', required: false, defaultValue: 'SELLER', input: false },
      phone: { type: 'string', required: false, input: false },
      defaultCommissionBps: { type: 'number', required: false, defaultValue: 0, input: false },
    },
  },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  rateLimit: {
    enabled: env.NODE_ENV === 'production',
    window: 60, max: 30,
    customRules: { '/sign-in/email': { window: 60, max: 5 }, '/request-password-reset': { window: 300, max: 3 } },
  },
  advanced: {
    useSecureCookies: env.NODE_ENV === 'production',
    defaultCookieAttributes: { sameSite: 'lax', httpOnly: true },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // Las llamadas HTTP traen ctx.request; las llamadas servidor (auth.api.*) no.
      if (ctx.path === '/sign-up/email' && ctx.request) {
        throw new APIError('FORBIDDEN', { message: 'El registro público está deshabilitado' })
      }
    }),
  },
  plugins: [nextCookies()],
})

export type AuthSession = typeof auth.$Infer.Session
```

Si `@better-auth/prisma-adapter` no exporta `prismaAdapter`, usa `import { prismaAdapter } from 'better-auth/adapters/prisma'` (la documentación muestra ambas formas para 1.7).

`src/lib/auth-client.ts`:

```ts
'use client'
import { createAuthClient } from 'better-auth/react'
export const authClient = createAuthClient()
export const { signIn, signOut, useSession } = authClient
```

`src/app/api/auth/[...all]/route.ts`:

```ts
import { toNextJsHandler } from 'better-auth/next-js'
import { auth } from '@/lib/auth'
export const { GET, POST } = toNextJsHandler(auth)
```

- [ ] **Step 4: Verificar que el esquema coincide con lo que Better Auth espera**

```bash
pnpm dlx @better-auth/cli@1.7.7 generate --config src/lib/auth.ts --output prisma/schema.prisma
git diff --stat prisma/schema.prisma
```

Resultado esperado: sin cambios (o solo reordenamientos). Si la CLI añade o cambia campos, acéptalos, ejecuta `pnpm prisma migrate dev --name auth_fields` y commitea la migración.

- [ ] **Step 5: Verde**: `pnpm test:db -- auth` → 2 passed. `pnpm typecheck`.
- [ ] **Step 6: Commit**: `git add -A && git commit -m "feat(auth): Better Auth con registro bloqueado, restablecimiento de un solo uso y revocación de sesiones"`

---

### Task 11: `lib/authz` (§4.1–4.4) y `requireCtx`

**Req/CA:** R-01, CA-1 (matriz), CA-23 (actor).

**Files:**
- Create: `src/lib/authz.ts`, `src/lib/authz/server.ts`, `tests/unit/authz.test.ts`

**Interfaces:**
- Produces: `type Role = 'OWNER' | 'ADMIN' | 'SELLER'`; `type Actor = { kind: 'user'; id: string; role: Role; name: string } | { kind: 'system'; name: string; operator?: string }`; `type Ctx = { actor: Actor; venueIds: 'ALL' | string[] }`; `type Action` (unión literal, lista en código); `can(ctx, action): boolean`; `inScope(ctx, venueId: string | null): boolean`; `authorize(ctx, action, venueId?: string | null): void`; `scopeFilter(ctx): { venueId?: { in: string[] } }`; `visibleVenueIds(ctx, all: string[]): string[]`; `systemCtx(name: string, operator?: string): Ctx`; `actorId(ctx): string | null`; `actorLabel(ctx): string`; `ROLES`; `isRole(x): x is Role`; servidor: `requireCtx(): Promise<Ctx>` (redirige a `/login`), `getCtx(): Promise<Ctx | null>`, `buildUserCtx(userId): Promise<Ctx | null>`.

- [ ] **Step 1: Prueba**

```ts
import { describe, expect, it } from 'vitest'
import { authorize, can, inScope, scopeFilter, systemCtx, type Ctx } from '@/lib/authz'
import { ForbiddenError } from '@/lib/errors'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const admin: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: ['v1'] }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: ['v1'] }

describe('authz', () => {
  it('rol define acciones', () => {
    expect(can(owner, 'settings.manage')).toBe(true); expect(can(admin, 'settings.manage')).toBe(false)
    expect(can(admin, 'venue.block')).toBe(true); expect(can(seller, 'venue.block')).toBe(false)
    expect(can(seller, 'customer.write')).toBe(true)
  })
  it('alcance define salones', () => {
    expect(inScope(owner, 'v9')).toBe(true); expect(inScope(admin, 'v1')).toBe(true); expect(inScope(admin, 'v2')).toBe(false)
    expect(inScope(admin, null)).toBe(false); expect(inScope(owner, null)).toBe(true)   // null = ámbito global (gastos generales)
  })
  it('authorize lanza Forbidden', () => {
    expect(() => authorize(admin, 'venue.block', 'v2')).toThrow(ForbiddenError)
    expect(() => authorize(seller, 'venue.block', 'v1')).toThrow(ForbiddenError)
    expect(() => authorize(admin, 'venue.block', 'v1')).not.toThrow()
  })
  it('scopeFilter', () => { expect(scopeFilter(owner)).toEqual({}); expect(scopeFilter(admin)).toEqual({ venueId: { in: ['v1'] } }) })
  it('actor de sistema solo acciones enumeradas', () => {
    const sys = systemCtx('worker:holds.expire')
    expect(can(sys, 'system.expireHold')).toBe(true); expect(can(sys, 'payment.register')).toBe(false); expect(inScope(sys, 'v7')).toBe(true)
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test -- authz`.

- [ ] **Step 3: Implementar `src/lib/authz.ts`**

```ts
import { ForbiddenError } from './errors'

export const ROLES = ['OWNER', 'ADMIN', 'SELLER'] as const
export type Role = (typeof ROLES)[number]
export const isRole = (x: unknown): x is Role => typeof x === 'string' && (ROLES as readonly string[]).includes(x)

export type Actor =
  | { kind: 'user'; id: string; role: Role; name: string }
  | { kind: 'system'; name: string; operator?: string }
export type Ctx = { actor: Actor; venueIds: 'ALL' | string[] }

export type Action =
  | 'settings.manage' | 'venue.manage' | 'user.manage' | 'catalog.manage' | 'template.manage' | 'audit.read'
  | 'venue.read' | 'venue.block'
  | 'customer.write' | 'customer.archive'
  | 'event.write' | 'event.hold' | 'event.manage' | 'event.price.free' | 'event.price.catalog'
  | 'payment.register' | 'payment.reverse' | 'refund.manage'
  | 'commission.read.own' | 'commission.manage' | 'commission.pay'
  | 'expense.venue' | 'expense.general'
  | 'document.issue' | 'document.reissue'
  | 'report.read' | 'message.manage'
  | 'system.expireHold' | 'system.completeEvent' | 'system.sendMessage' | 'system.pollMessage' | 'system.renderDocument' | 'system.cleanup'
  | 'system.createOwner' | 'system.resetAccess' | 'system.verifyRestore' | 'system.postRestore'

const OWNER_ONLY: Action[] = ['settings.manage', 'venue.manage', 'user.manage', 'catalog.manage', 'template.manage', 'audit.read', 'commission.pay', 'expense.general']
const ADMIN_PLUS: Action[] = ['venue.block', 'customer.archive', 'event.manage', 'event.price.free', 'payment.reverse', 'refund.manage', 'commission.manage', 'expense.venue', 'document.reissue', 'report.read', 'message.manage']
const SELLER_PLUS: Action[] = ['venue.read', 'customer.write', 'event.write', 'event.hold', 'event.price.catalog', 'payment.register', 'commission.read.own', 'document.issue']
const SYSTEM: Action[] = ['system.expireHold', 'system.completeEvent', 'system.sendMessage', 'system.pollMessage', 'system.renderDocument', 'system.cleanup', 'system.createOwner', 'system.resetAccess', 'system.verifyRestore', 'system.postRestore']

const MATRIX: Record<Role, ReadonlySet<Action>> = {
  OWNER: new Set([...OWNER_ONLY, ...ADMIN_PLUS, ...SELLER_PLUS]),
  ADMIN: new Set([...ADMIN_PLUS, ...SELLER_PLUS]),
  SELLER: new Set(SELLER_PLUS),
}
const SYSTEM_SET: ReadonlySet<Action> = new Set(SYSTEM)

export function can(ctx: Ctx, action: Action): boolean {
  return ctx.actor.kind === 'system' ? SYSTEM_SET.has(action) : MATRIX[ctx.actor.role].has(action)
}

/** venueId null = ámbito global (p. ej. gastos generales): solo quien tiene todos los salones. */
export function inScope(ctx: Ctx, venueId: string | null): boolean {
  if (ctx.venueIds === 'ALL') return true
  if (venueId === null) return false
  return ctx.venueIds.includes(venueId)
}

export function authorize(ctx: Ctx, action: Action, venueId?: string | null): void {
  if (!can(ctx, action)) throw new ForbiddenError()
  if (venueId !== undefined && !inScope(ctx, venueId)) throw new ForbiddenError('Este salón está fuera de tu alcance')
}

export function scopeFilter(ctx: Ctx): { venueId?: { in: string[] } } {
  return ctx.venueIds === 'ALL' ? {} : { venueId: { in: ctx.venueIds } }
}

export function visibleVenueIds(ctx: Ctx, all: string[]): string[] {
  return ctx.venueIds === 'ALL' ? all : all.filter((id) => (ctx.venueIds as string[]).includes(id))
}

export function systemCtx(name: string, operator?: string): Ctx {
  return { actor: operator ? { kind: 'system', name, operator } : { kind: 'system', name }, venueIds: 'ALL' }
}

export const actorId = (ctx: Ctx): string | null => (ctx.actor.kind === 'user' ? ctx.actor.id : null)
export const actorLabel = (ctx: Ctx): string =>
  ctx.actor.kind === 'user' ? `user:${ctx.actor.id}` : ctx.actor.operator ? `${ctx.actor.name} (${ctx.actor.operator})` : ctx.actor.name
```

`src/lib/authz/server.ts`:

```ts
import 'server-only'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { isRole, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'

export async function buildUserCtx(userId: string): Promise<Ctx | null> {
  const u = await prisma.user.findUnique({ where: { id: userId }, include: { venueAssignments: { select: { venueId: true } } } })
  if (!u || u.archivedAt || !isRole(u.role)) return null
  return {
    actor: { kind: 'user', id: u.id, role: u.role, name: u.name },
    venueIds: u.role === 'OWNER' ? 'ALL' : u.venueAssignments.map((a) => a.venueId),
  }
}

export async function getCtx(): Promise<Ctx | null> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return null
  return buildUserCtx(session.user.id)
}

export async function requireCtx(): Promise<Ctx> {
  const ctx = await getCtx()
  if (!ctx) redirect('/login')
  return ctx
}
```

`pnpm add -E server-only` (paquete oficial de React para marcar módulos de servidor).

- [ ] **Step 4: Verde**: `pnpm test -- authz`; `pnpm typecheck`.
- [ ] **Step 5: Commit**: `git add -A && git commit -m "feat(authz): rol + alcance por salón, actor de sistema y requireCtx"`

---

### Task 12: Módulo `auth-access`: crear usuarios, roles y asignaciones

**Req/CA:** R-01, CA-1.

**Files:**
- Create: `src/modules/auth-access/schemas.ts`, `src/modules/auth-access/service.ts`, `src/modules/auth-access/queries.ts`, `tests/db/auth-access.test.ts`

**Interfaces:**
- Produces: `createUserSchema` (`{ email, name, password, role: Role, venueIds: string[], phone?, defaultCommissionBps? }`); `authAccess.createUser(ctx, input): Promise<{ id: string }>` (solo `user.manage`); `authAccess.setVenueAssignments(ctx, userId, venueIds): Promise<void>`; `authAccess.setRole(ctx, userId, role)`; `authAccess.archiveUser(ctx, userId)`; `authAccessQueries.listUsers(ctx)`; `authAccessQueries.getUser(ctx, id)`.

- [ ] **Step 1: Prueba**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize, type Ctx } from '@/lib/authz'
import { buildUserCtx } from '@/lib/authz/server'
import { prisma } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { authAccess } from '@/modules/auth-access/service'
import { truncateAll, withPgClient } from '../helpers/db'
import { createVenue } from '../helpers/sync'

const ownerCtx: Ctx = { actor: { kind: 'user', id: 'owner', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }

describe('auth-access', () => {
  beforeEach(truncateAll)
  it('propietario crea vendedor con asignaciones y el ctx resultante refleja alcance', async () => {
    const v1 = await withPgClient((c) => createVenue(c, 'A'))
    const v2 = await withPgClient((c) => createVenue(c, 'B'))
    const { id } = await authAccess.createUser(ownerCtx, { email: 'v@test.local', name: 'Vendedor', password: 'ContraseñaLarga123', role: 'SELLER', venueIds: [v1] })
    const ctx = await buildUserCtx(id)
    expect(ctx?.venueIds).toEqual([v1])
    expect(() => authorize(ctx!, 'venue.read', v2)).toThrow(ForbiddenError)
    await authAccess.setVenueAssignments(ownerCtx, id, [v1, v2])
    expect((await buildUserCtx(id))?.venueIds).toEqual(expect.arrayContaining([v1, v2]))
    expect(await prisma.auditLog.count({ where: { entity: 'User', entityId: id } })).toBeGreaterThanOrEqual(2)
  })
  it('un administrador no puede crear usuarios', async () => {
    const adminCtx: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: [] }
    await expect(authAccess.createUser(adminCtx, { email: 'x@test.local', name: 'X', password: 'ContraseñaLarga123', role: 'SELLER', venueIds: [] })).rejects.toBeInstanceOf(ForbiddenError)
  })
  it('usuario archivado no obtiene ctx', async () => {
    const { id } = await authAccess.createUser(ownerCtx, { email: 'z@test.local', name: 'Z', password: 'ContraseñaLarga123', role: 'ADMIN', venueIds: [] })
    await authAccess.archiveUser(ownerCtx, id)
    expect(await buildUserCtx(id)).toBeNull()
    expect(await prisma.session.count({ where: { userId: id } })).toBe(0)
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test:db -- auth-access`.

- [ ] **Step 3: Implementar**

`src/modules/auth-access/schemas.ts`:

```ts
import { z } from 'zod'
import { ROLES } from '@/lib/authz'

export const createUserSchema = z.object({
  email: z.string().email().transform((s) => s.trim().toLowerCase()),
  name: z.string().trim().min(2).max(120),
  password: z.string().min(10).max(128),
  role: z.enum(ROLES),
  venueIds: z.array(z.string().min(1)).default([]),
  phone: z.string().trim().min(8).max(20).optional(),
  defaultCommissionBps: z.number().int().min(0).max(10_000).default(0),
})
export type CreateUserInput = z.infer<typeof createUserSchema>
export const setAssignmentsSchema = z.object({ userId: z.string().min(1), venueIds: z.array(z.string().min(1)) })
```

`src/modules/auth-access/service.ts`:

```ts
import { auth } from '@/lib/auth'
import { actorId, actorLabel, authorize, type Ctx, type Role } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { AppError, NotFoundError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { createUserSchema, type CreateUserInput } from './schemas'

async function assertVenuesExist(venueIds: string[]): Promise<void> {
  if (venueIds.length === 0) return
  const n = await prisma.venue.count({ where: { id: { in: venueIds }, archivedAt: null } })
  if (n !== new Set(venueIds).size) throw new AppError('VENUE_NOT_FOUND', 'Algún salón no existe', 422, 'venueIds')
}

export const authAccess = {
  async createUser(ctx: Ctx, raw: CreateUserInput): Promise<{ id: string }> {
    authorize(ctx, 'user.manage')
    const input = createUserSchema.parse(raw)
    await assertVenuesExist(input.venueIds)
    // Better Auth crea el usuario fuera de nuestra transacción; después fijamos rol y asignaciones en una.
    let created: { user: { id: string } }
    try {
      created = await auth.api.signUpEmail({ body: { email: input.email, password: input.password, name: input.name } })
    } catch (e) {
      throw new AppError('USER_CREATE_FAILED', e instanceof Error && /exist/i.test(e.message) ? 'Ese correo ya está registrado' : 'No se pudo crear el usuario', 422, 'email')
    }
    const id = created.user.id
    await withTx(async (tx) => {
      await tx.user.update({ where: { id }, data: { role: input.role, phone: input.phone ?? null, defaultCommissionBps: input.defaultCommissionBps } })
      if (input.venueIds.length) await tx.userVenueAssignment.createMany({ data: input.venueIds.map((venueId) => ({ userId: id, venueId })) })
      await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'user.create', entity: 'User', entityId: id, after: { email: input.email, role: input.role, venueIds: input.venueIds } })
    })
    return { id }
  },

  async setVenueAssignments(ctx: Ctx, userId: string, venueIds: string[]): Promise<void> {
    authorize(ctx, 'user.manage')
    await assertVenuesExist(venueIds)
    await withTx(async (tx) => {
      const before = await tx.userVenueAssignment.findMany({ where: { userId }, select: { venueId: true } })
      await tx.userVenueAssignment.deleteMany({ where: { userId } })
      if (venueIds.length) await tx.userVenueAssignment.createMany({ data: venueIds.map((venueId) => ({ userId, venueId })) })
      await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'user.assignments', entity: 'User', entityId: userId, before: before.map((b) => b.venueId), after: venueIds })
    })
  },

  async setRole(ctx: Ctx, userId: string, role: Role): Promise<void> {
    authorize(ctx, 'user.manage')
    await withTx(async (tx) => {
      const u = await tx.user.findUnique({ where: { id: userId } })
      if (!u) throw new NotFoundError('Usuario')
      await tx.user.update({ where: { id: userId }, data: { role } })
      await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'user.role', entity: 'User', entityId: userId, before: u.role, after: role })
    })
  },

  async archiveUser(ctx: Ctx, userId: string): Promise<void> {
    authorize(ctx, 'user.manage')
    if (ctx.actor.kind === 'user' && ctx.actor.id === userId) throw new AppError('SELF_ARCHIVE', 'No puedes archivar tu propio usuario', 422)
    await withTx(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { archivedAt: new Date() } })
      await tx.session.deleteMany({ where: { userId } })
      await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'user.archive', entity: 'User', entityId: userId })
    })
  },
}
```

`src/modules/auth-access/queries.ts`:

```ts
import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'

export const authAccessQueries = {
  listUsers(ctx: Ctx) {
    authorize(ctx, 'user.manage')
    return prisma.user.findMany({
      where: { archivedAt: null }, orderBy: { name: 'asc' },
      select: { id: true, name: true, email: true, role: true, phone: true, venueAssignments: { select: { venueId: true, venue: { select: { name: true } } } } },
    })
  },
  getUser(ctx: Ctx, id: string) {
    authorize(ctx, 'user.manage')
    return prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true, phone: true, defaultCommissionBps: true, venueAssignments: { select: { venueId: true } } } })
  },
}
```

- [ ] **Step 4: Verde**: `pnpm test:db -- auth-access`; `pnpm typecheck`.
- [ ] **Step 5: Commit**: `git add -A && git commit -m "feat(auth-access): alta de usuarios, roles y asignación de salones con auditoría"`

---

### Task 13: Módulo `settings`: empresa y políticas (fila única)

**Req/CA:** D-23, R-01. Apariencia y `enabledModules` se añaden en V0.5.

**Files:**
- Create: `src/modules/settings/schemas.ts`, `src/modules/settings/service.ts`, `src/modules/settings/queries.ts`, `tests/db/settings.test.ts`

**Interfaces:**
- Produces: `companySchema`, `settingsSchema` (Zod; `depositRuleValue` como cadena de centavos/bps); `settingsService.ensureDefaults(): Promise<void>` (crea filas 1 si faltan; la llama CLI `create-owner` y `/api/health` no); `settingsService.updateCompany(ctx, input)`; `settingsService.updateSettings(ctx, input)`; `settingsQueries.getCompany(): Promise<Company>` (sin ctx: datos públicos de cabecera; `getCompanyPrivate(ctx)` para `settings.manage`); `settingsQueries.getSettings(ctx)`; regla: cambiar `timeZone` con `timeZoneLockedAt` fijado → `TIMEZONE_LOCKED` (D-23).

- [ ] **Step 1: Prueba**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { settingsQueries } from '@/modules/settings/queries'
import { settingsService } from '@/modules/settings/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const admin: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: ['v'] }

describe('settings', () => {
  beforeEach(async () => { await truncateAll(); await settingsService.ensureDefaults() })
  it('defaults: Tijuana, MXN, apartado 48 h, anticipo 30 %', async () => {
    const c = await settingsQueries.getCompany(); const s = await settingsQueries.getSettings(owner)
    expect(c.timeZone).toBe('America/Tijuana'); expect(c.currency).toBe('MXN'); expect(s.holdHours).toBe(48); expect(s.depositRuleType).toBe('PERCENT'); expect(s.depositRuleValue).toBe(3000n)
  })
  it('solo propietario edita; valida zona horaria', async () => {
    await expect(settingsService.updateCompany(admin, { name: 'X' })).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(settingsService.updateCompany(owner, { name: 'X', timeZone: 'Marte/Base' })).rejects.toMatchObject({ code: 'VALIDATION' })
    await settingsService.updateCompany(owner, { name: 'Villa Demo', timeZone: 'America/Mexico_City' })
    expect((await settingsQueries.getCompany()).timeZone).toBe('America/Mexico_City')
  })
  it('zona bloqueada tras timeZoneLockedAt', async () => {
    await prisma.company.update({ where: { id: 1 }, data: { timeZoneLockedAt: new Date() } })
    await expect(settingsService.updateCompany(owner, { timeZone: 'America/Mexico_City' })).rejects.toMatchObject({ code: 'TIMEZONE_LOCKED' })
    await settingsService.updateCompany(owner, { name: 'Sigue editable' })
  })
  it('settings: anticipo fijo en centavos y auditoría', async () => {
    await settingsService.updateSettings(owner, { depositRuleType: 'FIXED', depositRuleValue: '500000', holdHours: 24 })
    const s = await settingsQueries.getSettings(owner)
    expect(s.depositRuleValue).toBe(500000n); expect(s.holdHours).toBe(24)
    expect(await prisma.auditLog.count({ where: { entity: 'Settings' } })).toBe(1)
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test:db -- settings`.

- [ ] **Step 3: Implementar**

`src/modules/settings/schemas.ts`:

```ts
import { z } from 'zod'
import { isValidTimeZone } from '@/lib/time'

export const companySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  legalName: z.string().trim().max(200).nullable().optional(),
  taxId: z.string().trim().max(20).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  email: z.string().email().nullable().optional(),
  timeZone: z.string().refine(isValidTimeZone, 'Zona horaria inválida').optional(),
  currency: z.literal('MXN').optional(),
})
export type CompanyInput = z.infer<typeof companySchema>

const centsOrBps = z.string().regex(/^\d+$/, 'Debe ser un entero').transform((s) => BigInt(s))
export const settingsSchema = z.object({
  holdHours: z.number().int().min(1).max(24 * 30).optional(),
  depositRuleType: z.enum(['PERCENT', 'FIXED']).optional(),
  depositRuleValue: centsOrBps.optional(),
  settlementDaysBefore: z.number().int().min(0).max(365).optional(),
  sellerMaxDiscountBps: z.number().int().min(0).max(10_000).optional(),
  reminderLateToleranceMin: z.number().int().min(0).max(240).optional(),
  appointmentDefaultDurationMin: z.number().int().min(15).max(480).optional(),
  autoIssueContract: z.boolean().optional(),
}).refine((s) => s.depositRuleType !== 'PERCENT' || s.depositRuleValue === undefined || s.depositRuleValue <= 10_000n, { message: 'El porcentaje no puede exceder 100 %', path: ['depositRuleValue'] })
export type SettingsInput = z.input<typeof settingsSchema>
```

`src/modules/settings/service.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { AppError, ValidationError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { companySchema, settingsSchema, type CompanyInput, type SettingsInput } from './schemas'

export const settingsService = {
  async ensureDefaults(): Promise<void> {
    await prisma.company.upsert({ where: { id: 1 }, update: {}, create: { id: 1, name: 'Mi empresa' } })
    await prisma.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } })
  },

  async updateCompany(ctx: Ctx, raw: CompanyInput): Promise<void> {
    authorize(ctx, 'settings.manage')
    const parsed = companySchema.safeParse(raw)
    if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? 'Datos inválidos', String(parsed.error.issues[0]?.path[0] ?? ''))
    const input = parsed.data
    await withTx(async (tx) => {
      const before = await tx.company.findUniqueOrThrow({ where: { id: 1 } })
      if (input.timeZone && input.timeZone !== before.timeZone && before.timeZoneLockedAt) {
        throw new AppError('TIMEZONE_LOCKED', 'La zona horaria quedó fija al crear la primera reserva', 409, 'timeZone')
      }
      const after = await tx.company.update({ where: { id: 1 }, data: input })
      await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'company.update', entity: 'Company', entityId: '1', before, after })
    })
  },

  async updateSettings(ctx: Ctx, raw: SettingsInput): Promise<void> {
    authorize(ctx, 'settings.manage')
    const parsed = settingsSchema.safeParse(raw)
    if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? 'Datos inválidos', String(parsed.error.issues[0]?.path[0] ?? ''))
    await withTx(async (tx) => {
      const before = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
      const after = await tx.settings.update({ where: { id: 1 }, data: parsed.data })
      await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'settings.update', entity: 'Settings', entityId: '1', before, after })
    })
  },
}
```

`src/modules/settings/queries.ts`:

```ts
import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'

export const settingsQueries = {
  /** Datos de cabecera visibles para cualquier usuario autenticado (nombre, logo, zona, moneda). */
  async getCompany() {
    return prisma.company.findUniqueOrThrow({ where: { id: 1 } })
  },
  async getSettings(ctx: Ctx) {
    authorize(ctx, 'venue.read')
    return prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
  },
}
```

- [ ] **Step 4: Verde** y typecheck.
- [ ] **Step 5: Commit**: `git add -A && git commit -m "feat(settings): empresa y políticas de fila única con bloqueo de zona horaria"`

---

### Task 14: Módulo `venues`

**Req/CA:** R-02, D-02.

**Files:**
- Create: `src/modules/venues/schemas.ts`, `src/modules/venues/service.ts`, `src/modules/venues/queries.ts`, `tests/db/venues.test.ts`

**Interfaces:**
- Produces: `venueSchema` (`{ name, capacity, occupancyMode, shifts: {name,start,end,endsNextDay}[], bufferBeforeMin, bufferAfterMin, depositRuleType?, depositRuleValue? }`); `venuesService.create(ctx, input): Promise<{ id }>`; `venuesService.update(ctx, id, input)`; `venuesService.archive(ctx, id)`; `venuesQueries.listForCtx(ctx)` (solo salones en alcance, no archivados); `venuesQueries.getInScope(ctx, id)` (lanza `Forbidden`/`NotFound`).

- [ ] **Step 1: Prueba**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { venuesQueries } from '@/modules/venues/queries'
import { venuesService } from '@/modules/venues/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const base = { name: 'Salón Norte', capacity: 150, occupancyMode: 'FULL_DAY' as const, shifts: [], bufferBeforeMin: 60, bufferAfterMin: 120 }

describe('venues', () => {
  beforeEach(truncateAll)
  it('crea, lista por alcance y archiva', async () => {
    const { id: v1 } = await venuesService.create(owner, base)
    const { id: v2 } = await venuesService.create(owner, { ...base, name: 'Jardín Sur' })
    const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: [v1] }
    expect((await venuesQueries.listForCtx(seller)).map((v) => v.id)).toEqual([v1])
    expect((await venuesQueries.listForCtx(owner)).length).toBe(2)
    await expect(venuesQueries.getInScope(seller, v2)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await venuesService.archive(owner, v2)
    expect((await venuesQueries.listForCtx(owner)).length).toBe(1)
  })
  it('SHIFTS exige turnos válidos; vendedor no crea', async () => {
    await expect(venuesService.create(owner, { ...base, occupancyMode: 'SHIFTS', shifts: [] })).rejects.toMatchObject({ code: 'VALIDATION' })
    await venuesService.create(owner, { ...base, occupancyMode: 'SHIFTS', shifts: [{ name: 'Matutino', start: '09:00', end: '15:00', endsNextDay: false }, { name: 'Nocturno', start: '19:00', end: '02:00', endsNextDay: true }] })
    const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: [] }
    await expect(venuesService.create(seller, base)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test:db -- venues`.

- [ ] **Step 3: Implementar**

`src/modules/venues/schemas.ts`:

```ts
import { z } from 'zod'

const time = z.string().regex(/^\d{2}:\d{2}$/, 'Hora HH:mm')
export const shiftSchema = z.object({ name: z.string().trim().min(1).max(40), start: time, end: time, endsNextDay: z.boolean().default(false) })
export const venueSchema = z.object({
  name: z.string().trim().min(2).max(120),
  capacity: z.number().int().min(0).max(100_000).default(0),
  occupancyMode: z.enum(['FULL_DAY', 'SHIFTS', 'TIME_RANGE']).default('FULL_DAY'),
  shifts: z.array(shiftSchema).default([]),
  bufferBeforeMin: z.number().int().min(0).max(24 * 60).default(0),
  bufferAfterMin: z.number().int().min(0).max(24 * 60).default(0),
  depositRuleType: z.enum(['PERCENT', 'FIXED']).nullable().optional(),
  depositRuleValue: z.string().regex(/^\d+$/).transform((s) => BigInt(s)).nullable().optional(),
}).refine((v) => v.occupancyMode !== 'SHIFTS' || v.shifts.length > 0, { message: 'Define al menos un turno', path: ['shifts'] })
export type VenueInput = z.input<typeof venueSchema>
```

`src/modules/venues/service.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { NotFoundError, ValidationError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { venueSchema, type VenueInput } from './schemas'

function parse(raw: VenueInput) {
  const r = venueSchema.safeParse(raw)
  if (!r.success) throw new ValidationError(r.error.issues[0]?.message ?? 'Datos inválidos', String(r.error.issues[0]?.path[0] ?? ''))
  return r.data
}

export const venuesService = {
  async create(ctx: Ctx, raw: VenueInput): Promise<{ id: string }> {
    authorize(ctx, 'venue.manage')
    const input = parse(raw)
    return withTx(async (tx) => {
      const v = await tx.venue.create({ data: { ...input, shifts: input.shifts } })
      await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'venue.create', entity: 'Venue', entityId: v.id, after: input })
      return { id: v.id }
    })
  },
  async update(ctx: Ctx, id: string, raw: VenueInput): Promise<void> {
    authorize(ctx, 'venue.manage')
    const input = parse(raw)
    await withTx(async (tx) => {
      const before = await tx.venue.findUnique({ where: { id } })
      if (!before || before.archivedAt) throw new NotFoundError('Salón')
      await tx.venue.update({ where: { id }, data: { ...input, shifts: input.shifts } })
      await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'venue.update', entity: 'Venue', entityId: id, before, after: input })
    })
  },
  async archive(ctx: Ctx, id: string): Promise<void> {
    authorize(ctx, 'venue.manage')
    await withTx(async (tx) => {
      const v = await tx.venue.findUnique({ where: { id } })
      if (!v) throw new NotFoundError('Salón')
      await tx.venue.update({ where: { id }, data: { archivedAt: new Date() } })
      await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'venue.archive', entity: 'Venue', entityId: id })
    })
  },
}
```

`src/modules/venues/queries.ts`:

```ts
import { authorize, inScope, scopeFilter, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'

export const venuesQueries = {
  listForCtx(ctx: Ctx) {
    authorize(ctx, 'venue.read')
    const scope = scopeFilter(ctx)
    return prisma.venue.findMany({ where: { archivedAt: null, ...(scope.venueId ? { id: scope.venueId } : {}) }, orderBy: { name: 'asc' } })
  },
  async getInScope(ctx: Ctx, id: string) {
    authorize(ctx, 'venue.read')
    const v = await prisma.venue.findUnique({ where: { id } })
    if (!v || v.archivedAt) throw new NotFoundError('Salón')
    if (!inScope(ctx, v.id)) throw new ForbiddenError('Este salón está fuera de tu alcance')
    return v
  },
}
```

- [ ] **Step 4: Verde** y typecheck.
- [ ] **Step 5: Commit**: `git add -A && git commit -m "feat(venues): alta, edición y archivo de salones con alcance"`

---

### Task 15: UI mínima: login, restablecer, shell y configuración (empresa, salones, equipo)

**Req/CA:** R-15 (acceso). Scaffold; **no** CA-25. Tokens CSS semánticos obligatorios (`bg-background`, `text-foreground`, `bg-primary`). Sin hex de marca. No prototipos de Inicio/Calendario/Detalle.

**Files:**
- Create: `src/app/(auth)/login/page.tsx`, `src/app/(auth)/login/login-form.tsx`, `src/app/(auth)/restablecer/page.tsx`, `src/app/(auth)/restablecer/reset-form.tsx`, `src/app/(app)/layout.tsx`, `src/app/(app)/page.tsx`, `src/app/(app)/configuracion/empresa/page.tsx`, `src/app/(app)/configuracion/empresa/actions.ts`, `src/app/(app)/configuracion/salones/page.tsx`, `src/app/(app)/configuracion/salones/actions.ts`, `src/app/(app)/configuracion/equipo/page.tsx`, `src/app/(app)/configuracion/equipo/actions.ts`, `src/components/ui/*` (shadcn), `src/components/form-message.tsx`
- Modify: `src/app/layout.tsx` (lang `es`), `src/app/page.tsx` (redirige a `/(app)`), `src/app/globals.css`

**Interfaces:**
- Consumes: `requireCtx`, `authAccess`, `settingsService`, `settingsQueries`, `venuesService`, `venuesQueries`, `toResult`.
- Produces: patrón de Server Action `async function action(prev: Result<T> | null, formData: FormData): Promise<Result<T>>` usado con `useActionState`; componente `FormMessage` que muestra `error.message` o éxito.

- [ ] **Step 1: shadcn y componentes base**

```bash
pnpm dlx shadcn@4.21.4 init --defaults --yes
pnpm dlx shadcn@4.21.4 add button input label card select checkbox --yes
```

Los componentes quedan copiados en `src/components/ui/` y se versionan.

- [ ] **Step 2: Layout raíz y redirección**

`src/app/layout.tsx`:

```tsx
import type { Metadata } from 'next'
import './globals.css'
export const metadata: Metadata = { title: 'Cita Ágil', description: 'Reservas, clientes y pagos de tu salón en un solo lugar' }
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="es"><body className="min-h-dvh bg-background text-foreground antialiased">{children}</body></html>)
}
```

`src/app/page.tsx`:

```tsx
import { redirect } from 'next/navigation'
export default function Index() { redirect('/inicio') }
```

- [ ] **Step 3: Login y restablecer**

`src/app/(auth)/login/page.tsx`:

```tsx
import { redirect } from 'next/navigation'
import { getCtx } from '@/lib/authz/server'
import { LoginForm } from './login-form'
export default async function LoginPage() {
  if (await getCtx()) redirect('/inicio')
  return (<main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6"><h1 className="text-2xl font-semibold">Cita Ágil</h1><LoginForm /></main>)
}
```

`src/app/(auth)/login/login-form.tsx`:

```tsx
'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { signIn } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function LoginForm() {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setPending(true); setError(null)
    const fd = new FormData(e.currentTarget)
    const { error } = await signIn.email({ email: String(fd.get('email')), password: String(fd.get('password')) })
    setPending(false)
    if (error) { setError('Correo o contraseña incorrectos'); return }
    router.replace('/inicio'); router.refresh()
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" aria-describedby={error ? 'login-error' : undefined}>
      <div className="grid gap-2"><Label htmlFor="email">Correo</Label><Input id="email" name="email" type="email" autoComplete="username" required className="h-11 text-base" /></div>
      <div className="grid gap-2"><Label htmlFor="password">Contraseña</Label><Input id="password" name="password" type="password" autoComplete="current-password" required className="h-11 text-base" /></div>
      {error && <p id="login-error" role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={pending} className="h-11">{pending ? 'Entrando…' : 'Entrar'}</Button>
      <p className="text-sm text-muted-foreground">¿Olvidaste tu contraseña? Pide a tu propietario un enlace de recuperación.</p>
    </form>
  )
}
```

`src/app/(auth)/restablecer/page.tsx`:

```tsx
import { ResetForm } from './reset-form'
export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams
  if (!token || error) return <main className="mx-auto max-w-sm p-6"><p role="alert">El enlace no es válido o ya caducó. Solicita uno nuevo.</p></main>
  return (<main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6"><h1 className="text-2xl font-semibold">Nueva contraseña</h1><ResetForm token={token} /></main>)
}
```

`src/app/(auth)/restablecer/reset-form.tsx`:

```tsx
'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function ResetForm({ token }: { token: string }) {
  const router = useRouter()
  const [msg, setMsg] = useState<string | null>(null)
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const newPassword = String(new FormData(e.currentTarget).get('password'))
    if (newPassword.length < 10) { setMsg('Mínimo 10 caracteres'); return }
    const { error } = await authClient.resetPassword({ newPassword, token })
    if (error) { setMsg('El enlace no es válido o ya caducó'); return }
    router.replace('/login')
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="grid gap-2"><Label htmlFor="password">Nueva contraseña (mínimo 10)</Label><Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} className="h-11 text-base" /></div>
      {msg && <p role="alert" className="text-sm text-destructive">{msg}</p>}
      <Button type="submit" className="h-11">Guardar</Button>
    </form>
  )
}
```

- [ ] **Step 4: Shell autenticado**

`src/app/(app)/layout.tsx`:

```tsx
import Link from 'next/link'
import { requireCtx } from '@/lib/authz/server'
import { settingsQueries } from '@/modules/settings/queries'

const NAV = [{ href: '/inicio', label: 'Inicio' }, { href: '/configuracion/empresa', label: 'Empresa' }, { href: '/configuracion/salones', label: 'Salones' }, { href: '/configuracion/equipo', label: 'Equipo' }]

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx()
  const company = await settingsQueries.getCompany()
  const isOwner = ctx.actor.kind === 'user' && ctx.actor.role === 'OWNER'
  const items = isOwner ? NAV : NAV.slice(0, 1)
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <header className="flex items-center justify-between border-b p-4 md:hidden"><span className="font-semibold">{company.name}</span></header>
      <nav aria-label="Principal" className="order-last flex justify-around border-t bg-background p-2 md:order-first md:w-56 md:flex-col md:justify-start md:gap-1 md:border-r md:border-t-0 md:p-4">
        {items.map((i) => <Link key={i.href} href={i.href} className="flex min-h-11 items-center rounded px-3 text-sm hover:bg-muted">{i.label}</Link>)}
        <form action="/api/auth/sign-out" method="post" className="md:mt-auto"><button className="flex min-h-11 items-center px-3 text-sm text-muted-foreground">Salir</button></form>
      </nav>
      <main className="flex-1 p-4 md:p-8">{children}</main>
    </div>
  )
}
```

`src/app/(app)/inicio/page.tsx` (crear la carpeta `inicio`):

```tsx
import { requireCtx } from '@/lib/authz/server'
import { venuesQueries } from '@/modules/venues/queries'
export default async function Home() {
  const ctx = await requireCtx()
  const venues = await venuesQueries.listForCtx(ctx)
  return (<section className="grid gap-4"><h1 className="text-xl font-semibold">Hola, {ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}</h1>
    <p className="text-muted-foreground">Salones a tu alcance: {venues.length === 0 ? 'ninguno todavía' : venues.map((v) => v.name).join(', ')}</p></section>)
}
```

`src/components/form-message.tsx`:

```tsx
import type { Result } from '@/lib/result'
export function FormMessage({ state, success = 'Guardado' }: { state: Result<unknown> | null; success?: string }) {
  if (!state) return null
  return state.ok ? <p role="status" className="text-sm text-green-700">{success}</p> : <p role="alert" className="text-sm text-destructive">{state.error.message}</p>
}
```

- [ ] **Step 5: Configuración de empresa**

`src/app/(app)/configuracion/empresa/actions.ts`:

```ts
'use server'
import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, toResult, type Result } from '@/lib/result'
import { settingsService } from '@/modules/settings/service'

export async function updateCompanyAction(_prev: Result<null> | null, fd: FormData): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await settingsService.updateCompany(ctx, {
      name: String(fd.get('name') ?? ''), legalName: String(fd.get('legalName') ?? '') || null, phone: String(fd.get('phone') ?? '') || null,
      email: String(fd.get('email') ?? '') || null, address: String(fd.get('address') ?? '') || null, timeZone: String(fd.get('timeZone') ?? ''),
    })
    revalidatePath('/configuracion/empresa')
    return ok(null)
  } catch (e) { return toResult(e) }
}
```

`src/app/(app)/configuracion/empresa/page.tsx`:

```tsx
import { authorize } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { settingsQueries } from '@/modules/settings/queries'
import { CompanyForm } from './company-form'
export default async function CompanyPage() {
  const ctx = await requireCtx(); authorize(ctx, 'settings.manage')
  const company = await settingsQueries.getCompany()
  return (<section className="grid max-w-xl gap-4"><h1 className="text-xl font-semibold">Empresa</h1><CompanyForm company={company} /></section>)
}
```

`src/app/(app)/configuracion/empresa/company-form.tsx`:

```tsx
'use client'
import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FormMessage } from '@/components/form-message'
import { updateCompanyAction } from './actions'

type Company = { name: string; legalName: string | null; phone: string | null; email: string | null; address: string | null; timeZone: string; timeZoneLockedAt: Date | null }
export function CompanyForm({ company }: { company: Company }) {
  const [state, action, pending] = useActionState(updateCompanyAction, null)
  const field = (id: string, label: string, def: string | null, type = 'text') => (
    <div className="grid gap-2"><Label htmlFor={id}>{label}</Label><Input id={id} name={id} type={type} defaultValue={def ?? ''} className="h-11 text-base" /></div>)
  return (
    <form action={action} className="grid gap-4">
      {field('name', 'Nombre comercial', company.name)}
      {field('legalName', 'Razón social', company.legalName)}
      {field('phone', 'Teléfono', company.phone, 'tel')}
      {field('email', 'Correo', company.email, 'email')}
      {field('address', 'Dirección', company.address)}
      <div className="grid gap-2"><Label htmlFor="timeZone">Zona horaria</Label>
        <Input id="timeZone" name="timeZone" defaultValue={company.timeZone} disabled={!!company.timeZoneLockedAt} className="h-11 text-base" />
        <p className="text-sm text-muted-foreground">{company.timeZoneLockedAt ? 'Fija desde la primera reserva.' : 'Se fija al crear la primera reserva.'}</p></div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="h-11">{pending ? 'Guardando…' : 'Guardar'}</Button>
    </form>)
}
```

- [ ] **Step 6: Salones**

`src/app/(app)/configuracion/salones/actions.ts`:

```ts
'use server'
import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, toResult, type Result } from '@/lib/result'
import { venuesService } from '@/modules/venues/service'

export async function createVenueAction(_prev: Result<{ id: string }> | null, fd: FormData): Promise<Result<{ id: string }>> {
  try {
    const ctx = await requireCtx()
    const r = await venuesService.create(ctx, {
      name: String(fd.get('name') ?? ''), capacity: Number(fd.get('capacity') ?? 0),
      occupancyMode: (String(fd.get('occupancyMode') ?? 'FULL_DAY') as 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'),
      shifts: [], bufferBeforeMin: Number(fd.get('bufferBeforeMin') ?? 0), bufferAfterMin: Number(fd.get('bufferAfterMin') ?? 0),
    })
    revalidatePath('/configuracion/salones')
    return ok(r)
  } catch (e) { return toResult(e) }
}
export async function archiveVenueAction(id: string): Promise<Result<null>> {
  try { const ctx = await requireCtx(); await venuesService.archive(ctx, id); revalidatePath('/configuracion/salones'); return ok(null) } catch (e) { return toResult(e) }
}
```

`src/app/(app)/configuracion/salones/page.tsx`:

```tsx
import { authorize } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { venuesQueries } from '@/modules/venues/queries'
import { VenueForm } from './venue-form'
import { archiveVenueAction } from './actions'
export default async function VenuesPage() {
  const ctx = await requireCtx(); authorize(ctx, 'venue.manage')
  const venues = await venuesQueries.listForCtx(ctx)
  return (
    <section className="grid max-w-xl gap-6">
      <h1 className="text-xl font-semibold">Salones</h1>
      <ul className="grid gap-2">{venues.length === 0 && <li className="text-muted-foreground">Aún no hay salones. Crea el primero.</li>}
        {venues.map((v) => (<li key={v.id} className="flex items-center justify-between rounded border p-3"><span>{v.name} · {v.occupancyMode === 'FULL_DAY' ? 'Día completo' : v.occupancyMode === 'SHIFTS' ? 'Turnos' : 'Horario'} · cap. {v.capacity}</span>
          <form action={archiveVenueAction.bind(null, v.id)}><button className="min-h-11 px-3 text-sm text-muted-foreground">Archivar</button></form></li>))}
      </ul>
      <VenueForm />
    </section>)
}
```

`src/app/(app)/configuracion/salones/venue-form.tsx`:

```tsx
'use client'
import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FormMessage } from '@/components/form-message'
import { createVenueAction } from './actions'

export function VenueForm() {
  const [state, action, pending] = useActionState(createVenueAction, null)
  return (
    <form action={action} className="grid gap-4 rounded border p-4">
      <h2 className="font-medium">Nuevo salón</h2>
      <div className="grid gap-2"><Label htmlFor="name">Nombre</Label><Input id="name" name="name" required className="h-11 text-base" /></div>
      <div className="grid gap-2"><Label htmlFor="capacity">Capacidad (personas)</Label><Input id="capacity" name="capacity" type="number" min={0} defaultValue={0} className="h-11 text-base" /></div>
      <div className="grid gap-2"><Label htmlFor="occupancyMode">Cómo se renta</Label>
        <select id="occupancyMode" name="occupancyMode" className="h-11 rounded border bg-background px-3 text-base" defaultValue="FULL_DAY">
          <option value="FULL_DAY">Día completo</option><option value="TIME_RANGE">Por horario</option></select>
        <p className="text-sm text-muted-foreground">Los turnos se configuran al editar el salón (V1).</p></div>
      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2"><Label htmlFor="bufferBeforeMin">Montaje (min antes)</Label><Input id="bufferBeforeMin" name="bufferBeforeMin" type="number" min={0} defaultValue={0} className="h-11 text-base" /></div>
        <div className="grid gap-2"><Label htmlFor="bufferAfterMin">Limpieza (min después)</Label><Input id="bufferAfterMin" name="bufferAfterMin" type="number" min={0} defaultValue={0} className="h-11 text-base" /></div></div>
      <FormMessage state={state} success="Salón creado" />
      <Button type="submit" disabled={pending} className="h-11">{pending ? 'Creando…' : 'Crear salón'}</Button>
    </form>)
}
```

- [ ] **Step 7: Equipo**

`src/app/(app)/configuracion/equipo/actions.ts`:

```ts
'use server'
import { revalidatePath } from 'next/cache'
import { isRole } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { ok, toResult, type Result } from '@/lib/result'
import { authAccess } from '@/modules/auth-access/service'

export async function createUserAction(_prev: Result<{ id: string }> | null, fd: FormData): Promise<Result<{ id: string }>> {
  try {
    const ctx = await requireCtx()
    const role = String(fd.get('role') ?? 'SELLER')
    const r = await authAccess.createUser(ctx, {
      email: String(fd.get('email') ?? ''), name: String(fd.get('name') ?? ''), password: String(fd.get('password') ?? ''),
      role: isRole(role) ? role : 'SELLER', venueIds: fd.getAll('venueIds').map(String), defaultCommissionBps: 0,
    })
    revalidatePath('/configuracion/equipo')
    return ok(r)
  } catch (e) { return toResult(e) }
}
```

`src/app/(app)/configuracion/equipo/page.tsx`:

```tsx
import { authorize } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { authAccessQueries } from '@/modules/auth-access/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { UserForm } from './user-form'
const ROLE_LABEL: Record<string, string> = { OWNER: 'Propietario', ADMIN: 'Administrador', SELLER: 'Vendedor' }
export default async function TeamPage() {
  const ctx = await requireCtx(); authorize(ctx, 'user.manage')
  const [users, venues] = await Promise.all([authAccessQueries.listUsers(ctx), venuesQueries.listForCtx(ctx)])
  return (
    <section className="grid max-w-xl gap-6">
      <h1 className="text-xl font-semibold">Equipo</h1>
      <ul className="grid gap-2">{users.map((u) => (<li key={u.id} className="rounded border p-3"><div>{u.name} · {ROLE_LABEL[u.role] ?? u.role}</div>
        <div className="text-sm text-muted-foreground">{u.role === 'OWNER' ? 'Todos los salones' : u.venueAssignments.map((a) => a.venue.name).join(', ') || 'Sin salones asignados'}</div></li>))}</ul>
      <UserForm venues={venues.map((v) => ({ id: v.id, name: v.name }))} />
    </section>)
}
```

`src/app/(app)/configuracion/equipo/user-form.tsx`:

```tsx
'use client'
import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FormMessage } from '@/components/form-message'
import { createUserAction } from './actions'

export function UserForm({ venues }: { venues: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createUserAction, null)
  return (
    <form action={action} className="grid gap-4 rounded border p-4">
      <h2 className="font-medium">Nuevo usuario</h2>
      <div className="grid gap-2"><Label htmlFor="name">Nombre</Label><Input id="name" name="name" required className="h-11 text-base" /></div>
      <div className="grid gap-2"><Label htmlFor="email">Correo</Label><Input id="email" name="email" type="email" required className="h-11 text-base" /></div>
      <div className="grid gap-2"><Label htmlFor="password">Contraseña temporal (mínimo 10)</Label><Input id="password" name="password" type="text" minLength={10} required className="h-11 text-base" /></div>
      <div className="grid gap-2"><Label htmlFor="role">Rol</Label>
        <select id="role" name="role" defaultValue="SELLER" className="h-11 rounded border bg-background px-3 text-base"><option value="SELLER">Vendedor</option><option value="ADMIN">Administrador</option><option value="OWNER">Propietario</option></select></div>
      <fieldset className="grid gap-2"><legend className="text-sm font-medium">Salones asignados (no aplica a propietario)</legend>
        {venues.map((v) => (<label key={v.id} className="flex min-h-11 items-center gap-2"><input type="checkbox" name="venueIds" value={v.id} className="size-5" />{v.name}</label>))}</fieldset>
      <FormMessage state={state} success="Usuario creado" />
      <Button type="submit" disabled={pending} className="h-11">{pending ? 'Creando…' : 'Crear usuario'}</Button>
    </form>)
}
```

- [ ] **Step 8: Verificar manualmente y por build**

```bash
pnpm typecheck && pnpm lint && pnpm build
OPERATOR=dev pnpm cli create-owner --email p@test.local --name Propietario --password ContraseñaLarga123   # requiere la Tarea 18: ejecuta la Tarea 18 antes que esta (son independientes entre sí) o, si ya existe un propietario en tu BD de desarrollo, omite este paso
pnpm dev   # abrir http://localhost:3000/login, entrar, crear salón, crear vendedor con asignación, cerrar sesión, entrar como vendedor y comprobar que /configuracion/* redirige o muestra Forbidden
```

Para que `/configuracion/*` no exponga páginas a no propietarios, cada page llama `authorize(ctx, …)`; el `ForbiddenError` lanzado en un Server Component debe convertirse en página amable: crea `src/app/(app)/error.tsx`:

```tsx
'use client'
export default function AppError({ error }: { error: Error }) {
  const forbidden = error.message.includes('permiso') || error.message.includes('alcance')
  return <div role="alert" className="p-6"><h2 className="font-semibold">{forbidden ? 'No tienes permiso para ver esto' : 'Ocurrió un error'}</h2></div>
}
```

- [ ] **Step 9: Commit**: `git add -A && git commit -m "feat(ui): login, restablecimiento, shell y configuración mínima de empresa, salones y equipo"`

---

### Task 16: Worker pg-boss mínimo, latido y prueba de rollback con `fromPrisma` (CA-21)

**Req/CA:** R-07, CA-21.

**Files:**
- Create: `src/jobs/boss.ts`, `src/jobs/queues.ts`, `src/jobs/handlers/heartbeat.ts`, `src/jobs/worker.ts`, `tests/db/pgboss-tx.test.ts`

**Interfaces:**
- Produces: `getBoss(): Promise<PgBoss>` (singleton iniciado, `schema: 'pgboss'`); `QUEUES = { ping: 'ping', heartbeat: 'worker.heartbeat' } as const`; `ensureQueues(boss)`; `enqueueInTx(tx: Tx, queue: string, data: object, opts?: PgBoss.SendOptions): Promise<string | null>` (usa `fromPrisma(tx)`); `recordHeartbeat(name: string, ok: boolean, detail?: string)`; `startWorker(): Promise<{ stop(): Promise<void> }>`.

- [ ] **Step 1: Prueba CA-21**

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { enqueueInTx, ensureQueues, getBoss, QUEUES } from '@/jobs/boss'
import { audit } from '@/modules/audit/service'
import { truncateAll } from '../helpers/db'

describe('pg-boss en la transacción de Prisma (CA-21)', () => {
  beforeAll(async () => { const boss = await getBoss(); await ensureQueues(boss) })
  afterAll(async () => { const boss = await getBoss(); await boss.stop({ graceful: false }) })
  beforeEach(async () => { await truncateAll(); const boss = await getBoss(); await boss.purgeQueue(QUEUES.ping) })

  it('rollback elimina el cambio de negocio y el trabajo', async () => {
    await expect(withTx(async (tx) => {
      await audit.record(tx, { actorId: null, actorLabel: 'test', action: 'ping', entity: 'T', entityId: '1' })
      const jobId = await enqueueInTx(tx, QUEUES.ping, { n: 1 })
      expect(jobId).toBeTruthy()
      throw new Error('rollback')
    })).rejects.toThrow('rollback')
    expect(await prisma.auditLog.count()).toBe(0)
    const boss = await getBoss()
    expect(await boss.getQueueSize(QUEUES.ping)).toBe(0)
  })

  it('commit deja ambos y el worker lo procesa', async () => {
    const boss = await getBoss()
    const seen: unknown[] = []
    const workerId = await boss.work<{ n: number }>(QUEUES.ping, { pollingIntervalSeconds: 0.5 }, async (jobs) => { for (const j of jobs) seen.push(j.data) })
    await withTx(async (tx) => {
      await audit.record(tx, { actorId: null, actorLabel: 'test', action: 'ping', entity: 'T', entityId: '2' })
      await enqueueInTx(tx, QUEUES.ping, { n: 2 })
    })
    const deadline = Date.now() + 10_000
    while (seen.length === 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100))
    await boss.offWork(workerId)
    expect(seen).toEqual([{ n: 2 }])
    expect(await prisma.auditLog.count()).toBe(1)
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test:db -- pgboss`.

- [ ] **Step 3: Implementar**

`src/jobs/queues.ts`:

```ts
export const QUEUES = { ping: 'ping', heartbeat: 'worker.heartbeat' } as const
export type QueueName = (typeof QUEUES)[keyof typeof QUEUES]
```

`src/jobs/boss.ts`:

```ts
import PgBoss, { fromPrisma } from 'pg-boss'
import { env } from '@/lib/config'
import type { Tx } from '@/lib/db'
import { logger } from '@/lib/logger'
import { QUEUES } from './queues'
export { QUEUES }

let instance: Promise<PgBoss> | null = null

export function getBoss(): Promise<PgBoss> {
  if (!instance) {
    instance = (async () => {
      const boss = new PgBoss({ connectionString: env.DATABASE_URL, schema: 'pgboss', application_name: 'citaagil-boss' })
      boss.on('error', (e) => logger.error({ err: e }, 'pg-boss error'))
      await boss.start()
      return boss
    })()
  }
  return instance
}

export async function ensureQueues(boss: PgBoss): Promise<void> {
  await boss.createQueue(QUEUES.ping, { retryLimit: 2, retryDelay: 5, retryBackoff: true, expireInSeconds: 60 })
  await boss.createQueue(QUEUES.heartbeat, { retryLimit: 0, expireInSeconds: 30 })
}

/** Encola dentro de la transacción Prisma: si la transacción hace rollback, el trabajo también. */
export function enqueueInTx(tx: Tx, queue: string, data: object, opts: PgBoss.SendOptions = {}): Promise<string | null> {
  return getBoss().then((boss) => boss.send(queue, data, { ...opts, db: fromPrisma(tx) }))
}
```

`src/jobs/handlers/heartbeat.ts`:

```ts
import { prisma } from '@/lib/db'
export async function recordHeartbeat(name: string, ok: boolean, detail?: string): Promise<void> {
  await prisma.workerHeartbeat.upsert({
    where: { name }, update: { lastRunAt: new Date(), lastOk: ok, detail: detail ?? null },
    create: { name, lastRunAt: new Date(), lastOk: ok, detail: detail ?? null },
  })
}
```

`src/jobs/worker.ts`:

```ts
import { logger } from '@/lib/logger'
import { ensureQueues, getBoss, QUEUES } from './boss'
import { recordHeartbeat } from './handlers/heartbeat'

export async function startWorker(): Promise<{ stop(): Promise<void> }> {
  const boss = await getBoss()
  await ensureQueues(boss)
  await boss.schedule(QUEUES.heartbeat, '* * * * *', {}, { missed: 'once' })
  await boss.work(QUEUES.heartbeat, async () => { await recordHeartbeat('worker.heartbeat', true) })
  await boss.work(QUEUES.ping, async (jobs) => { for (const j of jobs) logger.info({ data: j.data }, 'ping') })
  await recordHeartbeat('worker.heartbeat', true, 'arranque')
  logger.info('worker iniciado')
  return { stop: () => boss.stop({ graceful: true, timeout: 30_000 }) }
}

if (process.argv[1]?.endsWith('worker.ts')) {
  startWorker().then(({ stop }) => {
    const shutdown = async (sig: string) => { logger.info({ sig }, 'apagando worker'); await stop(); process.exit(0) }
    process.on('SIGTERM', () => void shutdown('SIGTERM')); process.on('SIGINT', () => void shutdown('SIGINT'))
  }).catch((e) => { logger.fatal({ err: e }, 'worker no pudo iniciar'); process.exit(1) })
}
```

- [ ] **Step 4: Verde**: `pnpm test:db -- pgboss` → 2 passed. Si `boss.work` con `pollingIntervalSeconds` fraccionario no es aceptado por la versión, usa `1`. Si `fromPrisma` exige el cliente con adapter (lo tenemos), bien; si lanza por tipo de `tx`, revisa que `withTx` use `$transaction` interactivo.
- [ ] **Step 5: Probar el proceso**: `pnpm worker` en una terminal; en otra `psql "$DATABASE_URL" -c "select * from worker_heartbeats"` muestra `worker.heartbeat`. Ctrl+C apaga ordenado.
- [ ] **Step 6: Commit**: `git add -A && git commit -m "feat(jobs): worker pg-boss con encolado transaccional y latido"`

---

### Task 17: `/api/health`

**Req/CA:** R-10.

**Files:**
- Create: `src/app/api/health/route.ts`, `tests/db/health.test.ts`

**Interfaces:**
- Produces: `GET /api/health` → `200 { status: 'ok', version, db: 'ok', migration: string, workerHeartbeatAgeSec: number | null }` o `503 { status: 'degraded' | 'down', ... }` (`down` si BD falla; `degraded` si el latido > 300 s).

- [ ] **Step 1: Prueba**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { GET } from '@/app/api/health/route'
import { prisma } from '@/lib/db'
import { truncateAll } from '../helpers/db'

describe('/api/health', () => {
  beforeEach(truncateAll)
  it('reporta BD, migración y latido', async () => {
    await prisma.workerHeartbeat.create({ data: { name: 'worker.heartbeat', lastRunAt: new Date(), lastOk: true } })
    const res = await GET()
    const body = await res.json()
    expect(res.status).toBe(200); expect(body.db).toBe('ok'); expect(body.migration).toMatch(/_init$/); expect(body.workerHeartbeatAgeSec).toBeLessThan(5)
  })
  it('degradado sin latido reciente', async () => {
    await prisma.workerHeartbeat.create({ data: { name: 'worker.heartbeat', lastRunAt: new Date(Date.now() - 10 * 60_000), lastOk: true } })
    const res = await GET()
    expect(res.status).toBe(503); expect((await res.json()).status).toBe('degraded')
  })
})
```

- [ ] **Step 2: Fallar**, luego implementar `src/app/api/health/route.ts`:

```ts
import { NextResponse } from 'next/server'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const [mig] = await prisma.$queryRaw<{ migration_name: string }[]>`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1`
    const hb = await prisma.workerHeartbeat.findUnique({ where: { name: 'worker.heartbeat' } })
    const age = hb ? Math.round((Date.now() - hb.lastRunAt.getTime()) / 1000) : null
    const degraded = age === null || age > 300 || !hb?.lastOk
    return NextResponse.json(
      { status: degraded ? 'degraded' : 'ok', version: env.APP_VERSION, db: 'ok', migration: mig?.migration_name ?? null, workerHeartbeatAgeSec: age },
      { status: degraded ? 503 : 200 },
    )
  } catch {
    return NextResponse.json({ status: 'down', version: env.APP_VERSION, db: 'error' }, { status: 503 })
  }
}
```

- [ ] **Step 3: Verde**: `pnpm test:db -- health`.
- [ ] **Step 4: Commit**: `git add -A && git commit -m "feat(ops): endpoint de salud con migración y latido del worker"`

---

### Task 18: CLI `create-owner`, `reset-access`, `verify-restore` (CA-22, CA-23 actor)

**Req/CA:** R-15, CA-22, CA-23.

**Files:**
- Create: `src/cli/index.ts`, `src/cli/commands/create-owner.ts`, `src/cli/commands/reset-access.ts`, `src/cli/commands/verify-restore.ts`, `tests/db/cli.test.ts`

**Interfaces:**
- Produces: `createOwner({ email, name, password, operator, allowAdditional? }): Promise<{ id }>`; `resetAccess({ email, operator }): Promise<{ url: string }>`; `verifyRestore(): Promise<{ ok: boolean; migration: string; counts: Record<string, number>; problems: string[] }>`; CLI `pnpm cli <comando> --email … --name … --password … [--operator …]`; `OPERATOR` del entorno como default de `--operator`.

- [ ] **Step 1: Prueba**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { createOwner } from '@/cli/commands/create-owner'
import { resetAccess } from '@/cli/commands/reset-access'
import { verifyRestore } from '@/cli/commands/verify-restore'
import { truncateAll } from '../helpers/db'

describe('CLI de operación', () => {
  beforeEach(truncateAll)
  it('create-owner crea propietario, defaults de empresa y audita como actor de sistema (CA-23)', async () => {
    const { id } = await createOwner({ email: 'p@test.local', name: 'Propietaria', password: 'ContraseñaLarga123', operator: 'brandon' })
    const u = await prisma.user.findUniqueOrThrow({ where: { id } })
    expect(u.role).toBe('OWNER')
    expect(await prisma.company.count()).toBe(1); expect(await prisma.settings.count()).toBe(1)
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'owner.create' } })
    expect(log.actorId).toBeNull(); expect(log.actorLabel).toBe('cli:create-owner (brandon)')
    await expect(createOwner({ email: 'otro@test.local', name: 'X', password: 'ContraseñaLarga123', operator: 'brandon' })).rejects.toMatchObject({ code: 'OWNER_EXISTS' })
  })
  it('reset-access produce enlace de un solo uso, 30 min, y audita (CA-22)', async () => {
    await createOwner({ email: 'p@test.local', name: 'P', password: 'ContraseñaLarga123', operator: 'brandon' })
    await auth.api.signInEmail({ body: { email: 'p@test.local', password: 'ContraseñaLarga123' } })
    const { url } = await resetAccess({ email: 'p@test.local', operator: 'brandon' })
    const token = new URL(url).searchParams.get('token')!
    const v = await prisma.verification.findFirstOrThrow({ where: { identifier: { contains: token } } })
    expect(v.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(30 * 60_000 + 5_000)
    await auth.api.resetPassword({ body: { newPassword: 'NuevaContraseña456', token } })
    expect(await prisma.session.count()).toBe(0)
    await expect(auth.api.resetPassword({ body: { newPassword: 'Otra789Contraseña', token } })).rejects.toThrow()
    expect(await prisma.auditLog.count({ where: { action: 'access.reset-link', actorLabel: 'cli:reset-access (brandon)' } })).toBe(1)
  })
  it('verify-restore reporta migración y conteos', async () => {
    await createOwner({ email: 'p@test.local', name: 'P', password: 'ContraseñaLarga123', operator: 'ci' })
    const r = await verifyRestore()
    expect(r.ok).toBe(true); expect(r.migration).toMatch(/_init$/); expect(r.counts.user).toBe(1); expect(r.problems).toEqual([])
  })
})
```

- [ ] **Step 2: Fallar**: `pnpm test:db -- cli`.

- [ ] **Step 3: Implementar**

`src/cli/commands/create-owner.ts`:

```ts
import { auth } from '@/lib/auth'
import { actorLabel, systemCtx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { settingsService } from '@/modules/settings/service'

export async function createOwner(p: { email: string; name: string; password: string; operator: string; allowAdditional?: boolean }): Promise<{ id: string }> {
  const ctx = systemCtx('cli:create-owner', p.operator)
  await settingsService.ensureDefaults()
  const owners = await prisma.user.count({ where: { role: 'OWNER', archivedAt: null } })
  if (owners > 0 && !p.allowAdditional) throw new AppError('OWNER_EXISTS', 'Ya existe un propietario; usa --allow-additional para crear otro', 409)
  const created = await auth.api.signUpEmail({ body: { email: p.email.trim().toLowerCase(), password: p.password, name: p.name } })
  const id = created.user.id
  await withTx(async (tx) => {
    await tx.user.update({ where: { id }, data: { role: 'OWNER' } })
    await audit.record(tx, { actorId: null, actorLabel: actorLabel(ctx), action: 'owner.create', entity: 'User', entityId: id, after: { email: p.email } })
  })
  return { id }
}
```

`src/cli/commands/reset-access.ts`:

```ts
import { auth } from '@/lib/auth'
import { actorLabel, systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma, withTx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { setResetLinkHandler } from '@/lib/reset-link-sink'
import { audit } from '@/modules/audit/service'

export async function resetAccess(p: { email: string; operator: string }): Promise<{ url: string }> {
  const ctx = systemCtx('cli:reset-access', p.operator)
  const email = p.email.trim().toLowerCase()
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user || user.archivedAt) throw new NotFoundError('Usuario')
  let url = ''
  setResetLinkHandler(async (_e, u) => { url = u })
  try {
    await auth.api.requestPasswordReset({ body: { email, redirectTo: `${env.APP_URL}/restablecer` } })
  } finally { setResetLinkHandler(null) }
  if (!url) throw new Error('No se generó el enlace de restablecimiento')
  await withTx((tx) => audit.record(tx, { actorId: null, actorLabel: actorLabel(ctx), action: 'access.reset-link', entity: 'User', entityId: user.id, reason: `operador ${p.operator}` }))
  return { url }
}
```

`src/cli/commands/verify-restore.ts`:

```ts
import { prisma } from '@/lib/db'

export async function verifyRestore(): Promise<{ ok: boolean; migration: string; counts: Record<string, number>; problems: string[] }> {
  const problems: string[] = []
  const [mig] = await prisma.$queryRaw<{ migration_name: string }[]>`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1`
  const pending = await prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM _prisma_migrations WHERE finished_at IS NULL`
  if ((pending[0]?.n ?? 0) > 0) problems.push('Hay migraciones sin terminar')
  const counts = {
    user: await prisma.user.count(), venues: await prisma.venue.count(), occupancies: await prisma.occupancy.count(),
    company: await prisma.company.count(), settings: await prisma.settings.count(), audit_log: await prisma.auditLog.count(),
  }
  if (counts.company !== 1 || counts.settings !== 1) problems.push('Faltan filas de empresa/configuración')
  if (counts.user === 0) problems.push('No hay usuarios')
  return { ok: problems.length === 0, migration: mig?.migration_name ?? 'ninguna', counts, problems }
}
```

`src/cli/index.ts`:

```ts
import { parseArgs } from 'node:util'
import { createOwner } from './commands/create-owner'
import { resetAccess } from './commands/reset-access'
import { verifyRestore } from './commands/verify-restore'

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      email: { type: 'string' }, name: { type: 'string' }, password: { type: 'string' },
      operator: { type: 'string', default: process.env.OPERATOR ?? 'desconocido' }, 'allow-additional': { type: 'boolean', default: false },
    },
  })
  const cmd = positionals[0]
  const need = (k: 'email' | 'name' | 'password') => { const v = values[k]; if (!v) throw new Error(`Falta --${k}`); return v }
  switch (cmd) {
    case 'create-owner': {
      const r = await createOwner({ email: need('email'), name: need('name'), password: need('password'), operator: values.operator!, allowAdditional: values['allow-additional'] })
      console.log(`Propietario creado: ${r.id}`); break
    }
    case 'reset-access': {
      const r = await resetAccess({ email: need('email'), operator: values.operator! })
      console.log(`Enlace de un solo uso (30 min):\n${r.url}`); break
    }
    case 'verify-restore': {
      const r = await verifyRestore(); console.log(JSON.stringify(r, null, 2)); if (!r.ok) process.exit(2); break
    }
    default:
      console.error('Uso: cli <create-owner|reset-access|verify-restore> [--email --name --password --operator --allow-additional]'); process.exit(1)
  }
}
main().then(() => process.exit(0)).catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1) })
```

- [ ] **Step 4: Verde**: `pnpm test:db -- cli`. Si la aserción sobre `verification.identifier` no encuentra el token (Better Auth guarda `reset-password:<token>` como identificador en 1.7; si cambia, busca por `expiresAt` más reciente), ajusta la consulta, no la regla de 30 min.
- [ ] **Step 5: Probar a mano**: `OPERATOR=brandon pnpm cli create-owner --email p@local.test --name P --password ContraseñaLarga123`; `pnpm cli reset-access --email p@local.test` imprime el enlace; abrirlo en `pnpm dev` y cambiar contraseña.
- [ ] **Step 6: Commit**: `git add -A && git commit -m "feat(cli): create-owner, reset-access y verify-restore con actor de sistema auditado"`

---

### Task 19: Dockerfile, Compose de producción y scripts de instalación vacía (CA-10 parcial)

**Req/CA:** R-10, CA-10 (parcial: install/backup/restore vacío). Misma imagen; perfil `demo` no se semilla aquí (V9).

**Files:**
- Create: `Dockerfile`, `.dockerignore`, `scripts/ops/.env.template`, `scripts/ops/install.sh`, `scripts/ops/backup.sh`, `scripts/ops/restore.sh`, `scripts/ops/ci-smoke.sh`
- Modify: `docker-compose.yml` (añadir perfil `prod`)

**Interfaces:**
- Produces: imagen `citaagil:<versión>` con comandos `pnpm start` (web), `pnpm worker`, `pnpm cli`; `install.sh <dir> <imagen>`; `backup.sh <dir> <destino>`; `restore.sh <dir> <respaldo>`; `ci-smoke.sh` que encadena install → create-owner → health → backup → restore en instalación nueva → verify-restore.

- [ ] **Step 1: Dockerfile y `.dockerignore`**

`.dockerignore`:

```
node_modules
.next
.git
files
backups
tests
docs
*.md
.env*
```

`Dockerfile`:

```dockerfile
FROM node:24-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable && corepack prepare pnpm@12.11.2 --activate
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION NEXT_TELEMETRY_DISABLED=1
# Variables mínimas para que la validación de configuración no falle durante el build (no se usan en runtime)
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build BETTER_AUTH_SECRET=build-secret-build-secret-build-secret-1234 \
    BETTER_AUTH_URL=http://localhost:3000 APP_URL=http://localhost:3000 APP_MODE=production FILES_DIR=/app/files WHATSAPP_PROVIDER=fake
RUN pnpm prisma generate && pnpm next build
RUN pnpm prune --prod

FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
COPY --from=build --chown=node:node /app/package.json /app/pnpm-lock.yaml /app/.npmrc /app/tsconfig.json /app/next.config.ts /app/prisma.config.ts /app/postcss.config.mjs ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/src ./src
RUN mkdir -p /app/files && chown node:node /app/files
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.status===200||r.status===503?0:1)).catch(()=>process.exit(1))"
CMD ["pnpm", "start"]
```

Nota: el `HEALTHCHECK` considera "vivo" tanto `200` como `503 degraded` (BD arriba, worker sin latido); `down` (BD caída) también devuelve 503 pero `web` no debe reiniciarse por una caída de BD; la supervisión real es `healthcheck.sh` de V9. `next build` requiere `src/generated` (lo crea `prisma generate` en la misma etapa).

- [ ] **Step 2: Perfil `prod` en `docker-compose.yml`** (añadir a `services`/`volumes` existentes):

```yaml
  db:
    image: postgres:16
    profiles: ["prod"]
    environment:
      POSTGRES_USER: ${POSTGRES_USER:?}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?}
      POSTGRES_DB: ${POSTGRES_DB:?}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}"]
      interval: 5s
      timeout: 3s
      retries: 30
  web:
    image: ${CITAAGIL_IMAGE:?}
    profiles: ["prod"]
    env_file: .env
    depends_on:
      db: { condition: service_healthy }
    ports:
      - "127.0.0.1:${WEB_PORT:-3000}:3000"
    volumes:
      - files:/app/files
    restart: unless-stopped
  worker:
    image: ${CITAAGIL_IMAGE:?}
    profiles: ["prod"]
    env_file: .env
    command: ["pnpm", "worker"]
    depends_on:
      db: { condition: service_healthy }
    volumes:
      - files:/app/files
    restart: unless-stopped
volumes:
  pgdata_dev:
  pgdata:
  files:
```

- [ ] **Step 3: Plantilla de entorno y scripts**

`scripts/ops/.env.template`:

```
CITAAGIL_IMAGE=citaagil:__VERSION__
APP_VERSION=__VERSION__
WEB_PORT=3000
POSTGRES_USER=citaagil
POSTGRES_PASSWORD=__PG_PASSWORD__
POSTGRES_DB=citaagil
DATABASE_URL=postgresql://citaagil:__PG_PASSWORD__@db:5432/citaagil
BETTER_AUTH_SECRET=__AUTH_SECRET__
BETTER_AUTH_URL=__APP_URL__
APP_URL=__APP_URL__
APP_MODE=production
FILES_DIR=/app/files
WHATSAPP_PROVIDER=fake
LOG_LEVEL=info
```

`scripts/ops/install.sh`:

```bash
#!/usr/bin/env bash
# Uso: install.sh <directorio_instalacion> <imagen:version> <app_url> [app_mode]
set -euo pipefail
DIR="$1"; IMAGE="$2"; APP_URL="$3"; MODE="${4:-production}"
REPO_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
mkdir -p "$DIR"
cp "$REPO_DIR/docker-compose.yml" "$DIR/docker-compose.yml"
if [[ ! -f "$DIR/.env" ]]; then
  PG_PASSWORD="$(openssl rand -hex 24)"; AUTH_SECRET="$(openssl rand -base64 48 | tr -d '\n')"
  sed -e "s|__VERSION__|${IMAGE##*:}|g" -e "s|__PG_PASSWORD__|$PG_PASSWORD|g" -e "s|__AUTH_SECRET__|$AUTH_SECRET|g" -e "s|__APP_URL__|$APP_URL|g" \
      "$REPO_DIR/scripts/ops/.env.template" > "$DIR/.env"
  sed -i.bak "s|^CITAAGIL_IMAGE=.*|CITAAGIL_IMAGE=$IMAGE|; s|^APP_MODE=.*|APP_MODE=$MODE|" "$DIR/.env" && rm -f "$DIR/.env.bak"
  chmod 600 "$DIR/.env"
fi
cd "$DIR"
docker compose --profile prod up -d db
docker compose --profile prod run --rm --no-deps web pnpm prisma migrate deploy
docker compose --profile prod up -d web worker
for i in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:$(grep -E '^WEB_PORT=' .env | cut -d= -f2)/api/health" >/dev/null 2>&1; then echo "instalación lista en $DIR"; exit 0; fi
  sleep 2
done
echo "health no respondió a tiempo" >&2; docker compose --profile prod logs --tail=50 web; exit 1
```

`scripts/ops/backup.sh`:

```bash
#!/usr/bin/env bash
# Uso: backup.sh <directorio_instalacion> <directorio_destino>
# Orden: primero dump (snapshot transaccional), después archivos (inmutables, solo se añaden).
set -euo pipefail
DIR="$1"; DEST="$2"; TS="$(date -u +%Y%m%dT%H%M%SZ)"
cd "$DIR"; mkdir -p "$DEST"
set -a; source .env; set +a
docker compose --profile prod exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "$DEST/db-$TS.dump"
docker compose --profile prod run --rm --no-deps -v "$(pwd)/$DEST:/backup" web tar -czf "/backup/files-$TS.tgz" -C /app files
printf '%s\n' "$TS" > "$DEST/LATEST"
echo "respaldo $TS en $DEST"
```

`scripts/ops/restore.sh`:

```bash
#!/usr/bin/env bash
# Uso: restore.sh <directorio_instalacion_vacia> <directorio_respaldo> [timestamp]
# Solo sobre una instalación recién creada con install.sh y sin uso. Para ensayo usar APP_MODE=rehearsal en install.sh.
set -euo pipefail
DIR="$1"; SRC="$2"; TS="${3:-$(cat "$SRC/LATEST")}"
cd "$DIR"; set -a; source .env; set +a
docker compose --profile prod stop web worker
docker compose --profile prod exec -T db psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE IF EXISTS ${POSTGRES_DB}_restore" -c "CREATE DATABASE ${POSTGRES_DB}_restore OWNER $POSTGRES_USER"
docker compose --profile prod exec -T db pg_restore -U "$POSTGRES_USER" -d "${POSTGRES_DB}_restore" --no-owner --exit-on-error < "$SRC/db-$TS.dump"
docker compose --profile prod exec -T db psql -U "$POSTGRES_USER" -d postgres \
  -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$POSTGRES_DB' AND pid <> pg_backend_pid()" \
  -c "DROP DATABASE $POSTGRES_DB" -c "ALTER DATABASE ${POSTGRES_DB}_restore RENAME TO $POSTGRES_DB"
docker compose --profile prod run --rm --no-deps -v "$(cd "$SRC" && pwd):/backup:ro" web sh -c "rm -rf /app/files/* && tar -xzf /backup/files-$TS.tgz -C /app"
docker compose --profile prod run --rm --no-deps web pnpm prisma migrate deploy
docker compose --profile prod up -d web worker
docker compose --profile prod run --rm --no-deps web pnpm cli verify-restore
echo "restauración $TS verificada en $DIR"
```

`scripts/ops/ci-smoke.sh` (CA-10 parcial):

```bash
#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; WORK="$(mktemp -d)"
IMAGE="citaagil:ci"
docker build -t "$IMAGE" --build-arg APP_VERSION=ci "$ROOT"
"$ROOT/scripts/ops/install.sh" "$WORK/a" "$IMAGE" http://127.0.0.1:3000 rehearsal
( cd "$WORK/a" && docker compose --profile prod run --rm --no-deps -e OPERATOR=ci web pnpm cli create-owner --email ci@test.local --name CI --password ContraseñaLarga123 )
curl -fsS http://127.0.0.1:3000/api/health | tee /dev/stderr | grep -q '"db":"ok"'
"$ROOT/scripts/ops/backup.sh" "$WORK/a" "$WORK/backups"
( cd "$WORK/a" && docker compose --profile prod down -v )
sed -i.bak 's/^WEB_PORT=.*/WEB_PORT=3001/' "$WORK/a/.env" 2>/dev/null || true
"$ROOT/scripts/ops/install.sh" "$WORK/b" "$IMAGE" http://127.0.0.1:3001 rehearsal
sed -i.bak 's/^WEB_PORT=.*/WEB_PORT=3001/' "$WORK/b/.env"; ( cd "$WORK/b" && docker compose --profile prod up -d web )
"$ROOT/scripts/ops/restore.sh" "$WORK/b" "$WORK/backups"
( cd "$WORK/b" && docker compose --profile prod run --rm --no-deps web pnpm cli verify-restore | grep -q '"ok": true' )
( cd "$WORK/b" && docker compose --profile prod down -v )
echo "ci-smoke OK"
```

```bash
chmod +x scripts/ops/*.sh
```

- [ ] **Step 4: Probar localmente** (requiere Docker): `bash scripts/ops/ci-smoke.sh`. Cada instalación tiene su `name` de Compose derivado del directorio (`a`, `b`), por lo que no chocan; si `docker compose` reutiliza el `name: citaagil` del archivo, añade `COMPOSE_PROJECT_NAME=$(basename "$DIR")` al `.env` generado por `install.sh` (línea `echo "COMPOSE_PROJECT_NAME=$(basename "$DIR")" >> "$DIR/.env"`).
- [ ] **Step 5: Commit**: `git add -A && git commit -m "feat(ops): imagen única, compose de producción e install/backup/restore para instalación vacía"`

---

### Task 20: CI en GitHub Actions

**Req/CA:** R-10, R-02 (CI falla si `prisma` ≥ 8).

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Produces: trabajos `quality` (versions, lint, typecheck, format, unit) , `db` (test:db con servicio postgres), `build` (next build), `ops-smoke` (ci-smoke.sh, solo en `main` y PRs etiquetados `ops`).

- [ ] **Step 1: Workflow**

```yaml
name: ci
on: { push: { branches: [main] }, pull_request: {} }
concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }
env:
  BETTER_AUTH_SECRET: ci-secret-ci-secret-ci-secret-ci-secret-1234
  BETTER_AUTH_URL: http://localhost:3000
  APP_URL: http://localhost:3000
  APP_MODE: dev
  FILES_DIR: ./files
  WHATSAPP_PROVIDER: fake
jobs:
  quality:
    runs-on: ubuntu-latest
    env: { DATABASE_URL: postgresql://x:x@localhost:5432/x }
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 12.11.2 }
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm check:versions
      - run: pnpm prisma generate
      - run: pnpm lint
      - run: pnpm tsc --noEmit
      - run: pnpm format
      - run: pnpm test
  db:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env: { POSTGRES_USER: citaagil, POSTGRES_PASSWORD: citaagil, POSTGRES_DB: citaagil_test }
        ports: ["5432:5432"]
        options: --health-cmd "pg_isready -U citaagil" --health-interval 5s --health-timeout 3s --health-retries 20
    env:
      DATABASE_URL: postgresql://citaagil:citaagil@localhost:5432/citaagil_test
      TEST_DATABASE_URL: postgresql://citaagil:citaagil@localhost:5432/citaagil_test
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 12.11.2 }
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm prisma generate
      - run: pnpm test:db
  build:
    runs-on: ubuntu-latest
    env: { DATABASE_URL: postgresql://x:x@localhost:5432/x }
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 12.11.2 }
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm build
  ops-smoke:
    if: github.ref == 'refs/heads/main' || contains(github.event.pull_request.labels.*.name, 'ops')
    runs-on: ubuntu-latest
    needs: [quality, db]
    steps:
      - uses: actions/checkout@v4
      - run: bash scripts/ops/ci-smoke.sh
```

- [ ] **Step 2: Verificar localmente lo que CI correrá**: `pnpm check:versions && pnpm lint && pnpm tsc --noEmit && pnpm format && pnpm test && pnpm test:db && pnpm build`. Corrige formato con `pnpm format:write` si hace falta.
- [ ] **Step 3: Commit**: `git add -A && git commit -m "ci: calidad, pruebas con PostgreSQL, build y smoke de operación"`

---

### Task 21: Actualizar comandos en `AGENTS.md` y crear README

**Req/CA:** R-10. Documentación operativa, no CA de producto.

**Files:**
- Modify: `AGENTS.md` (solo la sección **Comandos**, si un script de V0 cambió de nombre)
- Create: `README.md`
- Do not recreate or overwrite: `.cursor/rules/citaagil.mdc`, `docs/status.md`, `docs/decisions.md`, ni el protocolo de `AGENTS.md`

**Interfaces:**
- Produces: README de arranque; `AGENTS.md` alineado a scripts reales.

- [ ] **Step 1: Alinear comandos en `AGENTS.md`**

Leer `package.json` y sustituir únicamente la lista de comandos de `AGENTS.md` si difiere. No reescribir el resto.

- [ ] **Step 2: `README.md`** breve: qué es, requisitos (Node 24, pnpm 12, Docker), arranque (`cp .env.example .env && pnpm install && pnpm db:up && pnpm db:migrate && OPERATOR=tu-nombre pnpm cli create-owner … && pnpm dev`), enlace a `AGENTS.md` y al spec. No duplicar decisiones.

- [ ] **Step 3: Commit y etiqueta** (solo si el usuario pidió commit)

```bash
git add README.md AGENTS.md && git commit -m "docs: README de arranque y comandos V0"
git tag v0.0.0-v0
```

---

## Self-Review (hecho al redactar)

**Cobertura del spec para V0 (§12 r4):** scaffold ✔ (T1), Compose dev/CI ✔ (T2, T19, T20), auth ✔ (T10), settings ✔ (T13), salones ✔ (T14), `lib/money|time|authz|db` ✔ (T4, T5, T11, T7), infraestructura de casos de uso ✔; `fromPrisma(tx)` + rollback ✔ (T16, CA-21), exclusión SQL ✔ (T8), `create-owner`/`reset-access` ✔ (T18), install/backup/restore vacío ✔ (T19), actor de sistema ✔ (T11, T18), CA-9 ✔ (T4, T5), `AGENTS.md` ya existía y T21 no lo recrea, worker en imagen ✔ (T19). Visual y `enabledModules` = V0.5.

**Placeholders:** ninguno; el único "V1" mencionado es la UI completa de turnos de salón (el esquema ya está en T14).

**Consistencia de tipos:** `Ctx`, `authorize`, `scopeFilter`, `systemCtx`, `actorId`, `actorLabel` (T11) se usan igual en T12–T18; `withTx`/`Tx` (T7) en T9, T12–T16, T18; `withIdempotency` firma única (T9); `enqueueInTx` (T16); `Result`/`toResult`/`ok` (T3) en T15; `parseMoney`/`applyBps` (T4) no se consumen todavía en V0 salvo pruebas.

**Riesgos de ejecución identificados y cómo se detectan:** signo de `tzOffset` (T5 paso 4), export de `prismaAdapter` (T10 paso 3), nombre del identificador de verificación en Better Auth (T18 paso 4), `pollingIntervalSeconds` fraccionario (T16 paso 4), nombre de proyecto Compose por instalación (T19 paso 4). Cada uno tiene una prueba que falla de forma visible y la corrección permitida está acotada.

