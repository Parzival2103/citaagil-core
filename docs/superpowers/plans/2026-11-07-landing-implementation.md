# Página pública de cada instalación (landing) — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que `/` de cada instalación muestre, sin sesión, la página pública del salón: carrusel, consulta de disponibilidad fecha por fecha con sugerencias, espacios, paquetes, amenidades, reservas, galería, mapa y WhatsApp. El operador carga el contenido con `pnpm cli landing load`. Sin contenido publicado, `/` sigue llevando al login.

**Architecture:** una fila `landing` guarda el contenido en JSON (Zod) y las fotos van en WebP en `FILES_DIR/landing/`. El módulo `landing` lee y publica. `scheduling` aporta los estados del día y la función pura de sugerencias. El caso de uso `public-availability` y dos Route Handlers públicos (`/api/disponibilidad`, `/api/publico/fotos/[nombre]`) completan la lectura. La página es un Server Component con islas de cliente para el carrusel, la consulta y la galería. Es la única lectura sin sesión de la app (D-31).

**Tech Stack:** Next 16.4.2 (App Router, `cacheComponents: true`), Prisma 7.10.0 exacto, Zod, `sharp` 0.35.5 (ya instalado), Tailwind con los tokens de la app, Vitest (`unit` y `db`), Playwright. Sin dependencias npm nuevas.

**Spec:** `docs/superpowers/specs/2026-11-07-landing-design.md` (aprobado el 2026-11-07). Spec de producto: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`, con los parches de la §9 del diseño (Task 0). Se leen los dos antes de empezar. Para cualquier API de Next se lee primero la guía en `node_modules/next/dist/docs/` (AGENTS.md).

**Requisitos y criterios:** R-18 → CA-29 (parche). También aplican D-24 (en todos los planes), D-25 (UI), I-02, I-10, D-14 y D-31.

## Global Constraints

- Se ejecuta **después de publicar la 1.0.0**. La rama sale de `main` actualizado (`git fetch && git switch -c cursor/landing origin/main`).
- Prisma `7.10.0` exacto. **Una sola migración** (Task 1), hecha por el integrador.
- Sin dependencias npm nuevas. El carrusel y la galería se hacen con CSS y React.
- Tiempo solo con `src/lib/time.ts` y `src/lib/calendar-format.ts`; zona = `Company.timeZone`.
- Dinero en `bigint` centavos (`parseMoney`), guardado en JSON como cadena y mostrado con el formato de la app.
- Las respuestas públicas solo llevan las claves permitidas de la §1.3 del diseño. Nunca clientes, eventos, importes, usuarios, estados de evento ni conteos.
- Sin cookies, analítica ni registro de visitantes. Los límites por IP viven solo en memoria.
- UI en español, tokens semánticos (sin hex de marca en componentes), táctil ≥ 44 px, estados con texto además de color (D-25).
- Actor de carga: `systemCtx('cli:landing', operador)`, acción `system.landing`.
- Commits `feat|test|docs(landing): …` al final de cada tarea. Sin push ni PR salvo que el usuario lo pida.
- Terminado de cada tarea: su prueba en verde + `pnpm typecheck` + `pnpm lint`. Al final, además, `pnpm test`, `pnpm test:db`, `pnpm build`, `pnpm test:e2e`, `pnpm test:ops` y `pnpm docs:check`.

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `prisma/schema.prisma`, `prisma/migrations/<ts>_landing/migration.sql` | Modelo `Landing` (una fila) |
| `src/lib/authz.ts` | Acción `system.landing` |
| `src/lib/calendar-format.ts` | `weekdayIndex(date)` (0 = domingo) |
| `src/modules/landing/schemas.ts` | Esquema de entrada (`contenido.json`) y esquema guardado |
| `src/modules/landing/photos.ts` | Recodificar, nombrar, escribir, leer y podar fotos |
| `src/modules/landing/queries.ts` | `getPublished()` sin ctx: contenido + empresa + salones visibles |
| `src/modules/landing/service.ts` | `publish` / `unpublish` con auditoría |
| `src/modules/landing/domain/whatsapp.ts` | Enlace `wa.me` con plantilla |
| `src/modules/scheduling/domain/sugerencias.ts` | `estadosDelDia`, `sugerir` (puras) |
| `src/modules/scheduling/queries.ts` | `publicDayStates` |
| `src/lib/limits.ts` | `ipKey(headers)` |
| `src/usecases/public-availability.ts` | Validación, límite y respuesta |
| `src/usecases/landing-load.ts` | Leer carpeta, validar, recodificar y publicar |
| `src/app/api/disponibilidad/route.ts`, `src/app/api/publico/fotos/[nombre]/route.ts` | Rutas públicas |
| `src/cli/commands/landing.ts`, `src/cli/index.ts` | `landing load|unpublish|status` |
| `src/app/page.tsx`, `src/app/robots.ts`, `src/components/landing/*` | La página |
| `scripts/ops/landing.sh`, `scripts/ops/landing-remote.sh`, `scripts/ops/tests/landing-remote.test.sh` | Carga desde la Mac |
| `tests/fixtures/landing/` | Contenido y fotos de ejemplo, sintéticos |
| `docs/…` | Funciones, técnica, operación, QA y producto |

---

### Task 0: parches al spec y decisión D-31 (coordinador)

**Files:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`, `docs/decisions.md`, `docs/status.md`

- [ ] **Step 1:** Aplicar los ocho puntos de la §9 del diseño como la siguiente revisión libre del spec: r17, o r18 si el importador aplicó antes su r16/r17. Agregar la fila al historial.
- [ ] **Step 2:** Agregar la fila D-31 a `docs/decisions.md`.
- [ ] **Step 3:** `pnpm docs:check` → `docs:check OK`.
- [ ] **Step 4:** Anotar en `docs/status.md` que empieza la entrega, con la rama y la punta de `main`.
- [ ] **Step 5:** Commit `docs(spec): página pública por instalación (D-31)`.

---

### Task 1: tabla `landing`, acción `system.landing` y esquemas del contenido

**Requisitos:** diseño §1.2, §2.2; D-31; R-18.

**Files:**
- Modify: `prisma/schema.prisma`; Create: `prisma/migrations/<ts>_landing/migration.sql`
- Modify: `src/lib/authz.ts`
- Create: `src/modules/landing/schemas.ts`
- Test: `tests/unit/landing-schemas.test.ts`, `tests/unit/authz.test.ts` (agregar caso)

**Interfaces:**
- Produces:

```ts
export const DIAS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'] as const // índice = weekdayIndex
export type Dia = (typeof DIAS)[number]
export const landingInputSchema: z.ZodType            // contenido.json
export type LandingInput = z.output<typeof landingInputSchema>
export type FotoGuardada = { id: string; alt: string; ancho: number; alto: number } // ancho/alto de la versión 1600
export const landingStoredSchema: z.ZodType            // lo que se guarda en `landing.content`
export type LandingContent = {
  version: 1
  titulo: string; subtitulo: string | null; etiqueta: string | null
  whatsapp: string // 10 dígitos
  mensajeWhatsapp: string | null
  carrusel: FotoGuardada[]
  salones: { venueId: string; descripcion: string | null; foto: FotoGuardada | null }[]
  disponibilidad: { dias: Dia[]; sugerencias: number; semanas: number }
  paquetes: { nota: string | null; extras: string | null; items: { titulo: string; desde: string | null /* centavos */; detalle: string | null; incluye: string[] }[] }
  amenidades: { items: string[]; nota: string | null }
  reservas: string[]
  galeria: FotoGuardada[]
  ubicacion: { texto: string | null; consulta: string } | null
  cierre: { titulo: string; texto: string | null } | null
  descripcion: string | null
}
```

- [ ] **Step 1: Escribir las pruebas que fallan**

`tests/unit/landing-schemas.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { landingInputSchema, landingStoredSchema } from '@/modules/landing/schemas'

const foto = (archivo = 'fotos/a.jpg') => ({ archivo, alt: 'Jardín de día' })
const minimo = {
  version: 1,
  titulo: 'Tu evento',
  carrusel: [foto()],
  salones: [{ nombre: 'Jardín' }],
}

describe('landingInputSchema', () => {
  it('acepta el mínimo y completa los valores por defecto', () => {
    const r = landingInputSchema.parse(minimo)
    expect(r.disponibilidad).toEqual({ dias: ['vie', 'sab', 'dom'], sugerencias: 5, semanas: 4 })
    expect(r.paquetes.items).toEqual([])
    expect(r.galeria).toEqual([])
  })
  it('rechaza otra versión, título corto y carrusel vacío o con más de 8', () => {
    expect(landingInputSchema.safeParse({ ...minimo, version: 2 }).success).toBe(false)
    expect(landingInputSchema.safeParse({ ...minimo, titulo: 'Ab' }).success).toBe(false)
    expect(landingInputSchema.safeParse({ ...minimo, carrusel: [] }).success).toBe(false)
    expect(landingInputSchema.safeParse({ ...minimo, carrusel: Array(9).fill(foto()) }).success).toBe(false)
  })
  it('rechaza rutas con .., absolutas y alt corto', () => {
    expect(landingInputSchema.safeParse({ ...minimo, carrusel: [foto('../x.jpg')] }).success).toBe(false)
    expect(landingInputSchema.safeParse({ ...minimo, carrusel: [foto('/etc/x.jpg')] }).success).toBe(false)
    expect(landingInputSchema.safeParse({ ...minimo, carrusel: [{ archivo: 'a.jpg', alt: 'x' }] }).success).toBe(false)
  })
  it('desde en pesos pasa a centavos como cadena; inválido rechaza', () => {
    const r = landingInputSchema.parse({ ...minimo, paquetes: { items: [{ titulo: '50 personas', desde: '10,000' }] } })
    expect(r.paquetes.items[0]!.desde).toBe('1000000')
    expect(landingInputSchema.safeParse({ ...minimo, paquetes: { items: [{ titulo: 'x', desde: 'diez' }] } }).success).toBe(false)
  })
  it('días válidos y topes de sugerencias y semanas', () => {
    expect(landingInputSchema.safeParse({ ...minimo, disponibilidad: { dias: ['sabado'] } }).success).toBe(false)
    expect(landingInputSchema.safeParse({ ...minimo, disponibilidad: { sugerencias: 11 } }).success).toBe(false)
    expect(landingInputSchema.safeParse({ ...minimo, disponibilidad: { semanas: 9 } }).success).toBe(false)
  })
})

describe('landingStoredSchema', () => {
  it('lee de vuelta un contenido guardado', () => {
    const guardado = {
      version: 1, titulo: 'Tu evento', subtitulo: null, etiqueta: null, whatsapp: '6641234567', mensajeWhatsapp: null,
      carrusel: [{ id: 'a'.repeat(16), alt: 'Jardín de día', ancho: 1600, alto: 900 }],
      salones: [{ venueId: 'v1', descripcion: null, foto: null }],
      disponibilidad: { dias: ['sab'], sugerencias: 5, semanas: 4 },
      paquetes: { nota: null, extras: null, items: [] }, amenidades: { items: [], nota: null },
      reservas: [], galeria: [], ubicacion: null, cierre: null, descripcion: null,
    }
    expect(landingStoredSchema.parse(guardado)).toEqual(guardado)
  })
})
```

En `tests/unit/authz.test.ts`:

```ts
  it('system.landing solo para el actor de sistema', () => {
    expect(can(systemCtx('cli:landing', 'ana'), 'system.landing')).toBe(true)
    expect(can({ actor: { kind: 'user', id: 'u', role: 'OWNER', name: 'P' }, venueIds: 'ALL' }, 'system.landing')).toBe(false)
  })
```

- [ ] **Step 2: Correr y ver que fallan**

Run: `pnpm test -- tests/unit/landing-schemas.test.ts tests/unit/authz.test.ts` → FAIL (módulo y acción no existen).

- [ ] **Step 3: Modelo y migración**

En `prisma/schema.prisma`, tras `Settings`:

```prisma
// ---------- Página pública (D-31): una fila; contenido validado por `modules/landing/schemas.ts` ----------
model Landing {
  id            Int       @id @default(1)
  schemaVersion Int       @map("schema_version")
  content       Json
  publishedAt   DateTime? @map("published_at")
  updatedAt     DateTime  @updatedAt @map("updated_at")

  @@map("landing")
}
```

Run: `pnpm db:up && pnpm exec prisma migrate dev --create-only --name landing`. Al final del SQL generado agregar `ALTER TABLE "landing" ADD CONSTRAINT "landing_single_row" CHECK (id = 1);` y luego correr `pnpm db:migrate && pnpm db:generate`.

- [ ] **Step 4: Acción.** `| 'system.landing'` en `Action` y `'system.landing',` en `SYSTEM` de `src/lib/authz.ts`.

- [ ] **Step 5: `src/modules/landing/schemas.ts`**

```ts
import { z } from 'zod'
import { parseMoney } from '@/lib/money'

export const DIAS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'] as const
export type Dia = (typeof DIAS)[number]

const texto = (min: number, max: number) => z.string().trim().min(min).max(max)
const opcional = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null))
// Relativa a la carpeta, sin `..` ni ruta absoluta.
const archivo = z.string().regex(/^(?!\/)(?!.*(^|\/)\.\.(\/|$))[\w\-./ ]+\.(jpe?g|png|webp)$/i, 'archivo: ruta relativa a jpg, png o webp')
const fotoEntrada = z.object({ archivo, alt: texto(3, 120) })
const pesos = z.string().transform((v, ctx) => {
  try { return parseMoney(v).toString() } catch { ctx.addIssue({ code: 'custom', message: 'desde: importe inválido' }); return z.NEVER }
})

export const landingInputSchema = z.object({
  version: z.literal(1),
  titulo: texto(3, 80),
  subtitulo: opcional(160),
  etiqueta: opcional(60),
  whatsapp: z.string().trim().optional(),
  mensajeWhatsapp: opcional(300),
  carrusel: z.array(fotoEntrada).min(1).max(8),
  salones: z.array(z.object({ nombre: texto(1, 120), descripcion: opcional(200), foto: fotoEntrada.optional() })).min(1),
  disponibilidad: z.object({
    dias: z.array(z.enum(DIAS)).default(['vie', 'sab', 'dom']),
    sugerencias: z.number().int().min(1).max(10).default(5),
    semanas: z.number().int().min(1).max(8).default(4),
  }).default({ dias: ['vie', 'sab', 'dom'], sugerencias: 5, semanas: 4 }),
  paquetes: z.object({
    nota: opcional(300),
    extras: opcional(300),
    items: z.array(z.object({
      titulo: texto(1, 60),
      desde: pesos.optional().transform((v) => v ?? null),
      detalle: opcional(120),
      incluye: z.array(texto(1, 80)).max(12).default([]),
    })).max(12).default([]),
  }).default({ nota: null, extras: null, items: [] }),
  amenidades: z.object({ items: z.array(texto(1, 80)).max(24).default([]), nota: opcional(300) }).default({ items: [], nota: null }),
  reservas: z.array(texto(1, 160)).max(10).default([]),
  galeria: z.array(fotoEntrada).max(24).default([]),
  ubicacion: z.object({ texto: opcional(300), consulta: texto(3, 200) }).optional().transform((v) => v ?? null),
  cierre: z.object({ titulo: texto(1, 80), texto: opcional(300) }).optional().transform((v) => v ?? null),
  descripcion: opcional(160),
})
export type LandingInput = z.output<typeof landingInputSchema>

const fotoGuardada = z.object({ id: z.string().regex(/^[a-f0-9]{16}$/), alt: z.string(), ancho: z.number().int().positive(), alto: z.number().int().positive() })
export type FotoGuardada = z.output<typeof fotoGuardada>

export const landingStoredSchema = z.object({
  version: z.literal(1),
  titulo: z.string(), subtitulo: z.string().nullable(), etiqueta: z.string().nullable(),
  whatsapp: z.string().regex(/^\d{10}$/), mensajeWhatsapp: z.string().nullable(),
  carrusel: z.array(fotoGuardada).min(1),
  salones: z.array(z.object({ venueId: z.string(), descripcion: z.string().nullable(), foto: fotoGuardada.nullable() })).min(1),
  disponibilidad: z.object({ dias: z.array(z.enum(DIAS)), sugerencias: z.number().int(), semanas: z.number().int() }),
  paquetes: z.object({ nota: z.string().nullable(), extras: z.string().nullable(), items: z.array(z.object({ titulo: z.string(), desde: z.string().regex(/^\d+$/).nullable(), detalle: z.string().nullable(), incluye: z.array(z.string()) })) }),
  amenidades: z.object({ items: z.array(z.string()), nota: z.string().nullable() }),
  reservas: z.array(z.string()),
  galeria: z.array(fotoGuardada),
  ubicacion: z.object({ texto: z.string().nullable(), consulta: z.string() }).nullable(),
  cierre: z.object({ titulo: z.string(), texto: z.string().nullable() }).nullable(),
  descripcion: z.string().nullable(),
})
export type LandingContent = z.output<typeof landingStoredSchema>
```

Si la prueba de `desde: '10,000'` no pasa por el orden de `optional` y `transform`, ajustar el esquema hasta que la prueba quede en verde sin cambiarla. `parseMoney('10,000')` devuelve `1_000_000n`.

- [ ] **Step 6: Correr las pruebas**

Run: `pnpm test -- tests/unit/landing-schemas.test.ts tests/unit/authz.test.ts` → PASS. Después, `pnpm typecheck && pnpm lint`.

- [ ] **Step 7: Commit**

```bash
git add prisma src/lib/authz.ts src/modules/landing/schemas.ts tests/unit/landing-schemas.test.ts tests/unit/authz.test.ts
git commit -m "feat(landing): tabla landing, acción system.landing y esquemas del contenido"
```

---

### Task 2: dominio puro (estados del día, sugerencias y WhatsApp)

**Requisitos:** diseño §3.1, §3.2, §3.5; I-02; D-14; CA-29.

**Files:**
- Modify: `src/lib/calendar-format.ts` (agregar `weekdayIndex`)
- Create: `src/modules/scheduling/domain/sugerencias.ts`, `src/modules/landing/domain/whatsapp.ts`
- Test: `tests/unit/sugerencias.test.ts`, `tests/unit/landing-whatsapp.test.ts`

**Interfaces:**
- Produces:

```ts
// calendar-format.ts
export function weekdayIndex(date: LocalDate): number // 0 = domingo … 6 = sábado
// scheduling/domain/sugerencias.ts
export type EstadoDia = 'ocupado' | 'parcial'
export function estadosDelDia(p: {
  modo: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'; desde: LocalDate; hasta: LocalDate; timeZone: string
  eventos: { eventDate: LocalDate }[]                    // HOLD/CONFIRMED/COMPLETED del salón en el rango
  periodos: { start: Date; end: Date; kind: 'EVENT' | 'ADMIN_BLOCK' }[] // ocupaciones que tocan el rango
}): Map<LocalDate, EstadoDia>
export function sugerir(p: {
  fecha: LocalDate; hoy: LocalDate; estados: Map<LocalDate, EstadoDia>
  dias: readonly number[] /* weekdayIndex permitidos */; cantidad: number; semanas: number
}): { estado: 'disponible' | EstadoDia; sugerencias: LocalDate[] }
// landing/domain/whatsapp.ts
export const MENSAJE_POR_DEFECTO = 'Hola, me gustaría información[ sobre {salon}][ para el {fecha}][ del paquete {paquete}].'
export function mensajeWhatsapp(plantilla: string | null, v: { fecha?: string; salon?: string; paquete?: string }): string
export function enlaceWhatsapp(telefono10: string, mensaje: string): string // https://wa.me/52…?text=…
```

- [ ] **Step 1: Escribir las pruebas que fallan**

`tests/unit/sugerencias.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { weekdayIndex } from '@/lib/calendar-format'
import { localToInstant } from '@/lib/time'
import { estadosDelDia, sugerir } from '@/modules/scheduling/domain/sugerencias'

const TZ = 'America/Tijuana'
const at = (d: string, t: string) => localToInstant(d, t, TZ)

describe('weekdayIndex', () => {
  it('2026-11-07 es sábado (6) y 2026-11-08 domingo (0)', () => {
    expect(weekdayIndex('2026-11-07')).toBe(6)
    expect(weekdayIndex('2026-11-08')).toBe(0)
  })
})

describe('estadosDelDia', () => {
  it('día completo: el evento ocupa su fecha y su limpieza no ocupa el día siguiente', () => {
    const m = estadosDelDia({
      modo: 'FULL_DAY', desde: '2026-11-01', hasta: '2026-11-30', timeZone: TZ,
      eventos: [{ eventDate: '2026-11-14' }],
      periodos: [{ kind: 'EVENT', start: at('2026-11-14', '00:00'), end: at('2026-11-15', '02:00') }],
    })
    expect(m.get('2026-11-14')).toBe('ocupado')
    expect(m.has('2026-11-15')).toBe(false)
  })
  it('día completo: un bloqueo de unas horas ocupa los días que toca', () => {
    const m = estadosDelDia({
      modo: 'FULL_DAY', desde: '2026-11-01', hasta: '2026-11-30', timeZone: TZ, eventos: [],
      periodos: [{ kind: 'ADMIN_BLOCK', start: at('2026-11-20', '09:00'), end: at('2026-11-20', '12:00') }],
    })
    expect(m.get('2026-11-20')).toBe('ocupado')
  })
  it('por horario: parcial si cubre parte, ocupado si cubre todo el día local', () => {
    const m = estadosDelDia({
      modo: 'TIME_RANGE', desde: '2026-11-01', hasta: '2026-11-30', timeZone: TZ,
      eventos: [{ eventDate: '2026-11-14' }],
      periodos: [
        { kind: 'EVENT', start: at('2026-11-14', '14:00'), end: at('2026-11-15', '01:00') },
        { kind: 'ADMIN_BLOCK', start: at('2026-11-21', '00:00'), end: at('2026-11-22', '00:00') },
      ],
    })
    expect(m.get('2026-11-14')).toBe('parcial')
    expect(m.get('2026-11-15')).toBe('parcial')
    expect(m.get('2026-11-21')).toBe('ocupado')
  })
})

describe('sugerir', () => {
  const vsd = [5, 6, 0]
  it('disponible no sugiere', () => {
    expect(sugerir({ fecha: '2026-11-14', hoy: '2026-11-07', estados: new Map(), dias: vsd, cantidad: 5, semanas: 4 }))
      .toEqual({ estado: 'disponible', sugerencias: [] })
  })
  it('ocupado: libres de vie-sáb-dom por cercanía, empate al anterior, nunca antes de hoy', () => {
    const estados = new Map([['2026-11-14', 'ocupado' as const], ['2026-11-13', 'ocupado' as const]])
    const r = sugerir({ fecha: '2026-11-14', hoy: '2026-11-07', estados, dias: vsd, cantidad: 5, semanas: 4 })
    expect(r.estado).toBe('ocupado')
    expect(r.sugerencias).toEqual(['2026-11-15', '2026-11-08', '2026-11-20', '2026-11-07', '2026-11-21'])
  })
  it('sin candidatos devuelve vacío', () => {
    const estados = new Map<string, 'ocupado'>()
    for (let d = 1; d <= 30; d += 1) estados.set(`2026-11-${String(d).padStart(2, '0')}`, 'ocupado')
    expect(sugerir({ fecha: '2026-11-14', hoy: '2026-11-07', estados, dias: vsd, cantidad: 5, semanas: 1 }).sugerencias).toEqual([])
  })
})
```

(Cómo salen: el 14 está ocupado y solo valen viernes, sábado y domingo. A distancia 1 están el 13, que está ocupado, y el 15; a distancia 6, el 8 y el 20, primero el anterior; a distancia 7, el 7 y el 21. Queda 15, 8, 20, 7, 21.)

`tests/unit/landing-whatsapp.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { enlaceWhatsapp, MENSAJE_POR_DEFECTO, mensajeWhatsapp } from '@/modules/landing/domain/whatsapp'

describe('WhatsApp', () => {
  it('tramos con marcador sin valor se quitan enteros', () => {
    expect(mensajeWhatsapp(null, {})).toBe('Hola, me gustaría información.')
    expect(mensajeWhatsapp(null, { salon: 'Jardín', fecha: 'sábado 14 de noviembre' }))
      .toBe('Hola, me gustaría información sobre Jardín para el sábado 14 de noviembre.')
    expect(mensajeWhatsapp('Quiero el {paquete}, {fecha}', { paquete: '50 personas' })).toBe('Quiero el 50 personas, ')
  })
  it('el enlace lleva 52 y el texto codificado', () => {
    expect(enlaceWhatsapp('6641234567', 'Hola & adiós')).toBe('https://wa.me/526641234567?text=Hola%20%26%20adi%C3%B3s')
  })
  it('el mensaje por defecto existe', () => {
    expect(MENSAJE_POR_DEFECTO).toContain('{fecha}')
  })
})
```

- [ ] **Step 2: Correr y ver que fallan**

Run: `pnpm test -- tests/unit/sugerencias.test.ts tests/unit/landing-whatsapp.test.ts` → FAIL.

- [ ] **Step 3: `weekdayIndex` en `src/lib/calendar-format.ts`**, con la misma técnica que `weekdayOf` (ya usa `Date.UTC`, sin zona):

```ts
/** 0 = domingo … 6 = sábado, de una fecha local. */
export function weekdayIndex(date: LocalDate): number {
  const { year, month, day } = parts(date)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}
```

- [ ] **Step 4: `src/modules/scheduling/domain/sugerencias.ts`**

```ts
import { weekdayIndex } from '@/lib/calendar-format'
import { addLocalDays, startOfLocalDay, type LocalDate } from '@/lib/time'
import { localDatesCovered } from '../period'

export type EstadoDia = 'ocupado' | 'parcial'

export function estadosDelDia(p: {
  modo: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'; desde: LocalDate; hasta: LocalDate; timeZone: string
  eventos: { eventDate: LocalDate }[]
  periodos: { start: Date; end: Date; kind: 'EVENT' | 'ADMIN_BLOCK' }[]
}): Map<LocalDate, EstadoDia> {
  const m = new Map<LocalDate, EstadoDia>()
  const enRango = (d: LocalDate) => d >= p.desde && d <= p.hasta
  if (p.modo !== 'TIME_RANGE') {
    // §8.5: por fecha del evento; la limpieza que pasa al día siguiente no ocupa.
    for (const e of p.eventos) if (enRango(e.eventDate)) m.set(e.eventDate, 'ocupado')
    for (const b of p.periodos.filter((x) => x.kind === 'ADMIN_BLOCK'))
      for (const d of localDatesCovered(b, p.timeZone)) if (enRango(d)) m.set(d, 'ocupado')
    return m
  }
  for (let d = p.desde; d <= p.hasta; d = addLocalDays(d, 1)) {
    const ini = startOfLocalDay(d, p.timeZone).getTime()
    const fin = startOfLocalDay(addLocalDays(d, 1), p.timeZone).getTime()
    const tramos = p.periodos
      .map((x) => [Math.max(ini, x.start.getTime()), Math.min(fin, x.end.getTime())] as const)
      .filter(([a, b]) => a < b)
      .sort((x, y) => x[0] - y[0])
    if (tramos.length === 0) continue
    let cubierto = 0
    let [a, b] = tramos[0]!
    for (const [x, y] of tramos.slice(1)) {
      if (x <= b) b = Math.max(b, y)
      else { cubierto += b - a; [a, b] = [x, y] }
    }
    cubierto += b - a
    m.set(d, cubierto >= fin - ini ? 'ocupado' : 'parcial')
  }
  return m
}

export function sugerir(p: {
  fecha: LocalDate; hoy: LocalDate; estados: Map<LocalDate, EstadoDia>
  dias: readonly number[]; cantidad: number; semanas: number
}): { estado: 'disponible' | EstadoDia; sugerencias: LocalDate[] } {
  const estado = p.estados.get(p.fecha)
  if (!estado) return { estado: 'disponible', sugerencias: [] }
  const out: LocalDate[] = []
  // Distancia 1, 2, …: primero el anterior y luego el posterior (empate al anterior).
  for (let k = 1; k <= 7 * p.semanas && out.length < p.cantidad; k += 1) {
    for (const d of [addLocalDays(p.fecha, -k), addLocalDays(p.fecha, k)]) {
      if (out.length >= p.cantidad) break
      if (d < p.hoy) continue
      if (!p.dias.includes(weekdayIndex(d))) continue
      if (p.estados.has(d)) continue
      out.push(d)
    }
  }
  return { estado, sugerencias: out }
}
```

- [ ] **Step 5: `src/modules/landing/domain/whatsapp.ts`**

```ts
export const MENSAJE_POR_DEFECTO =
  'Hola, me gustaría información[ sobre {salon}][ para el {fecha}][ del paquete {paquete}].'

type Valores = { fecha?: string; salon?: string; paquete?: string }

/** Diseño §3.5: un tramo `[ … ]` con un marcador vacío se quita entero; un marcador suelto vacío se quita. */
export function mensajeWhatsapp(plantilla: string | null, v: Valores): string {
  const llenar = (t: string) => t.replace(/\{(fecha|salon|paquete)\}/g, (_, k: keyof Valores) => v[k] ?? '')
  const conTramos = (plantilla ?? MENSAJE_POR_DEFECTO).replace(/\[([^\]]*)\]/g, (_, tramo: string) => {
    const marcas = [...tramo.matchAll(/\{(fecha|salon|paquete)\}/g)].map((m) => m[1] as keyof Valores)
    return marcas.every((k) => v[k]) ? tramo : ''
  })
  return llenar(conTramos)
}

export function enlaceWhatsapp(telefono10: string, mensaje: string): string {
  return `https://wa.me/52${telefono10}?text=${encodeURIComponent(mensaje)}`
}
```

- [ ] **Step 6: Correr las pruebas.** Run: `pnpm test -- tests/unit/sugerencias.test.ts tests/unit/landing-whatsapp.test.ts` → PASS, y después `pnpm typecheck && pnpm lint`.

- [ ] **Step 7: Commit**

```bash
git add src/lib/calendar-format.ts src/modules/scheduling/domain/sugerencias.ts src/modules/landing/domain tests/unit/sugerencias.test.ts tests/unit/landing-whatsapp.test.ts
git commit -m "feat(landing): estados del día, sugerencias y enlaces de WhatsApp"
```

---

### Task 3: fotos y módulo `landing` (lectura pública, publicar, despublicar)

**Requisitos:** diseño §1.3, §2.3, §5; I-10; D-31.

**Files:**
- Create: `src/modules/landing/photos.ts`, `src/modules/landing/queries.ts`, `src/modules/landing/service.ts`
- Test: `tests/db/landing-module.test.ts`

**Interfaces:**
- Consumes: `LandingContent`, `FotoGuardada` (Task 1); `audit.record`; `createSemaphore`.
- Produces:

```ts
// photos.ts
export const LANDING_DIR = 'landing'
export const FOTO_NOMBRE = /^([a-f0-9]{16})-(800|1600)\.webp$/
export type FotoPreparada = { id: string; v800: Uint8Array; v1600: Uint8Array; ancho: number; alto: number }
export async function prepararFoto(bytes: Uint8Array, nombre: string): Promise<FotoPreparada> // lanza ValidationError con `nombre`
export async function escribirFotos(root: string, fotos: FotoPreparada[]): Promise<void>      // no reescribe las que existen
export async function leerFoto(root: string, nombre: string): Promise<Uint8Array | null>      // null si no cumple FOTO_NOMBRE o no existe
export async function podarFotos(root: string, usadas: ReadonlySet<string>): Promise<number>  // borra ids no usados; devuelve cuántos
export function idsUsados(c: LandingContent): Set<string>
// queries.ts
export type LandingPublica = {
  content: LandingContent
  company: { name: string; logoPath: string | null; phone: string | null; email: string | null; address: string | null }
  salones: { id: string; name: string; capacity: number; occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'; descripcion: string | null; foto: FotoGuardada | null }[]
}
export const landingQueries: { getPublished(): Promise<LandingPublica | null>; status(): Promise<{ publicado: boolean; actualizado: string | null; fotos: number; salones: number }> }
// service.ts
export const landingService: {
  publish(ctx: Ctx, content: LandingContent): Promise<void>
  unpublish(ctx: Ctx): Promise<void>
}
```

`getPublished()` devuelve `null` si no hay fila, si `publishedAt` es nulo o si el JSON no pasa `landingStoredSchema` (se registra un aviso en el log). Los salones archivados se quitan de la lista; si no queda ninguno, devuelve `null`.

- [ ] **Step 1: Escribir las pruebas que fallan**

`tests/db/landing-module.test.ts`:

```ts
import { mkdtemp, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { escribirFotos, idsUsados, leerFoto, podarFotos, prepararFoto } from '@/modules/landing/photos'
import { landingQueries } from '@/modules/landing/queries'
import { landingService } from '@/modules/landing/service'
import type { LandingContent } from '@/modules/landing/schemas'
import { owner, resetScheduling, seedVenue } from '../helpers/scheduling-seed'

const sys = systemCtx('cli:landing', 'ana')
const jpegConExif = () =>
  sharp({ create: { width: 2400, height: 1200, channels: 3, background: { r: 30, g: 120, b: 60 } } })
    .jpeg().withMetadata({ exif: { IFD0: { Copyright: 'secreto' } } }).toBuffer()

const contenido = (venueId: string, fotoId: string): LandingContent => ({
  version: 1, titulo: 'Tu evento', subtitulo: null, etiqueta: null, whatsapp: '6641234567', mensajeWhatsapp: null,
  carrusel: [{ id: fotoId, alt: 'Jardín', ancho: 1600, alto: 800 }],
  salones: [{ venueId, descripcion: 'Con alberca', foto: null }],
  disponibilidad: { dias: ['vie', 'sab', 'dom'], sugerencias: 5, semanas: 4 },
  paquetes: { nota: null, extras: null, items: [] }, amenidades: { items: [], nota: null },
  reservas: [], galeria: [], ubicacion: null, cierre: null, descripcion: null,
})

describe('fotos del landing', () => {
  it('recodifica a WebP 800/1600 sin metadatos y nombra por hash', async () => {
    const f = await prepararFoto(new Uint8Array(await jpegConExif()), 'jardin.jpg')
    expect(f.id).toMatch(/^[a-f0-9]{16}$/)
    expect([f.ancho, f.alto]).toEqual([1600, 800])
    const meta = await sharp(f.v800).metadata()
    expect(meta.format).toBe('webp')
    expect(meta.width).toBe(800)
    expect(meta.exif).toBeUndefined()
  })
  it('rechaza lo que no es imagen, con el nombre', async () => {
    await expect(prepararFoto(new TextEncoder().encode('hola'), 'malo.jpg')).rejects.toThrow(/malo\.jpg/)
  })
  it('escribe, lee por nombre válido y poda lo que no se usa', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'landing-'))
    const a = await prepararFoto(new Uint8Array(await jpegConExif()), 'a.jpg')
    await escribirFotos(root, [a])
    expect(await leerFoto(root, `${a.id}-800.webp`)).not.toBeNull()
    expect(await leerFoto(root, '../secreto')).toBeNull()
    expect(await leerFoto(root, `${a.id}-800.png`)).toBeNull()
    expect(await podarFotos(root, new Set())).toBe(1)
    expect(await readdir(path.join(root, 'landing'))).toEqual([])
  })
})

describe('módulo landing', () => {
  beforeEach(resetScheduling)

  it('sin fila o sin publicar: null', async () => {
    expect(await landingQueries.getPublished()).toBeNull()
  })

  it('publica con auditoría, lee lo publicado y despublica', async () => {
    const venue = await seedVenue({ name: 'Jardín' })
    await landingService.publish(sys, contenido(venue.id, 'a'.repeat(16)))
    const pub = await landingQueries.getPublished()
    expect(pub?.salones.map((s) => [s.name, s.descripcion])).toEqual([['Jardín', 'Con alberca']])
    expect(idsUsados(pub!.content)).toEqual(new Set(['a'.repeat(16)]))
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'landing.publish' } })
    expect(log).toMatchObject({ actorId: null, actorLabel: 'cli:landing (ana)' })
    await landingService.unpublish(sys)
    expect(await landingQueries.getPublished()).toBeNull()
  })

  it('un salón archivado desaparece; sin salones visibles, null', async () => {
    const venue = await seedVenue({ name: 'Jardín' })
    await landingService.publish(sys, contenido(venue.id, 'a'.repeat(16)))
    await prisma.venue.update({ where: { id: venue.id }, data: { archivedAt: new Date() } })
    expect(await landingQueries.getPublished()).toBeNull()
  })

  it('un usuario no publica', async () => {
    const venue = await seedVenue()
    await expect(landingService.publish(owner, contenido(venue.id, 'a'.repeat(16)))).rejects.toThrow()
  })
})
```

- [ ] **Step 2: Correr y ver que fallan.** Run: `pnpm test:db -- tests/db/landing-module.test.ts` → FAIL.

- [ ] **Step 3: `src/modules/landing/photos.ts`**

```ts
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { ValidationError } from '@/lib/errors'
import { createSemaphore } from '@/lib/limits'
import type { LandingContent } from './schemas'

export const LANDING_DIR = 'landing'
export const FOTO_NOMBRE = /^([a-f0-9]{16})-(800|1600)\.webp$/
const MAX_BYTES = 10_000_000
const MAX_PIXELS = 50_000_000 // mismo tope que los comprobantes (revisión de seguridad M4)
const sem = createSemaphore(2)

export type FotoPreparada = { id: string; v800: Uint8Array; v1600: Uint8Array; ancho: number; alto: number }

export async function prepararFoto(bytes: Uint8Array, nombre: string): Promise<FotoPreparada> {
  if (bytes.byteLength > MAX_BYTES) throw new ValidationError(`${nombre}: pasa de 10 MB`, 'foto')
  return sem.run(async () => {
    try {
      const base = sharp(bytes, { failOn: 'error', limitInputPixels: MAX_PIXELS })
      const meta = await base.metadata()
      if (!['jpeg', 'png', 'webp'].includes(meta.format ?? '')) throw new Error('formato')
      const ancho = (w: number) => base.clone().rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true })
      const [g, c] = await Promise.all([ancho(1600), ancho(800)])
      return {
        id: createHash('sha256').update(bytes).digest('hex').slice(0, 16),
        v1600: new Uint8Array(g.data), v800: new Uint8Array(c.data),
        ancho: g.info.width, alto: g.info.height,
      }
    } catch {
      throw new ValidationError(`${nombre}: no es una imagen JPEG, PNG o WebP legible`, 'foto')
    }
  })
}

function dir(root: string) { return path.join(root, LANDING_DIR) }

async function escribirAtomico(destino: string, datos: Uint8Array) {
  const tmp = `${destino}.${randomUUID()}.tmp`
  const h = await open(tmp, 'w')
  try { await h.writeFile(datos); await h.sync() } finally { await h.close() }
  await rename(tmp, destino)
}

export async function escribirFotos(root: string, fotos: FotoPreparada[]): Promise<void> {
  await mkdir(dir(root), { recursive: true })
  for (const f of fotos) {
    for (const [w, datos] of [[800, f.v800], [1600, f.v1600]] as const) {
      const destino = path.join(dir(root), `${f.id}-${w}.webp`)
      const existe = await stat(destino).then(() => true, () => false)
      if (!existe) await escribirAtomico(destino, datos)
    }
  }
}

export async function leerFoto(root: string, nombre: string): Promise<Uint8Array | null> {
  if (!FOTO_NOMBRE.test(nombre)) return null
  try { return new Uint8Array(await readFile(path.join(dir(root), nombre))) } catch { return null }
}

/** Borra las fotos cuyo id no está en `usadas` (y temporales de una escritura cortada). Devuelve cuántas fotos quitó. */
export async function podarFotos(root: string, usadas: ReadonlySet<string>): Promise<number> {
  const archivos = await readdir(dir(root)).catch(() => [] as string[])
  const quitadas = new Set<string>()
  for (const a of archivos) {
    const m = FOTO_NOMBRE.exec(a)
    if (m && !usadas.has(m[1]!)) quitadas.add(m[1]!)
    if ((m && !usadas.has(m[1]!)) || a.endsWith('.tmp')) await rm(path.join(dir(root), a), { force: true })
  }
  return quitadas.size
}

export function idsUsados(c: LandingContent): Set<string> {
  return new Set([...c.carrusel, ...c.galeria, ...c.salones.flatMap((s) => (s.foto ? [s.foto] : []))].map((f) => f.id))
}
```

- [ ] **Step 4: `src/modules/landing/queries.ts`**

```ts
import { prisma } from '@/lib/db'
import { logger } from '@/lib/logger'
import { landingStoredSchema, type FotoGuardada, type LandingContent } from './schemas'
// …tipo LandingPublica del bloque «Produces»…

/** D-31: lectura pública sin ctx. Solo lo que el contenido publica (diseño §1.3). */
export const landingQueries = {
  async getPublished(): Promise<LandingPublica | null> {
    const row = await prisma.landing.findUnique({ where: { id: 1 } })
    if (!row?.publishedAt) return null
    const parsed = landingStoredSchema.safeParse(row.content)
    if (!parsed.success) { logger.warn({ issues: parsed.error.issues.length }, 'landing: contenido guardado inválido'); return null }
    const content = parsed.data
    const venues = await prisma.venue.findMany({
      where: { id: { in: content.salones.map((s) => s.venueId) }, archivedAt: null },
      select: { id: true, name: true, capacity: true, occupancyMode: true },
    })
    const porId = new Map(venues.map((v) => [v.id, v]))
    const salones = content.salones.flatMap((s) => {
      const v = porId.get(s.venueId)
      return v ? [{ ...v, descripcion: s.descripcion, foto: s.foto }] : []
    })
    if (salones.length === 0) return null
    const company = await prisma.company.findUniqueOrThrow({
      where: { id: 1 }, select: { name: true, logoPath: true, phone: true, email: true, address: true },
    })
    return { content, company, salones }
  },
  async status() {
    const row = await prisma.landing.findUnique({ where: { id: 1 } })
    const c = row ? landingStoredSchema.safeParse(row.content) : null
    return {
      publicado: !!row?.publishedAt,
      actualizado: row?.updatedAt.toISOString() ?? null,
      fotos: c?.success ? c.data.carrusel.length + c.data.galeria.length : 0,
      salones: c?.success ? c.data.salones.length : 0,
    }
  },
}
```

- [ ] **Step 5: `src/modules/landing/service.ts`**

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx, type Prisma } from '@/lib/db'
import { audit } from '@/modules/audit/service'
import { idsUsados } from './photos'
import type { LandingContent } from './schemas'

export const landingService = {
  async publish(ctx: Ctx, content: LandingContent): Promise<void> {
    authorize(ctx, 'system.landing')
    await withTx(async (tx) => {
      const data = { schemaVersion: 1, content: content as unknown as Prisma.InputJsonValue, publishedAt: new Date() }
      await tx.landing.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data })
      await audit.record(tx, {
        actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'landing.publish', entity: 'Landing', entityId: '1',
        after: { version: 1, fotos: [...idsUsados(content)], salones: content.salones.map((s) => s.venueId) },
      })
    })
  },
  async unpublish(ctx: Ctx): Promise<void> {
    authorize(ctx, 'system.landing')
    await withTx(async (tx) => {
      await tx.landing.updateMany({ where: { id: 1 }, data: { publishedAt: null } })
      await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'landing.unpublish', entity: 'Landing', entityId: '1' })
    })
  },
}
```

(`landing/service.ts` importa `photos.ts` de su propio módulo, así que no rompe la regla de módulos.)

- [ ] **Step 6: Correr las pruebas.** Run: `pnpm test:db -- tests/db/landing-module.test.ts` → PASS, y después `pnpm typecheck && pnpm lint`.

- [ ] **Step 7: Commit**

```bash
git add src/modules/landing tests/db/landing-module.test.ts
git commit -m "feat(landing): fotos WebP, lectura pública y publicación con auditoría"
```

---

### Task 4: consulta pública de disponibilidad y ruta de fotos

**Requisitos:** diseño §1.3, §3.1–§3.3, §5; CA-29.

**Files:**
- Modify: `src/modules/scheduling/queries.ts` (agregar `publicDayStates`), `src/lib/limits.ts` (agregar `ipKey`)
- Create: `src/usecases/public-availability.ts`, `src/app/api/disponibilidad/route.ts`, `src/app/api/publico/fotos/[nombre]/route.ts`
- Test: `tests/db/public-availability.test.ts`, `tests/unit/limits.test.ts` (agregar caso de `ipKey`)

**Interfaces:**
- Consumes: `estadosDelDia`, `sugerir` (Task 2); `landingQueries.getPublished`, `leerFoto` (Task 3); `createUserRateLimit`; `instantToLocal`, `addLocalDays`, `isValidLocalDate`; `formatLongDate`; `weekdayIndex`; `DIAS`.
- Produces:

```ts
// scheduling/queries.ts
publicDayStates(p: { venueId: string; modo: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'; desde: LocalDate; hasta: LocalDate; timeZone: string }): Promise<Map<LocalDate, EstadoDia>>
// limits.ts
export function ipKey(h: Headers): string // x-real-ip o 'local'
// usecases/public-availability.ts
export type PublicAvailabilityResult =
  | { status: 200; body: { fecha: string; estado: 'disponible' | 'ocupado' | 'parcial'; sugerencias: string[] } }
  | { status: 400 | 404; body: { mensaje: string } }
  | { status: 429; body: { mensaje: string }; retryAfterSec: number }
export async function publicAvailability(p: { salon: string | null; fecha: string | null; ip: string; now?: Date }): Promise<PublicAvailabilityResult>
export function resetPublicAvailabilityLimits(): void // solo para pruebas
export const CLAVES_PUBLICAS_DISPONIBILIDAD = ['fecha', 'estado', 'sugerencias'] as const
```

- [ ] **Step 1: Escribir las pruebas que fallan**

`tests/db/public-availability.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { addLocalDays, instantToLocal } from '@/lib/time'
import { landingService } from '@/modules/landing/service'
import type { LandingContent } from '@/modules/landing/schemas'
import { CLAVES_PUBLICAS_DISPONIBILIDAD, publicAvailability, resetPublicAvailabilityLimits } from '@/usecases/public-availability'
import { resetScheduling, seedHeldEvent, seedVenue, TZ } from '../helpers/scheduling-seed'

const sys = systemCtx('cli:landing', 'ana')
const hoy = () => instantToLocal(new Date(), TZ).date
const publicar = (venueId: string) => landingService.publish(sys, {
  version: 1, titulo: 'X', subtitulo: null, etiqueta: null, whatsapp: '6641234567', mensajeWhatsapp: null,
  carrusel: [{ id: 'a'.repeat(16), alt: 'Foto', ancho: 1600, alto: 900 }],
  salones: [{ venueId, descripcion: null, foto: null }],
  disponibilidad: { dias: ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'], sugerencias: 3, semanas: 1 },
  paquetes: { nota: null, extras: null, items: [] }, amenidades: { items: [], nota: null },
  reservas: [], galeria: [], ubicacion: null, cierre: null, descripcion: null,
} satisfies LandingContent)

describe('publicAvailability (CA-29)', () => {
  beforeEach(async () => {
    await resetScheduling()
    await prisma.company.update({ where: { id: 1 }, data: { timeZone: TZ } })
    resetPublicAvailabilityLimits()
  })

  it('sin publicar o con salón oculto: 404', async () => {
    const v = await seedVenue({ bufferAfterMin: 180 })
    expect((await publicAvailability({ salon: v.id, fecha: hoy(), ip: '1.1.1.1' })).status).toBe(404)
    await publicar(v.id)
    const otro = await seedVenue({ name: 'Oculto' })
    expect((await publicAvailability({ salon: otro.id, fecha: hoy(), ip: '1.1.1.1' })).status).toBe(404)
  })

  it('fecha pasada o a más de 18 meses: 400', async () => {
    const v = await seedVenue()
    await publicar(v.id)
    expect((await publicAvailability({ salon: v.id, fecha: addLocalDays(hoy(), -1), ip: 'x' })).status).toBe(400)
    expect((await publicAvailability({ salon: v.id, fecha: addLocalDays(hoy(), 600), ip: 'x' })).status).toBe(400)
    expect((await publicAvailability({ salon: v.id, fecha: '2026-02-31', ip: 'x' })).status).toBe(400)
  })

  it('evento confirmado: ocupado con sugerencias; el día siguiente (limpieza) disponible; solo claves permitidas', async () => {
    const v = await seedVenue({ bufferAfterMin: 180 })
    await publicar(v.id)
    const dia = addLocalDays(hoy(), 10)
    const ev = await seedHeldEvent(v.id, { date: dia })
    await prisma.event.update({ where: { id: ev.id }, data: { status: 'CONFIRMED', holdExpiresAt: null } })
    const r = await publicAvailability({ salon: v.id, fecha: dia, ip: 'x' })
    expect(r).toMatchObject({ status: 200, body: { fecha: dia, estado: 'ocupado' } })
    if (r.status !== 200) throw new Error()
    expect(r.body.sugerencias).toEqual([addLocalDays(dia, -1), addLocalDays(dia, 1), addLocalDays(dia, -2)])
    expect(Object.keys(r.body).sort()).toEqual([...CLAVES_PUBLICAS_DISPONIBILIDAD].sort())
    const siguiente = await publicAvailability({ salon: v.id, fecha: addLocalDays(dia, 1), ip: 'x' })
    expect(siguiente).toMatchObject({ status: 200, body: { estado: 'disponible', sugerencias: [] } })
  })

  it('una cotización no ocupa', async () => {
    const v = await seedVenue()
    await publicar(v.id)
    const dia = addLocalDays(hoy(), 5)
    const ev = await seedHeldEvent(v.id, { date: dia })
    await prisma.$executeRaw`DELETE FROM occupancies WHERE event_id = ${ev.id}`
    await prisma.event.update({ where: { id: ev.id }, data: { status: 'QUOTED', holdExpiresAt: null } })
    expect(await publicAvailability({ salon: v.id, fecha: dia, ip: 'x' })).toMatchObject({ body: { estado: 'disponible' } })
  })

  it('la consulta 21 en un minuto desde la misma IP: 429', async () => {
    const v = await seedVenue()
    await publicar(v.id)
    for (let i = 0; i < 20; i += 1) expect((await publicAvailability({ salon: v.id, fecha: hoy(), ip: '9.9.9.9' })).status).toBe(200)
    const r = await publicAvailability({ salon: v.id, fecha: hoy(), ip: '9.9.9.9' })
    expect(r.status).toBe(429)
    expect((await publicAvailability({ salon: v.id, fecha: hoy(), ip: '8.8.8.8' })).status).toBe(200)
  })
})
```

`seedHeldEvent(venueId, { date })` ya existe en `tests/helpers/scheduling-seed.ts`. Si su opción para la fecha se llama distinto, usar la real. Si la limpieza de `bufferAfterMin` no se aplica a la ocupación sembrada, sembrarla con `periodFor` igual que `holdEvent`. Lo que importa es que el periodo del evento toque el día siguiente.

En `tests/unit/limits.test.ts`:

```ts
  it('ipKey usa x-real-ip y, sin ella, local', () => {
    expect(ipKey(new Headers({ 'x-real-ip': '1.2.3.4' }))).toBe('1.2.3.4')
    expect(ipKey(new Headers())).toBe('local')
  })
```

- [ ] **Step 2: Correr y ver que fallan.** Run: `pnpm test:db -- tests/db/public-availability.test.ts && pnpm test -- tests/unit/limits.test.ts` → FAIL.

- [ ] **Step 3: `ipKey` en `src/lib/limits.ts`**

```ts
/** IP del visitante detrás de nginx (la misma cabecera que usa el login en `auth.ts`). */
export function ipKey(h: Headers): string {
  return h.get('x-real-ip')?.trim() || 'local'
}
```

- [ ] **Step 4: `publicDayStates` en `schedulingQueries`**

```ts
  /** D-31: estado de cada día del rango para la página pública. Sin ctx ni datos del evento. */
  async publicDayStates(p: { venueId: string; modo: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'; desde: LocalDate; hasta: LocalDate; timeZone: string }) {
    const eventos = await prisma.event.findMany({
      where: { venueId: p.venueId, status: { in: ['HOLD', 'CONFIRMED', 'COMPLETED'] }, eventDate: { gte: p.desde, lte: p.hasta } },
      select: { eventDate: true },
    })
    const ini = startOfLocalDay(p.desde, p.timeZone)
    const fin = startOfLocalDay(addLocalDays(p.hasta, 1), p.timeZone)
    const periodos = await prisma.$queryRaw<{ start: Date; end: Date; kind: 'EVENT' | 'ADMIN_BLOCK' }[]>`
      SELECT lower(period) AS start, upper(period) AS "end", kind::text AS kind FROM occupancies
      WHERE venue_id = ${p.venueId}
        AND period && tstzrange(${ini.toISOString()}::timestamptz, ${fin.toISOString()}::timestamptz, '[)')`
    return estadosDelDia({ ...p, eventos, periodos })
  },
```

(Importar `estadosDelDia` de `./domain/sugerencias` y las funciones de tiempo que falten.)

- [ ] **Step 5: `src/usecases/public-availability.ts`**

```ts
import { formatLongDate } from '@/lib/calendar-format'
import { prisma } from '@/lib/db'
import { createUserRateLimit } from '@/lib/limits'
import { addLocalDays, instantToLocal, isValidLocalDate } from '@/lib/time'
import { landingQueries } from '@/modules/landing/queries'
import { DIAS } from '@/modules/landing/schemas'
import { sugerir } from '@/modules/scheduling/domain/sugerencias'
import { schedulingQueries } from '@/modules/scheduling/queries'

export const CLAVES_PUBLICAS_DISPONIBILIDAD = ['fecha', 'estado', 'sugerencias'] as const
const MESES_MAX = 18
let porMinuto = createUserRateLimit({ max: 20, windowMs: 60_000 })
let porDia = createUserRateLimit({ max: 200, windowMs: 86_400_000 })
export function resetPublicAvailabilityLimits() {
  porMinuto = createUserRateLimit({ max: 20, windowMs: 60_000 })
  porDia = createUserRateLimit({ max: 200, windowMs: 86_400_000 })
}
const NO = { status: 404 as const, body: { mensaje: 'No encontrado' } }

export async function publicAvailability(p: { salon: string | null; fecha: string | null; ip: string; now?: Date }): Promise<PublicAvailabilityResult> {
  const m = porMinuto.hit(p.ip)
  if (!m.ok) return { status: 429, body: { mensaje: 'Hiciste muchas consultas; intenta en un momento' }, retryAfterSec: m.retryAfterSec }
  const d = porDia.hit(p.ip)
  if (!d.ok) return { status: 429, body: { mensaje: 'Hiciste muchas consultas; intenta en un momento' }, retryAfterSec: d.retryAfterSec }

  const pub = await landingQueries.getPublished()
  const salon = pub?.salones.find((s) => s.id === p.salon)
  if (!pub || !salon) return NO
  const { timeZone } = await prisma.company.findUniqueOrThrow({ where: { id: 1 }, select: { timeZone: true } })
  const hoy = instantToLocal(p.now ?? new Date(), timeZone).date
  // 18 meses ≈ 548 días; el texto del error lo dice en fecha larga.
  const tope = addLocalDays(hoy, 548)
  if (!p.fecha || !isValidLocalDate(p.fecha) || p.fecha < hoy || p.fecha > tope)
    return { status: 400, body: { mensaje: `Elige una fecha entre hoy y el ${formatLongDate(tope)}` } }

  const { dias, sugerencias, semanas } = pub.content.disponibilidad
  const estados = await schedulingQueries.publicDayStates({
    venueId: salon.id, modo: salon.occupancyMode, timeZone,
    desde: addLocalDays(p.fecha, -7 * semanas), hasta: addLocalDays(p.fecha, 7 * semanas),
  })
  const r = sugerir({ fecha: p.fecha, hoy, estados, dias: dias.map((x) => DIAS.indexOf(x)), cantidad: sugerencias, semanas })
  return { status: 200, body: { fecha: p.fecha, estado: r.estado, sugerencias: r.sugerencias } }
}
```

`MESES_MAX` es documental: usar `548` directamente o quitar la constante si `lint` la marca. Agregar el tipo `PublicAvailabilityResult` del bloque «Produces».

- [ ] **Step 6: Rutas**

`src/app/api/disponibilidad/route.ts`:

```ts
import { NextResponse } from 'next/server'
import { ipKey } from '@/lib/limits'
import { publicAvailability } from '@/usecases/public-availability'

/** D-31: única consulta pública de negocio. Solo GET; responde fecha, estado y sugerencias. */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const r = await publicAvailability({ salon: url.searchParams.get('salon'), fecha: url.searchParams.get('fecha'), ip: ipKey(request.headers) })
  const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
  if (r.status === 429) headers['Retry-After'] = String(r.retryAfterSec)
  return NextResponse.json(r.body, { status: r.status, headers })
}
```

`src/app/api/publico/fotos/[nombre]/route.ts`:

```ts
import { env } from '@/lib/config'
import { landingQueries } from '@/modules/landing/queries'
import { leerFoto } from '@/modules/landing/photos'

export async function GET(_r: Request, { params }: { params: Promise<{ nombre: string }> }) {
  const nombre = (await params).nombre
  if (!(await landingQueries.getPublished())) return new Response('No encontrado', { status: 404 })
  const bytes = await leerFoto(env.FILES_DIR, nombre)
  if (!bytes) return new Response('No encontrado', { status: 404 })
  return new Response(new Uint8Array(bytes), {
    headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
  })
}
```

Antes de escribirlas, leer `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` para confirmar la firma de `params` y si un `GET` que lee la base necesita algo más con `cacheComponents`.

- [ ] **Step 7: Prueba de las rutas.** Agregar a `tests/db/public-availability.test.ts` un `describe('rutas')` que importe `GET` de cada `route.ts`:
  - `GET(new Request('http://x/api/disponibilidad?salon=…&fecha=…', { headers: { 'x-real-ip': '5.5.5.5' } }))` → 200, con `Cache-Control: no-store`.
  - La ruta de fotos da 404 con `nombre = '..%2Fsecreto'` y con un nombre válido sin publicar.
  - Da 200 con una foto escrita con `escribirFotos(env.FILES_DIR, …)` y el landing publicado. En pruebas, `FILES_DIR` sale del `.env`; usar un `mkdtemp` asignado a `process.env.FILES_DIR` antes de importar la ruta, si la configuración lo permite. Si no, escribir en el `FILES_DIR` de pruebas y borrar al final.

- [ ] **Step 8: Correr las pruebas.** Run: `pnpm test:db -- tests/db/public-availability.test.ts && pnpm test -- tests/unit/limits.test.ts` → PASS, y después `pnpm typecheck && pnpm lint`.

- [ ] **Step 9: Commit**

```bash
git add src/lib/limits.ts src/modules/scheduling/queries.ts src/usecases/public-availability.ts src/app/api/disponibilidad src/app/api/publico tests/db/public-availability.test.ts tests/unit/limits.test.ts
git commit -m "feat(landing): consulta pública de disponibilidad con límite por IP y ruta de fotos"
```

---

### Task 5: carga por CLI y scripts de la Mac y el VPS

**Requisitos:** diseño §6; D-31; CA-29 (carga).

**Files:**
- Create: `src/usecases/landing-load.ts`, `src/cli/commands/landing.ts`
- Modify: `src/cli/index.ts`
- Create: `tests/fixtures/landing/contenido.json`, `tests/fixtures/landing/fotos/*.jpg`, generados con `sharp` por un script de prueba, no a mano
- Create: `scripts/ops/landing.sh`, `scripts/ops/landing-remote.sh`, `scripts/ops/tests/landing-remote.test.sh`
- Test: `tests/db/landing-load.test.ts`

**Interfaces:**
- Consumes: `landingInputSchema`, `LandingContent` (Task 1); `prepararFoto`, `escribirFotos`, `podarFotos`, `idsUsados`, `landingService` (Task 3); `tryNormalizeMxPhone`; `depositRuleFor`.
- Produces:

```ts
export type LandingLoadReport = {
  modo: 'dry-run' | 'apply'
  salones: { nombre: string; capacidad: number; anticipo: string }[] // anticipo legible: «20 %» o «$1,000.00»
  fotos: number; paquetes: number; amenidades: number
  reservas: string[]          // tal cual, para compararlas con `anticipo`
  avisos: string[]
}
export async function landingLoad(ctx: Ctx, p: { dir: string; modo: 'dry-run' | 'apply'; filesDir: string }): Promise<LandingLoadReport> // lanza ValidationError/ImportError con el campo o archivo
export async function landingCommand(argv: string[], out?: (s: string) => void): Promise<number> // 0 · 3 con avisos · 1 error
```

- [ ] **Step 1: Contenido de ejemplo (sintético).** `tests/fixtures/landing/contenido.json`, con un salón «Salón Jardín», 2 fotos de carrusel, 1 de galería, 2 paquetes, 3 amenidades, 2 reglas de reserva, ubicación y cierre. Las fotos se generan en el `beforeAll` de la prueba con `sharp({ create: … }).jpeg()` dentro de un `mkdtemp`: no se commitean binarios. El JSON referencia `fotos/uno.jpg`, `fotos/dos.jpg` y `fotos/tres.jpg`.

- [ ] **Step 2: Escribir la prueba que falla**

`tests/db/landing-load.test.ts`:

```ts
import { cp, mkdtemp, mkdir, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { landingQueries } from '@/modules/landing/queries'
import { landingLoad } from '@/usecases/landing-load'
import { resetScheduling, seedVenue } from '../helpers/scheduling-seed'

const sys = systemCtx('cli:landing', 'ana')
async function carpeta(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'landing-in-'))
  await cp('tests/fixtures/landing/contenido.json', path.join(dir, 'contenido.json'))
  await mkdir(path.join(dir, 'fotos'))
  for (const [n, r] of [['uno', 200], ['dos', 40], ['tres', 90]] as const)
    await writeFile(path.join(dir, 'fotos', `${n}.jpg`), await sharp({ create: { width: 1800, height: 1000, channels: 3, background: { r, g: 90, b: 120 } } }).jpeg().toBuffer())
  return dir
}

describe('landingLoad', () => {
  let files: string
  beforeEach(async () => {
    await resetScheduling()
    await prisma.company.update({ where: { id: 1 }, data: { phone: '6641234567' } })
    await seedVenue({ name: 'Salón Jardín' })
    files = await mkdtemp(path.join(tmpdir(), 'files-'))
  })

  it('--dry-run reporta y no escribe nada', async () => {
    const r = await landingLoad(sys, { dir: await carpeta(), modo: 'dry-run', filesDir: files })
    expect(r).toMatchObject({ modo: 'dry-run', fotos: 3, paquetes: 2 })
    expect(r.salones[0]).toMatchObject({ nombre: 'Salón Jardín', anticipo: '20 %' })
    expect(await prisma.landing.count()).toBe(0)
    expect(await readdir(files)).toEqual([])
  })

  it('--apply publica, escribe 800/1600 y una segunda carga poda lo que no se usa', async () => {
    const dir = await carpeta()
    await landingLoad(sys, { dir, modo: 'apply', filesDir: files })
    expect(await landingQueries.getPublished()).not.toBeNull()
    expect((await readdir(path.join(files, 'landing'))).length).toBe(6)
    // Segunda carga sin galería: se borran las dos versiones de esa foto.
    const json = JSON.parse(await (await import('node:fs/promises')).readFile(path.join(dir, 'contenido.json'), 'utf8'))
    await writeFile(path.join(dir, 'contenido.json'), JSON.stringify({ ...json, galeria: [] }))
    await landingLoad(sys, { dir, modo: 'apply', filesDir: files })
    expect((await readdir(path.join(files, 'landing'))).length).toBe(4)
    expect(await prisma.auditLog.count({ where: { action: 'landing.publish' } })).toBe(2)
  })

  it('salón inexistente, foto rota o sin WhatsApp: rechaza sin escribir', async () => {
    const dir = await carpeta()
    await writeFile(path.join(dir, 'fotos', 'uno.jpg'), 'no es imagen')
    await expect(landingLoad(sys, { dir, modo: 'apply', filesDir: files })).rejects.toThrow(/uno\.jpg/)
    expect(await prisma.landing.count()).toBe(0)
    await prisma.company.update({ where: { id: 1 }, data: { phone: null } })
    const dir2 = await carpeta()
    await expect(landingLoad(sys, { dir: dir2, modo: 'apply', filesDir: files })).rejects.toThrow(/WhatsApp/i)
    await prisma.venue.updateMany({ data: { archivedAt: new Date() } })
    await expect(landingLoad(sys, { dir: dir2, modo: 'dry-run', filesDir: files })).rejects.toThrow(/Salón Jardín/)
  })
})
```

(El JSON de ejemplo no lleva `whatsapp`, para probar que toma el de la empresa.)

- [ ] **Step 3: Correr y ver que falla.** Run: `pnpm test:db -- tests/db/landing-load.test.ts` → FAIL.

- [ ] **Step 4: `src/usecases/landing-load.ts`**

```ts
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ValidationError } from '@/lib/errors'
import { tryNormalizeMxPhone } from '@/lib/phone-mx'
import { depositRuleFor } from '@/modules/payments/domain/balance'
import { escribirFotos, idsUsados, podarFotos, prepararFoto, type FotoPreparada } from '@/modules/landing/photos'
import { landingInputSchema, type FotoGuardada, type LandingContent } from '@/modules/landing/schemas'
import { landingService } from '@/modules/landing/service'

const pesos = (c: bigint) => `$${(c / 100n).toLocaleString('es-MX')}.${(c % 100n).toString().padStart(2, '0')}`

export async function landingLoad(ctx: Ctx, p: { dir: string; modo: 'dry-run' | 'apply'; filesDir: string }): Promise<LandingLoadReport> {
  authorize(ctx, 'system.landing')
  let raw: unknown
  try { raw = JSON.parse(await readFile(path.join(p.dir, 'contenido.json'), 'utf8')) } catch {
    throw new ValidationError('No se pudo leer contenido.json', 'contenido')
  }
  const r = landingInputSchema.safeParse(raw)
  if (!r.success) { const i = r.error.issues[0]; throw new ValidationError(`contenido.json: ${i?.path.join('.')} ${i?.message}`, 'contenido') }
  const input = r.data
  const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 }, select: { phone: true } })
  const whatsapp = tryNormalizeMxPhone(input.whatsapp ?? company.phone ?? '')
  if (!whatsapp) throw new ValidationError('Falta un WhatsApp válido en el contenido o en la empresa', 'whatsapp')
  const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
  const venues = await prisma.venue.findMany({ where: { archivedAt: null } })
  const porNombre = new Map(venues.map((v) => [v.name, v]))
  for (const s of input.salones) if (!porNombre.has(s.nombre)) throw new ValidationError(`El salón «${s.nombre}» no existe o está archivado`, 'salones')

  // Fotos: todas en memoria antes de escribir nada.
  const preparadas = new Map<string, FotoPreparada>()
  const guardar = async (f: { archivo: string; alt: string }): Promise<FotoGuardada> => {
    let foto = preparadas.get(f.archivo)
    if (!foto) {
      let bytes: Uint8Array
      try { bytes = new Uint8Array(await readFile(path.join(p.dir, f.archivo))) } catch { throw new ValidationError(`${f.archivo}: no existe`, 'foto') }
      foto = await prepararFoto(bytes, f.archivo)
      preparadas.set(f.archivo, foto)
    }
    return { id: foto.id, alt: f.alt, ancho: foto.ancho, alto: foto.alto }
  }
  const content: LandingContent = {
    ...input, whatsapp,
    carrusel: await Promise.all(input.carrusel.map(guardar)),
    galeria: await Promise.all(input.galeria.map(guardar)),
    salones: await Promise.all(input.salones.map(async (s) => ({ venueId: porNombre.get(s.nombre)!.id, descripcion: s.descripcion, foto: s.foto ? await guardar(s.foto) : null }))),
  }
  const avisos: string[] = []
  const reporte: LandingLoadReport = {
    modo: p.modo,
    salones: input.salones.map((s) => {
      const v = porNombre.get(s.nombre)!
      if (v.capacity === 0) avisos.push(`${s.nombre}: capacidad 0, la página no mostrará cupo`)
      const rule = depositRuleFor(v, settings)
      return { nombre: s.nombre, capacidad: v.capacity, anticipo: rule.type === 'PERCENT' ? `${Number(rule.value) / 100} %` : pesos(rule.value) }
    }),
    fotos: idsUsados(content).size, paquetes: content.paquetes.items.length, amenidades: content.amenidades.items.length,
    reservas: content.reservas, avisos,
  }
  if (content.disponibilidad.dias.length === 0) avisos.push('disponibilidad.dias vacío: no habrá sugerencias')
  for (const it of content.paquetes.items) if (!it.desde) avisos.push(`Paquete «${it.titulo}» sin precio «desde»`)
  if (p.modo === 'dry-run') return reporte
  await escribirFotos(p.filesDir, [...preparadas.values()])
  await landingService.publish(ctx, content)
  await podarFotos(p.filesDir, idsUsados(content))
  return reporte
}
```

`fotos` se cuenta por id (una foto usada dos veces cuenta una). En la prueba son 3 fotos distintas. El `rule.value` de `PERCENT` está en bps: 2000 bps = 20 %, así que `Number(rule.value) / 100` da `20`. Comprobar `depositRuleFor` y ajustar si el valor viene en otra unidad.

- [ ] **Step 5: CLI** (`src/cli/commands/landing.ts`, conectado en `src/cli/index.ts` como `import` y `seed`, antes del `parseArgs` general)

```ts
import { parseArgs } from 'node:util'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { isAppError } from '@/lib/errors'

export async function landingCommand(argv: string[], out: (s: string) => void = console.log): Promise<number> {
  const { positionals, values } = parseArgs({ args: argv, allowPositionals: true, options: {
    dir: { type: 'string' }, 'dry-run': { type: 'boolean', default: false }, apply: { type: 'boolean', default: false }, operator: { type: 'string' },
  } })
  const sub = positionals[0]
  const operador = (values.operator as string | undefined) ?? process.env.OPERATOR
  if (sub === 'status') {
    const { landingQueries } = await import('@/modules/landing/queries')
    out(JSON.stringify(await landingQueries.status())); return 0
  }
  if (!operador || operador === 'desconocido') { out('Falta --operator'); return 1 }
  const ctx = systemCtx('cli:landing', operador)
  try {
    if (sub === 'unpublish') {
      const { landingService } = await import('@/modules/landing/service')
      await landingService.unpublish(ctx); out('Página pública apagada'); return 0
    }
    if (sub === 'load') {
      if (!values.dir || values['dry-run'] === values.apply) { out('Uso: cli landing load --dir <carpeta> (--dry-run|--apply) --operator <nombre>'); return 1 }
      const { landingLoad } = await import('@/usecases/landing-load')
      const r = await landingLoad(ctx, { dir: values.dir as string, modo: values.apply ? 'apply' : 'dry-run', filesDir: env.FILES_DIR })
      out(JSON.stringify(r, null, 2))
      return r.avisos.length > 0 ? 3 : 0
    }
  } catch (e) {
    if (isAppError(e)) { out(e.message); return 1 }
    throw e
  }
  out('Uso: cli landing <load|unpublish|status>')
  return 1
}
```

Aplicar el mismo arreglo de `process.exitCode` que el plan del importador. Si ese plan ya entró, reutilizarlo: `main().then(() => process.exit(process.exitCode ?? 0))`.

- [ ] **Step 6: Scripts**

`scripts/ops/landing.sh` (Mac). Mismo patrón que `importar.sh` del plan del importador:

```bash
#!/usr/bin/env bash
# Sube el contenido de la página pública y lo carga (diseño §6). Corre EN LA MAC.
# Uso: landing.sh <instalacion> <carpeta> (--dry-run|--apply|--unpublish) --operator <nombre> [--host <ssh>]
set -euo pipefail
[[ $# -ge 3 ]] || { sed -n '3p' "$0" >&2; exit 2; }
INST="$1"; DIR="$2"; MODO="$3"; shift 3
HOST=lebytek-vps; OPERADOR=""
while [[ $# -gt 0 ]]; do
  case "$1" in --operator) OPERADOR="$2"; shift 2 ;; --host) HOST="$2"; shift 2 ;; *) echo "opción desconocida $1" >&2; exit 2 ;; esac
done
[[ "$INST" =~ ^[a-z0-9-]+$ ]] || { echo "instalación inválida" >&2; exit 2; }
[[ -n "$OPERADOR" ]] || { echo "falta --operator" >&2; exit 2; }
case "$MODO" in
  --unpublish) exec ssh "$HOST" "bash /opt/citaagil/ops/scripts/ops/landing-remote.sh $INST - unpublish $(printf %q "$OPERADOR")" ;;
  --dry-run|--apply) ;;
  *) echo "modo: --dry-run, --apply o --unpublish" >&2; exit 2 ;;
esac
[[ -f "$DIR/contenido.json" ]] || { echo "falta $DIR/contenido.json" >&2; exit 2; }
CORRIDA="$(date -u +%Y%m%dT%H%M%SZ)"
REMOTO="/root/landing/$INST/$CORRIDA"
ssh "$HOST" "install -d -m 700 /root/landing /root/landing/$INST $REMOTO"
COPYFILE_DISABLE=1 tar -C "$DIR" --no-xattrs -czf - . | ssh "$HOST" "tar -xzf - -C $REMOTO"
ssh "$HOST" "bash /opt/citaagil/ops/scripts/ops/landing-remote.sh $INST $CORRIDA ${MODO#--} $(printf %q "$OPERADOR")"
```

`scripts/ops/landing-remote.sh` (VPS):

```bash
#!/usr/bin/env bash
# Carga o apaga la página pública de una instalación EN EL SERVIDOR (diseño §6).
# Uso: landing-remote.sh <instalacion> <corrida|-> <dry-run|apply|unpublish> <operador>
set -euo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
[[ $# -eq 4 ]] || { sed -n '3p' "$0" >&2; exit 2; }
INST="$1"; CORRIDA="$2"; MODO="$3"; OPERADOR="$4"
DIR="$(dir_de "$INST")" || { echo "no existe la instalación $INST" >&2; exit 2; }
[[ "$MODO" == dry-run || "$MODO" == apply || "$MODO" == unpublish ]] || { echo "modo inválido" >&2; exit 2; }
if [[ "$MODO" != unpublish ]]; then
  CARPETA="${LANDING_ROOT:-/root/landing}/$INST/$CORRIDA"
  trap 'rm -rf "$CARPETA"' EXIT
  [[ -d "$CARPETA" ]] || { echo "no existe $CARPETA" >&2; exit 2; }
  # El contenedor corre como `node` (Dockerfile: `USER node`, uid 1000 en la imagen oficial) y `tar`
  # extrajo con el uid de la Mac: sin esto, `landing load` da EACCES. Sigue en 0700 y bajo `/root`.
  CONTENEDOR_UID="${CONTENEDOR_UID:-1000}"
  chown -R "$CONTENEDOR_UID:$CONTENEDOR_UID" "$CARPETA"
  chmod 700 "$CARPETA"
fi
# Mismo candado que `upgrade`, `backup` y `restore`: nada cambia la imagen ni el esquema mientras se carga.
exec 9>"$DIR/.ops.lock"
flock -w 1800 9 || { echo "otra operación tiene el candado de $INST; intenta más tarde" >&2; exit 1; }
cd "$DIR"
if [[ "$MODO" == unpublish ]]; then
  # shellcheck disable=SC2016 # $1 lo expande el sh del contenedor
  dc run --rm --no-deps -T web sh -c 'pnpm -s cli landing unpublish --operator "$1"' _ "$OPERADOR"
  exit
fi
# shellcheck disable=SC2016 # $1 y $2 los expande el sh del contenedor
dc run --rm --no-deps -T -v "$CARPETA:/landing:ro" web \
  sh -c 'pnpm -s cli landing load --dir /landing "--$1" --operator "$2"' _ "$MODO" "$OPERADOR"
```

`scripts/ops/tests/landing-remote.test.sh` usa un doble de `docker` en `PATH`, como en `permisos.test.sh`, con `LANDING_ROOT` y `CITAAGIL_ROOT` apuntando a `$tmp`. Comprueba:

1. Tras correr `dry-run`, la carpeta de la corrida ya no existe.
2. Con un `docker` que falla (sale con 1), la carpeta también se borra y el script sale con un código distinto de 0.
3. `unpublish` no exige la carpeta.
4. Durante el `docker compose run`, la carpeta montada era del uid `CONTENEDOR_UID` (la prueba pone `CONTENEDOR_UID=4242`; el doble lo anota con `stat -c %u`) y `.ops.lock` estaba tomado (el doble intenta `flock -n` y debe fallar). Lo mismo para `unpublish`, salvo la carpeta.

La suite corre como root en el contenedor `bash:5`, así que `chown` funciona. El `flock` de BusyBox no tiene `-w`: en local, `docker run --rm -v "$PWD":/w -w /w bash:5 sh -c 'apk add -q util-linux && bash scripts/ops/tests/run.sh'` (en CI, Ubuntu ya trae el de util-linux).

- [ ] **Step 7: Correr las pruebas**

Run: `pnpm test:db -- tests/db/landing-load.test.ts` → PASS. Después, `pnpm test:ops` (en macOS, en el contenedor `bash:5`), `pnpm typecheck` y `pnpm lint`.

- [ ] **Step 8: Commit**

```bash
git add src/usecases/landing-load.ts src/cli tests/fixtures/landing tests/db/landing-load.test.ts scripts/ops/landing.sh scripts/ops/landing-remote.sh scripts/ops/tests/landing-remote.test.sh
git commit -m "feat(landing): carga del contenido por CLI y scripts de subida"
```

---

### Task 6: la página

**Requisitos:** diseño §2.1, §2.4, §3.4, §3.5, §4, §5; D-25; CA-25; CA-29.

**Files:**
- Modify: `src/app/page.tsx`
- Create: `src/app/robots.ts`
- Create: `src/components/landing/{landing-page,cabecera,hero-carrusel,consulta,espacios,paquetes,amenidades,reservas,galeria,ubicacion,cierre,pie,whatsapp-flotante,foto}.tsx` (`hero-carrusel`, `consulta`, `galeria` y `cabecera`, esta solo por el menú móvil, son `'use client'`)
- Test: `tests/e2e/landing.spec.ts`, `tests/unit/landing-foto.test.ts`

**Interfaces:**
- Consumes: `landingQueries.getPublished` → `LandingPublica`; `mensajeWhatsapp`, `enlaceWhatsapp`; `formatLongDate`; `formatMoney` (o el formateador de importes que ya use la app: buscar `assertSafeInteger` en `src/lib/money.ts` y su uso en `src/components`).
- Produces: `srcsetFoto(f: FotoGuardada): { src: string; srcSet: string; width: number; height: number }` en `foto.tsx` (función pura exportada).

- [ ] **Step 1: Leer la guía de Next.** `node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md` (sección de `connection()` y `<Suspense>`) y la referencia de `generateMetadata` y `robots`. El layout raíz ya lee `cookies()` (`instant = false`), así que el árbol es dinámico. Aun así, la página llama `await connection()` antes de leer la base, como pide la guía.

- [ ] **Step 2: Pruebas que fallan**

`tests/unit/landing-foto.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { srcsetFoto } from '@/components/landing/foto'

it('srcset con 800 y 1600 y tamaño fijo', () => {
  expect(srcsetFoto({ id: 'ab12ab12ab12ab12', alt: 'x', ancho: 1600, alto: 900 })).toEqual({
    src: '/api/publico/fotos/ab12ab12ab12ab12-1600.webp',
    srcSet: '/api/publico/fotos/ab12ab12ab12ab12-800.webp 800w, /api/publico/fotos/ab12ab12ab12ab12-1600.webp 1600w',
    width: 1600, height: 900,
  })
})
```

`tests/e2e/landing.spec.ts`. Con `base` de Playwright y **sin** la sesión del worker, porque la página es pública:

```ts
import { execSync } from 'node:child_process'
import { test as base, expect } from '@playwright/test'

const env = { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL ?? '', OPERATOR: 'e2e' }
const cli = (args: string) => execSync(`node --import tsx src/cli/index.ts ${args}`, { stdio: 'pipe', env })
const test = base.extend({ storageState: { cookies: [], origins: [] } })

test.describe('página pública', () => {
  test('sin contenido, / lleva al login', async ({ page }) => {
    cli('landing unpublish --operator e2e')
    await page.goto('/')
    await expect(page).toHaveURL(/\/login/)
  })

  test('con contenido: hero, consulta ocupada con sugerencias y WhatsApp', async ({ page }) => {
    // Usa la carpeta que prepara tests/e2e/landing-setup.ts (fotos generadas con sharp) y un día ocupado sembrado.
    cli(`landing load --dir ${process.env.E2E_LANDING_DIR} --apply --operator e2e`)
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.getByLabel('Fecha').fill(process.env.E2E_LANDING_OCUPADO!)
    await page.getByRole('button', { name: 'Consultar' }).click()
    await expect(page.getByText('Ocupada')).toBeVisible()
    const apartar = page.getByRole('link', { name: /Apartar por WhatsApp/ }).first()
    await expect(apartar).toHaveAttribute('href', /^https:\/\/wa\.me\/52\d{10}\?text=/)
    await expect(page.locator('iframe[src*="google.com/maps"]')).toHaveCount(1)
  })
})
```

Preparar en `tests/e2e/global-setup.ts` (o en un `landing-setup.ts` que este llame):

- la carpeta con `contenido.json` y fotos generadas con `sharp`, exportada en `E2E_LANDING_DIR`;
- un salón con el nombre del contenido;
- un evento `CONFIRMED` con su ocupación en `E2E_LANDING_OCUPADO`, una fecha a 10 días;
- todo sembrado por SQL con `pg`, como los demás ayudantes E2E.

Al final de la suite, `landing unpublish`, para no afectar a las otras pruebas que abren `/`.

- [ ] **Step 3: Correr y ver que fallan.** Run: `pnpm test -- tests/unit/landing-foto.test.ts` → FAIL; `pnpm test:e2e -- tests/e2e/landing.spec.ts` → FAIL.

- [ ] **Step 4: `src/app/page.tsx`**

```tsx
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { LandingPage } from '@/components/landing/landing-page'
import { srcsetFoto } from '@/components/landing/foto'
import { landingQueries } from '@/modules/landing/queries'

export async function generateMetadata(): Promise<Metadata> {
  await connection()
  const pub = await landingQueries.getPublished()
  if (!pub) return {}
  const og = srcsetFoto(pub.content.carrusel[0]!)
  return {
    title: { absolute: `${pub.company.name} · ${pub.content.titulo}` },
    description: pub.content.descripcion ?? pub.content.subtitulo ?? undefined,
    openGraph: { title: pub.company.name, description: pub.content.descripcion ?? undefined, images: [{ url: og.src, width: og.width, height: og.height }] },
  }
}

export default async function Index() {
  await connection()
  const pub = await landingQueries.getPublished()
  if (!pub) redirect('/inicio') // D-31: sin página publicada, como antes
  const jar = await cookies()
  const conSesion = ['better-auth.session_token', '__Secure-better-auth.session_token'].some((n) => jar.has(n))
  return <LandingPage pub={pub} conSesion={conSesion} />
}
```

Si `redirect` dentro de una página con `connection()` exige `<Suspense>` en Next 16, seguir la guía. El comportamiento no cambia: sin página, `/inicio`.

- [ ] **Step 5: Componentes.** Todos reciben datos ya listos y no consultan nada. Estilo según §2.4 del diseño, con las clases y tokens de `src/components/ui` y `globals.css`. Para el velo del hero, usar `bg-gradient-to-b from-black/70 via-black/40 to-black/70`, `text-white` sobre la foto y el acento con `text-primary`. No usar hex.

`src/components/landing/foto.tsx`:

```tsx
import type { FotoGuardada } from '@/modules/landing/schemas'

export function srcsetFoto(f: FotoGuardada) {
  const url = (w: 800 | 1600) => `/api/publico/fotos/${f.id}-${w}.webp`
  return { src: url(1600), srcSet: `${url(800)} 800w, ${url(1600)} 1600w`, width: f.ancho, height: f.alto }
}

export function Foto({ foto, sizes, prioridad = false, className }: { foto: FotoGuardada; sizes: string; prioridad?: boolean; className?: string }) {
  const s = srcsetFoto(foto)
  // eslint-disable-next-line @next/next/no-img-element -- las fotos ya vienen recodificadas y con srcset propio
  return <img {...s} sizes={sizes} alt={foto.alt} className={className} loading={prioridad ? 'eager' : 'lazy'} fetchPriority={prioridad ? 'high' : 'auto'} decoding="async" />
}
```

`src/components/landing/consulta.tsx` (`'use client'`):

```tsx
'use client'
import { useState } from 'react'
import { formatLongDate } from '@/lib/calendar-format'
import { enlaceWhatsapp, mensajeWhatsapp } from '@/modules/landing/domain/whatsapp'

type Salon = { id: string; name: string }
type Respuesta = { fecha: string; estado: 'disponible' | 'ocupado' | 'parcial'; sugerencias: string[] }

export function Consulta({ salones, hoy, tope, whatsapp, plantilla }: { salones: Salon[]; hoy: string; tope: string; whatsapp: string; plantilla: string | null }) {
  const [salon, setSalon] = useState(salones[0]!.id)
  const [fecha, setFecha] = useState('')
  const [estado, setEstado] = useState<'inicio' | 'cargando' | 'error' | Respuesta>('inicio')
  const [error, setError] = useState('')
  const nombre = salones.find((s) => s.id === salon)?.name ?? ''
  const apartar = (f: string) => enlaceWhatsapp(whatsapp, mensajeWhatsapp(plantilla, { fecha: formatLongDate(f), salon: nombre }))

  async function consultar(e: React.FormEvent) {
    e.preventDefault()
    if (!fecha) return
    setEstado('cargando')
    try {
      const r = await fetch(`/api/disponibilidad?salon=${encodeURIComponent(salon)}&fecha=${fecha}`, { cache: 'no-store' })
      const body = await r.json()
      if (!r.ok) { setError(body.mensaje ?? 'No pudimos consultar; intenta de nuevo'); setEstado('error'); return }
      setEstado(body as Respuesta)
    } catch {
      setError('No pudimos consultar; intenta de nuevo'); setEstado('error')
    }
  }

  return (
    <section id="consulta" aria-labelledby="consulta-titulo" className="…">
      <h2 id="consulta-titulo">Consulta tu fecha</h2>
      <form onSubmit={consultar} className="…">
        {salones.length > 1 && (
          <label>Salón
            <select value={salon} onChange={(e) => setSalon(e.target.value)} className="min-h-11 …">
              {salones.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        )}
        <label>Fecha
          <input type="date" min={hoy} max={tope} value={fecha} onChange={(e) => setFecha(e.target.value)} required className="min-h-11 …" />
        </label>
        <button type="submit" disabled={estado === 'cargando'} className="min-h-11 …">
          {estado === 'cargando' ? 'Consultando…' : 'Consultar'}
        </button>
      </form>
      <div aria-live="polite">
        {estado === 'error' && <p role="alert">{error}</p>}
        {typeof estado === 'object' && (
          <div>
            {/* Texto + ícono; el color solo acompaña (D-25). */}
            <p>{estado.estado === 'disponible' ? 'Disponible' : estado.estado === 'ocupado' ? 'Ocupada' : 'Hay eventos ese día; pregunta por otro horario'} · {formatLongDate(estado.fecha)}</p>
            {estado.estado === 'disponible' && <a href={apartar(estado.fecha)} target="_blank" rel="noopener">Apartar por WhatsApp</a>}
            {estado.estado !== 'disponible' && (estado.sugerencias.length > 0 ? (
              <ul>{estado.sugerencias.map((f) => <li key={f}>{formatLongDate(f)} · <a href={apartar(f)} target="_blank" rel="noopener">Apartar por WhatsApp</a></li>)}</ul>
            ) : <p>No encontramos fechas libres cercanas; escríbenos y lo vemos juntos.</p>)}
          </div>
        )}
      </div>
      <p className="text-sm text-muted-foreground">La disponibilidad se confirma con el salón; consultar no aparta la fecha.</p>
    </section>
  )
}
```

Los `…` son las clases de estilo, que quien implementa elige con los tokens de la app según §2.4 del diseño. No hay lógica escondida en ellos.

`landing-page.tsx` arma las secciones en el orden de §2.1 y calcula en el servidor:
- `hoy` = `instantToLocal(new Date(), Company.timeZone).date` y `tope` = `addLocalDays(hoy, 548)`;
- los enlaces generales de WhatsApp con `mensajeWhatsapp(plantilla, {})`;
- los de paquete con `{ paquete, salon }` (este último si hay un solo salón);
- el `<script type="application/ld+json">` con `EventVenue` (nombre, dirección, teléfono, URL).

Las demás secciones son marcado directo sobre `pub.content` y no se pintan si están vacías:
- `hero-carrusel` (`scroll-snap`, botones anterior y siguiente con `aria-label`, avance cada 8 s solo si `matchMedia('(prefers-reduced-motion: reduce)')` es falso, en pausa con el puntero o el foco);
- `espacios` («Hasta N personas» si `capacity > 0`);
- `paquetes` («Desde» con el formateador de importes de la app sobre `BigInt(desde)`);
- `amenidades` (palomita con `aria-hidden` y el texto);
- `reservas`;
- `galeria` (cuadrícula y un `<dialog>` con anterior, siguiente y Esc);
- `ubicacion`, con este `iframe`:

  ```tsx
  <iframe src={`https://www.google.com/maps?q=${encodeURIComponent(consulta)}&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" title="Mapa de ubicación" />
  ```

  y «Cómo llegar» a `https://www.google.com/maps/search/?api=1&query=…`;
- `cierre`;
- `pie` («Hecho con Cita Ágil» → `https://citaagil.com`);
- `whatsapp-flotante` (solo `md:hidden`; `aria-label="Escribir por WhatsApp"`).

- [ ] **Step 6: `src/app/robots.ts`**

```ts
import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/inicio', '/calendario', '/citas', '/clientes', '/cobros', '/comisiones', '/eventos', '/mensajes', '/perfil', '/reportes', '/configuracion', '/empezar', '/login'] },
  }
}
```

Comprobar que `src/proxy.ts` no intercepta `/robots.txt`. Su `matcher` lo deja pasar a `NextResponse.next()`, porque no está en `SESSION_PATHS`.

- [ ] **Step 7: Correr las pruebas.** Run: `pnpm test -- tests/unit/landing-foto.test.ts` → PASS; `pnpm build` → exit 0; `pnpm test:e2e -- tests/e2e/landing.spec.ts` → PASS; `pnpm test:e2e` completo → verde (las demás suites siguen viendo el login en `/`).

- [ ] **Step 8: Revisión renderizada (D-25).** En desarrollo (`pnpm dev`, con `pnpm cli landing load --dir tests/fixtures/landing … --apply`), revisar a **390** y **1280** con capturas en `.superpowers/`:
  - contenido de ejemplo;
  - contenido largo: 12 paquetes, 24 amenidades y textos al tope;
  - sin galería ni paquetes;
  - un salón y tres salones (aparece el selector);
  - un salón por horario consultando un día `parcial`;
  - color de marca claro (`#F4D35E`) y oscuro (`#1F2A44`), cambiado en Configuración;
  - error de red (detener `pnpm dev` y consultar);
  - teclado: tabulación por carrusel, consulta, galería y diálogo.

  Anotar lo encontrado y lo corregido para el cierre.

- [ ] **Step 9: Commit**

```bash
git add src/app/page.tsx src/app/robots.ts src/components/landing tests/unit/landing-foto.test.ts tests/e2e
git commit -m "feat(landing): página pública con consulta de fechas, paquetes, galería y mapa"
```

---

### Task 7: documentación

**Files:**
- Create: `docs/funciones/pagina-publica.md`, `docs/tecnica/pagina-publica.md`, un caso nuevo en `docs/qa/casos/` (con el formato de los existentes)
- Modify: `docs/tecnica/operacion.md`, `docs/producto/modulos.md`, `docs/qa/permisos.md` (`system.landing`), `docs/README.md` y los README de carpeta

- [ ] **Step 1:** `docs/funciones/pagina-publica.md`. Qué muestra, cuándo aparece, cómo responde la consulta (ocupado, parcial, disponible, sugerencias), qué **no** revela, WhatsApp y Google Maps (sus cookies al llegar al mapa). Cita D-31 y el diseño, sin copiar fórmulas.
- [ ] **Step 2:** `docs/tecnica/pagina-publica.md`. Formato de `contenido.json` (tabla de §2.2), fotos, rutas, la excepción de lectura pública y la lista de claves permitidas, y los límites por IP.
- [ ] **Step 3:** `docs/tecnica/operacion.md`, sección «Página pública de un cliente». Armar la carpeta, `landing.sh --dry-run`, `--apply`, `--unpublish` y `cli landing status`.
- [ ] **Step 4:** `docs/producto/modulos.md`. Proponer el texto de «Página pública» (en todos los planes) y **pedir su aprobación al usuario antes del commit** (playbook, punto 6).
- [ ] **Step 5:** Caso QA. Cargar el contenido de ejemplo y consultar una fecha libre, una ocupada y una parcial a 390 y 1280; luego apagar la página y comprobar que `/` lleva al login.
- [ ] **Step 6:** `pnpm docs:check` → OK.
- [ ] **Step 7:** Commit `docs(landing): página pública en funciones, técnica, operación y QA`.

---

### Task 8: verificación final y cierre (coordinador)

- [x] **Step 1:** Puerta completa en la rama:
  - `pnpm check:versions`
  - `pnpm typecheck`
  - `pnpm lint`
  - `pnpm test`
  - `pnpm test:db`
  - `pnpm build`
  - `pnpm test:e2e`
  - `pnpm test:ops`
  - `pnpm docs:check`
  - `prisma migrate diff … --exit-code`, como en el cierre de V9

  Anotar el comando y el resultado exactos de cada uno.
- [x] **Step 2:** Comprobar que la revisión renderizada de la Task 6 está hecha y anotada.
- [x] **Step 3:** Revisión de rama (`requesting-code-review`) con foco en:
  - que ninguna respuesta pública trae claves fuera de la lista;
  - el límite por IP;
  - la ruta de fotos (sin `..`);
  - que nada de `src/app/(app)` quedó público;
  - que `/` sin contenido redirige.
- [x] **Step 4:** Registrar el cierre en `docs/status.md`: implementado y verificado, pruebas ejecutadas, desviaciones y versión MENOR (1.1.0 o 1.2.0 según el orden con el importador).
- [ ] **Step 5:** Commit, PR y merge solo cuando el usuario lo pida.
