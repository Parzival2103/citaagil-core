# Importador del sistema anterior — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `pnpm cli import check|run` carga en una instalación que todavía no opera los clientes, eventos (pasados y futuros), líneas, abonos y gastos de un sistema anterior a partir de CSV canónicos y un mapa de valores. Primero simula y luego carga, de forma idempotente por clave de origen y sin romper invariantes.

**Architecture:** el código puro vive en `src/import/` y sigue este camino: lector CSV → archivos canónicos → filas tipadas → plan de importación con sus incidencias. El caso de uso `src/usecases/import-run.ts` arma el contexto desde la base, valida las guardias, decide y escribe en **una** transacción por las funciones de los módulos. `--dry-run` es el mismo camino con rollback. La tabla `import_records` (módulo `src/modules/imports/`) guarda la clave de origen. Los scripts de la Mac convierten SQL a CSV con una MariaDB desechable y suben la corrida al VPS, donde `scripts/ops/importar-remote.sh` corre el comando y borra los archivos.

**Tech Stack:** Next 16.4.2 (sin pantallas nuevas), Prisma 7.10.0 exacto, PostgreSQL, Zod, Vitest (`unit` y `db`), bash + Docker para los scripts. Sin dependencias npm nuevas.

**Spec:** `docs/superpowers/specs/2026-11-07-importador-design.md` (diseño aprobado el 2026-11-07). Spec de producto: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`, con los parches de §10 del diseño (r16, Task 0). Los dos se leen antes de empezar.

**Requisitos y criterios:** R-17 → CA-28 (parche r16). También aplican I-01, I-01b, I-02, I-02b, I-03, I-04, I-07, I-07c, I-08, I-09, I-10, D-14, D-16, D-23, D-25, D-29 y D-30.

## Global Constraints

- Se ejecuta **después de publicar la 1.0.0**. La rama sale de `main` actualizado (`git fetch && git switch -c cursor/importador origin/main`); no sale de la rama de diseño.
- Prisma `7.10.0` exacto. Prohibido `pnpm add prisma` sin versión. **Una sola migración** en toda la entrega (Task 1), hecha por el integrador; no se editan migraciones aplicadas.
- Sin dependencias npm nuevas: el lector CSV es propio y el mapa es JSON validado con Zod.
- Dinero: `bigint` centavos con `parseMoney` (`src/lib/money.ts`). Nunca `number` para importes. En JSON, cadena.
- Tiempo: solo `src/lib/time.ts` (`localToInstant`, `instantToLocal`, `isValidLocalDate`, `addLocalDays`). Prohibido `new Date(y, m, d)` y offsets fijos. La zona del evento es `Company.timeZone` al importar, congelada en `Event.timeZone`.
- Actor: `systemCtx('cli:import', operador)`. Acción nueva `system.import`. En la bitácora, `actorLabel` = `cli:import (<operador>)` y `actorId` nulo.
- Lo importado **no** crea `CommissionEntry`, `IssuedDocument`, `OutboundMessage` ni trabajos de pg-boss.
- `src/modules/<m>` no importa el `service.ts` de otro módulo; solo `src/usecases/import-run.ts` coordina varios servicios con la misma `tx`.
- El reporte y la bitácora **nunca** llevan nombres, teléfonos, correos, conceptos, notas ni referencias.
- Ninguna prueba, receta, mapa ni documento lleva datos reales. El volcado `villanov_db.sql` **nunca** entra al repo.
- UI: español, etiqueta además de color, tokens semánticos (D-25).
- Commits `feat|fix|test|chore|docs(importador): …` al final de cada tarea, en la rama de la entrega. Sin push ni PR salvo que el usuario lo pida.
- Terminado de cada tarea: su prueba en verde + `pnpm typecheck` + `pnpm lint`. Al final de la entrega, además, `pnpm test`, `pnpm test:db`, `pnpm build`, `pnpm test:ops` y `pnpm docs:check`.

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `prisma/schema.prisma` + `prisma/migrations/<ts>_import_records/migration.sql` | Modelo `ImportRecord` y guardia contra borrado o cambio |
| `src/lib/authz.ts` | Acción `system.import` |
| `src/modules/imports/{service,queries}.ts` | Única vía de lectura y escritura de `import_records`, y conteo de lo capturado a mano |
| `src/import/tipos.ts` | Tipos compartidos: archivos, incidencias, estados canónicos y filas tipadas |
| `src/import/csv.ts` | Lector CSV (RFC 4180: comillas, BOM, CRLF) |
| `src/import/mapa.ts` | Esquema Zod del mapa y `traducirValor` |
| `src/import/valores.ts` | Importes, fechas, horas y sí/no según los formatos del mapa |
| `src/import/archivos.ts` | Lee una carpeta: UTF-8 estricto, encabezados canónicos, renombres |
| `src/import/filas.ts` | Filas crudas → filas tipadas, con rechazos por fila, claves repetidas y referencias internas |
| `src/import/decidir.ts` | Filas tipadas + mapa + contexto → plan de importación (estado final, fusión, choques, cascada) |
| `src/import/reporte.ts` | Reporte (JSON sin datos personales) y resumen de texto |
| `src/modules/customers/service.ts` | `importInTx` |
| `src/modules/events/service.ts` | `importInTx` (evento y líneas) |
| `src/usecases/import-run.ts` | Guardias, contexto, transacción, simulación y escritura |
| `src/cli/commands/import.ts` + `src/cli/index.ts` | `import check` / `import run` |
| `src/lib/phone-mx.ts` + 6 pantallas | «Sin teléfono» |
| `scripts/import/` | `sql-a-csv.sh`, `importar.sh`, receta y mapa `villanov`, mini volcado sintético, pruebas de shell |
| `scripts/ops/importar-remote.sh` | Corre en el VPS: respaldo, `docker compose run`, reporte y borrado |
| `tests/helpers/import-fixture.ts` | Juego ficticio con fechas relativas a hoy |
| `docs/…` | Funciones, técnica, operación, QA |

---

### Task 0: parches al spec y decisión D-30 (coordinador)

Sin código. El coordinador lo hace antes de despachar la Task 1, porque AGENTS.md exige que las tareas citen R-xx/CA-xx existentes.

**Files:**
- Modify: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`
- Modify: `docs/decisions.md`
- Modify: `docs/status.md`

- [ ] **Step 1:** Aplicar los siete puntos de la §10 del diseño como **r16** (fila nueva en «Historial de revisión»): D-30 en §1.3, §2.2, §4.4, §5.1, §5.2 (I-10), §6.4, R-17 en §9.1 y CA-28 en §9.2, con el texto exacto del diseño.
- [ ] **Step 2:** Agregar la fila D-30 a `docs/decisions.md` con el mismo formato de D-29 (decisión · motivo · sección).
- [ ] **Step 3:** `pnpm docs:check` → `docs:check OK`.
- [ ] **Step 4:** Registrar en `docs/status.md` que la entrega del importador empieza, con la rama y la punta de `main`.
- [ ] **Step 5:** Commit `docs(spec): importador del sistema anterior (D-30, r16)`.

---

### Task 1: tabla `import_records`, acción `system.import` y módulo `imports`

**Requisitos:** D-30, I-10, R-17, CA-28 (idempotencia y «antes de operar»).

**Files:**
- Modify: `prisma/schema.prisma` (al final, antes de `WorkerHeartbeat` o tras `AuditLog`)
- Create: `prisma/migrations/<timestamp>_import_records/migration.sql` (la genera Prisma; se agrega la guardia a mano)
- Modify: `src/lib/authz.ts` (tipo `Action` y lista `SYSTEM`)
- Create: `src/modules/imports/queries.ts`, `src/modules/imports/service.ts`
- Test: `tests/unit/authz.test.ts` (agregar caso), `tests/db/imports-module.test.ts`

**Interfaces:**
- Produces:
  - `type ImportEntity = 'customer' | 'event' | 'payment' | 'expense'`
  - `importsQueries.previous(db, sourceSystem): Promise<Map<string, { targetId: string; contentHash: string }>>`, con clave del mapa `` `${entity}|${sourceKey}` ``
  - `importsQueries.countManual(db): Promise<{ events: number; payments: number; expenses: number }>`
  - `importsService.record(tx, r: { sourceSystem: string; entity: ImportEntity; sourceKey: string; targetId: string; runId: string; contentHash: string }): Promise<void>`
  - La acción `'system.import'` en `Action`.

- [x] **Step 1: Escribir las pruebas que fallan**

En `tests/unit/authz.test.ts`, dentro del `describe` existente:

```ts
  it('system.import solo para el actor de sistema', () => {
    expect(can(systemCtx('cli:import', 'ana'), 'system.import')).toBe(true)
    expect(can(owner, 'system.import')).toBe(false)
  })
```

(`owner` ya existe en ese archivo como `Ctx` de Propietario; si no, crear `const owner: Ctx = { actor: { kind: 'user', id: 'u', role: 'OWNER', name: 'P' }, venueIds: 'ALL' }`.)

`tests/db/imports-module.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { importsQueries } from '@/modules/imports/queries'
import { importsService } from '@/modules/imports/service'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'
import { withPgClient } from '../helpers/db'

const rec = (sourceKey: string, targetId: string, entity: 'event' | 'customer' = 'event') => ({
  sourceSystem: 'prueba',
  entity,
  sourceKey,
  targetId,
  runId: 'run-1',
  contentHash: 'h1',
})

describe('módulo imports', () => {
  beforeEach(resetScheduling)

  it('guarda y lee claves por sistema', async () => {
    await withTx((tx) => importsService.record(tx, rec('E1', 'id-1')))
    const prev = await importsQueries.previous(prisma, 'prueba')
    expect(prev.get('event|E1')).toEqual({ targetId: 'id-1', contentHash: 'h1' })
    expect((await importsQueries.previous(prisma, 'otro')).size).toBe(0)
  })

  it('una clave repetida del mismo sistema y entidad choca', async () => {
    await withTx((tx) => importsService.record(tx, rec('E1', 'id-1')))
    await expect(withTx((tx) => importsService.record(tx, rec('E1', 'id-2')))).rejects.toThrow()
  })

  it('cuenta como capturado a mano lo que no está en import_records', async () => {
    const venue = await seedVenue()
    const manual = await seedEvent(venue.id)
    const importado = await seedEvent(venue.id)
    await withTx((tx) => importsService.record(tx, rec('E9', importado.id)))
    expect(await importsQueries.countManual(prisma)).toEqual({ events: 1, payments: 0, expenses: 0 })
    expect(manual.id).not.toBe(importado.id)
  })

  it('import_records no se borra ni se edita', async () => {
    await withTx((tx) => importsService.record(tx, rec('E1', 'id-1')))
    await withPgClient(async (c) => {
      await expect(c.query(`DELETE FROM import_records`)).rejects.toThrow(/import_records/)
      await expect(c.query(`UPDATE import_records SET target_id = 'x'`)).rejects.toThrow(/import_records/)
    })
  })
})
```

(`seedEvent(venueId)` ya existe en `tests/helpers/scheduling-seed.ts` y crea un evento `DRAFT` del cliente sembrado; si exige más argumentos, pasarlos según su firma.)

- [x] **Step 2: Correr y ver que fallan**

Run: `pnpm test -- tests/unit/authz.test.ts` y `pnpm test:db -- tests/db/imports-module.test.ts`
Expected: FAIL. `system.import` no es una acción, y `@/modules/imports/queries` no existe.

- [x] **Step 3: Modelo y migración**

En `prisma/schema.prisma`, tras el modelo `AuditLog`:

```prisma
// ---------- Importador (D-30): clave de origen → registro de Cita Ágil; histórico (I-10) ----------
model ImportRecord {
  id           String   @id @default(uuid(7))
  sourceSystem String   @map("source_system")
  entity       String
  sourceKey    String   @map("source_key")
  targetId     String   @map("target_id")
  runId        String   @map("run_id")
  contentHash  String   @map("content_hash")
  createdAt    DateTime @default(now()) @map("created_at")

  @@unique([sourceSystem, entity, sourceKey])
  @@index([entity, targetId])
  @@map("import_records")
}
```

Run: `pnpm db:up && pnpm exec prisma migrate dev --create-only --name import_records`

Al final del `migration.sql` generado, agregar:

```sql
-- I-10 (D-30): una clave de origen es histórica; no se borra ni se cambia.
CREATE FUNCTION forbid_import_record_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'import_records es histórico: no se borra ni se edita' USING ERRCODE = 'P0001';
END $$;
CREATE TRIGGER import_records_frozen BEFORE UPDATE OR DELETE ON "import_records"
  FOR EACH ROW EXECUTE FUNCTION forbid_import_record_change();
```

Run: `pnpm db:migrate` (aplica) y `pnpm db:generate`.

`TRUNCATE` no dispara triggers `BEFORE DELETE`, así que `truncateAll()` de las pruebas y el vaciado de la semilla (`src/seed/wipe.ts`, que trunca todas las tablas salvo su lista fija) siguen funcionando y limpian `import_records`.

- [x] **Step 4: Acción en `src/lib/authz.ts`**

Agregar `| 'system.import'` al tipo `Action` (después de `'system.postRestore'`) y `'system.import',` al final del arreglo `SYSTEM`.

- [x] **Step 5: Módulo `imports`**

`src/modules/imports/queries.ts`:

```ts
import type { PrismaClient } from '@/generated/prisma/client'
import type { Tx } from '@/lib/db'

type Db = PrismaClient | Tx

export type ImportEntity = 'customer' | 'event' | 'payment' | 'expense'

/** D-30: lecturas de `import_records`. Única vía; nadie más consulta la tabla. */
export const importsQueries = {
  async previous(
    db: Db,
    sourceSystem: string,
  ): Promise<Map<string, { targetId: string; contentHash: string }>> {
    const rows = await db.importRecord.findMany({
      where: { sourceSystem },
      select: { entity: true, sourceKey: true, targetId: true, contentHash: true },
    })
    return new Map(
      rows.map((r) => [`${r.entity}|${r.sourceKey}`, { targetId: r.targetId, contentHash: r.contentHash }]),
    )
  },

  /** «Antes de operar» (diseño §5.3): eventos, abonos y gastos que no vinieron del importador. */
  async countManual(db: Db): Promise<{ events: number; payments: number; expenses: number }> {
    const [row] = await db.$queryRaw<{ events: bigint; payments: bigint; expenses: bigint }[]>`
      SELECT
        (SELECT count(*) FROM events e WHERE NOT EXISTS
          (SELECT 1 FROM import_records r WHERE r.entity = 'event' AND r.target_id = e.id)) AS events,
        (SELECT count(*) FROM payments p WHERE NOT EXISTS
          (SELECT 1 FROM import_records r WHERE r.entity = 'payment' AND r.target_id = p.id)) AS payments,
        (SELECT count(*) FROM expenses x WHERE NOT EXISTS
          (SELECT 1 FROM import_records r WHERE r.entity = 'expense' AND r.target_id = x.id)) AS expenses`
    return {
      events: Number(row?.events ?? 0n),
      payments: Number(row?.payments ?? 0n),
      expenses: Number(row?.expenses ?? 0n),
    }
  },
}
```

`src/modules/imports/service.ts`:

```ts
import type { Tx } from '@/lib/db'
import type { ImportEntity } from './queries'

/** D-30: único escritor de `import_records`, siempre con la `tx` del caso de uso. */
export const importsService = {
  async record(
    tx: Tx,
    r: {
      sourceSystem: string
      entity: ImportEntity
      sourceKey: string
      targetId: string
      runId: string
      contentHash: string
    },
  ): Promise<void> {
    await tx.importRecord.create({ data: r })
  },
}
```

- [x] **Step 6: Correr las pruebas**

Run: `pnpm test -- tests/unit/authz.test.ts && pnpm test:db -- tests/db/imports-module.test.ts`
Expected: PASS.

Run: `pnpm typecheck && pnpm lint` → exit 0.

- [x] **Step 7: Commit**

```bash
git add prisma/schema.prisma prisma/migrations src/lib/authz.ts src/modules/imports tests/unit/authz.test.ts tests/db/imports-module.test.ts
git commit -m "feat(importador): tabla import_records, acción system.import y módulo imports"
```

---

### Task 2: tipos, lector CSV, mapa y valores

**Requisitos:** diseño §2, §3; I-08; R-17.

**Files:**
- Create: `src/import/tipos.ts`, `src/import/csv.ts`, `src/import/mapa.ts`, `src/import/valores.ts`
- Test: `tests/unit/import-csv.test.ts`, `tests/unit/import-mapa.test.ts`, `tests/unit/import-valores.test.ts`

**Interfaces:**
- Produces (`src/import/tipos.ts`):

```ts
import type { ExpenseCategory, PaymentMethod } from '@/generated/prisma/enums'
import type { Cents } from '@/lib/money'
import type { LocalDate, LocalTime } from '@/lib/time'

export const ARCHIVOS = ['clientes', 'eventos', 'lineas', 'abonos', 'gastos'] as const
export type Archivo = (typeof ARCHIVOS)[number]

export type Incidencia = {
  nivel: 'rechazo' | 'aviso' | 'omitida'
  archivo: Archivo
  fila: number // número de línea del CSV (la de encabezados es la 1)
  clave: string | null
  codigo: string // p. ej. 'VALOR_NO_MAPEADO', 'CHOQUE', 'CASCADA'
  motivo: string // texto en español, sin datos personales
}

export type EstadoEvento = 'cotizado' | 'activo' | 'completado' | 'cancelado'
export type EstadoAbono = 'aceptado' | 'por_revisar' | 'rechazado' | 'anulado'
export type EstadoGasto = 'vigente' | 'anulado'
export type FechaHora = { date: LocalDate; time: LocalTime | null }

export type ClienteFila = {
  fila: number; clave: string; nombre: string
  telefono: string | null // 10 dígitos o null
  telefonoInvalido: boolean // la celda traía algo que no es un teléfono de México
  correo: string | null; origen: string | null; notas: string | null; creado: FechaHora | null
}
export type EventoFila = {
  fila: number; clave: string; cliente: string
  salon: string; vendedor: string // celda cruda ('' si vacía); el mapa las traduce en decidir
  estado: EstadoEvento; fecha: LocalDate
  inicio: LocalTime | null; fin: LocalTime | null; terminaDiaSiguiente: boolean
  tipo: string | null; asistentes: number | null; notas: string | null
  total: Cents | null; creado: FechaHora | null
  motivoCancelacion: string | null; cargoCancelacion: Cents | null
}
export type LineaFila = {
  fila: number; evento: string
  tipo: 'BASE' | 'PACKAGE' | 'SERVICE' | 'DISCOUNT'
  descripcion: string; cantidad: number; precioUnitario: Cents
}
export type AbonoFila = {
  fila: number; clave: string; evento: string; importe: Cents; metodo: PaymentMethod
  fecha: FechaHora; referencia: string | null; nota: string | null; estado: EstadoAbono
}
export type GastoFila = {
  fila: number; clave: string; importe: Cents; categoria: ExpenseCategory; metodo: PaymentMethod
  fecha: FechaHora; concepto: string; evento: string | null; salon: string
  proveedor: string | null; nota: string | null; estado: EstadoGasto
}
export type DatosCanonicos = {
  clientes: ClienteFila[]; eventos: EventoFila[]; lineas: LineaFila[]
  abonos: AbonoFila[]; gastos: GastoFila[]
}
/** Fila cruda: encabezado canónico → texto recortado. */
export type FilaCruda = { fila: number; valores: Record<string, string> }
export type TablasCrudas = Partial<Record<Archivo, FilaCruda[]>>

/** Error que detiene todo (archivo ilegible, encabezado desconocido, mapa inválido). */
export class ImportFatalError extends Error {}
```

- `parseCsv(text: string): string[][]` lanza `CsvError` (con `.linea`).
- `mapaSchema` (Zod), `type Mapa`, `leerMapa(raw: unknown): Mapa` (lanza `ImportFatalError`), `traducirValor(dict: Record<string, string> | undefined, celda: string): string | null`.
- `leerImporte(texto: string, decimal: '.' | ','): Cents`, `leerFecha(texto: string, formato: Mapa['formatos']['fecha']): FechaHora`, `leerHora(texto: string): LocalTime`, `leerSiNo(texto: string): boolean`. Todas lanzan `ValidationError` con un mensaje en español.

- [x] **Step 1: Escribir las pruebas que fallan**

`tests/unit/import-csv.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { CsvError, parseCsv } from '@/import/csv'

describe('parseCsv', () => {
  it('lee comas, comillas dobladas y saltos de línea dentro de campos', () => {
    const t = 'a,b,c\n1,"dos, tres","con ""comillas"""\n2,"línea\notra",x\n'
    expect(parseCsv(t)).toEqual([
      ['a', 'b', 'c'],
      ['1', 'dos, tres', 'con "comillas"'],
      ['2', 'línea\notra', 'x'],
    ])
  })
  it('quita el BOM y acepta CRLF; ignora la última línea vacía', () => {
    expect(parseCsv('﻿a,b\r\n1,2\r\n')).toEqual([['a', 'b'], ['1', '2']])
  })
  it('una comilla sin cerrar es un error con número de línea', () => {
    expect(() => parseCsv('a,b\n1,"abierta\n')).toThrow(CsvError)
    try { parseCsv('a,b\n1,"abierta\n') } catch (e) { expect((e as CsvError).linea).toBe(2) }
  })
  it('basura después de una comilla de cierre es un error', () => {
    expect(() => parseCsv('a\n"x"y\n')).toThrow(CsvError)
  })
})
```

`tests/unit/import-mapa.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { leerMapa, traducirValor } from '@/import/mapa'
import { ImportFatalError } from '@/import/tipos'

const base = {
  sistema: 'villanov',
  usuarioPorDefecto: 'p@x.test',
  formatos: { fecha: 'AAAA-MM-DD', hora: 'HH:mm', decimal: '.' },
  valores: { estadoEvento: { '5': 'completado' } },
  salones: { '*': 'Jardín' },
}

describe('mapa', () => {
  it('acepta un mapa mínimo y completa lo opcional', () => {
    const m = leerMapa(base)
    expect(m.vendedores).toEqual({})
    expect(m.columnas).toEqual({})
  })
  it('rechaza un sistema con mayúsculas o un estado desconocido', () => {
    expect(() => leerMapa({ ...base, sistema: 'Villa' })).toThrow(ImportFatalError)
    expect(() =>
      leerMapa({ ...base, valores: { estadoEvento: { '5': 'liquidado' } } }),
    ).toThrow(ImportFatalError)
  })
  it('rechaza un comodín en vendedores', () => {
    expect(() => leerMapa({ ...base, vendedores: { '*': 'x@x.test' } })).toThrow(ImportFatalError)
  })
  it('traduce con comodín y sin adivinar', () => {
    expect(traducirValor({ a: 'X', '*': 'Y' }, 'a')).toBe('X')
    expect(traducirValor({ a: 'X', '*': 'Y' }, 'zz')).toBe('Y')
    expect(traducirValor({ a: 'X', '*': 'Y' }, '')).toBe('Y')
    expect(traducirValor({ a: 'X' }, 'zz')).toBeNull()
    expect(traducirValor(undefined, 'a')).toBeNull()
  })
})
```

`tests/unit/import-valores.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { leerFecha, leerHora, leerImporte, leerSiNo } from '@/import/valores'

describe('valores', () => {
  it('importe con punto decimal y coma de miles', () => {
    expect(leerImporte('1,250.50', '.')).toBe(125_050n)
    expect(leerImporte('$800', '.')).toBe(80_000n)
  })
  it('importe con coma decimal y punto de miles', () => {
    expect(leerImporte('1.250,50', ',')).toBe(125_050n)
    expect(leerImporte('12,5', ',')).toBe(1_250n)
  })
  it('rechaza tres decimales, negativos, letras y vacío', () => {
    for (const t of ['1.005', '-10', 'diez', '']) expect(() => leerImporte(t, '.')).toThrow()
  })
  it('fechas en los tres formatos, con hora opcional', () => {
    expect(leerFecha('2025-07-19', 'AAAA-MM-DD')).toEqual({ date: '2025-07-19', time: null })
    expect(leerFecha('19/07/2025 16:00', 'DD/MM/AAAA')).toEqual({ date: '2025-07-19', time: '16:00' })
    expect(leerFecha('07/19/2025 16:00:59', 'MM/DD/AAAA')).toEqual({ date: '2025-07-19', time: '16:00' })
  })
  it('rechaza fechas imposibles', () => {
    for (const t of ['0000-00-00', '2025-02-31', '2025-13-01', '19-07-2025'])
      expect(() => leerFecha(t, 'AAAA-MM-DD')).toThrow()
  })
  it('horas', () => {
    expect(leerHora('09:30')).toBe('09:30')
    expect(leerHora('23:59:10')).toBe('23:59')
    expect(() => leerHora('24:00')).toThrow()
  })
  it('sí/no', () => {
    expect(leerSiNo('si')).toBe(true)
    expect(leerSiNo('Sí')).toBe(true)
    expect(leerSiNo('')).toBe(false)
    expect(() => leerSiNo('tal vez')).toThrow()
  })
})
```

- [x] **Step 2: Correr y ver que fallan**

Run: `pnpm test -- tests/unit/import-csv.test.ts tests/unit/import-mapa.test.ts tests/unit/import-valores.test.ts`
Expected: FAIL, los módulos no existen.

- [x] **Step 3: Implementar `src/import/tipos.ts`** con el bloque de «Interfaces» de esta tarea tal cual.

- [x] **Step 4: Implementar `src/import/csv.ts`**

```ts
export class CsvError extends Error {
  constructor(readonly linea: number, motivo: string) {
    super(`Línea ${linea}: ${motivo}`)
  }
}

/** RFC 4180: separador coma, comillas dobles, `""` dentro de comillas; BOM y CRLF aceptados. */
export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let afterQuote = false
  let line = 1
  let rowStart = 1
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i += 1 } else { quoted = false; afterQuote = true }
      } else {
        if (ch === '\n') line += 1
        cell += ch
      }
      continue
    }
    if (ch === '"') {
      if (cell !== '' || afterQuote) throw new CsvError(line, 'comilla en medio de un campo')
      quoted = true
    } else if (ch === ',') {
      row.push(cell); cell = ''; afterQuote = false
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1
      row.push(cell); rows.push(row)
      row = []; cell = ''; afterQuote = false
      line += 1; rowStart = line
    } else {
      if (afterQuote) throw new CsvError(line, 'texto después de cerrar comillas')
      cell += ch
    }
  }
  if (quoted) throw new CsvError(rowStart, 'comillas sin cerrar')
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row) }
  return rows
}
```

- [x] **Step 5: Implementar `src/import/mapa.ts`**

```ts
import { z } from 'zod'
import { ImportFatalError } from './tipos'

const dict = <T extends z.ZodType>(v: T) => z.record(z.string(), v)
const categoria = z.enum(['STAFF', 'EVENT_SUPPLIERS', 'MAINTENANCE', 'UTILITIES', 'SUPPLIES', 'RENT', 'ADVERTISING', 'OTHER'])

export const mapaSchema = z.object({
  sistema: z.string().regex(/^[a-z0-9-]+$/, 'sistema: minúsculas, números y guiones'),
  usuarioPorDefecto: z.string().trim().toLowerCase().email(),
  formatos: z.object({
    fecha: z.enum(['AAAA-MM-DD', 'DD/MM/AAAA', 'MM/DD/AAAA']),
    hora: z.enum(['HH:mm', 'HH:mm:ss']),
    decimal: z.enum(['.', ',']),
  }),
  columnas: z.partialRecord(z.enum(['clientes', 'eventos', 'lineas', 'abonos', 'gastos']), dict(z.string())).default({}),
  valores: z.object({
    estadoEvento: dict(z.enum(['cotizado', 'activo', 'completado', 'cancelado'])),
    estadoAbono: dict(z.enum(['aceptado', 'por_revisar', 'rechazado', 'anulado'])).optional(),
    estadoGasto: dict(z.enum(['vigente', 'anulado'])).optional(),
    metodo: dict(z.enum(['CASH', 'TRANSFER', 'OTHER'])).optional(),
    categoria: dict(categoria).optional(),
  }),
  vendedores: dict(z.string().trim().toLowerCase().email())
    .refine((v) => !('*' in v), 'vendedores no admite comodín: lo no listado va a usuarioPorDefecto')
    .default({}),
  salones: dict(z.string().trim().min(1)).default({}),
})
export type Mapa = z.output<typeof mapaSchema>

export function leerMapa(raw: unknown): Mapa {
  const r = mapaSchema.safeParse(raw)
  if (!r.success) {
    const i = r.error.issues[0]
    throw new ImportFatalError(`Mapa inválido: ${i?.path.join('.') ?? ''} ${i?.message ?? ''}`.trim())
  }
  return r.data
}

/** Sin comodín no se adivina: `null` = valor no mapeado (diseño §3). */
export function traducirValor(d: Record<string, string> | undefined, celda: string): string | null {
  if (!d) return null
  if (Object.hasOwn(d, celda)) return d[celda]!
  if (Object.hasOwn(d, '*')) return d['*']!
  return null
}
```

Si la versión de Zod del repo no tiene `z.partialRecord`, usar `z.record(z.enum([...]), dict(z.string()))` con `.optional()` en cada clave mediante `z.object({ clientes: dict(z.string()).optional(), … })`. Comprobar con `pnpm typecheck`.

- [x] **Step 6: Implementar `src/import/valores.ts`**

```ts
import { ValidationError } from '@/lib/errors'
import { parseMoney, type Cents } from '@/lib/money'
import { isValidLocalDate, type LocalTime } from '@/lib/time'
import type { Mapa } from './mapa'
import type { FechaHora } from './tipos'

/** Pesos en texto → centavos (diseño §3). Nunca `number`. */
export function leerImporte(texto: string, decimal: '.' | ','): Cents {
  const t = texto.trim()
  if (t === '') throw new ValidationError('Importe vacío', 'importe')
  // parseMoney entiende `1,250.50`; con coma decimal se invierten los signos antes.
  const normal = decimal === ',' ? t.replace(/\./g, '').replace(',', '.') : t
  return parseMoney(normal)
}

const HORA = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/
export function leerHora(texto: string): LocalTime {
  const m = HORA.exec(texto.trim())
  if (!m) throw new ValidationError('Hora inválida (HH:mm)', 'hora')
  return `${m[1]}:${m[2]}`
}

export function leerFecha(texto: string, formato: Mapa['formatos']['fecha']): FechaHora {
  const [d = '', h, ...resto] = texto.trim().split(/\s+/)
  if (resto.length > 0) throw new ValidationError('Fecha inválida', 'fecha')
  let date: string | null = null
  if (formato === 'AAAA-MM-DD' && /^\d{4}-\d{2}-\d{2}$/.test(d)) date = d
  const p = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d)
  if (p && formato === 'DD/MM/AAAA') date = `${p[3]}-${p[2]}-${p[1]}`
  if (p && formato === 'MM/DD/AAAA') date = `${p[3]}-${p[1]}-${p[2]}`
  if (!date || !isValidLocalDate(date)) throw new ValidationError('Fecha inválida', 'fecha')
  return { date, time: h === undefined ? null : leerHora(h) }
}

export function leerSiNo(texto: string): boolean {
  const t = texto.trim().toLowerCase()
  if (t === '' || t === 'no') return false
  if (t === 'si' || t === 'sí') return true
  throw new ValidationError('Escribe si o no', 'termina_dia_siguiente')
}
```

Comprobar que `isValidLocalDate('2025-02-31')` devuelve `false` y `isValidLocalDate('0000-00-00')` también (lo cubre la prueba). Si `0000` pasara, agregar `Number(date.slice(0, 4)) >= 1900` antes de aceptarla.

- [x] **Step 7: Correr las pruebas**

Run: `pnpm test -- tests/unit/import-csv.test.ts tests/unit/import-mapa.test.ts tests/unit/import-valores.test.ts`
Expected: PASS. Luego `pnpm typecheck && pnpm lint`.

- [x] **Step 8: Commit**

```bash
git add src/import tests/unit/import-csv.test.ts tests/unit/import-mapa.test.ts tests/unit/import-valores.test.ts
git commit -m "feat(importador): lector CSV, mapa y lectura de importes y fechas"
```

---

### Task 3: archivos canónicos y filas tipadas

**Requisitos:** diseño §2, §3, §4.1, §4.2 (teléfono), §5.6 (incidencias sin datos personales).

**Files:**
- Create: `src/import/archivos.ts`, `src/import/filas.ts`
- Test: `tests/unit/import-archivos.test.ts`, `tests/unit/import-filas.test.ts`

**Interfaces:**
- Consumes: `parseCsv`, `CsvError`, `Mapa`, `traducirValor`, `leerImporte`, `leerFecha`, `leerHora`, `leerSiNo`, tipos de `tipos.ts`, `tryNormalizeMxPhone` de `src/lib/phone-mx.ts`.
- Produces:
  - `CABECERAS: Record<Archivo, { obligatorias: readonly string[]; opcionales: readonly string[] }>`
  - `leerTabla(archivo: Archivo, bytes: Uint8Array, mapa: Mapa): FilaCruda[]`: lanza `ImportFatalError` por UTF-8 inválido (con línea), CSV mal formado, encabezado desconocido u obligatorio ausente.
  - `leerCarpeta(dir: string, mapa: Mapa): Promise<TablasCrudas>`: lee `<archivo>.csv` si existe; exige `eventos.csv`.
  - `normalizar(tablas: TablasCrudas, mapa: Mapa, previos: ReadonlySet<string>): { datos: DatosCanonicos; incidencias: Incidencia[] }`. `previos` son las claves `` `${entity}|${clave}` `` ya importadas (vacío en `check`).

- [x] **Step 1: Escribir las pruebas que fallan**

`tests/unit/import-archivos.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { leerTabla } from '@/import/archivos'
import { leerMapa } from '@/import/mapa'
import { ImportFatalError } from '@/import/tipos'

const mapa = leerMapa({
  sistema: 't', usuarioPorDefecto: 'p@x.test',
  formatos: { fecha: 'AAAA-MM-DD', hora: 'HH:mm', decimal: '.' },
  columnas: { eventos: { fecha: 'fecha_evento' } },
  valores: { estadoEvento: { a: 'activo' } },
})
const enc = (s: string) => new TextEncoder().encode(s)

describe('leerTabla', () => {
  it('renombra encabezados según el mapa y recorta celdas', () => {
    const filas = leerTabla('eventos', enc('clave,cliente,estado,fecha_evento\n E1 ,C1,a,2025-07-19\n'), mapa)
    expect(filas).toEqual([{ fila: 2, valores: { clave: 'E1', cliente: 'C1', estado: 'a', fecha: '2025-07-19' } }])
  })
  it('un encabezado desconocido detiene todo', () => {
    expect(() => leerTabla('eventos', enc('clave,cliente,estado,fecha_evento,color\n'), mapa)).toThrow(/color/)
  })
  it('un obligatorio ausente detiene todo', () => {
    expect(() => leerTabla('eventos', enc('clave,cliente,estado\n'), mapa)).toThrow(ImportFatalError)
  })
  it('UTF-8 inválido detiene todo con la línea', () => {
    const malo = new Uint8Array([...enc('clave,cliente,estado,fecha_evento\n'), 0xff, 0x0a])
    expect(() => leerTabla('eventos', malo, mapa)).toThrow(/línea 2/i)
  })
  it('una fila con más celdas que encabezados es fatal con su línea', () => {
    expect(() => leerTabla('eventos', enc('clave,cliente,estado,fecha_evento\n1,2,3,4,5\n'), mapa)).toThrow(/línea 2/i)
  })
})
```

`tests/unit/import-filas.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { normalizar } from '@/import/filas'
import { leerMapa } from '@/import/mapa'
import type { TablasCrudas } from '@/import/tipos'

const mapa = leerMapa({
  sistema: 't', usuarioPorDefecto: 'p@x.test',
  formatos: { fecha: 'AAAA-MM-DD', hora: 'HH:mm', decimal: '.' },
  valores: {
    estadoEvento: { '5': 'completado', '3': 'activo', '9': 'cancelado' },
    estadoAbono: { '11': 'aceptado', '12': 'rechazado' },
    metodo: { '*': 'CASH' },
    categoria: { Nomina: 'STAFF' },
  },
})
const f = (fila: number, valores: Record<string, string>) => ({ fila, valores })

describe('normalizar', () => {
  it('teléfono: normaliza 52+10, marca inválido y deja null el vacío', () => {
    const t: TablasCrudas = {
      clientes: [
        f(2, { clave: 'C1', nombre: 'Ana Ruiz', telefono: '526641234567' }),
        f(3, { clave: 'C2', nombre: 'Beto Paz', telefono: '123' }),
        f(4, { clave: 'C3', nombre: 'Ceci Luna', telefono: '' }),
      ],
      eventos: [],
    }
    const { datos, incidencias } = normalizar(t, mapa, new Set())
    expect(datos.clientes.map((c) => [c.telefono, c.telefonoInvalido])).toEqual([
      ['6641234567', false], [null, true], [null, false],
    ])
    expect(incidencias).toEqual([])
  })

  it('valor no mapeado rechaza la fila con su motivo, sin datos personales', () => {
    const t: TablasCrudas = {
      clientes: [f(2, { clave: 'C1', nombre: 'Ana Ruiz' })],
      eventos: [f(2, { clave: 'E1', cliente: 'C1', estado: '7', fecha: '2025-07-19' })],
    }
    const { datos, incidencias } = normalizar(t, mapa, new Set())
    expect(datos.eventos).toEqual([])
    expect(incidencias).toEqual([
      { nivel: 'rechazo', archivo: 'eventos', fila: 2, clave: 'E1', codigo: 'VALOR_NO_MAPEADO', motivo: 'valor no mapeado: estadoEvento=7' },
    ])
  })

  it('clave repetida rechaza todas sus filas', () => {
    const t: TablasCrudas = {
      clientes: [f(2, { clave: 'C1', nombre: 'Ana Ruiz' }), f(3, { clave: 'C1', nombre: 'Otra Ana' })],
      eventos: [],
    }
    const { datos, incidencias } = normalizar(t, mapa, new Set())
    expect(datos.clientes).toEqual([])
    expect(incidencias.map((i) => [i.fila, i.codigo])).toEqual([[2, 'CLAVE_REPETIDA'], [3, 'CLAVE_REPETIDA']])
  })

  it('cascada: evento sin cliente, abono sin evento; un previo cuenta como existente', () => {
    const t: TablasCrudas = {
      clientes: [],
      eventos: [f(2, { clave: 'E1', cliente: 'C9', estado: '5', fecha: '2025-07-19' })],
      abonos: [
        f(2, { clave: 'A1', evento: 'E1', importe: '100', fecha: '2025-07-01', estado: '11' }),
        f(3, { clave: 'A2', evento: 'E7', importe: '100', fecha: '2025-07-01', estado: '11' }),
      ],
    }
    const { datos, incidencias } = normalizar(t, mapa, new Set(['event|E7']))
    expect(datos.abonos.map((a) => a.clave)).toEqual(['A2'])
    expect(incidencias.map((i) => [i.archivo, i.clave, i.codigo])).toEqual([
      ['eventos', 'E1', 'CASCADA'],
      ['abonos', 'A1', 'CASCADA'],
    ])
  })

  it('línea de descuento queda negativa; cantidad por defecto 1', () => {
    const t: TablasCrudas = {
      clientes: [f(2, { clave: 'C1', nombre: 'Ana Ruiz' })],
      eventos: [f(2, { clave: 'E1', cliente: 'C1', estado: '3', fecha: '2026-12-01' })],
      lineas: [
        f(2, { evento: 'E1', tipo: 'base', descripcion: 'Renta', precio_unitario: '10000' }),
        f(3, { evento: 'E1', tipo: 'descuento', descripcion: 'Promo', precio_unitario: '500' }),
      ],
    }
    const { datos } = normalizar(t, mapa, new Set())
    expect(datos.lineas.map((l) => [l.tipo, l.cantidad, l.precioUnitario])).toEqual([
      ['BASE', 1, 1_000_000n], ['DISCOUNT', 1, -50_000n],
    ])
  })

  it('abono rechazado o anulado sale como omitida, no como dato', () => {
    const t: TablasCrudas = {
      clientes: [f(2, { clave: 'C1', nombre: 'Ana Ruiz' })],
      eventos: [f(2, { clave: 'E1', cliente: 'C1', estado: '5', fecha: '2025-07-19' })],
      abonos: [f(2, { clave: 'A1', evento: 'E1', importe: '100', fecha: '2025-07-01', estado: '12' })],
    }
    const { datos, incidencias } = normalizar(t, mapa, new Set())
    expect(datos.abonos).toHaveLength(1)
    expect(datos.abonos[0]!.estado).toBe('rechazado')
    expect(incidencias).toEqual([])
  })
})
```

(Los abonos `rechazado`/`anulado` y los gastos `anulado` pasan como datos con su estado; `decidir` los cuenta como omitidos y suma su importe. Así `check` también los reporta.)

- [x] **Step 2: Correr y ver que fallan**

Run: `pnpm test -- tests/unit/import-archivos.test.ts tests/unit/import-filas.test.ts`
Expected: FAIL, los módulos no existen.

- [x] **Step 3: Implementar `src/import/archivos.ts`**

```ts
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { CsvError, parseCsv } from './csv'
import type { Mapa } from './mapa'
import { ARCHIVOS, ImportFatalError, type Archivo, type FilaCruda, type TablasCrudas } from './tipos'

export const CABECERAS: Record<Archivo, { obligatorias: readonly string[]; opcionales: readonly string[] }> = {
  clientes: { obligatorias: ['clave', 'nombre'], opcionales: ['telefono', 'correo', 'origen', 'notas', 'creado'] },
  eventos: {
    obligatorias: ['clave', 'cliente', 'estado', 'fecha'],
    opcionales: ['salon', 'vendedor', 'inicio', 'fin', 'termina_dia_siguiente', 'tipo', 'asistentes', 'notas', 'total', 'creado', 'motivo_cancelacion', 'cargo_cancelacion'],
  },
  lineas: { obligatorias: ['evento', 'tipo', 'descripcion', 'precio_unitario'], opcionales: ['cantidad'] },
  abonos: {
    obligatorias: ['clave', 'evento', 'importe', 'fecha'],
    opcionales: ['metodo', 'referencia', 'nota', 'estado'],
  },
  gastos: {
    obligatorias: ['clave', 'importe', 'categoria', 'fecha', 'concepto'],
    opcionales: ['metodo', 'evento', 'salon', 'proveedor', 'nota', 'estado'],
  },
}

function decodificar(archivo: Archivo, bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    // Encontrar la primera línea ilegible para que el operador la corrija en su archivo.
    let inicio = 0
    let linea = 1
    for (let i = 0; i <= bytes.length; i += 1) {
      if (i === bytes.length || bytes[i] === 0x0a) {
        try { new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(inicio, i)) } catch {
          throw new ImportFatalError(`${archivo}.csv: texto que no es UTF-8 en la línea ${linea}`)
        }
        inicio = i + 1
        linea += 1
      }
    }
    throw new ImportFatalError(`${archivo}.csv: texto que no es UTF-8`)
  }
}

export function leerTabla(archivo: Archivo, bytes: Uint8Array, mapa: Mapa): FilaCruda[] {
  let filas: string[][]
  try {
    filas = parseCsv(decodificar(archivo, bytes))
  } catch (e) {
    if (e instanceof CsvError) throw new ImportFatalError(`${archivo}.csv: ${e.message}`)
    throw e
  }
  const [cab = [], ...cuerpo] = filas
  const renombre = new Map(Object.entries(mapa.columnas[archivo] ?? {}).map(([canon, propio]) => [propio, canon]))
  const conocidas = new Set([...CABECERAS[archivo].obligatorias, ...CABECERAS[archivo].opcionales])
  const nombres = cab.map((c) => renombre.get(c.trim()) ?? c.trim())
  for (const n of nombres) {
    if (!conocidas.has(n)) throw new ImportFatalError(`${archivo}.csv: encabezado desconocido «${n}»`)
  }
  for (const o of CABECERAS[archivo].obligatorias) {
    if (!nombres.includes(o)) throw new ImportFatalError(`${archivo}.csv: falta la columna «${o}»`)
  }
  return cuerpo
    .map((celdas, i) => ({ celdas, fila: i + 2 }))
    .filter(({ celdas }) => !(celdas.length === 1 && celdas[0]!.trim() === ''))
    .map(({ celdas, fila }) => {
      if (celdas.length > nombres.length) throw new ImportFatalError(`${archivo}.csv: la línea ${fila} tiene más celdas que encabezados`)
      const valores: Record<string, string> = {}
      nombres.forEach((n, j) => { valores[n] = (celdas[j] ?? '').trim() })
      return { fila, valores }
    })
}

export async function leerCarpeta(dir: string, mapa: Mapa): Promise<TablasCrudas> {
  const tablas: TablasCrudas = {}
  for (const a of ARCHIVOS) {
    const ruta = path.join(dir, `${a}.csv`)
    const existe = await stat(ruta).then(() => true, () => false)
    if (!existe) continue
    tablas[a] = leerTabla(a, new Uint8Array(await readFile(ruta)), mapa)
  }
  if (!tablas.eventos) throw new ImportFatalError('Falta eventos.csv')
  return tablas
}
```

Nota: `fila` es el índice de registro + 2. Con saltos de línea dentro de comillas no coincide con la línea física; se documenta en `docs/tecnica/importacion.md` como «número de registro (la fila de encabezados es la 1)».

- [x] **Step 4: Implementar `src/import/filas.ts`**

```ts
import { ValidationError } from '@/lib/errors'
import { tryNormalizeMxPhone } from '@/lib/phone-mx'
import type { ExpenseCategory, PaymentMethod } from '@/generated/prisma/enums'
import { traducirValor, type Mapa } from './mapa'
import type {
  AbonoFila, Archivo, ClienteFila, DatosCanonicos, EstadoAbono, EstadoEvento, EstadoGasto,
  EventoFila, FilaCruda, GastoFila, Incidencia, LineaFila, TablasCrudas,
} from './tipos'
import { leerFecha, leerHora, leerImporte, leerSiNo } from './valores'

const TIPO_LINEA = { base: 'BASE', paquete: 'PACKAGE', servicio: 'SERVICE', descuento: 'DISCOUNT' } as const
const opc = (v: string | undefined) => (v === undefined || v === '' ? null : v)

class Rechazo extends Error {
  constructor(readonly codigo: string, motivo: string) { super(motivo) }
}
const noMapeado = (campo: string, v: string) => new Rechazo('VALOR_NO_MAPEADO', `valor no mapeado: ${campo}=${v}`)

/** Celda vacía con valor por defecto (método = efectivo, estados = aceptado/vigente) gana al comodín (diseño §3). */
function valor<T extends string>(d: Record<string, T> | undefined, campo: string, celda: string, porDefecto?: T): T {
  if (celda === '' && porDefecto !== undefined) return porDefecto
  const t = traducirValor(d, celda) as T | null
  if (t === null) throw noMapeado(campo, celda)
  return t
}

/** Lee una fila con `leer`; un error de validación la rechaza con el campo y el motivo. */
function cada<T>(archivo: Archivo, filas: FilaCruda[] | undefined, inc: Incidencia[], leer: (v: Record<string, string>, fila: number) => T): T[] {
  const out: T[] = []
  for (const { fila, valores } of filas ?? []) {
    try {
      out.push(leer(valores, fila))
    } catch (e) {
      if (e instanceof Rechazo || e instanceof ValidationError) {
        inc.push({ nivel: 'rechazo', archivo, fila, clave: opc(valores.clave), codigo: e instanceof Rechazo ? e.codigo : 'DATO_INVALIDO', motivo: e instanceof Rechazo ? e.message : `${e.field ?? 'dato'}: ${e.message}` })
      } else throw e
    }
  }
  return out
}

function sinRepetidas<T extends { clave: string; fila: number }>(archivo: Archivo, filas: T[], inc: Incidencia[]): T[] {
  const cuenta = new Map<string, number>()
  for (const r of filas) cuenta.set(r.clave, (cuenta.get(r.clave) ?? 0) + 1)
  return filas.filter((r) => {
    if ((cuenta.get(r.clave) ?? 0) === 1) return true
    inc.push({ nivel: 'rechazo', archivo, fila: r.fila, clave: r.clave, codigo: 'CLAVE_REPETIDA', motivo: 'clave repetida en el archivo' })
    return false
  })
}

export function normalizar(tablas: TablasCrudas, mapa: Mapa, previos: ReadonlySet<string>): { datos: DatosCanonicos; incidencias: Incidencia[] } {
  const inc: Incidencia[] = []
  const F = mapa.formatos
  const V = mapa.valores
  const req = (v: Record<string, string>, k: string) => {
    const x = v[k] ?? ''
    if (x === '') throw new Rechazo('DATO_INVALIDO', `${k}: obligatorio`)
    return x
  }

  let clientes = cada<ClienteFila>('clientes', tablas.clientes, inc, (v, fila) => {
    const crudo = v.telefono ?? ''
    const tel = crudo === '' ? null : tryNormalizeMxPhone(crudo)
    const nombre = req(v, 'nombre')
    if (nombre.length < 2) throw new Rechazo('DATO_INVALIDO', 'nombre: mínimo 2 caracteres')
    return {
      fila, clave: req(v, 'clave'), nombre, telefono: tel, telefonoInvalido: crudo !== '' && tel === null,
      correo: opc(v.correo), origen: opc(v.origen), notas: opc(v.notas),
      creado: opc(v.creado) ? leerFecha(v.creado!, F.fecha) : null,
    }
  })
  clientes = sinRepetidas('clientes', clientes, inc)

  let eventos = cada<EventoFila>('eventos', tablas.eventos, inc, (v, fila) => ({
    fila, clave: req(v, 'clave'), cliente: req(v, 'cliente'),
    salon: v.salon ?? '', vendedor: v.vendedor ?? '',
    estado: valor<EstadoEvento>(V.estadoEvento, 'estadoEvento', req(v, 'estado')),
    fecha: leerFecha(req(v, 'fecha'), F.fecha).date,
    inicio: opc(v.inicio) ? leerHora(v.inicio!) : null,
    fin: opc(v.fin) ? leerHora(v.fin!) : null,
    terminaDiaSiguiente: leerSiNo(v.termina_dia_siguiente ?? ''),
    tipo: opc(v.tipo),
    asistentes: opc(v.asistentes) && /^\d+$/.test(v.asistentes!) ? Number(v.asistentes) : null,
    notas: opc(v.notas),
    total: opc(v.total) ? leerImporte(v.total!, F.decimal) : null,
    creado: opc(v.creado) ? leerFecha(v.creado!, F.fecha) : null,
    motivoCancelacion: opc(v.motivo_cancelacion),
    cargoCancelacion: opc(v.cargo_cancelacion) ? leerImporte(v.cargo_cancelacion!, F.decimal) : null,
  }))
  eventos = sinRepetidas('eventos', eventos, inc)
  for (const fila of tablas.eventos ?? []) {
    const a = fila.valores.asistentes ?? ''
    if (a !== '' && !/^\d+$/.test(a)) inc.push({ nivel: 'aviso', archivo: 'eventos', fila: fila.fila, clave: opc(fila.valores.clave), codigo: 'ASISTENTES', motivo: 'asistentes inválido; se descarta' })
  }

  const lineas = cada<LineaFila>('lineas', tablas.lineas, inc, (v, fila) => {
    const tipo = TIPO_LINEA[req(v, 'tipo').toLowerCase() as keyof typeof TIPO_LINEA]
    if (!tipo) throw new Rechazo('DATO_INVALIDO', 'tipo: base, paquete, servicio o descuento')
    const cant = opc(v.cantidad) ?? '1'
    if (!/^[1-9]\d*$/.test(cant)) throw new Rechazo('DATO_INVALIDO', 'cantidad: entero ≥ 1')
    const precio = leerImporte(req(v, 'precio_unitario'), F.decimal)
    return { fila, evento: req(v, 'evento'), tipo, descripcion: req(v, 'descripcion'), cantidad: Number(cant), precioUnitario: tipo === 'DISCOUNT' ? -precio : precio }
  })

  let abonos = cada<AbonoFila>('abonos', tablas.abonos, inc, (v, fila) => {
    const importe = leerImporte(req(v, 'importe'), F.decimal)
    if (importe <= 0n) throw new Rechazo('DATO_INVALIDO', 'importe: mayor que cero')
    return {
      fila, clave: req(v, 'clave'), evento: req(v, 'evento'), importe,
      metodo: valor<PaymentMethod>(V.metodo, 'metodo', v.metodo ?? '', 'CASH'),
      fecha: leerFecha(req(v, 'fecha'), F.fecha),
      referencia: opc(v.referencia), nota: opc(v.nota),
      estado: valor<EstadoAbono>(V.estadoAbono, 'estadoAbono', v.estado ?? '', 'aceptado'),
    }
  })
  abonos = sinRepetidas('abonos', abonos, inc)

  let gastos = cada<GastoFila>('gastos', tablas.gastos, inc, (v, fila) => {
    const importe = leerImporte(req(v, 'importe'), F.decimal)
    if (importe <= 0n) throw new Rechazo('DATO_INVALIDO', 'importe: mayor que cero')
    return {
      fila, clave: req(v, 'clave'), importe,
      categoria: valor<ExpenseCategory>(V.categoria, 'categoria', req(v, 'categoria')),
      metodo: valor<PaymentMethod>(V.metodo, 'metodo', v.metodo ?? '', 'CASH'),
      fecha: leerFecha(req(v, 'fecha'), F.fecha), concepto: req(v, 'concepto'),
      evento: opc(v.evento), salon: v.salon ?? '', proveedor: opc(v.proveedor), nota: opc(v.nota),
      estado: valor<EstadoGasto>(V.estadoGasto, 'estadoGasto', v.estado ?? '', 'vigente'),
    }
  })
  gastos = sinRepetidas('gastos', gastos, inc)

  // Referencias internas y cascada (diseño §4.1). Un previo de otra corrida cuenta como existente.
  const cascada = (archivo: Archivo, fila: number, clave: string | null, motivo: string) =>
    inc.push({ nivel: 'rechazo', archivo, fila, clave, codigo: 'CASCADA', motivo })
  const cli = new Set(clientes.map((c) => c.clave))
  eventos = eventos.filter((e) => {
    if (cli.has(e.cliente) || previos.has(`customer|${e.cliente}`)) return true
    cascada('eventos', e.fila, e.clave, 'su cliente no entró'); return false
  })
  const ev = new Set(eventos.map((e) => e.clave))
  const existeEvento = (k: string) => ev.has(k) || previos.has(`event|${k}`)
  const lineasOk = lineas.filter((l) => {
    if (ev.has(l.evento)) return true
    cascada('lineas', l.fila, null, 'su evento no entró'); return false
  })
  abonos = abonos.filter((a) => {
    if (existeEvento(a.evento)) return true
    cascada('abonos', a.fila, a.clave, 'su evento no entró'); return false
  })
  gastos = gastos.filter((g) => {
    if (g.evento === null || existeEvento(g.evento)) return true
    cascada('gastos', g.fila, g.clave, 'su evento no entró'); return false
  })

  return { datos: { clientes, eventos, lineas: lineasOk, abonos, gastos }, incidencias: inc }
}
```

Ajustar el orden de las incidencias si la prueba «cascada» espera `eventos` antes que `abonos` (este código ya las emite en ese orden).

- [x] **Step 5: Correr las pruebas**

Run: `pnpm test -- tests/unit/import-archivos.test.ts tests/unit/import-filas.test.ts`
Expected: PASS. Luego `pnpm typecheck && pnpm lint`.

- [x] **Step 6: Commit**

```bash
git add src/import/archivos.ts src/import/filas.ts tests/unit/import-archivos.test.ts tests/unit/import-filas.test.ts
git commit -m "feat(importador): archivos canónicos y filas tipadas con rechazos por fila"
```

---

### Task 4: decidir el plan (estado final, fusión, choques) y reporte

**Requisitos:** diseño §4 completo, §5.6; I-01, I-02, I-02b, I-07, D-14, D-16; CA-28.

**Files:**
- Create: `src/import/decidir.ts`, `src/import/reporte.ts`
- Test: `tests/unit/import-decidir.test.ts`, `tests/unit/import-reporte.test.ts`

**Interfaces:**
- Consumes: `DatosCanonicos`, `Incidencia`, `Mapa`, `traducirValor`, `periodFor`, `slotTimesFor`, `SHIFTS_UNSUPPORTED` (`src/modules/scheduling/period.ts`), `minDeposit`, `depositRuleFor`, `contracted` (`src/modules/payments/domain/balance.ts`), `localToInstant`, `hashRequest` (`src/lib/idempotency.ts`).
- Produces:

```ts
export type SalonCtx = {
  id: string; name: string; occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
  bufferBeforeMin: number; bufferAfterMin: number
  depositRuleType: 'PERCENT' | 'FIXED' | null; depositRuleValue: bigint | null
}
export type Contexto = {
  ahora: Date; hoy: string; timeZone: string; holdHours: number
  regla: { depositRuleType: 'PERCENT' | 'FIXED'; depositRuleValue: bigint }
  salones: Map<string, SalonCtx>                    // por nombre exacto, sin archivados
  usuarios: Map<string, { id: string; defaultCommissionBps: number }> // por correo en minúsculas
  ocupadas: { venueId: string; start: Date; end: Date; etiqueta: string }[]
  previos: Map<string, { targetId: string; contentHash: string }>    // `${entity}|${clave}`
  eventosPrevios: Map<string, { venueId: string; status: string; sellerId: string }> // por id
  clientesPrevios: Map<string, string> // teléfono normalizado → id de un cliente importado antes con este `sistema` (sin los de teléfono vacío)
}
export type Ref = { nuevo: string } | { existente: string }
export type ClienteNuevo = {
  clave: string; hash: string; alias: { clave: string; hash: string }[]
  data: { name: string; phone: string; email: string | null; origin: string | null; notes: string | null; pipelineStage: 'CONTACTADO' | 'COTIZADO' | 'GANADO' | 'PERDIDO'; createdAt: Date }
}
export type EventoNuevo = {
  clave: string; hash: string; cliente: Ref; venueName: string
  periodo: { start: Date; end: Date } | null
  data: {
    venueId: string; sellerId: string; commissionRateBps: number
    status: 'DRAFT' | 'QUOTED' | 'HOLD' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED'
    eventDate: string; startLocal: string | null; endLocal: string | null; endsNextDay: boolean
    timeZone: string; attendees: number | null; type: string | null; notes: string | null
    holdExpiresAt: Date | null; completedAt: Date | null; cancelledAt: Date | null
    cancelReason: string | null; cancellationChargeAmount: bigint | null; createdAt: Date
  }
  lineas: { kind: 'BASE' | 'PACKAGE' | 'SERVICE' | 'DISCOUNT'; description: string; quantity: number; unitAmount: bigint; amount: bigint }[]
}
export type AbonoNuevo = {
  clave: string; hash: string; evento: Ref
  data: { amount: bigint; method: 'CASH' | 'TRANSFER' | 'OTHER'; paidAt: Date; reference: string | null; note: string | null; status: 'POSTED' | 'PENDING_REVIEW'; registeredById: string }
}
export type GastoNuevo = {
  clave: string; hash: string; evento: Ref | null
  data: { amount: bigint; category: GastoFila['categoria']; method: 'CASH' | 'TRANSFER' | 'OTHER'; spentAt: Date; venueId: string | null; concept: string; supplierName: string | null; note: string | null; byId: string }
}
export type Entidad = 'clientes' | 'eventos' | 'abonos' | 'gastos'
export type Conteo = { leidas: number; entran: number; yaImportadas: number; omitidas: number; rechazadas: number; avisos: number }
export type PlanImport = {
  clientes: ClienteNuevo[]; eventos: EventoNuevo[]; abonos: AbonoNuevo[]; gastos: GastoNuevo[]
  aliasPrevios: { clave: string; hash: string; targetId: string }[] // claves nuevas fusionadas con un cliente de una corrida anterior
  incidencias: Incidencia[]
  omitidos: { abonos: bigint; gastos: bigint } // suma en centavos de lo omitido
  ya: Record<Entidad, number> // claves que ya estaban en import_records
}
export function estadoFinal(p: { estado: EstadoEvento; fecha: string; hoy: string; cobrado: bigint; contratado: bigint; tieneLineas: boolean; regla: { type: 'PERCENT' | 'FIXED'; value: bigint } }): { status: EventoNuevo['data']['status']; aviso: string | null }
export function etapaCliente(estados: EventoNuevo['data']['status'][]): ClienteNuevo['data']['pipelineStage']
export function decidir(datos: DatosCanonicos, mapa: Mapa, ctx: Contexto): PlanImport
```

`reporte.ts`:

```ts
export type Reporte = {
  v: 1; runId: string; sistema: string; modo: 'check' | 'dry-run' | 'apply'
  inicio: string; fin: string; version: string
  conteos: Record<Entidad, Conteo>
  eventosPorEstado: Record<string, number>
  apartadosSinAbono: { clave: string; venceEl: string }[]
  totales: { abonos: Record<'CASH' | 'TRANSFER' | 'OTHER', string>; gastos: string; contratado: string; omitidos: { abonos: string; gastos: string }; rechazados: { abonos: string; gastos: string } }
  incidencias: Incidencia[]
  error: string | null
}
export function centavosAPesos(c: bigint): string // 125050n → "1250.50"
export function armarReporte(p: { runId: string; sistema: string; modo: Reporte['modo']; inicio: Date; fin: Date; version: string; leidas: Record<Entidad, number>; plan: PlanImport | null; incidencias: Incidencia[]; ya: Record<Entidad, number>; rechazadosImporte: { abonos: bigint; gastos: bigint }; error?: string }): Reporte
export function resumenTexto(r: Reporte): string
export function codigoSalida(r: Reporte): 0 | 1 | 3
```

- [x] **Step 1: Escribir las pruebas que fallan**

`tests/unit/import-decidir.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { decidir, estadoFinal, etapaCliente, type Contexto } from '@/import/decidir'
import { leerMapa } from '@/import/mapa'
import type { DatosCanonicos } from '@/import/tipos'
import { localToInstant } from '@/lib/time'

const TZ = 'America/Tijuana'
const ahora = localToInstant('2026-11-07', '12:00', TZ)
const regla = { type: 'PERCENT' as const, value: 2000n }

describe('estadoFinal (tabla del diseño §4.3)', () => {
  const base = { hoy: '2026-11-07', contratado: 1_000_000n, tieneLineas: true, regla }
  it.each([
    ['cotizado', '2026-12-01', 0n, 'QUOTED', false],
    ['cotizado', '2026-12-01', 300_000n, 'CONFIRMED', true],
    ['activo', '2026-10-01', 0n, 'COMPLETED', false],
    ['activo', '2026-11-07', 199_999n, 'HOLD', false],
    ['activo', '2026-12-01', 200_000n, 'CONFIRMED', false],
    ['completado', '2026-10-01', 0n, 'COMPLETED', false],
    ['completado', '2026-12-01', 0n, 'HOLD', true],
    ['cancelado', '2026-12-01', 500_000n, 'CANCELLED', false],
  ] as const)('%s %s cobrado %s → %s', (estado, fecha, cobrado, status, conAviso) => {
    const r = estadoFinal({ ...base, estado, fecha, cobrado })
    expect(r.status).toBe(status)
    expect(r.aviso !== null).toBe(conAviso)
  })
  it('cotizado sin líneas y sin dinero queda DRAFT', () => {
    expect(estadoFinal({ ...base, tieneLineas: false, contratado: 0n, estado: 'cotizado', fecha: '2026-12-01', cobrado: 0n }).status).toBe('DRAFT')
  })
  it('contratado 0 nunca confirma por anticipo', () => {
    expect(estadoFinal({ ...base, contratado: 0n, estado: 'activo', fecha: '2026-12-01', cobrado: 100n }).status).toBe('HOLD')
  })
})

describe('etapaCliente', () => {
  it('ganado, perdido, cotizado, contactado', () => {
    expect(etapaCliente(['CANCELLED', 'COMPLETED'])).toBe('GANADO')
    expect(etapaCliente(['CANCELLED'])).toBe('PERDIDO')
    expect(etapaCliente(['QUOTED', 'DRAFT'])).toBe('COTIZADO')
    expect(etapaCliente([])).toBe('CONTACTADO')
  })
})

const mapa = leerMapa({
  sistema: 't', usuarioPorDefecto: 'p@x.test',
  formatos: { fecha: 'AAAA-MM-DD', hora: 'HH:mm', decimal: '.' },
  valores: { estadoEvento: { a: 'activo' } },
  vendedores: { '4': 'v@x.test' },
  salones: { '*': 'Jardín', T: 'Terraza' },
})
const ctx = (extra: Partial<Contexto> = {}): Contexto => ({
  ahora, hoy: '2026-11-07', timeZone: TZ, holdHours: 48,
  regla: { depositRuleType: 'PERCENT', depositRuleValue: 2000n },
  salones: new Map([
    ['Jardín', { id: 'v1', name: 'Jardín', occupancyMode: 'FULL_DAY', bufferBeforeMin: 0, bufferAfterMin: 0, depositRuleType: null, depositRuleValue: null }],
    ['Terraza', { id: 'v2', name: 'Terraza', occupancyMode: 'TIME_RANGE', bufferBeforeMin: 0, bufferAfterMin: 0, depositRuleType: null, depositRuleValue: null }],
  ]),
  usuarios: new Map([['p@x.test', { id: 'u-p', defaultCommissionBps: 0 }], ['v@x.test', { id: 'u-v', defaultCommissionBps: 1000 }]]),
  ocupadas: [], previos: new Map(), eventosPrevios: new Map(), clientesPrevios: new Map(),
  ...extra,
})
const cliente = (clave: string, telefono: string | null, extra = {}) => ({ fila: 2, clave, nombre: `Persona ${clave}`, telefono, telefonoInvalido: false, correo: null, origen: null, notas: null, creado: null, ...extra })
const evento = (clave: string, extra = {}) => ({ fila: 2, clave, cliente: 'C1', salon: '', vendedor: '', estado: 'activo' as const, fecha: '2026-12-01', inicio: null, fin: null, terminaDiaSiguiente: false, tipo: null, asistentes: null, notas: null, total: 1_000_000n, creado: null, motivoCancelacion: null, cargoCancelacion: null, ...extra })
const vacio: DatosCanonicos = { clientes: [], eventos: [], lineas: [], abonos: [], gastos: [] }

describe('decidir', () => {
  it('fusiona clientes por teléfono; sin teléfono nunca se fusionan', () => {
    const plan = decidir({ ...vacio, clientes: [cliente('C1', '6641234567'), cliente('C2', '6641234567'), cliente('C3', null), cliente('C4', null)] }, mapa, ctx())
    expect(plan.clientes.map((c) => [c.clave, c.alias.map((a) => a.clave), c.data.phone])).toEqual([
      ['C1', ['C2'], '6641234567'], ['C3', [], ''], ['C4', [], ''],
    ])
    expect(plan.clientes[1]!.data.notes).toBe('Importado sin teléfono')
    expect(plan.incidencias.some((i) => i.codigo === 'CLIENTE_FUSIONADO' && i.clave === 'C2')).toBe(true)
  })

  it('un cliente con el teléfono de uno importado en una corrida anterior se fusiona con él', () => {
    const d = { ...vacio, clientes: [cliente('C9', '6641234567')], eventos: [evento('E9', { cliente: 'C9' })] }
    const plan = decidir(d, mapa, ctx({ clientesPrevios: new Map([['6641234567', 'cliente-viejo']]) }))
    expect(plan.clientes).toEqual([])
    expect(plan.aliasPrevios).toEqual([expect.objectContaining({ clave: 'C9', targetId: 'cliente-viejo' })])
    expect(plan.eventos[0]!.cliente).toEqual({ existente: 'cliente-viejo' })
    expect(plan.incidencias.some((i) => i.codigo === 'CLIENTE_FUSIONADO' && i.clave === 'C9')).toBe(true)
  })

  it('evento futuro con anticipo: CONFIRMED con ocupación, vendedor del mapa y su tasa', () => {
    const d = { ...vacio, clientes: [cliente('C1', '6641234567')], eventos: [evento('E1', { vendedor: '4' })], abonos: [{ fila: 2, clave: 'A1', evento: 'E1', importe: 200_000n, metodo: 'CASH' as const, fecha: { date: '2026-10-01', time: null }, referencia: null, nota: null, estado: 'aceptado' as const }] }
    const plan = decidir(d, mapa, ctx())
    const e = plan.eventos[0]!
    expect(e.data).toMatchObject({ status: 'CONFIRMED', venueId: 'v1', sellerId: 'u-v', commissionRateBps: 1000, timeZone: TZ, holdExpiresAt: null })
    expect(e.periodo).not.toBeNull()
    expect(e.lineas).toEqual([{ kind: 'BASE', description: 'Contratado en el sistema anterior', quantity: 1, unitAmount: 1_000_000n, amount: 1_000_000n }])
    expect(plan.abonos[0]!.data).toMatchObject({ status: 'POSTED', registeredById: 'u-v', paidAt: localToInstant('2026-10-01', '12:00', TZ) })
  })

  it('vendedor no mapeado: usuario por defecto, nota y aviso', () => {
    const plan = decidir({ ...vacio, clientes: [cliente('C1', null)], eventos: [evento('E1', { vendedor: 'Juan' })] }, mapa, ctx())
    expect(plan.eventos[0]!.data.sellerId).toBe('u-p')
    expect(plan.eventos[0]!.data.notes).toBe('Vendedor en el sistema anterior: Juan')
  })

  it('HOLD sin abono vence en holdHours', () => {
    const plan = decidir({ ...vacio, clientes: [cliente('C1', null)], eventos: [evento('E1')] }, mapa, ctx())
    expect(plan.eventos[0]!.data.status).toBe('HOLD')
    expect(plan.eventos[0]!.data.holdExpiresAt).toEqual(new Date(ahora.getTime() + 48 * 3_600_000))
  })

  it('dos eventos que se cruzan: entra el primero por creado', () => {
    const d = { ...vacio, clientes: [cliente('C1', null)], eventos: [
      evento('E2', { creado: { date: '2026-06-02', time: null } }),
      evento('E1', { creado: { date: '2026-06-01', time: null } }),
    ] }
    const plan = decidir(d, mapa, ctx())
    expect(plan.eventos.map((e) => e.clave)).toEqual(['E1'])
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ clave: 'E2', codigo: 'CHOQUE', motivo: 'choca con el evento E1' }))
  })

  it('choca con una ocupación que ya está en la base', () => {
    const plan = decidir({ ...vacio, clientes: [cliente('C1', null)], eventos: [evento('E1')] }, mapa, ctx({
      ocupadas: [{ venueId: 'v1', start: localToInstant('2026-12-01', '10:00', TZ), end: localToInstant('2026-12-01', '11:00', TZ), etiqueta: 'un bloqueo' }],
    }))
    expect(plan.eventos).toEqual([])
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ clave: 'E1', codigo: 'CHOQUE', motivo: 'choca con un bloqueo' }))
  })

  it('salón por horario sin horas se rechaza si ocupa; cancelado sin horas entra', () => {
    const plan = decidir({ ...vacio, clientes: [cliente('C1', null)], eventos: [
      evento('E1', { salon: 'T' }),
      evento('E2', { salon: 'T', estado: 'cancelado' }),
    ] }, mapa, ctx())
    expect(plan.eventos.map((e) => [e.clave, e.data.status])).toEqual([['E2', 'CANCELLED']])
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ clave: 'E1', codigo: 'HORARIO' }))
  })

  it('cancelado: motivo por defecto, cargo topado al contratado con aviso, abonos intactos', () => {
    const d = { ...vacio, clientes: [cliente('C1', null)], eventos: [evento('E1', { estado: 'cancelado', cargoCancelacion: 2_000_000n })], abonos: [{ fila: 2, clave: 'A1', evento: 'E1', importe: 50_000n, metodo: 'CASH' as const, fecha: { date: '2026-10-01', time: null }, referencia: null, nota: null, estado: 'aceptado' as const }] }
    const plan = decidir(d, mapa, ctx())
    expect(plan.eventos[0]!.data).toMatchObject({ status: 'CANCELLED', cancelReason: 'Cancelado en el sistema anterior', cancellationChargeAmount: 1_000_000n, cancelledAt: ahora })
    expect(plan.eventos[0]!.periodo).toBeNull()
    expect(plan.abonos).toHaveLength(1)
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ codigo: 'CARGO_TOPADO' }))
  })

  it('evento pasado: COMPLETED con completedAt no posterior a ahora', () => {
    const plan = decidir({ ...vacio, clientes: [cliente('C1', null)], eventos: [evento('E1', { fecha: '2026-11-06' })] }, mapa, ctx())
    expect(plan.eventos[0]!.data.status).toBe('COMPLETED')
    expect(plan.eventos[0]!.data.completedAt!.getTime()).toBeLessThanOrEqual(ahora.getTime())
  })

  it('abono con fecha futura se rechaza; rechazado/anulado se omite y suma', () => {
    const d = { ...vacio, clientes: [cliente('C1', null)], eventos: [evento('E1')], abonos: [
      { fila: 2, clave: 'A1', evento: 'E1', importe: 100n, metodo: 'CASH' as const, fecha: { date: '2026-11-08', time: null }, referencia: null, nota: null, estado: 'aceptado' as const },
      { fila: 3, clave: 'A2', evento: 'E1', importe: 700n, metodo: 'CASH' as const, fecha: { date: '2026-10-01', time: null }, referencia: null, nota: null, estado: 'anulado' as const },
    ] }
    const plan = decidir(d, mapa, ctx())
    expect(plan.abonos).toEqual([])
    expect(plan.omitidos.abonos).toBe(700n)
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ clave: 'A1', codigo: 'FECHA_FUTURA' }))
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ clave: 'A2', nivel: 'omitida' }))
  })

  it('gasto de un evento que quedó QUOTED entra sin evento, en el salón del evento', () => {
    const mapaCot = leerMapa({ ...mapa, valores: { estadoEvento: { c: 'cotizado' } } })
    const d = { ...vacio, clientes: [cliente('C1', null)], eventos: [evento('E1', { estado: 'cotizado' })], gastos: [
      { fila: 2, clave: 'G1', importe: 100n, categoria: 'OTHER' as const, metodo: 'CASH' as const, fecha: { date: '2026-10-01', time: null }, concepto: 'x', evento: 'E1', salon: '', proveedor: null, nota: null, estado: 'vigente' as const },
    ] }
    const plan = decidir(d, mapaCot, ctx())
    expect(plan.gastos[0]!.evento).toBeNull()
    expect(plan.gastos[0]!.data).toMatchObject({ venueId: 'v1', byId: 'u-p' })
  })

  it('clave ya importada: se salta y avisa si cambió', () => {
    const plan = decidir({ ...vacio, clientes: [cliente('C1', null)] }, mapa, ctx({ previos: new Map([['customer|C1', { targetId: 'cx', contentHash: 'otro' }]]) }))
    expect(plan.clientes).toEqual([])
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ clave: 'C1', codigo: 'CAMBIO_NO_APLICADO' }))
  })
})
```

`tests/unit/import-reporte.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { centavosAPesos, codigoSalida } from '@/import/reporte'

describe('reporte', () => {
  it('pesos sin number', () => {
    expect(centavosAPesos(125_050n)).toBe('1250.50')
    expect(centavosAPesos(5n)).toBe('0.05')
    expect(centavosAPesos(-100n)).toBe('-1.00')
  })
  it('código de salida', () => {
    const r = (incidencias: unknown[], error: string | null = null) => ({ incidencias, error }) as never
    expect(codigoSalida(r([]))).toBe(0)
    expect(codigoSalida(r([{ nivel: 'omitida' }]))).toBe(0)
    expect(codigoSalida(r([{ nivel: 'aviso' }]))).toBe(3)
    expect(codigoSalida(r([], 'falló'))).toBe(1)
  })
})
```

- [x] **Step 2: Correr y ver que fallan**

Run: `pnpm test -- tests/unit/import-decidir.test.ts tests/unit/import-reporte.test.ts`
Expected: FAIL, los módulos no existen.

- [x] **Step 3: Implementar `src/import/decidir.ts`**

```ts
import { ValidationError } from '@/lib/errors'
import { hashRequest } from '@/lib/idempotency'
import { localToInstant } from '@/lib/time'
import { contracted, depositRuleFor, minDeposit } from '@/modules/payments/domain/balance'
import { periodFor, SHIFTS_UNSUPPORTED, slotTimesFor } from '@/modules/scheduling/period'
import { traducirValor, type Mapa } from './mapa'
import type { DatosCanonicos, EstadoEvento, FechaHora, Incidencia } from './tipos'
// …tipos exportados del bloque «Produces» de esta tarea…

const OCUPA = new Set(['HOLD', 'CONFIRMED', 'COMPLETED'])

export function estadoFinal(p: { estado: EstadoEvento; fecha: string; hoy: string; cobrado: bigint; contratado: bigint; tieneLineas: boolean; regla: { type: 'PERCENT' | 'FIXED'; value: bigint } }) {
  let aviso: string | null = null
  let estado = p.estado
  if (estado === 'cotizado' && p.cobrado > 0n) { estado = 'activo'; aviso = 'cotizado con dinero: se trata como activo' }
  if (estado === 'completado' && p.fecha >= p.hoy) { estado = 'activo'; aviso = 'completado con fecha de hoy o futura: se trata como activo' }
  if (estado === 'cancelado') return { status: 'CANCELLED' as const, aviso }
  if (estado === 'cotizado') return { status: p.tieneLineas ? ('QUOTED' as const) : ('DRAFT' as const), aviso }
  if (p.fecha < p.hoy) return { status: 'COMPLETED' as const, aviso }
  const min = minDeposit(p.regla, p.contratado)
  return { status: min !== null && p.cobrado >= min ? ('CONFIRMED' as const) : ('HOLD' as const), aviso }
}

export function etapaCliente(estados: string[]) {
  if (estados.some((s) => OCUPA.has(s))) return 'GANADO' as const
  if (estados.length > 0 && estados.every((s) => s === 'CANCELLED')) return 'PERDIDO' as const
  if (estados.some((s) => s === 'DRAFT' || s === 'QUOTED')) return 'COTIZADO' as const
  return 'CONTACTADO' as const
}

const orden = (a: { creado: FechaHora | null; clave: string }, b: typeof a) => {
  const ka = a.creado ? `${a.creado.date} ${a.creado.time ?? '12:00'}` : '9999'
  const kb = b.creado ? `${b.creado.date} ${b.creado.time ?? '12:00'}` : '9999'
  return ka < kb ? -1 : ka > kb ? 1 : a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0
}

export function decidir(datos: DatosCanonicos, mapa: Mapa, ctx: Contexto): PlanImport {
  const inc: Incidencia[] = []
  const tz = ctx.timeZone
  const instante = (f: FechaHora | null) => (f ? localToInstant(f.date, f.time ?? '12:00', tz) : ctx.ahora)
  const porDefecto = ctx.usuarios.get(mapa.usuarioPorDefecto)!
  const ya: Record<Entidad, number> = { clientes: 0, eventos: 0, abonos: 0, gastos: 0 }
  /** Huella de la fila sin su número: reordenar el archivo no es un cambio. */
  const huella = (x: object) => hashRequest(JSON.parse(JSON.stringify(x, (k, v) => (k === 'fila' ? undefined : typeof v === 'bigint' ? v.toString() : v))))
  /** `true` = seguir creando; `false` = ya importado (con aviso si cambió). */
  const nueva = (entity: string, archivo: Incidencia['archivo'], fila: number, clave: string, hash: string) => {
    const prev = ctx.previos.get(`${entity}|${clave}`)
    if (!prev) return true
    ya[archivo as Entidad] += 1
    if (prev.contentHash !== hash) inc.push({ nivel: 'aviso', archivo, fila, clave, codigo: 'CAMBIO_NO_APLICADO', motivo: 'cambió en el archivo; no se actualiza' })
    return false
  }
  const rechazo = (archivo: Incidencia['archivo'], fila: number, clave: string | null, codigo: string, motivo: string) =>
    inc.push({ nivel: 'rechazo', archivo, fila, clave, codigo, motivo })
  const aviso = (archivo: Incidencia['archivo'], fila: number, clave: string | null, codigo: string, motivo: string) =>
    inc.push({ nivel: 'aviso', archivo, fila, clave, codigo, motivo })

  // ---- Clientes (§4.2) ----
  const refCliente = new Map<string, Ref>()
  for (const c of datos.clientes) {
    const prev = ctx.previos.get(`customer|${c.clave}`)
    if (prev) refCliente.set(c.clave, { existente: prev.targetId })
  }
  const clientes: ClienteNuevo[] = []
  const aliasPrevios: PlanImport['aliasPrevios'] = []
  const porTelefono = new Map<string, ClienteNuevo>()
  for (const c of [...datos.clientes].sort(orden)) {
    const hash = huella(c)
    if (!nueva('customer', 'clientes', c.fila, c.clave, hash)) continue
    if (c.telefonoInvalido) aviso('clientes', c.fila, c.clave, 'SIN_TELEFONO', 'teléfono inválido; entra sin teléfono')
    // §4.2: la fusión por teléfono también alcanza a los clientes de corridas anteriores del mismo `sistema`.
    const previoTel = c.telefono ? ctx.clientesPrevios.get(c.telefono) : undefined
    if (previoTel) {
      aliasPrevios.push({ clave: c.clave, hash, targetId: previoTel })
      refCliente.set(c.clave, { existente: previoTel })
      aviso('clientes', c.fila, c.clave, 'CLIENTE_FUSIONADO', 'mismo teléfono que un cliente de una importación anterior; se fusiona')
      continue
    }
    if (c.telefono && porTelefono.has(c.telefono)) {
      const dueño = porTelefono.get(c.telefono)!
      dueño.alias.push({ clave: c.clave, hash })
      refCliente.set(c.clave, { nuevo: dueño.clave })
      aviso('clientes', c.fila, c.clave, 'CLIENTE_FUSIONADO', `mismo teléfono que ${dueño.clave}; se fusiona`)
      continue
    }
    const correoOk = c.correo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.correo) ? c.correo : null
    if (c.correo && !correoOk) aviso('clientes', c.fila, c.clave, 'CORREO', 'correo inválido; se descarta')
    const notas = c.telefono ? c.notas : ['Importado sin teléfono', c.notas].filter(Boolean).join('\n')
    const nuevo: ClienteNuevo = {
      clave: c.clave, hash, alias: [],
      data: { name: c.nombre, phone: c.telefono ?? '', email: correoOk, origin: c.origen, notes: notas, pipelineStage: 'CONTACTADO', createdAt: instante(c.creado) },
    }
    clientes.push(nuevo)
    refCliente.set(c.clave, { nuevo: c.clave })
    if (c.telefono) porTelefono.set(c.telefono, nuevo)
  }

  // ---- Eventos (§4.3, §4.4) ----
  const lineasDe = new Map<string, typeof datos.lineas>()
  for (const l of datos.lineas) lineasDe.set(l.evento, [...(lineasDe.get(l.evento) ?? []), l])
  const cobradoDe = new Map<string, bigint>()
  for (const a of datos.abonos) if (a.estado === 'aceptado' && a.fecha.date <= ctx.hoy) cobradoDe.set(a.evento, (cobradoDe.get(a.evento) ?? 0n) + a.importe)

  const eventos: EventoNuevo[] = []
  const aceptadas: { venueId: string; start: Date; end: Date; clave: string }[] = []
  for (const e of [...datos.eventos].sort(orden)) {
    const hash = huella({ e, lineas: lineasDe.get(e.clave) ?? [] })
    if (!nueva('event', 'eventos', e.fila, e.clave, hash)) continue
    // Un cliente de una corrida anterior puede no venir en este clientes.csv.
    const previoCliente = ctx.previos.get(`customer|${e.cliente}`)
    const cliente: Ref | undefined = refCliente.get(e.cliente) ?? (previoCliente ? { existente: previoCliente.targetId } : undefined)
    if (!cliente) { rechazo('eventos', e.fila, e.clave, 'CASCADA', 'su cliente no entró'); continue }
    const nombreSalon = traducirValor(mapa.salones, e.salon)
    const salon = nombreSalon ? ctx.salones.get(nombreSalon) : undefined
    if (!salon) { rechazo('eventos', e.fila, e.clave, 'VALOR_NO_MAPEADO', `valor no mapeado: salon=${e.salon}`); continue }
    const correo = e.vendedor === '' ? undefined : mapa.vendedores[e.vendedor]
    const vendedor = (correo && ctx.usuarios.get(correo)) || porDefecto
    let notas = e.notas
    if (!correo && e.vendedor !== '') {
      notas = [e.notas, `Vendedor en el sistema anterior: ${e.vendedor}`].filter(Boolean).join('\n')
      aviso('eventos', e.fila, e.clave, 'VENDEDOR_POR_DEFECTO', 'vendedor no mapeado; va al usuario por defecto')
    }
    const filasLinea = lineasDe.get(e.clave) ?? []
    const lineas = filasLinea.length > 0
      ? filasLinea.map((l) => ({ kind: l.tipo, description: l.descripcion, quantity: l.cantidad, unitAmount: l.precioUnitario, amount: l.precioUnitario * BigInt(l.cantidad) }))
      : e.total !== null && e.total > 0n
        ? [{ kind: 'BASE' as const, description: 'Contratado en el sistema anterior', quantity: 1, unitAmount: e.total, amount: e.total }]
        : []
    const contratado = contracted(lineas.map((l) => ({ amount: l.amount })))
    if (filasLinea.length > 0 && e.total !== null && e.total !== contratado) aviso('eventos', e.fila, e.clave, 'TOTAL', 'el total no cuadra con las líneas; se usan las líneas')
    const regla = depositRuleFor(salon, ctx.regla)
    const { status, aviso: av } = estadoFinal({ estado: e.estado, fecha: e.fecha, hoy: ctx.hoy, cobrado: cobradoDe.get(e.clave) ?? 0n, contratado, tieneLineas: lineas.length > 0, regla })
    if (av) aviso('eventos', e.fila, e.clave, 'ESTADO', av)
    const times = slotTimesFor(salon.occupancyMode, { startLocal: e.inicio ?? undefined, endLocal: e.fin ?? undefined, endsNextDay: e.terminaDiaSiguiente })
    let periodo: { start: Date; end: Date } | null = null
    if (OCUPA.has(status)) {
      if (salon.occupancyMode === 'SHIFTS') { rechazo('eventos', e.fila, e.clave, 'HORARIO', SHIFTS_UNSUPPORTED); continue }
      try {
        periodo = periodFor(salon, { date: e.fecha, ...times, timeZone: tz })
      } catch (err) {
        if (err instanceof ValidationError) { rechazo('eventos', e.fila, e.clave, 'HORARIO', err.message); continue }
        throw err
      }
      const p = periodo
      const choque = aceptadas.find((o) => o.venueId === salon.id && o.start < p.end && p.start < o.end)
      const choqueBase = ctx.ocupadas.find((o) => o.venueId === salon.id && o.start < p.end && p.start < o.end)
      if (choque) { rechazo('eventos', e.fila, e.clave, 'CHOQUE', `choca con el evento ${choque.clave}`); continue }
      if (choqueBase) { rechazo('eventos', e.fila, e.clave, 'CHOQUE', `choca con ${choqueBase.etiqueta}`); continue }
      aceptadas.push({ venueId: salon.id, start: p.start, end: p.end, clave: e.clave })
      if (contratado === 0n) aviso('eventos', e.fila, e.clave, 'SIN_CONTRATADO', 'ocupa la fecha con contratado 0')
    }
    let cargo: bigint | null = null
    if (status === 'CANCELLED') {
      cargo = e.cargoCancelacion ?? 0n
      if (cargo > contratado) { cargo = contratado; aviso('eventos', e.fila, e.clave, 'CARGO_TOPADO', 'cargo de cancelación topado al contratado') }
    }
    eventos.push({
      clave: e.clave, hash, cliente, venueName: salon.name, periodo, lineas,
      data: {
        venueId: salon.id, sellerId: vendedor.id, commissionRateBps: vendedor.defaultCommissionBps,
        status, eventDate: e.fecha, ...times, timeZone: tz,
        attendees: e.asistentes, type: e.tipo, notes: notas,
        holdExpiresAt: status === 'HOLD' ? new Date(ctx.ahora.getTime() + ctx.holdHours * 3_600_000) : null,
        completedAt: status === 'COMPLETED' && periodo ? new Date(Math.min(periodo.end.getTime(), ctx.ahora.getTime())) : null,
        cancelledAt: status === 'CANCELLED' ? ctx.ahora : null,
        cancelReason: status === 'CANCELLED' ? (e.motivoCancelacion ?? 'Cancelado en el sistema anterior') : null,
        cancellationChargeAmount: cargo,
        createdAt: instante(e.creado),
      },
    })
  }

  // Etapa de cada cliente nuevo según sus eventos nuevos.
  const estadosDe = new Map<string, string[]>()
  for (const e of eventos) if ('nuevo' in e.cliente) estadosDe.set(e.cliente.nuevo, [...(estadosDe.get(e.cliente.nuevo) ?? []), e.data.status])
  for (const c of clientes) c.data.pipelineStage = etapaCliente(estadosDe.get(c.clave) ?? [])

  // ---- Abonos (§4.5) y gastos (§4.6) ----
  const nuevos = new Map(eventos.map((e) => [e.clave, e]))
  const refEvento = (clave: string): { ref: Ref; venueId: string; status: string; sellerId: string } | null => {
    const n = nuevos.get(clave)
    if (n) return { ref: { nuevo: clave }, venueId: n.data.venueId, status: n.data.status, sellerId: n.data.sellerId }
    const prev = ctx.previos.get(`event|${clave}`)
    const info = prev ? ctx.eventosPrevios.get(prev.targetId) : undefined
    return prev && info ? { ref: { existente: prev.targetId }, ...info } : null
  }
  const omitidos = { abonos: 0n, gastos: 0n }
  const abonos: AbonoNuevo[] = []
  for (const a of datos.abonos) {
    if (a.estado === 'rechazado' || a.estado === 'anulado') {
      omitidos.abonos += a.importe
      inc.push({ nivel: 'omitida', archivo: 'abonos', fila: a.fila, clave: a.clave, codigo: 'OMITIDO', motivo: `abono ${a.estado}` })
      continue
    }
    const hash = huella(a)
    if (!nueva('payment', 'abonos', a.fila, a.clave, hash)) continue
    const ev = refEvento(a.evento)
    if (!ev) { rechazo('abonos', a.fila, a.clave, 'CASCADA', 'su evento no entró'); continue }
    if (a.fecha.date > ctx.hoy) { rechazo('abonos', a.fila, a.clave, 'FECHA_FUTURA', 'fecha posterior a hoy'); continue }
    abonos.push({ clave: a.clave, hash, evento: ev.ref, data: { amount: a.importe, method: a.metodo, paidAt: instante(a.fecha), reference: a.referencia, note: a.nota, status: a.estado === 'por_revisar' ? 'PENDING_REVIEW' : 'POSTED', registeredById: ev.sellerId } })
  }
  const gastos: GastoNuevo[] = []
  for (const g of datos.gastos) {
    if (g.estado === 'anulado') {
      omitidos.gastos += g.importe
      inc.push({ nivel: 'omitida', archivo: 'gastos', fila: g.fila, clave: g.clave, codigo: 'OMITIDO', motivo: 'gasto anulado' })
      continue
    }
    const hash = huella(g)
    if (!nueva('expense', 'gastos', g.fila, g.clave, hash)) continue
    if (g.fecha.date > ctx.hoy) { rechazo('gastos', g.fila, g.clave, 'FECHA_FUTURA', 'fecha posterior a hoy'); continue }
    let evento: Ref | null = null
    let venueId: string | null = null
    if (g.evento !== null) {
      const ev = refEvento(g.evento)
      if (!ev) { rechazo('gastos', g.fila, g.clave, 'CASCADA', 'su evento no entró'); continue }
      venueId = ev.venueId
      if (ev.status === 'DRAFT' || ev.status === 'QUOTED') aviso('gastos', g.fila, g.clave, 'SIN_EVENTO', 'su evento quedó cotizado; se registra sin evento')
      else evento = ev.ref
    } else {
      const nombre = traducirValor(mapa.salones, g.salon)
      if (nombre === null && g.salon !== '') { rechazo('gastos', g.fila, g.clave, 'VALOR_NO_MAPEADO', `valor no mapeado: salon=${g.salon}`); continue }
      venueId = nombre ? (ctx.salones.get(nombre)?.id ?? null) : null
    }
    gastos.push({ clave: g.clave, hash, evento, data: { amount: g.importe, category: g.categoria, method: g.metodo, spentAt: instante(g.fecha), venueId, concept: g.concepto, supplierName: g.proveedor, note: g.nota, byId: porDefecto.id } })
  }

  return { clientes, eventos, abonos, gastos, aliasPrevios, incidencias: inc, omitidos, ya }
}
```

Notas para quien implementa:
- `depositRuleFor(venue, settings)` recibe objetos con `depositRuleType`/`depositRuleValue`; `ctx.regla` tiene esa forma.
- `contracted` puede esperar `removedAt`; si la firma lo exige, pasar `{ amount, removedAt: null }`.
- Un evento de una corrida anterior no está en `datos.eventos`, así que su cobrado no se recalcula (diseño §5.4).
- La guardia de `usuarioPorDefecto` (que exista) la hace el caso de uso antes de llamar `decidir` (Task 6). Aquí se puede usar `!`.

- [x] **Step 4: Implementar `src/import/reporte.ts`**

```ts
import type { Entidad, PlanImport, Conteo } from './decidir'
import type { Incidencia } from './tipos'
// …tipo Reporte del bloque «Produces»…

export function centavosAPesos(c: bigint): string {
  const neg = c < 0n
  const a = neg ? -c : c
  return `${neg ? '-' : ''}${a / 100n}.${(a % 100n).toString().padStart(2, '0')}`
}

const ARCH: Record<Entidad, Incidencia['archivo']> = { clientes: 'clientes', eventos: 'eventos', abonos: 'abonos', gastos: 'gastos' }

export function armarReporte(p: { runId: string; sistema: string; modo: Reporte['modo']; inicio: Date; fin: Date; version: string; leidas: Record<Entidad, number>; plan: PlanImport | null; incidencias: Incidencia[]; rechazadosImporte: { abonos: bigint; gastos: bigint }; ya: Record<Entidad, number>; error?: string }): Reporte {
  const contar = (e: Entidad, entran: number): Conteo => {
    const de = p.incidencias.filter((i) => i.archivo === ARCH[e])
    return {
      leidas: p.leidas[e], entran, yaImportadas: p.ya[e],
      omitidas: de.filter((i) => i.nivel === 'omitida').length,
      rechazadas: de.filter((i) => i.nivel === 'rechazo').length,
      avisos: de.filter((i) => i.nivel === 'aviso').length,
    }
  }
  const plan = p.plan
  const porMetodo = { CASH: 0n, TRANSFER: 0n, OTHER: 0n }
  for (const a of plan?.abonos ?? []) porMetodo[a.data.method] += a.data.amount
  const porEstado: Record<string, number> = {}
  for (const e of plan?.eventos ?? []) porEstado[e.data.status] = (porEstado[e.data.status] ?? 0) + 1
  return {
    // `v` y `runId` van primero: `importar-remote.sh` reconoce el reporte por `{"v":1,"runId":`.
    v: 1, runId: p.runId, sistema: p.sistema, modo: p.modo,
    inicio: p.inicio.toISOString(), fin: p.fin.toISOString(), version: p.version,
    conteos: {
      clientes: contar('clientes', (plan?.clientes ?? []).reduce((n, c) => n + 1 + c.alias.length, 0) + (plan?.aliasPrevios.length ?? 0)),
      eventos: contar('eventos', plan?.eventos.length ?? 0),
      abonos: contar('abonos', plan?.abonos.length ?? 0),
      gastos: contar('gastos', plan?.gastos.length ?? 0),
    },
    eventosPorEstado: porEstado,
    apartadosSinAbono: (plan?.eventos ?? [])
      .filter((e) => e.data.status === 'HOLD' && !(plan?.abonos ?? []).some((a) => 'nuevo' in a.evento && a.evento.nuevo === e.clave && a.data.status === 'POSTED'))
      .map((e) => ({ clave: e.clave, venceEl: e.data.holdExpiresAt!.toISOString() })),
    totales: {
      abonos: { CASH: centavosAPesos(porMetodo.CASH), TRANSFER: centavosAPesos(porMetodo.TRANSFER), OTHER: centavosAPesos(porMetodo.OTHER) },
      gastos: centavosAPesos((plan?.gastos ?? []).reduce((s, g) => s + g.data.amount, 0n)),
      contratado: centavosAPesos((plan?.eventos ?? []).reduce((s, e) => s + e.lineas.reduce((t, l) => t + l.amount, 0n), 0n)),
      omitidos: { abonos: centavosAPesos(plan?.omitidos.abonos ?? 0n), gastos: centavosAPesos(plan?.omitidos.gastos ?? 0n) },
      rechazados: { abonos: centavosAPesos(p.rechazadosImporte.abonos), gastos: centavosAPesos(p.rechazadosImporte.gastos) },
    },
    incidencias: p.incidencias,
    error: p.error ?? null,
  }
}

export function codigoSalida(r: Pick<Reporte, 'incidencias' | 'error'>): 0 | 1 | 3 {
  if (r.error) return 1
  return r.incidencias.some((i) => i.nivel !== 'omitida') ? 3 : 0
}

export function resumenTexto(r: Reporte): string {
  const l: string[] = [`Importación ${r.sistema} · ${r.modo} · ${r.runId}`]
  for (const [e, c] of Object.entries(r.conteos)) l.push(`${e}: leídas ${c.leidas} · entran ${c.entran} · ya importadas ${c.yaImportadas} · omitidas ${c.omitidas} · rechazadas ${c.rechazadas} · avisos ${c.avisos}`)
  l.push(`Eventos por estado: ${Object.entries(r.eventosPorEstado).map(([k, v]) => `${k} ${v}`).join(' · ') || 'ninguno'}`)
  l.push(`Abonos: efectivo $${r.totales.abonos.CASH} · transferencia $${r.totales.abonos.TRANSFER} · otro $${r.totales.abonos.OTHER}`)
  l.push(`Gastos $${r.totales.gastos} · contratado $${r.totales.contratado}`)
  for (const a of r.apartadosSinAbono) l.push(`Apartado sin abono ${a.clave}: vence ${a.venceEl}`)
  for (const i of r.incidencias.filter((x) => x.nivel !== 'omitida')) l.push(`${i.nivel} ${i.archivo}:${i.fila} ${i.clave ?? '—'} ${i.codigo}: ${i.motivo}`)
  if (r.error) l.push(`ERROR: ${r.error}`)
  return l.join('\n')
}
```

`armarReporte` recibe `ya` (claves que ya estaban en `import_records`): `plan.ya` en `run` y ceros en `check`.

Los importes rechazados de abonos y gastos se suman en el caso de uso, cruzando las incidencias de rechazo con las filas (Task 6).

- [x] **Step 5: Correr las pruebas**

Run: `pnpm test -- tests/unit/import-decidir.test.ts tests/unit/import-reporte.test.ts`
Expected: PASS. Luego `pnpm typecheck && pnpm lint`.

- [x] **Step 6: Commit**

```bash
git add src/import/decidir.ts src/import/reporte.ts tests/unit/import-decidir.test.ts tests/unit/import-reporte.test.ts
git commit -m "feat(importador): estado final, fusión, choques y reporte sin datos personales"
```

---

### Task 5: escrituras de importación en clientes y eventos

**Requisitos:** diseño §5.2, §5.5; I-02b, I-06, I-09; D-30.

**Files:**
- Modify: `src/modules/customers/service.ts` (agregar `importInTx` en `customersService`)
- Modify: `src/modules/events/service.ts` (agregar `importInTx` en `eventsService`)
- Test: `tests/db/import-writers.test.ts`

**Interfaces:**
- Consumes: `ClienteNuevo['data']`, `EventoNuevo['data']`, `EventoNuevo['lineas']` (Task 4); `audit.record`; `authorize`, `actorId`, `actorLabel`.
- Produces:
  - `customersService.importInTx(tx: Tx, ctx: Ctx, data: ClienteNuevo['data'], sourceKey: string): Promise<{ id: string }>`
  - `eventsService.importInTx(tx: Tx, ctx: Ctx, p: { customerId: string; data: EventoNuevo['data']; lineas: EventoNuevo['lineas']; sourceKey: string }): Promise<{ id: string }>`

- [x] **Step 1: Escribir la prueba que falla**

`tests/db/import-writers.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { customersService } from '@/modules/customers/service'
import { eventsService } from '@/modules/events/service'
import { owner, resetScheduling, seedVenue, TZ } from '../helpers/scheduling-seed'

const sys = systemCtx('cli:import', 'ana')

describe('escrituras de importación', () => {
  beforeEach(resetScheduling)

  it('cliente sin teléfono con su etapa y bitácora sin nombre', async () => {
    const { id } = await withTx((tx) => customersService.importInTx(tx, sys, {
      name: 'Persona Uno', phone: '', email: null, origin: null, notes: 'Importado sin teléfono',
      pipelineStage: 'PERDIDO', createdAt: new Date('2025-01-01T20:00:00Z'),
    }, 'C1'))
    const c = await prisma.customer.findUniqueOrThrow({ where: { id } })
    expect(c).toMatchObject({ phone: '', pipelineStage: 'PERDIDO', createdAt: new Date('2025-01-01T20:00:00Z') })
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: id } })
    expect(log).toMatchObject({ action: 'import.customer', actorId: null, actorLabel: 'cli:import (ana)' })
    expect(JSON.stringify(log.after)).not.toContain('Persona')
  })

  it('evento con líneas, sin ocupación (la pone el caso de uso)', async () => {
    const venue = await seedVenue()
    const cust = await prisma.customer.create({ data: { name: 'X Y', phone: '6640000000' } })
    const { id } = await withTx((tx) => eventsService.importInTx(tx, sys, {
      customerId: cust.id, sourceKey: 'E1',
      data: {
        venueId: venue.id, sellerId: 'u-owner', commissionRateBps: 0, status: 'CANCELLED',
        eventDate: '2025-06-01', startLocal: null, endLocal: null, endsNextDay: false, timeZone: TZ,
        attendees: 80, type: 'Boda', notes: null, holdExpiresAt: null, completedAt: null,
        cancelledAt: new Date(), cancelReason: 'Cancelado en el sistema anterior', cancellationChargeAmount: 0n,
        createdAt: new Date('2025-01-01T20:00:00Z'),
      },
      lineas: [
        { kind: 'BASE', description: 'Renta', quantity: 1, unitAmount: 1_000_000n, amount: 1_000_000n },
        { kind: 'DISCOUNT', description: 'Promo', quantity: 1, unitAmount: -50_000n, amount: -50_000n },
      ],
    }))
    const ev = await prisma.event.findUniqueOrThrow({ where: { id }, include: { lines: true } })
    expect(ev.status).toBe('CANCELLED')
    expect(ev.lines.map((l) => l.amount)).toEqual([1_000_000n, -50_000n])
    expect(await prisma.occupancy.count()).toBe(0)
    expect(await prisma.auditLog.count({ where: { action: 'import.event', entityId: id } })).toBe(1)
  })

  it('un usuario no puede importar', async () => {
    await expect(withTx((tx) => customersService.importInTx(tx, owner, {
      name: 'Z Z', phone: '', email: null, origin: null, notes: null, pipelineStage: 'CONTACTADO', createdAt: new Date(),
    }, 'C1'))).rejects.toThrow()
  })
})
```

- [x] **Step 2: Correr y ver que falla**

Run: `pnpm test:db -- tests/db/import-writers.test.ts`
Expected: FAIL, `importInTx is not a function`.

- [x] **Step 3: Implementar**

En `customersService` (`src/modules/customers/service.ts`), tras `createInTx`:

```ts
  /** D-30: alta desde el importador. Sin validación de captura: el teléfono puede venir vacío. */
  async importInTx(
    tx: Tx,
    ctx: Ctx,
    data: {
      name: string; phone: string; email: string | null; origin: string | null; notes: string | null
      pipelineStage: 'CONTACTADO' | 'COTIZADO' | 'SEGUIMIENTO' | 'GANADO' | 'PERDIDO'; createdAt: Date
    },
    sourceKey: string,
  ): Promise<{ id: string }> {
    authorize(ctx, 'system.import')
    const c = await tx.customer.create({ data, select: { id: true } })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'import.customer',
      entity: 'Customer',
      entityId: c.id,
      // Sin nombre ni teléfono (diseño §5.5).
      after: { sourceKey, pipelineStage: data.pipelineStage, sinTelefono: data.phone === '' },
    })
    return c
  },
```

En `eventsService` (`src/modules/events/service.ts`):

```ts
  /** D-30: evento en su estado final con sus líneas. La ocupación la escribe `scheduling` desde el caso de uso. */
  async importInTx(
    tx: Tx,
    ctx: Ctx,
    p: {
      customerId: string
      sourceKey: string
      data: {
        venueId: string; sellerId: string; commissionRateBps: number
        status: 'DRAFT' | 'QUOTED' | 'HOLD' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED'
        eventDate: string; startLocal: string | null; endLocal: string | null; endsNextDay: boolean
        timeZone: string; attendees: number | null; type: string | null; notes: string | null
        holdExpiresAt: Date | null; completedAt: Date | null; cancelledAt: Date | null
        cancelReason: string | null; cancellationChargeAmount: bigint | null; createdAt: Date
      }
      lineas: { kind: 'BASE' | 'PACKAGE' | 'SERVICE' | 'DISCOUNT'; description: string; quantity: number; unitAmount: bigint; amount: bigint }[]
    },
  ): Promise<{ id: string }> {
    authorize(ctx, 'system.import')
    const ev = await tx.event.create({ data: { ...p.data, customerId: p.customerId }, select: { id: true } })
    if (p.lineas.length > 0) {
      await tx.eventLine.createMany({
        data: p.lineas.map((l) => ({ ...l, eventId: ev.id, createdAt: p.data.createdAt })),
      })
    }
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'import.event',
      entity: 'Event',
      entityId: ev.id,
      after: {
        sourceKey: p.sourceKey, status: p.data.status, eventDate: p.data.eventDate, venueId: p.data.venueId,
        contratado: p.lineas.reduce((s, l) => s + l.amount, 0n),
      },
    })
    return ev
  },
```

Agregar los imports que falten (`Tx` de `@/lib/db`) en ambos archivos.

- [x] **Step 4: Correr la prueba**

Run: `pnpm test:db -- tests/db/import-writers.test.ts`
Expected: PASS. Luego `pnpm typecheck && pnpm lint`.

- [x] **Step 5: Commit**

```bash
git add src/modules/customers/service.ts src/modules/events/service.ts tests/db/import-writers.test.ts
git commit -m "feat(importador): escrituras de importación de clientes y eventos"
```

---

### Task 6: caso de uso `importRun` (guardias, transacción, simulación)

**Requisitos:** diseño §4, §5.3–§5.6; I-01, I-02, I-03, I-07c, I-09, D-14, D-23; **CA-28** completo.

**Files:**
- Create: `src/usecases/import-run.ts`
- Create: `tests/helpers/import-fixture.ts`
- Test: `tests/db/import-run.test.ts`

**Interfaces:**
- Consumes: `normalizar`, `decidir`, `armarReporte`, `leerMapa`, tipos (Tasks 2–4); `customersService.importInTx`, `eventsService.importInTx` (Task 5); `schedulingService.insertEventOccupancy`, `paymentsService.insert`, `expensesService.register`, `importsQueries`, `importsService`, `audit.record`; `withTx`, `prisma`; `env.APP_VERSION` (`@/lib/config`).
- Produces:

```ts
export type ImportRunInput = { tablas: TablasCrudas; mapa: Mapa; modo: 'dry-run' | 'apply'; runId?: string; ahora?: Date }
export async function importRun(ctx: Ctx, input: ImportRunInput): Promise<Reporte>
export class ImportGuardError extends Error {} // guardias de §5.3: el CLI sale con 1
```

- [x] **Step 1: Ayudante del juego ficticio**

`tests/helpers/import-fixture.ts` arma los CSV canónicos con fechas relativas a `hoy` y los escribe en una carpeta temporal:

```ts
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { addLocalDays } from '@/lib/time'

const csv = (filas: string[][]) => filas.map((f) => f.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n') + '\n'

export const MAPA_PRUEBA = {
  sistema: 'prueba',
  usuarioPorDefecto: 'owner@x.test',
  formatos: { fecha: 'AAAA-MM-DD', hora: 'HH:mm', decimal: '.' },
  valores: {
    estadoEvento: { '5': 'completado', '3': 'activo', '2': 'cotizado', '9': 'cancelado' },
    estadoAbono: { '11': 'aceptado', '1': 'por_revisar', '12': 'rechazado' },
    estadoGasto: { '1': 'vigente', '9': 'anulado' },
    metodo: { efectivo: 'CASH', transferencia: 'TRANSFER', '*': 'OTHER' },
    categoria: { Nomina: 'STAFF', CFE: 'UTILITIES', '*': 'OTHER' },
  },
  vendedores: { '7': 'seller@x.test' },
  salones: { '*': 'Salón Jardín' },
}

/**
 * Juego ficticio (nombres inventados, teléfonos 664000xxxx). Cubre:
 * E-PASADO activo pasado con 2 abonos → COMPLETED · E-CONF futuro con anticipo → CONFIRMED ·
 * E-HOLD futuro sin abono → HOLD · E-CANC cancelado con abono · E-CHOQUE mismo día que E-CONF (creado después) →
 * rechazado · E-COT cotizado con gasto → QUOTED, gasto sin evento · C-SIN sin teléfono · C-DUP mismo teléfono que C-ANA ·
 * A-HUERF abono de un evento inexistente · A-REV por revisar · A-RECH rechazado (omitido) · G-OP gasto general · G-ANU anulado.
 */
export async function fixtureImport(hoy: string): Promise<string> {
  const d = (n: number) => addLocalDays(hoy, n)
  const dir = await mkdtemp(path.join(tmpdir(), 'import-'))
  await writeFile(path.join(dir, 'clientes.csv'), csv([
    ['clave', 'nombre', 'telefono', 'correo', 'creado'],
    ['C-ANA', 'Ana Prueba', '52 664 000 0001', 'ana@ejemplo.test', d(-200)],
    ['C-DUP', 'Ana P.', '6640000001', '', d(-150)],
    ['C-BETO', 'Beto Prueba', '6640000002', '', d(-100)],
    ['C-SIN', 'Ceci Prueba', '', '', d(-90)],
  ]))
  await writeFile(path.join(dir, 'eventos.csv'), csv([
    ['clave', 'cliente', 'vendedor', 'estado', 'fecha', 'total', 'creado', 'tipo'],
    ['E-PASADO', 'C-ANA', '7', '3', d(-30), '10000', d(-120), 'Boda'],
    ['E-CONF', 'C-DUP', '7', '3', d(20), '10000', d(-60), 'XV años'],
    ['E-HOLD', 'C-BETO', '', '3', d(25), '8000', d(-50), ''],
    ['E-CANC', 'C-SIN', 'Juan', '9', d(10), '5000', d(-40), ''],
    ['E-CHOQUE', 'C-BETO', '', '3', d(20), '9000', d(-10), ''],
    ['E-COT', 'C-BETO', '', '2', d(40), '7000', d(-5), ''],
  ]))
  await writeFile(path.join(dir, 'abonos.csv'), csv([
    ['clave', 'evento', 'importe', 'metodo', 'fecha', 'estado'],
    ['A-P1', 'E-PASADO', '4000', 'efectivo', d(-100), '11'],
    ['A-P2', 'E-PASADO', '6000', 'transferencia', d(-31), '11'],
    ['A-CONF', 'E-CONF', '3000', 'efectivo', d(-20), '11'],
    ['A-CANC', 'E-CANC', '1000', 'efectivo', d(-30), '11'],
    ['A-REV', 'E-HOLD', '500', 'transferencia', d(-1), '1'],
    ['A-RECH', 'E-CONF', '999', 'efectivo', d(-2), '12'],
    ['A-HUERF', 'E-NOEXISTE', '100', 'efectivo', d(-2), '11'],
  ]))
  await writeFile(path.join(dir, 'gastos.csv'), csv([
    ['clave', 'importe', 'categoria', 'fecha', 'concepto', 'evento', 'estado'],
    ['G-EV', '1200', 'Nomina', d(-30), 'Meseros', 'E-PASADO', '1'],
    ['G-COT', '300', 'Otro', d(-3), 'Muestra', 'E-COT', '1'],
    ['G-OP', '850', 'CFE', d(-15), 'Luz', '', '1'],
    ['G-ANU', '400', 'CFE', d(-15), 'Luz duplicada', '', '9'],
  ]))
  await writeFile(path.join(dir, 'mapa.json'), JSON.stringify(MAPA_PRUEBA))
  return dir
}
```

(La regla de anticipo por defecto es 20 %: E-CONF con 10 000 de contratado y 3 000 cobrados confirma; A-REV no cuenta para el cobrado, así que E-HOLD queda `HOLD` con un abono por revisar.)

- [x] **Step 2: Escribir las pruebas que fallan (CA-28)**

`tests/db/import-run.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { leerCarpeta } from '@/import/archivos'
import { leerMapa } from '@/import/mapa'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { instantToLocal } from '@/lib/time'
import { expireHoldIfDue } from '@/usecases/expire-hold'
import { importRun, ImportGuardError } from '@/usecases/import-run'
import { registerPayment } from '@/usecases/register-payment'
import { acceptPayment } from '@/usecases/accept-payment'
import { fixtureImport, MAPA_PRUEBA } from '../helpers/import-fixture'
import { owner, resetScheduling, seedEvent, seedVenue, TZ } from '../helpers/scheduling-seed'

const sys = systemCtx('cli:import', 'ana')
const mapa = leerMapa(MAPA_PRUEBA)
const hoy = () => instantToLocal(new Date(), TZ).date

async function preparar() {
  await resetScheduling()
  await prisma.company.update({ where: { id: 1 }, data: { onboardingConfirmedAt: new Date(), timeZone: TZ } })
  await prisma.user.update({ where: { id: 'u-seller' }, data: { defaultCommissionBps: 1000 } })
  const venue = await seedVenue({ name: 'Salón Jardín' })
  const tablas = await leerCarpeta(await fixtureImport(hoy()), mapa)
  return { venue, tablas }
}
const filasNuevas = async () => ({
  customers: await prisma.customer.count(), events: await prisma.event.count(), payments: await prisma.payment.count(),
  expenses: await prisma.expense.count(), audit: await prisma.auditLog.count(), records: await prisma.importRecord.count(),
  occupancies: await prisma.occupancy.count(),
})

describe('importRun (CA-28)', () => {
  beforeEach(async () => { await resetScheduling() })

  it('--dry-run reporta y no deja ninguna fila nueva', async () => {
    const { tablas } = await preparar()
    const antes = await filasNuevas()
    const r = await importRun(sys, { tablas, mapa, modo: 'dry-run' })
    expect(await filasNuevas()).toEqual(antes)
    expect(r.modo).toBe('dry-run')
    expect(r.conteos.eventos).toMatchObject({ leidas: 6, entran: 5, rechazadas: 1 })
    expect(r.conteos.abonos).toMatchObject({ entran: 5, omitidas: 1, rechazadas: 1 })
    expect(r.incidencias).toContainEqual(expect.objectContaining({ clave: 'E-CHOQUE', codigo: 'CHOQUE' }))
  })

  it('--apply crea lo reportado con estados, ocupaciones y sin comisión ni documentos', async () => {
    const { tablas } = await preparar()
    const simulado = await importRun(sys, { tablas, mapa, modo: 'dry-run' })
    const r = await importRun(sys, { tablas, mapa, modo: 'apply' })
    expect(r.conteos).toEqual(simulado.conteos)
    const ev = async (clave: string) => {
      const rec = await prisma.importRecord.findFirstOrThrow({ where: { entity: 'event', sourceKey: clave } })
      return prisma.event.findUniqueOrThrow({ where: { id: rec.targetId }, include: { occupancies: true, payments: true } })
    }
    expect((await ev('E-PASADO')).status).toBe('COMPLETED')
    expect((await ev('E-PASADO')).occupancies).toHaveLength(1)
    expect((await ev('E-CONF')).status).toBe('CONFIRMED')
    expect((await ev('E-HOLD')).status).toBe('HOLD')
    const canc = await ev('E-CANC')
    expect(canc.status).toBe('CANCELLED')
    expect(canc.occupancies).toHaveLength(0)
    expect(canc.payments.map((p) => p.amount)).toEqual([100_000n])
    expect(canc.notes).toContain('Vendedor en el sistema anterior: Juan')
    expect((await ev('E-COT')).status).toBe('QUOTED')
    expect(await prisma.commissionEntry.count()).toBe(0)
    expect(await prisma.issuedDocument.count()).toBe(0)
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).timeZoneLockedAt).not.toBeNull()
    const sinTel = await prisma.customer.findFirstOrThrow({ where: { phone: '' } })
    expect(sinTel.notes).toContain('Importado sin teléfono')
    expect(await prisma.customer.count()).toBe(3) // C-DUP se fusionó con C-ANA
    const gCot = await prisma.importRecord.findFirstOrThrow({ where: { entity: 'expense', sourceKey: 'G-COT' } })
    expect((await prisma.expense.findUniqueOrThrow({ where: { id: gCot.targetId } })).eventId).toBeNull()
    const logs = await prisma.auditLog.findMany({ where: { action: { startsWith: 'import.' } } })
    expect(logs.every((l) => l.actorId === null && l.actorLabel === 'cli:import (ana)')).toBe(true)
    expect(logs.some((l) => l.action === 'import.run')).toBe(true)
  })

  it('el reporte no lleva nombres, teléfonos ni conceptos', async () => {
    const { tablas } = await preparar()
    const texto = JSON.stringify(await importRun(sys, { tablas, mapa, modo: 'dry-run' }))
    for (const s of ['Ana Prueba', '6640000001', 'Meseros', 'ana@ejemplo.test']) expect(texto).not.toContain(s)
  })

  it('repetir la carga no duplica nada', async () => {
    const { tablas } = await preparar()
    await importRun(sys, { tablas, mapa, modo: 'apply' })
    const antes = await filasNuevas()
    const r = await importRun(sys, { tablas, mapa, modo: 'apply' })
    const despues = await filasNuevas()
    expect({ ...despues, audit: 0 }).toEqual({ ...antes, audit: 0 })
    expect(despues.audit).toBe(antes.audit + 1) // solo el import.run
    expect(r.conteos.eventos.yaImportadas).toBe(5)
  })

  it('una segunda corrida con una clave nueva y el teléfono de un cliente ya importado no lo duplica', async () => {
    const { tablas } = await preparar()
    await importRun(sys, { tablas, mapa, modo: 'apply' })
    const clientes = await prisma.customer.count()
    const fila = { fila: 99, valores: { clave: 'C-NUEVA', nombre: 'Ana Otra Vez', telefono: '664 000 0001' } }
    await importRun(sys, { tablas: { ...tablas, clientes: [...(tablas.clientes ?? []), fila] }, mapa, modo: 'apply' })
    expect(await prisma.customer.count()).toBe(clientes)
    const alias = await prisma.importRecord.findFirstOrThrow({ where: { entity: 'customer', sourceKey: 'C-NUEVA' } })
    const ana = await prisma.importRecord.findFirstOrThrow({ where: { entity: 'customer', sourceKey: 'C-ANA' } })
    expect(alias.targetId).toBe(ana.targetId)
  })

  it('con un evento capturado a mano, aborta sin cambios', async () => {
    const { venue, tablas } = await preparar()
    await seedEvent(venue.id)
    const antes = await filasNuevas()
    await expect(importRun(sys, { tablas, mapa, modo: 'apply' })).rejects.toThrow(ImportGuardError)
    expect(await filasNuevas()).toEqual(antes)
  })

  it('sin asistente terminado o con un correo inexistente, aborta', async () => {
    const { tablas } = await preparar()
    await prisma.company.update({ where: { id: 1 }, data: { onboardingConfirmedAt: null } })
    await expect(importRun(sys, { tablas, mapa, modo: 'apply' })).rejects.toThrow(ImportGuardError)
    await prisma.company.update({ where: { id: 1 }, data: { onboardingConfirmedAt: new Date() } })
    const otro = leerMapa({ ...MAPA_PRUEBA, usuarioPorDefecto: 'nadie@x.test' })
    await expect(importRun(sys, { tablas, mapa: otro, modo: 'apply' })).rejects.toThrow(ImportGuardError)
  })

  it('un usuario no puede importar', async () => {
    const { tablas } = await preparar()
    await expect(importRun(owner, { tablas, mapa, modo: 'dry-run' })).rejects.toThrow()
  })

  it('después de importar: comisión desde la migración, HOLD que vence y abono por revisar', async () => {
    const { venue, tablas } = await preparar()
    await importRun(sys, { tablas, mapa, modo: 'apply' })
    const id = async (entity: string, clave: string) => (await prisma.importRecord.findFirstOrThrow({ where: { entity, sourceKey: clave } })).targetId
    // E-CONF: contratado 10 000, 3 000 importados sin comisión. Un abono nuevo de 2 000 en la app devenga sobre 2 000.
    const adminCtx = { actor: { kind: 'user' as const, id: 'u-admin', role: 'ADMIN' as const, name: 'Admin' }, venueIds: [venue.id] }
    await registerPayment(adminCtx, await id('event', 'E-CONF'), { idempotencyKey: randomUUID(), amount: '2000.00', method: 'CASH' })
    const acc = await prisma.commissionEntry.findFirstOrThrow({ where: { kind: 'ACCRUAL' } })
    expect(acc).toMatchObject({ baseAmount: 200_000n, amount: 20_000n, beneficiaryUserId: 'u-seller' })
    // E-HOLD tiene un abono por revisar (no cuenta como cobrado). Al aceptarlo, la app lo trata como cualquier otro.
    await acceptPayment(adminCtx, await id('payment', 'A-REV'), { idempotencyKey: randomUUID() })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: await id('payment', 'A-REV') } })).status).toBe('POSTED')
  })

  it('un HOLD importado sin abono vence con expireHoldIfDue', async () => {
    const { tablas } = await preparar()
    const sinRev = { ...tablas, abonos: (tablas.abonos ?? []).filter((f) => f.valores.clave !== 'A-REV') }
    await importRun(sys, { tablas: sinRev, mapa, modo: 'apply' })
    const hold = await prisma.importRecord.findFirstOrThrow({ where: { entity: 'event', sourceKey: 'E-HOLD' } })
    await prisma.event.update({ where: { id: hold.targetId }, data: { holdExpiresAt: new Date(Date.now() - 60_000) } })
    await expireHoldIfDue(systemCtx('worker:holds.expire'), hold.targetId)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: hold.targetId } })).status).toBe('EXPIRED')
  })
})
```

(Antes de escribir los pasos 6 y 7, comprobar las firmas reales de `acceptPayment` y `registerPayment` en `src/usecases/`, así como sus campos obligatorios, por ejemplo si una transferencia exige comprobante en el plan del `.env` de pruebas. Si la firma difiere, ajustar solo la llamada en la prueba, no la regla.)

- [x] **Step 3: Correr y ver que fallan**

Run: `pnpm test:db -- tests/db/import-run.test.ts`
Expected: FAIL, `@/usecases/import-run` no existe.

- [x] **Step 4: Implementar `src/usecases/import-run.ts`**

```ts
import { randomUUID } from 'node:crypto'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma, withTx } from '@/lib/db'
import { instantToLocal } from '@/lib/time'
import { decidir, type Contexto, type Entidad, type PlanImport, type Ref } from '@/import/decidir'
import { normalizar } from '@/import/filas'
import type { Mapa } from '@/import/mapa'
import { armarReporte, type Reporte } from '@/import/reporte'
import type { Incidencia, TablasCrudas } from '@/import/tipos'
import { audit } from '@/modules/audit/service'
import { customersService } from '@/modules/customers/service'
import { eventsService } from '@/modules/events/service'
import { expensesService } from '@/modules/expenses/service'
import { importsQueries } from '@/modules/imports/queries'
import { importsService } from '@/modules/imports/service'
import { paymentsService } from '@/modules/payments/service'
import { schedulingService } from '@/modules/scheduling/service'

export class ImportGuardError extends Error {}
class DryRun extends Error { constructor(readonly reporte: Reporte) { super('dry-run') } }

export type ImportRunInput = { tablas: TablasCrudas; mapa: Mapa; modo: 'dry-run' | 'apply'; runId?: string; ahora?: Date }

const leidas = (t: TablasCrudas): Record<Entidad, number> => ({
  clientes: t.clientes?.length ?? 0, eventos: t.eventos?.length ?? 0, abonos: t.abonos?.length ?? 0, gastos: t.gastos?.length ?? 0,
})

/** Suma de importes de abonos y gastos rechazados (no omitidos), cruzando incidencias con filas crudas. */
function rechazadosImporte(t: TablasCrudas, inc: Incidencia[], decimal: '.' | ','): { abonos: bigint; gastos: bigint } {
  const suma = (archivo: 'abonos' | 'gastos') => {
    const filas = new Set(inc.filter((i) => i.archivo === archivo && i.nivel === 'rechazo').map((i) => i.fila))
    let s = 0n
    for (const f of t[archivo] ?? []) {
      if (!filas.has(f.fila)) continue
      try { s += leerImporte(f.valores.importe ?? '', decimal) } catch { /* importe ilegible: no suma */ }
    }
    return s
  }
  return { abonos: suma('abonos'), gastos: suma('gastos') }
}

async function contexto(mapa: Mapa, ahora: Date): Promise<Contexto> {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
  if (!company.onboardingConfirmedAt) throw new ImportGuardError('El asistente de la empresa no está terminado')
  const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
  const venues = await prisma.venue.findMany({ where: { archivedAt: null } })
  const users = await prisma.user.findMany({ where: { archivedAt: null }, select: { id: true, email: true, defaultCommissionBps: true } })
  const salones = new Map(venues.map((v) => [v.name, v]))
  const usuarios = new Map(users.map((u) => [u.email.toLowerCase(), { id: u.id, defaultCommissionBps: u.defaultCommissionBps }]))
  for (const n of new Set(Object.values(mapa.salones))) if (!salones.has(n)) throw new ImportGuardError(`El salón «${n}» del mapa no existe o está archivado`)
  for (const c of new Set([mapa.usuarioPorDefecto, ...Object.values(mapa.vendedores)])) if (!usuarios.has(c)) throw new ImportGuardError(`El usuario ${c} del mapa no existe o está archivado`)
  const ocupadas = await prisma.$queryRaw<{ venue_id: string; s: Date; e: Date; event_id: string | null }[]>`
    SELECT venue_id, lower(period) AS s, upper(period) AS e, event_id FROM occupancies`
  const previos = await importsQueries.previous(prisma, mapa.sistema)
  const idsPrevios = [...previos.entries()].filter(([k]) => k.startsWith('event|')).map(([, v]) => v.targetId)
  const evPrev = await prisma.event.findMany({ where: { id: { in: idsPrevios } }, select: { id: true, venueId: true, status: true, sellerId: true } })
  const idsClientes = [...previos.entries()].filter(([k]) => k.startsWith('customer|')).map(([, v]) => v.targetId)
  const cliPrev = await prisma.customer.findMany({ where: { id: { in: idsClientes }, phone: { not: '' } }, select: { id: true, phone: true } })
  return {
    ahora, hoy: instantToLocal(ahora, company.timeZone).date, timeZone: company.timeZone, holdHours: settings.holdHours,
    regla: { depositRuleType: settings.depositRuleType, depositRuleValue: settings.depositRuleValue },
    salones, usuarios,
    ocupadas: ocupadas.map((o) => ({ venueId: o.venue_id, start: o.s, end: o.e, etiqueta: o.event_id ? 'un evento de una importación anterior' : 'un bloqueo' })),
    previos,
    eventosPrevios: new Map(evPrev.map((e) => [e.id, { venueId: e.venueId, status: e.status, sellerId: e.sellerId }])),
    clientesPrevios: new Map(cliPrev.map((c) => [c.phone, c.id])),
  }
}

async function escribir(tx: Parameters<Parameters<typeof withTx>[0]>[0], ctx: Ctx, plan: PlanImport, sistema: string, runId: string): Promise<void> {
  const rec = (entity: 'customer' | 'event' | 'payment' | 'expense', sourceKey: string, targetId: string, contentHash: string) =>
    importsService.record(tx, { sourceSystem: sistema, entity, sourceKey, targetId, runId, contentHash })
  const idCliente = new Map<string, string>()
  for (const c of plan.clientes) {
    const { id } = await customersService.importInTx(tx, ctx, c.data, c.clave)
    idCliente.set(c.clave, id)
    await rec('customer', c.clave, id, c.hash)
    for (const a of c.alias) await rec('customer', a.clave, id, a.hash)
  }
  // Claves nuevas que se fusionaron con un cliente de una corrida anterior: solo su clave de origen.
  for (const a of plan.aliasPrevios) await rec('customer', a.clave, a.targetId, a.hash)
  const resolver = (r: Ref, mapa: Map<string, string>) => ('existente' in r ? r.existente : mapa.get(r.nuevo)!)
  const idEvento = new Map<string, string>()
  let ocupo = false
  for (const e of plan.eventos) {
    const { id } = await eventsService.importInTx(tx, ctx, { customerId: resolver(e.cliente, idCliente), data: e.data, lineas: e.lineas, sourceKey: e.clave })
    idEvento.set(e.clave, id)
    if (e.periodo) {
      await schedulingService.insertEventOccupancy(tx, { eventId: id, venueId: e.data.venueId, period: e.periodo, createdById: null, label: { venueName: e.venueName, date: e.data.eventDate } })
      ocupo = true
    }
    await rec('event', e.clave, id, e.hash)
  }
  if (ocupo) {
    // D-23: la primera ocupación congela la zona, como `holdEvent` y `admin-block`.
    await tx.company.updateMany({ where: { id: 1, timeZoneLockedAt: null }, data: { timeZoneLockedAt: new Date() } })
  }
  for (const a of plan.abonos) {
    const eventId = resolver(a.evento, idEvento)
    const { id } = await paymentsService.insert(tx, {
      eventId,
      draft: { amount: a.data.amount, method: a.data.method, paidOn: null, reference: a.data.reference, note: a.data.note, proofId: null },
      paidAt: a.data.paidAt, registeredById: a.data.registeredById, status: a.data.status,
    })
    await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'import.payment', entity: 'Payment', entityId: id, after: { sourceKey: a.clave, eventId, amount: a.data.amount, status: a.data.status, paidAt: a.data.paidAt } })
    await rec('payment', a.clave, id, a.hash)
  }
  for (const g of plan.gastos) {
    const eventId = g.evento ? resolver(g.evento, idEvento) : null
    const { expenseId } = await expensesService.register(tx, { ...g.data, eventId })
    await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'import.expense', entity: 'Expense', entityId: expenseId, after: { sourceKey: g.clave, eventId, amount: g.data.amount, category: g.data.category, spentAt: g.data.spentAt } })
    await rec('expense', g.clave, expenseId, g.hash)
  }
}

export async function importRun(ctx: Ctx, input: ImportRunInput): Promise<Reporte> {
  authorize(ctx, 'system.import')
  const ahora = input.ahora ?? new Date()
  const runId = input.runId ?? randomUUID()
  const inicio = new Date()
  const ctxImport = await contexto(input.mapa, ahora)
  const previosClaves = new Set(ctxImport.previos.keys())
  const { datos, incidencias: incFilas } = normalizar(input.tablas, input.mapa, previosClaves)
  const plan = decidir(datos, input.mapa, ctxImport)
  const incidencias = [...incFilas, ...plan.incidencias]
  const reporte = (fin: Date, error?: string) => armarReporte({
    runId, sistema: input.mapa.sistema, modo: input.modo, inicio, fin, version: env.APP_VERSION,
    leidas: leidas(input.tablas), plan, incidencias, ya: plan.ya,
    rechazadosImporte: rechazadosImporte(input.tablas, incidencias, input.mapa.formatos.decimal),
    ...(error ? { error } : {}),
  })
  try {
    return await withTx(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('import'))`
      const manual = await importsQueries.countManual(tx)
      if (manual.events + manual.payments + manual.expenses > 0)
        throw new ImportGuardError(`La instalación ya opera: ${manual.events} eventos, ${manual.payments} abonos y ${manual.expenses} gastos no vienen del importador`)
      await escribir(tx, ctx, plan, input.mapa.sistema, runId)
      const r = reporte(new Date())
      await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'import.run', entity: 'ImportRun', entityId: runId, after: { modo: input.modo, sistema: r.sistema, conteos: r.conteos } })
      if (input.modo === 'dry-run') throw new DryRun(r)
      return r
    }, { timeoutMs: 600_000, retries: 0 })
  } catch (e) {
    if (e instanceof DryRun) return e.reporte
    throw e
  }
}
```

Importar `leerImporte` de `@/import/valores`. `Tx` se puede tipar con `import type { Tx } from '@/lib/db'` en vez del `Parameters<…>` del ejemplo.

- [x] **Step 5: Correr las pruebas**

Run: `pnpm test:db -- tests/db/import-run.test.ts`
Expected: PASS. Si `repetir la carga` falla por el `import.run` de la segunda corrida, la prueba ya lo descuenta (+1).

Run: `pnpm typecheck && pnpm lint && pnpm test`

- [x] **Step 6: Commit**

```bash
git add src/usecases/import-run.ts tests/helpers/import-fixture.ts tests/db/import-run.test.ts
git commit -m "feat(importador): caso de uso con guardias, simulación por rollback y carga idempotente"
```

---

### Task 7: comando del CLI

**Requisitos:** diseño §1.1 (pasos 2–4), §5.2, §5.6; CA-28.

**Files:**
- Create: `src/cli/commands/import.ts`
- Modify: `src/cli/index.ts` (resolver `import` antes del `parseArgs` general, como `seed`)
- Test: `tests/db/cli-import.test.ts`

**Interfaces:**
- Consumes: `leerMapa`, `leerCarpeta`, `normalizar`, `armarReporte`, `resumenTexto`, `codigoSalida`, `importRun`, `ImportGuardError`, `ImportFatalError`, `systemCtx`.
- Produces: `importCommand(argv: string[], out?: (s: string) => void): Promise<number>`, que devuelve el código de salida (0, 1 o 3) e imprime el resumen o, con `--json`, el reporte en una línea.

Uso:

```
cli import check --dir <carpeta> [--mapa <ruta>] [--json]
cli import run   --dir <carpeta> [--mapa <ruta>] (--dry-run | --apply) --operator <nombre> [--json]
```

`--mapa` por defecto es `<dir>/mapa.json`. `check` no se conecta a la base: llama `normalizar` con `previos` vacío y arma el reporte con `plan: null`; avisa en el resumen que choques, salones y correos se revisan en `run --dry-run`.

- [x] **Step 1: Escribir la prueba que falla**

`tests/db/cli-import.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { importCommand } from '@/cli/commands/import'
import { prisma } from '@/lib/db'
import { instantToLocal } from '@/lib/time'
import { fixtureImport } from '../helpers/import-fixture'
import { resetScheduling, seedVenue, TZ } from '../helpers/scheduling-seed'

describe('cli import', () => {
  beforeEach(async () => {
    await resetScheduling()
    await prisma.company.update({ where: { id: 1 }, data: { onboardingConfirmedAt: new Date(), timeZone: TZ } })
    await seedVenue({ name: 'Salón Jardín' })
  })

  it('check no toca la base y devuelve 3 por los rechazos internos', async () => {
    const dir = await fixtureImport(instantToLocal(new Date(), TZ).date)
    const out: string[] = []
    const code = await importCommand(['check', '--dir', dir, '--json'], (s) => out.push(s))
    expect(code).toBe(3)
    const r = JSON.parse(out[0]!)
    expect(r.modo).toBe('check')
    expect(r.incidencias.some((i: { clave: string }) => i.clave === 'A-HUERF')).toBe(true)
    expect(await prisma.auditLog.count()).toBe(0)
  })

  it('run exige --operator y uno de --dry-run / --apply', async () => {
    const dir = await fixtureImport(instantToLocal(new Date(), TZ).date)
    expect(await importCommand(['run', '--dir', dir, '--apply'], () => {})).toBe(1)
    expect(await importCommand(['run', '--dir', dir, '--operator', 'ana'], () => {})).toBe(1)
    expect(await importCommand(['run', '--dir', dir, '--operator', 'ana', '--dry-run', '--apply'], () => {})).toBe(1)
  })

  it('run --apply carga y --dry-run después dice ya importado', async () => {
    const dir = await fixtureImport(instantToLocal(new Date(), TZ).date)
    expect(await importCommand(['run', '--dir', dir, '--operator', 'ana', '--apply'], () => {})).toBe(3)
    const out: string[] = []
    await importCommand(['run', '--dir', dir, '--operator', 'ana', '--dry-run', '--json'], (s) => out.push(s))
    expect(JSON.parse(out[0]!).conteos.eventos.yaImportadas).toBe(5)
  })

  it('un encabezado desconocido sale con 1 y el motivo', async () => {
    const dir = await fixtureImport(instantToLocal(new Date(), TZ).date)
    const { writeFile } = await import('node:fs/promises')
    await writeFile(`${dir}/gastos.csv`, 'clave,importe,categoria,fecha,concepto,color\n')
    const out: string[] = []
    expect(await importCommand(['check', '--dir', dir], (s) => out.push(s))).toBe(1)
    expect(out.join('\n')).toContain('color')
  })
})
```

(La prueba de `check` vive en `tests/db` porque comparte el ayudante y la base limpia; el comando en sí no abre conexiones.)

- [x] **Step 2: Correr y ver que falla**

Run: `pnpm test:db -- tests/db/cli-import.test.ts`
Expected: FAIL, el módulo no existe.

- [x] **Step 3: Implementar `src/cli/commands/import.ts`**

```ts
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { randomUUID } from 'node:crypto'
import { leerCarpeta } from '@/import/archivos'
import { normalizar } from '@/import/filas'
import { leerMapa } from '@/import/mapa'
import { armarReporte, codigoSalida, resumenTexto, type Reporte } from '@/import/reporte'
import { ImportFatalError } from '@/import/tipos'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'

export async function importCommand(argv: string[], out: (s: string) => void = console.log): Promise<number> {
  let values: Record<string, string | boolean | undefined>
  let sub: string | undefined
  try {
    const r = parseArgs({
      args: argv, allowPositionals: true,
      options: {
        dir: { type: 'string' }, mapa: { type: 'string' }, operator: { type: 'string' },
        'dry-run': { type: 'boolean', default: false }, apply: { type: 'boolean', default: false }, json: { type: 'boolean', default: false },
      },
    })
    values = r.values
    sub = r.positionals[0]
  } catch (e) {
    out(e instanceof Error ? e.message : String(e)); return 1
  }
  const dir = values.dir as string | undefined
  if (!dir || (sub !== 'check' && sub !== 'run')) { out('Uso: cli import <check|run> --dir <carpeta> [--mapa <ruta>] [--dry-run|--apply] [--operator <nombre>] [--json]'); return 1 }
  const emitir = (r: Reporte) => { out(values.json ? JSON.stringify(r) : resumenTexto(r)); return codigoSalida(r) }
  try {
    const mapa = leerMapa(JSON.parse(await readFile((values.mapa as string | undefined) ?? path.join(dir, 'mapa.json'), 'utf8')))
    const tablas = await leerCarpeta(dir, mapa)
    if (sub === 'check') {
      const inicio = new Date()
      const { incidencias } = normalizar(tablas, mapa, new Set())
      const r = armarReporte({
        runId: randomUUID(), sistema: mapa.sistema, modo: 'check', inicio, fin: new Date(), version: env.APP_VERSION,
        leidas: { clientes: tablas.clientes?.length ?? 0, eventos: tablas.eventos?.length ?? 0, abonos: tablas.abonos?.length ?? 0, gastos: tablas.gastos?.length ?? 0 },
        plan: null, incidencias, ya: { clientes: 0, eventos: 0, abonos: 0, gastos: 0 }, rechazadosImporte: { abonos: 0n, gastos: 0n },
      })
      return emitir(r)
    }
    const operador = (values.operator as string | undefined) ?? process.env.OPERATOR
    if (!operador || operador === 'desconocido') { out('Falta --operator'); return 1 }
    if (values['dry-run'] === values.apply) { out('Usa exactamente uno: --dry-run o --apply'); return 1 }
    // Import dinámico: `check` no carga Prisma ni abre la base.
    const { importRun } = await import('@/usecases/import-run')
    const r = await importRun(systemCtx('cli:import', operador), { tablas, mapa, modo: values.apply ? 'apply' : 'dry-run' })
    return emitir(r)
  } catch (e) {
    const { ImportGuardError } = await import('@/usecases/import-run')
    if (e instanceof ImportFatalError || e instanceof ImportGuardError || e instanceof SyntaxError) { out(e.message); return 1 }
    throw e
  }
}
```

Si importar `ImportGuardError` de forma dinámica en el `catch` carga Prisma también en `check`, mover `ImportGuardError` a `src/import/tipos.ts` (no importa Prisma) y re-exportarla desde `import-run.ts`. Hacer ese cambio si `check` falla sin base. Para comprobarlo, correr `check` con `DATABASE_URL` apuntando a un puerto cerrado: debe responder igual.

- [x] **Step 4: Conectar en `src/cli/index.ts`**

Al inicio de `main()`, junto al caso `seed`:

```ts
  // `import` tiene sus propias opciones (`--dir`, `--mapa`, `--dry-run`, `--apply`); igual que `seed`.
  if (process.argv[2] === 'import') {
    const { importCommand } = await import('./commands/import')
    process.exitCode = await importCommand(process.argv.slice(3))
    return
  }
```

Como `main().then(() => process.exit(0))` sobrescribe el código, cambiar esa línea a `.then(() => process.exit(process.exitCode ?? 0))`. Agregar `import` a la línea de «Uso:» del `default`.

- [x] **Step 5: Correr las pruebas**

Run: `pnpm test:db -- tests/db/cli-import.test.ts tests/db/cli.test.ts`
Expected: PASS (la prueba existente del CLI sigue verde). Luego `pnpm typecheck && pnpm lint`.

- [x] **Step 6: Commit**

```bash
git add src/cli/commands/import.ts src/cli/index.ts tests/db/cli-import.test.ts
git commit -m "feat(importador): comando cli import check|run"
```

---

### Task 8: «Sin teléfono» en pantallas

**Requisitos:** diseño §7; D-25; CA-25.

**Files:**
- Modify: `src/lib/phone-mx.ts` (agregar `NO_PHONE_LABEL` y `hasPhone`)
- Modify: `src/app/(app)/clientes/customers-table.tsx:72`, `src/app/(app)/clientes/[id]/page.tsx:153-170`, `src/app/(app)/clientes/[id]/customer-info.tsx:34`, `src/app/(app)/citas/appointment-form.tsx:59`, `src/app/(app)/citas/[id]/page.tsx:87,187`, `src/app/(app)/duplicate-matches.tsx:26`
- Test: `tests/unit/phone-mx.test.ts` (crear o ampliar), `tests/db/import-phone-ui.test.ts` (no hace falta: la revisión es renderizada)

**Interfaces:**
- Produces: `export const NO_PHONE_LABEL = 'Sin teléfono'` y `export function hasPhone(p: string | null | undefined): p is string` (`true` si, tras recortar, no está vacío).

- [x] **Step 1: Prueba que falla**

En `tests/unit/phone-mx.test.ts` (si existe, agregar; si no, crear):

```ts
import { describe, expect, it } from 'vitest'
import { hasPhone, NO_PHONE_LABEL } from '@/lib/phone-mx'

describe('hasPhone', () => {
  it('vacío o espacios no es teléfono', () => {
    expect(hasPhone('')).toBe(false)
    expect(hasPhone('   ')).toBe(false)
    expect(hasPhone(null)).toBe(false)
    expect(hasPhone('6641234567')).toBe(true)
    expect(NO_PHONE_LABEL).toBe('Sin teléfono')
  })
})
```

Run: `pnpm test -- tests/unit/phone-mx.test.ts` → FAIL.

- [x] **Step 2: Implementar en `src/lib/phone-mx.ts`**

```ts
/** D-30: un cliente importado puede no tener teléfono; las pantallas lo dicen con texto. */
export const NO_PHONE_LABEL = 'Sin teléfono'
export function hasPhone(p: string | null | undefined): p is string {
  return typeof p === 'string' && p.trim() !== ''
}
```

Run: `pnpm test -- tests/unit/phone-mx.test.ts` → PASS.

- [x] **Step 3: Pantallas**

En cada sitio de la lista de archivos, donde se pinta `customer.phone`, `m.phone` o `appt.customer.phone`:

```tsx
{hasPhone(customer.phone) ? customer.phone : <span className="text-muted-foreground italic">{NO_PHONE_LABEL}</span>}
```

- `src/app/(app)/clientes/[id]/page.tsx`: el botón o enlace `tel:` (líneas 165–172) y su `aria-label` se pintan solo si `hasPhone(customer.phone)`.
- `src/app/(app)/citas/[id]/page.tsx`: ya recorta `phone`; el enlace `tel:` (línea 187) va solo si `hasPhone(phone)`. Donde se muestra el texto, usar la etiqueta.
- `src/app/(app)/clientes/[id]/customer-info.tsx`: la fila `['Teléfono', …]` muestra `NO_PHONE_LABEL` si está vacío.
- `src/app/(app)/eventos/[id]/share-document.ts` ya omite el enlace sin teléfono (`if (p.phone)`): no cambia.
- El formulario de edición (`customer-edit-form.tsx`) arranca con `''` y la validación de siempre exige el número: no cambia.

- [x] **Step 4: Revisión renderizada (D-25)**

Sembrar en desarrollo un cliente con `phone = ''` (por ejemplo, correr el importador con el juego ficticio sobre `citaagil_dev` tras `pnpm wipe:local` y terminar `/empezar`, o `prisma.customer.create` en un script temporal fuera del repo). Con `pnpm dev`, revisar a 390 y 1280:

- `/clientes` (lista);
- `/clientes/<id>` (ficha: sin botón de llamar, «Sin teléfono» en texto);
- `/citas/nueva` con ese cliente;
- la cola de revisión de Cobros con el abono importado `por_revisar` sin comprobante (se ve, se acepta y se rechaza sin romperse).

Guardar capturas en `.superpowers/` (ignorado por Git) y anotar el resultado para el cierre.

- [x] **Step 5: Verificar y commit**

Run: `pnpm typecheck && pnpm lint && pnpm test`

```bash
git add src/lib/phone-mx.ts src/app tests/unit/phone-mx.test.ts
git commit -m "feat(importador): «Sin teléfono» en clientes, citas y duplicados"
```

---

### Task 9: scripts de conversión, subida y ejecución remota

**Requisitos:** diseño §1.1, §5.7, §6; D-29 (la consola no cambia).

**Files:**
- Create: `scripts/import/sql-a-csv.sh`, `scripts/import/importar.sh`, `scripts/ops/importar-remote.sh`
- Create: `scripts/import/recetas/villanov/{clientes,eventos,lineas,abonos,gastos}.sql`, `scripts/import/recetas/villanov/mapa.json`, `scripts/import/recetas/villanov/prueba.sql`, `scripts/import/recetas/villanov/esperado/{clientes,eventos,lineas,abonos,gastos}.csv`
- Create: `scripts/import/tests/run.sh`, `scripts/import/tests/sql-a-csv.test.sh`, `scripts/ops/tests/importar-remote.test.sh`
- Modify: `package.json` (`test:ops` corre también `bash scripts/import/tests/run.sh`)

**Interfaces:**
- `sql-a-csv.sh <volcado.sql> <carpeta-receta> <salida>`: deja `<salida>/{archivo}.csv` por cada `<archivo>.sql` de la receta y copia `mapa.json`. Exit 0 o ≠ 0 con mensaje.
- `importar.sh <instalacion> <carpeta> (--dry-run|--apply) --operator <nombre> [--host <ssh>]` (host por defecto `lebytek-vps`).
- `importar-remote.sh <instalacion> <corrida> <modo> <operador>` (en el VPS): la carpeta ya está en `/root/importaciones/<instalacion>/<corrida>/`.

- [x] **Step 1: `sql-a-csv.sh`**

```bash
#!/usr/bin/env bash
# Convierte un volcado MySQL/MariaDB a los CSV canónicos del importador (diseño §1.1). Corre EN LA MAC.
# Uso: sql-a-csv.sh <volcado.sql> <carpeta-receta> <salida>
# Levanta una MariaDB desechable, carga el volcado, corre cada <archivo>.sql de la receta y la borra.
set -euo pipefail
[[ $# -eq 3 ]] || { sed -n '3p' "$0" >&2; exit 2; }
VOLCADO="$1"; RECETA="$2"; SALIDA="$3"
[[ -f "$VOLCADO" && -d "$RECETA" ]] || { echo "no existe el volcado o la receta" >&2; exit 2; }
IMAGEN="mariadb:11.4.4"
NOMBRE="citaagil-import-$$"
mkdir -p "$SALIDA"; chmod 700 "$SALIDA"
trap 'docker rm -f -v "$NOMBRE" > /dev/null 2>&1 || true' EXIT
docker run -d --name "$NOMBRE" -e MARIADB_ROOT_PASSWORD=desechable -e MARIADB_DATABASE=origen "$IMAGEN" > /dev/null
for _ in $(seq 1 60); do
  docker exec "$NOMBRE" mariadb -uroot -pdesechable -e 'SELECT 1' origen > /dev/null 2>&1 && break
  sleep 1
done
docker exec -i "$NOMBRE" mariadb -uroot -pdesechable origen < "$VOLCADO"
for q in "$RECETA"/{clientes,eventos,lineas,abonos,gastos}.sql; do
  [[ -f "$q" ]] || continue
  nombre="$(basename "$q" .sql)"
  # --batch da TSV con \t y escapa \n como \\n; tsv-a-csv lo pasa a CSV RFC 4180.
  docker exec -i "$NOMBRE" mariadb -uroot -pdesechable --batch --raw=false origen < "$q" \
    | python3 -I "$(dirname "$0")/tsv-a-csv.py" > "$SALIDA/$nombre.csv"
done
cp "$RECETA/mapa.json" "$SALIDA/mapa.json"
echo "CSV en $SALIDA"
```

Y `scripts/import/tsv-a-csv.py`, que convierte el TSV escapado de `mariadb --batch` en CSV RFC 4180. Usa solo la biblioteca estándar y se ejecuta con `-I`:

```python
"""TSV de `mariadb --batch` (\\t, \\n, \\\\ y NULL escapados) → CSV RFC 4180 por stdout."""
import csv, sys

def campo(t: str) -> str:
    if t == 'NULL':
        return ''
    out, i = [], 0
    while i < len(t):
        if t[i] == '\\' and i + 1 < len(t):
            out.append({'n': '\n', 't': '\t', '\\': '\\', '0': '\0'}.get(t[i + 1], t[i + 1])); i += 2
        else:
            out.append(t[i]); i += 1
    return ''.join(out)

w = csv.writer(sys.stdout, lineterminator='\n')
for linea in sys.stdin.read().split('\n'):
    if linea == '':
        continue
    w.writerow([campo(c) for c in linea.split('\t')])
```

- [x] **Step 2: Receta `villanov` (solo consultas, sin datos)**

Cada consulta produce exactamente los encabezados canónicos (alias en español) y aplica las decisiones de la muestra. Base: el esquema de `villanov_db`, del que solo se usa la estructura. Ejemplo de `eventos.sql`:

```sql
-- Cliente en línea: la clave del cliente es el teléfono normalizado o, sin teléfono, «E<id>».
-- Horario: horarioid → inicio/fin (0 = sin horario); fechaFinal en otro día → termina_dia_siguiente.
SELECT
  CAST(e.id AS CHAR) AS clave,
  IF(REGEXP_REPLACE(e.telefono, '[^0-9]', '') = '', CONCAT('E', e.id), REGEXP_REPLACE(e.telefono, '[^0-9]', '')) AS cliente,
  '' AS salon,
  CAST(e.usuarioid AS CHAR) AS vendedor,
  CAST(e.statusid AS CHAR) AS estado,
  DATE_FORMAT(e.fecha, '%Y-%m-%d') AS fecha,
  IFNULL(h.horainicio, '') AS inicio,
  IFNULL(IF(h.horafinal = '00:00', '23:59', h.horafinal), '') AS fin,
  IF(e.fechaFinal IS NOT NULL AND DATE(e.fechaFinal) > DATE(e.fecha) AND h.horafinal <> '00:00', 'si', 'no') AS termina_dia_siguiente,
  IFNULL(t.descripcion, '') AS tipo,
  IFNULL(CAST(p.sillas AS UNSIGNED), '') AS asistentes,
  e.comentario AS notas,
  FORMAT(e.total, 2, 'en_US') AS total,
  DATE_FORMAT(e.fechacreacion, '%Y-%m-%d %H:%i') AS creado,
  '' AS motivo_cancelacion,
  '' AS cargo_cancelacion
FROM Eventos e
LEFT JOIN Horarios h ON h.id = e.horarioid
LEFT JOIN Tipos t ON t.id = e.tipoid
LEFT JOIN Personas p ON p.id = e.personasid
WHERE e.fecha < '2050-01-01';
```

- `clientes.sql`: `SELECT DISTINCT` por la misma clave de cliente; `nombre` = `Eventos.nombre` del evento más antiguo de esa clave; `telefono` = el teléfono crudo; `creado` = el `fechacreacion` más antiguo.
- `lineas.sql`: una línea `base` por evento con `total > 0` (`precio_unitario = total`) **y** una `servicio` por cada `Extraseventos` con `statusid = 1` (`descripcion` = `Extras.nombre`, `cantidad` = `CEIL(cantidad)`, `precio_unitario` = `total / cantidad` con dos decimales). Con líneas, el importador ignora `eventos.total`.
- `abonos.sql`: `clave` = `Abonos.id`; `evento` = `eventoid`; `importe` = `FORMAT(monto, 2, 'en_US')`; `metodo` = `IF(comprobanteUrl IS NULL, 'efectivo', 'transferencia')`; `fecha` = `DATE_FORMAT(fecha, '%Y-%m-%d %H:%i')`; `referencia`; `estado` = `statusid`.
- `gastos.sql`: `clave` = `Gastos.id`; `categoria` = `Proveedores.nombre`; `evento` = `IF(eventoid = 0, '', eventoid)`; `concepto`; `proveedor` = `Proveedores.nombre`; `estado` = `statusid`; `WHERE fecha > '1900-01-01'` deja fuera las fechas `0000-00-00`. El reporte no las cuenta como rechazadas; la receta las documenta en un comentario.
- `mapa.json`:

```json
{
  "sistema": "villanov",
  "usuarioPorDefecto": "propietario@ejemplo.test",
  "formatos": { "fecha": "AAAA-MM-DD", "hora": "HH:mm", "decimal": "." },
  "valores": {
    "estadoEvento": { "5": "completado", "3": "activo", "2": "cotizado", "9": "cancelado" },
    "estadoAbono": { "11": "aceptado", "1": "por_revisar", "0": "por_revisar", "12": "rechazado" },
    "estadoGasto": { "1": "vigente", "9": "anulado" },
    "metodo": { "efectivo": "CASH", "transferencia": "TRANSFER" },
    "categoria": { "Nomina": "STAFF", "CFE": "UTILITIES", "CESPT": "UTILITIES", "IZZI": "UTILITIES", "TOTAL PLAY": "UTILITIES", "Mantenimiento": "MAINTENANCE", "POOL": "MAINTENANCE", "Construccion": "MAINTENANCE", "Consumibles": "SUPPLIES", "Publicidad": "ADVERTISING", "Servicios Externos": "EVENT_SUPPLIERS", "*": "OTHER" }
  },
  "vendedores": {},
  "salones": { "*": "Salón principal" }
}
```

El operador edita `usuarioPorDefecto`, `vendedores` y `salones` por cliente. La receta es de ejemplo.

- [x] **Step 3: Mini volcado sintético y salida esperada**

`scripts/import/recetas/villanov/prueba.sql`: los `CREATE TABLE` de `Eventos`, `Abonos`, `Gastos`, `Extras`, `Extraseventos`, `Horarios`, `Tipos`, `Personas` y `Proveedores` con el mismo esquema que el volcado (copiar solo las sentencias `CREATE TABLE`, nunca un `INSERT` real) y unas 3–5 filas **inventadas** por tabla. Deben cubrir:

- un evento liquidado con extra;
- uno con teléfono `52…` y otro sin teléfono;
- un horario que cruza la noche (`horarioid` 7);
- un abono revisado y uno negado;
- un gasto sin evento y uno con fecha `0000-00-00`.

Generar `esperado/*.csv` corriendo `sql-a-csv.sh` una vez, revisarlos a mano contra las reglas y guardarlos.

- [x] **Step 4: Prueba de shell de la conversión**

`scripts/import/tests/sql-a-csv.test.sh`:

```bash
#!/usr/bin/env bash
# sql-a-csv.sh sobre el mini volcado sintético produce los CSV esperados. Requiere Docker.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")/.." && pwd)"
command -v docker > /dev/null || { echo "omitida: sin docker"; exit 0; }
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
bash "$AQUI/sql-a-csv.sh" "$AQUI/recetas/villanov/prueba.sql" "$AQUI/recetas/villanov" "$tmp/out" > /dev/null
for f in clientes eventos lineas abonos gastos; do
  diff -u "$AQUI/recetas/villanov/esperado/$f.csv" "$tmp/out/$f.csv"
done
[[ "$(stat -c %a "$tmp/out" 2>/dev/null || stat -f %Lp "$tmp/out")" == 700 ]]
[[ -z "$(docker ps -aq --filter name=citaagil-import-)" ]]
```

`scripts/import/tests/run.sh`: lo mismo que `scripts/ops/tests/run.sh` (exigir bash ≥ 4 y correr `./*.test.sh`).

Además, como prueba de extremo a extremo, `pnpm cli import check --dir "$tmp/out"` sobre esa salida debe terminar con código 0 o 3, sin ser fatal. Agregarla al final del test **solo** si `node_modules` existe (`[[ -d node_modules ]]`).

- [x] **Step 5: `importar.sh` (Mac) y `importar-remote.sh` (VPS)**

`scripts/import/importar.sh`:

```bash
#!/usr/bin/env bash
# Sube una corrida al VPS y la ejecuta (diseño §1.1). Corre EN LA MAC.
# Uso: importar.sh <instalacion> <carpeta-csv> (--dry-run|--apply) --operator <nombre> [--host <ssh>]
set -euo pipefail
[[ $# -ge 4 ]] || { sed -n '3p' "$0" >&2; exit 2; }
INST="$1"; DIR="$2"; MODO="$3"; shift 3
HOST=lebytek-vps; OPERADOR=""
while [[ $# -gt 0 ]]; do
  case "$1" in --operator) OPERADOR="$2"; shift 2 ;; --host) HOST="$2"; shift 2 ;; *) echo "opción desconocida $1" >&2; exit 2 ;; esac
done
[[ "$MODO" == --dry-run || "$MODO" == --apply ]] || { echo "modo: --dry-run o --apply" >&2; exit 2; }
[[ -n "$OPERADOR" ]] || { echo "falta --operator" >&2; exit 2; }
[[ "$INST" =~ ^[a-z0-9-]+$ ]] || { echo "instalación inválida" >&2; exit 2; }
[[ -f "$DIR/eventos.csv" && -f "$DIR/mapa.json" ]] || { echo "falta eventos.csv o mapa.json en $DIR" >&2; exit 2; }
CORRIDA="$(date -u +%Y%m%dT%H%M%SZ)"
REMOTO="/root/importaciones/$INST/$CORRIDA"
ssh "$HOST" "install -d -m 700 /root/importaciones /root/importaciones/$INST $REMOTO"
scp -q "$DIR"/*.csv "$DIR/mapa.json" "$HOST:$REMOTO/"
ssh "$HOST" "bash /opt/citaagil/ops/scripts/ops/importar-remote.sh $INST $CORRIDA ${MODO#--} $(printf %q "$OPERADOR")"
```

`scripts/ops/importar-remote.sh`:

```bash
#!/usr/bin/env bash
# Ejecuta una corrida del importador EN EL SERVIDOR y borra sus archivos al terminar (diseño §1.1, §6).
# Uso: importar-remote.sh <instalacion> <corrida> <dry-run|apply> <operador>
set -euo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
[[ $# -eq 4 ]] || { sed -n '3p' "$0" >&2; exit 2; }
INST="$1"; CORRIDA="$2"; MODO="$3"; OPERADOR="$4"
[[ "$MODO" == dry-run || "$MODO" == apply ]] || { echo "modo inválido" >&2; exit 2; }
BASE="${IMPORT_ROOT:-/root/importaciones}/$INST"
CARPETA="$BASE/$CORRIDA"
trap 'rm -rf "$CARPETA"' EXIT
[[ -d "$CARPETA" ]] || { echo "no existe $CARPETA" >&2; exit 2; }
DIR="$(dir_de "$INST")" || { echo "no existe la instalación $INST" >&2; exit 2; }
install -d -m 700 "$BASE/reportes"
# El contenedor corre como `node` (Dockerfile: `USER node`, uid 1000 en la imagen oficial): una carpeta
# 0700 de root montada tal cual da EACCES. Se le da al uid del contenedor y sigue en 0700; `/root` es
# 0700 de root, así que ningún usuario del servidor con ese uid llega a ella.
CONTENEDOR_UID="${CONTENEDOR_UID:-1000}"
chown -R "$CONTENEDOR_UID:$CONTENEDOR_UID" "$CARPETA"
chmod 700 "$CARPETA"
if [[ "$MODO" == apply ]]; then
  # Antes del candado: `backup.sh` toma `.ops.lock` por su cuenta y esperaría a este mismo script.
  bash "$OPS/backup.sh" "$DIR" || { echo "el respaldo previo falló; no se carga" >&2; exit 1; }
fi
# Mismo candado que `upgrade`, `backup` y `restore`: nada cambia la imagen ni el esquema durante la corrida.
exec 9>"$DIR/.ops.lock"
flock -w 1800 9 || { echo "otra operación tiene el candado de $INST; intenta más tarde" >&2; exit 1; }
cd "$DIR"
SALIDA="$BASE/reportes/$CORRIDA.salida"
REPORTE="$BASE/reportes/$CORRIDA.json"
set +e
# shellcheck disable=SC2016 # $1 y $2 los expande el sh del contenedor
dc run --rm --no-deps -T -e OPERATOR="$OPERADOR" -v "$CARPETA:/import:ro" web \
  sh -c 'pnpm -s cli import run --dir /import --json "--$1" --operator "$2"' _ "$MODO" "$OPERADOR" \
  > "$SALIDA"
codigo=$?
set -e
# pino escribe en la misma salida estándar. El reporte es la última línea que empieza con
# `{"v":1,"runId":` (armarReporte pone esas dos claves primero). Lo demás (avisos del log, sin datos
# personales) va a la salida de errores.
grep -v '^{"v":1,"runId":' "$SALIDA" >&2 || true
umask 077
grep '^{"v":1,"runId":' "$SALIDA" | tail -n 1 > "$REPORTE" || true
rm -f "$SALIDA"
if [[ ! -s "$REPORTE" ]]; then
  rm -f "$REPORTE"
  echo "la corrida no dejó reporte (código $codigo)" >&2
  [[ $codigo -ne 0 ]] || codigo=1
  exit "$codigo"
fi
chmod 600 "$REPORTE"
# Resumen legible si el servidor tiene node (la consola lo usa); si no, basta la ruta del reporte.
# shellcheck disable=SC2016 # las plantillas `${…}` son de JavaScript
node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));for(const[e,c]of Object.entries(r.conteos))console.log(`${e}: entran ${c.entran}, rechazadas ${c.rechazadas}, avisos ${c.avisos}`)' "$REPORTE" 2>/dev/null || true
echo "reporte: $REPORTE"
exit "$codigo"
```

- [x] **Step 6: Prueba de shell de `importar-remote.sh`**

`scripts/ops/tests/importar-remote.test.sh`: doble de `docker` en `PATH` (como `permisos.test.sh`) que, para `compose … run`, anota en un testigo el dueño de la carpeta montada (`stat -c %u` sobre la ruta de `-v`) y si `.ops.lock` está tomado (`flock -n` sobre él falla), imprime una línea de log de pino (`{"level":40,"msg":"aviso"}`) y luego `{"v":1,"runId":"r","conteos":{}}`, y sale con 3. Doble de `backup.sh` vía `OPS` copiado a un tmp. Comprueba:

1. Tras correr con `dry-run`, la carpeta de la corrida ya no existe; el reporte existe con modo 600 y es **solo** la línea `{"v":1,…}` (la del log salió por la salida de errores); no queda el `.salida`.
2. Durante el `docker compose run`, la carpeta era del uid `CONTENEDOR_UID` (la prueba pone `CONTENEDOR_UID=4242`) y `.ops.lock` estaba tomado.
3. Con un `docker` doble que sale con 1 sin imprimir nada, la carpeta también se borra, el script sale con 1 y dice «la corrida no dejó reporte».
4. En `apply`, si el doble de `backup.sh` falla, el `docker run` no se invoca: el doble escribe un archivo testigo y este no debe existir.
5. En `apply`, el doble de `backup.sh` toma `.ops.lock` con `flock -n` y falla si no puede: así se comprueba que el respaldo corre antes de que el script tome el candado.

Usar `IMPORT_ROOT="$tmp/imp"` y `CITAAGIL_ROOT="$tmp/srv"` con una instalación falsa `$tmp/srv/demo/.env`. La suite corre como root en el contenedor `bash:5`, así que `chown` funciona; sin `node` en ese contenedor, el script omite el resumen y la prueba no depende de él. El `flock` de BusyBox no tiene `-w`: en local, `docker run --rm -v "$PWD":/w -w /w bash:5 sh -c 'apk add -q util-linux && bash scripts/ops/tests/run.sh'` (en CI, Ubuntu ya trae el de util-linux).

- [x] **Step 7: `package.json`**

```json
"test:ops": "node --test scripts/ops/*.test.mjs && bash scripts/ops/tests/run.sh && bash scripts/import/tests/run.sh",
```

- [x] **Step 8: Verificar y commit**

Run: `pnpm test:ops` (en macOS, en el contenedor `bash:5` como indica `scripts/ops/tests/run.sh`; la prueba de `sql-a-csv` necesita Docker y se omite sin él). Luego, `shellcheck scripts/import/*.sh scripts/ops/importar-remote.sh` si está instalado.

```bash
git add scripts/import scripts/ops/importar-remote.sh scripts/ops/tests/importar-remote.test.sh package.json
git commit -m "feat(importador): conversión de SQL, subida y ejecución remota con borrado"
```

**Prueba manual del operador (no en CI, no se commitea nada):** correr `bash scripts/import/sql-a-csv.sh ~/Downloads/villanov_db.sql scripts/import/recetas/villanov /tmp/villa-csv` y después `pnpm cli import check --dir /tmp/villa-csv`. Revisar el reporte, anotar en el cierre solo los conteos y borrar `/tmp/villa-csv`.

---

### Task 10: documentación

**Requisitos:** AGENTS.md «Cierre», `docs/agent/playbook.md` → «Documentar una entrega».

**Files:**
- Create: `docs/funciones/importacion.md`, `docs/tecnica/importacion.md`, `docs/qa/casos/<siguiente-id>-importador.md` (seguir el formato de los casos que ya hay en `docs/qa/casos/`)
- Modify: `docs/tecnica/operacion.md`, `docs/funciones/clientes.md`, `docs/funciones/README.md`, `docs/tecnica/README.md`, `docs/README.md`, `docs/qa/permisos.md` (acción `system.import`)

- [ ] **Step 1:** `docs/funciones/importacion.md`: las reglas de §4 del diseño en lenguaje llano.
  - Qué entra.
  - Cómo se decide el estado.
  - Qué pasa con abonos, gastos, clientes sin teléfono, choques y comisiones.
  - Qué no entra.

  Cita D-30 y el diseño. No copia fórmulas. Etiqueta de estado según `docs/status.md` (`En construcción` hasta el merge).
- [ ] **Step 2:** `docs/tecnica/importacion.md`:
  - Formato canónico (tabla de §2).
  - Mapa (ejemplo y reglas).
  - Cómo escribir una receta SQL (con `villanov` como ejemplo).
  - Que `fila` es el número de registro.
  - `import_records` y su guardia.
  - Módulos y caso de uso.
  - Códigos de salida.
- [ ] **Step 3:** `docs/tecnica/operacion.md`: sección «Importar datos de un sistema anterior» con:
  - el paso a paso de §1.1 con los comandos exactos;
  - dónde queda el reporte;
  - volver atrás con `restore.sh`;
  - **borrar los archivos de la Mac a los 30 días como máximo**;
  - que la consola no lo lanza.
- [ ] **Step 4:** `docs/funciones/clientes.md`: cliente importado sin teléfono. `docs/qa/permisos.md`: `system.import` solo para `cli:import`. Caso QA: importar el juego ficticio en una instalación nueva y revisar Calendario, Cobros (incluida la cola con el abono por revisar), Reportes y la ficha del cliente sin teléfono.
- [ ] **Step 5:** Enlaces en los README. Run: `pnpm docs:check` → `docs:check OK`.
- [ ] **Step 6: Commit**

```bash
git add docs
git commit -m "docs(importador): reglas, formato, operación y caso de QA"
```

---

### Task 11: verificación final y cierre (coordinador)

- [ ] **Step 1:** Puerta completa en la rama:

```bash
pnpm check:versions
pnpm typecheck
pnpm lint
pnpm test
pnpm test:db
pnpm build
pnpm test:ops
pnpm docs:check
pnpm exec prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --shadow-database-url "$TEST_DATABASE_URL" --exit-code
```

Todas en verde. Anotar comando y resultado exactos.

- [ ] **Step 2:** Revisar que la revisión renderizada de la Task 8 esté hecha (390 y 1280) y que la prueba manual de la receta `villanov` se haya corrido. Del cierre solo pasan conteos, nunca datos.
- [ ] **Step 3:** Revisión de rama (`requesting-code-review`) con foco en:
  - que el reporte y la bitácora no llevan datos personales;
  - que ninguna escritura de importación sale de su módulo;
  - que no se crea `CommissionEntry` ni `IssuedDocument`;
  - la guardia «antes de operar»;
  - el borrado de archivos en `importar-remote.sh`.
- [ ] **Step 4:** Registrar el cierre en `docs/status.md` con la plantilla:
  - qué está implementado y qué verificado;
  - las pruebas ejecutadas;
  - las desviaciones respecto al diseño;
  - que la entrega es MENOR (**1.1.0**) por la migración.
- [ ] **Step 5:** Commit, PR y merge solo cuando el usuario lo pida (`docs/agent/playbook.md` → «Publicar y desplegar»).
