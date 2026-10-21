# Documentación del proyecto — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Escribir la documentación de Cita Ágil para cuatro audiencias. Cada una debe encontrar su punto de partida desde `docs/README.md`:

- programadores y agentes;
- marketing;
- QA;
- usuarios por rol.

La documentación se apoya en un catálogo de funciones, que es la única fuente legible de reglas. Además, un script verifica enlaces, estados, IDs, citas al spec y secretos, y queda instalada la regla de mantenimiento al cierre de cada entrega.

**Architecture:** Markdown en `docs/`. `docs/funciones/` contiene una página por área con reglas `<PFX>-RN-NN` que citan el spec. `producto/`, `manual/`, `qa/` y `tecnica/` enlazan a esas reglas en lugar de copiarlas. `scripts/docs/check.mjs` es Node puro y no tiene dependencias, con pruebas en `node:test`. Cada tarea primero añade los enlaces a sus páginas en el `README.md` de su carpeta: el script falla por enlace roto, se escriben las páginas y el script pasa.

**Tech Stack:** Markdown (GitHub, Mermaid), Node 24 (`node:test`, `node:fs`), Prettier y ESLint del repo. Sin paquetes nuevos.

**Spec:** `docs/superpowers/specs/2026-10-21-documentacion-design.md` (decisiones §1, principio §2, estructura §3, etiquetas §4, contenido §5, exactitud y hallazgos §6, verificación §7, mantenimiento §8, convivencia con V5 §9, requisitos y CA §10, fuera de alcance §11). Fuente del producto: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r4), en adelante «el spec del producto».

## Global Constraints

**Rama y archivos**

- Rama `docs-mantenimiento` en `.worktrees/docs-mantenimiento`, creada desde `main` (Task 0). V5 corre en paralelo en `.worktrees/v5-citas-whatsapp`: no la toques.
- **El ejecutor no edita:**
  - `src/`, `prisma/`, `tests/`;
  - el spec del producto y el spec de documentación;
  - `docs/decisions.md`, `docs/status.md`, `docs/agent/*`;
  - `AGENTS.md`, el plan maestro, `package.json`;
  - los alcances y planes de otras entregas.

  Solo la Task 14 (coordinador) toca `AGENTS.md`, el playbook, el plan maestro, `package.json` y el `README.md` raíz (DOC-CA-11).
- El ejecutor solo crea o edita archivos en:
  - `docs/README.md`, `docs/glosario.md`;
  - `docs/funciones/`, `docs/producto/`, `docs/manual/`, `docs/qa/`, `docs/tecnica/`;
  - `docs/plantillas/`;
  - `scripts/docs/`;
  - `docs/superpowers/plans/2026-10-21-documentacion-hallazgos.md`.

**Regla única y estado**

- **Una regla, un lugar legible (spec §2).** Las reglas del producto solo se definen en `docs/funciones/` como `**<PFX>-RN-NN**`. Las demás carpetas las **enlazan**; como mucho, las resumen en una frase con su enlace. No se copian fórmulas, invariantes SQL, matrices completas ni columnas.
- **Etiquetas literales (spec §4):** `Disponible (Vn)`, `En construcción (Vn)`, `Planeado (Vn)`. Cabecera en cada página de `funciones/`, `manual/` y `qa/casos/`:
  `> Estado: <etiqueta> · Revisado: AAAA-MM-DD contra \`<commit corto>\` · Fuente: spec §…`
- El estado se decide con `docs/status.md` y `git log` en el momento de escribir, nunca de memoria. El commit de «Revisado» es `git rev-parse --short HEAD` de la rama al escribir la página.

**Exactitud y seguridad**

- **Exactitud (spec §6):** lo Disponible se describe leyendo el código y las pruebas.
  - Si el código y el spec del producto discrepan, la página describe lo que hace el código, marca la regla con `⚠ difiere del spec` y anota el hallazgo en `docs/superpowers/plans/2026-10-21-documentacion-hallazgos.md`.
  - No se corrige ni el código ni el spec.
- **Sin secretos (DOC-R-09):**
  - nada de contraseñas, tokens, contenido de `.env`, hosts de staging o producción, ni datos reales;
  - datos de ejemplo inventados y evidentes: «Salón Jardín Demo», «Ana Ejemplo», teléfono `55 0000 0000`.

**Lenguaje**

- Español de México, claro y en voz activa.
- `producto/` usa segunda persona hacia el dueño del salón y no tiene código en línea, rutas, nombres de tablas ni siglas internas (el script lo revisa).
- El manual y QA usan el **texto exacto** de botones y etiquetas, tomado del código.
- Citas al spec del producto en la forma `spec §3.2`, `D-14`, `CA-3`. Los IDs `CA-n` sin cero a la izquierda, tal como los escribe el spec.

**Comandos**

- Antes de cualquier comando: `export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"`.
- Verificación de cada tarea:
  - `node --test scripts/docs/check.test.mjs` en verde (desde la Task 1);
  - `node scripts/docs/check.mjs` → `docs:check OK`;
  - `pnpm exec prettier --check <archivos tocados>`;
  - `pnpm lint` si la tarea toca `scripts/`.

**Commits**

- `docs(scope): …` o `chore(docs): …`, terminando con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Sin `push`. Solo se hacen commits si el usuario aprobó ejecutar este plan.

---

## File Structure

| Archivo | Responsabilidad | Tarea |
|---|---|---|
| `scripts/docs/check.mjs` | Verificador sin dependencias (`checkDocs(root)`, `slugify`, `stripFences`, `headings`) | 1 |
| `scripts/docs/check.test.mjs` | Pruebas `node:test` del verificador | 1 |
| `docs/superpowers/plans/2026-10-21-documentacion-hallazgos.md` | Hallazgos H-xx (código ≠ spec, documentos atrasados) para el coordinador | 0 (y todas) |
| `docs/plantillas/funcion.md` · `caso-qa.md` · `tarea-manual.md` | Plantillas para copiar; el script no las revisa | 2 |
| `docs/README.md` | Puerta de entrada por audiencia | 2 |
| `docs/glosario.md` | Términos del producto ↔ nombre interno | 2 |
| `docs/{funciones,producto,manual,qa,tecnica}/README.md` | Índice de cada carpeta | 2 (se completan en su tarea) |
| `docs/tecnica/*.md` | Arquitectura, módulos, datos, trabajos, operación, cómo contribuir | 3 |
| `docs/funciones/<area>.md` | Catálogo, 13 áreas | 4–7 |
| `docs/qa/permisos.md` · `preparacion.md` | Matriz rol × acción; entorno y datos | 8 |
| `docs/manual/{propietario,administrador,vendedor}.md` | Tareas por rol | 9 |
| `docs/qa/casos/<area>.md` | Casos manuales | 10 |
| `docs/qa/ejecuciones.md` | Registro de ejecuciones reales (fecha, commit, caso, resultado) | 11 |
| `docs/producto/{README,modulos,lo-que-no-hace}.md` | Guía de producto | 12 |

**Áreas y prefijos** (fijos; los usan el catálogo, QA y el manual):

| Página `funciones/` y `qa/casos/` | Prefijo de regla | Prefijo de caso | Estado esperado (confirmar en la tarea) |
|---|---|---|---|
| `acceso-y-equipo.md` | `ACC-RN-` | `QA-ACC-` | Disponible (V0) |
| `configuracion.md` | `CFG-RN-` | `QA-CFG-` | Disponible (V0, V0.5) · onboarding Planeado (V8) |
| `clientes.md` | `CLI-RN-` | `QA-CLI-` | Disponible (V1, V2) |
| `eventos-y-cotizaciones.md` | `EVT-RN-` | `QA-EVT-` | Disponible (V1–V3) |
| `calendario-y-disponibilidad.md` | `CAL-RN-` | `QA-CAL-` | Disponible (V1, V2) |
| `pagos-y-saldo.md` | `PAG-RN-` | `QA-PAG-` | Disponible (V3) |
| `documentos.md` | `DCM-RN-` | `QA-DCM-` | Disponible (V4) |
| `citas.md` | `CIT-RN-` | `QA-CIT-` | En construcción (V5) |
| `mensajes-whatsapp.md` | `MSG-RN-` | `QA-MSG-` | En construcción (V5) |
| `comisiones.md` | `COM-RN-` | `QA-COM-` | Planeado (V6); revisar qué existe ya (H-04) |
| `caja-gastos-cobros.md` | `CAJ-RN-` | `QA-CAJ-` | Planeado (V6) |
| `panel-y-reportes.md` | `REP-RN-` | `QA-REP-` | Inicio parcial · reportes Planeado (V7) |
| `operacion.md` | `OPE-RN-` | `QA-OPE-` | Disponible en parte (V0) · completo Planeado (V9) |

`qa/casos/<area>.md` existe solo para las áreas con algo Disponible o En construcción.

---

### Task 0: Rama, worktree y registro de hallazgos

**Files:**
- Create: `docs/superpowers/plans/2026-10-21-documentacion-hallazgos.md`

**Interfaces:**
- Produces: el archivo de hallazgos con la forma de abajo. Todas las tareas añaden filas `H-06`, `H-07`… al final, sin renumerar.

- [ ] **Step 1: Crear el worktree desde `main`**

```bash
cd /Users/ingbrandonmtz/Documents/citaagil-single
export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"
git worktree add .worktrees/docs-mantenimiento -b docs-mantenimiento main
cd .worktrees/docs-mantenimiento
pnpm install --frozen-lockfile
bash scripts/agent/contexto.sh
```

Expected: rama `docs-mantenimiento`, árbol limpio. El `Dockerfile` modificado del checkout principal **no** aparece aquí, y no se toca.

- [ ] **Step 2: Anotar la base**

Run: `git rev-parse --short HEAD && sed -n 1,12p docs/status.md`

Anota el commit en tu informe al coordinador. Si `docs/status.md` ya dice que V5 se fusionó, avisa: cambia las etiquetas de citas y mensajes (Tasks 7 y 10).

- [ ] **Step 3: Crear el registro de hallazgos**

Contenido exacto de `docs/superpowers/plans/2026-10-21-documentacion-hallazgos.md`:

```markdown
# Hallazgos de la entrega de documentación

Spec: `docs/superpowers/specs/2026-10-21-documentacion-design.md` §6. Esta entrega **no** corrige código ni spec: anota y propone. El coordinador decide.

| ID | Dónde | Qué pasa | Fuente | Propuesta | Decisión |
|---|---|---|---|---|---|
| H-01 | `docs/agent/compilacion.md` | Describe V3b en curso; `main` ya tiene V4b y V5 está en ejecución | `git log`, `docs/status.md` | Reescribir en el cierre (coordinador) | Task 14 |
| H-02 | Cabecera del spec del producto | Dice «implementación no iniciada» (r4) | spec línea 3 | Actualizar la cabecera con aprobación del usuario | Usuario |
| H-03 | Plan maestro, tabla de entregas | V2 figura «pendiente de brainstorm» y V4 «pendiente», aunque ambas están en `main` | plan maestro | Corregir las filas | Task 14 |
| H-04 | `src/modules/commissions`, `tests/db/ca12-commissions.test.ts` | Hay código de comisiones aunque el módulo es V6 | árbol | Aclarar qué está Disponible (Task 7) | Pendiente |
| H-05 | `docs/decisions.md` D-26, D-27 | Están en el índice pero no en el spec del producto | `docs/decisions.md` | Escribirlas en el spec con aprobación del usuario | Usuario |
```

- [ ] **Step 4: Commit**

```bash
git add docs/superpowers/plans/2026-10-21-documentacion-hallazgos.md
git commit -m "docs(hallazgos): registro de hallazgos de la entrega de documentación

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1: Verificador `scripts/docs/check.mjs` (TDD)

Cubre DOC-CA-02 (etiquetas y secciones), DOC-CA-03 (reglas con fuente que existe), DOC-CA-08 (jerga en `producto/`) y DOC-CA-09 (secretos).

**Files:**
- Create: `scripts/docs/check.test.mjs`
- Create: `scripts/docs/check.mjs`

**Interfaces:**
- Produces:
  - `checkDocs(root: string): Array<{ file: string, line: number, rule: 'link'|'anchor'|'status'|'sections'|'duplicate-id'|'unknown-rule'|'unknown-qa'|'unknown-spec-id'|'secret'|'jargon', message: string }>`;
  - `slugify(heading: string): string` (anclas al estilo GitHub);
  - `stripFences(text: string): string`;
  - `headings(text: string): Array<{ level, text, slug, line }>`;
  - constantes `SPEC_PATH`, `DECISIONS_PATH`, `SCANNED`, `STATUS_LABELS`, `CATALOG_SECTIONS`.
- CLI: `node scripts/docs/check.mjs [raíz]` imprime `archivo:línea: [regla] mensaje` y sale con 1, o imprime `docs:check OK` y sale con 0.
- Alcance que revisa: `README.md`, `docs/README.md`, `docs/glosario.md`, `docs/funciones/`, `docs/producto/`, `docs/manual/`, `docs/qa/`, `docs/tecnica/`. **No** revisa `docs/superpowers/`, `docs/agent/` ni `docs/plantillas/`.
- Qué cuenta como definición y como cita:
  - **Definición de regla:** un elemento de lista que empieza con `**PFX-RN-NN**`, solo en `docs/funciones/`.
  - **Definición de caso:** un encabezado `##`–`####` que empieza con `QA-PFX-NN`, solo en `docs/qa/casos/`.
  - **Citas de `CA-n` y `D-nn`:** deben existir como `**CA-n` o `**D-nn` en el spec del producto, o como fila `| D-nn |` en `docs/decisions.md`. `DOC-CA-xx` no cuenta.
  - Bloques de código y código en línea: no se revisan como enlaces. Los bloques tampoco se revisan como citas.

- [ ] **Step 1: Escribir las pruebas**

`scripts/docs/check.test.mjs`:

```js
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { SPEC_PATH, checkDocs, slugify } from './check.mjs'

const PAGE = `# Clientes

> Estado: Disponible (V1) · Revisado: 2026-10-22 contra \`abc1234\` · Fuente: spec §2.1

## Qué resuelve

Guarda a quien pregunta por una fecha.

## Quién puede hacerlo

Todos los roles.

## Reglas

1. **CLI-RN-01** Si el teléfono ya existe, se avisa y se puede crear otro. Fuente: CA-1, D-01.

## Límites actuales

Ninguno.

## Dónde se ve

Pantalla Clientes.

## Referencias

Spec §2.1.
`

const CASES = `# Casos — Clientes

> Estado: Disponible (V1) · Revisado: 2026-10-22 contra \`abc1234\` · Fuente: spec §2.1

### QA-CLI-01 — Alta de cliente

Cubre CLI-RN-01 y CA-1.
`

function repo(overrides = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'docs-check-'))
  const files = {
    [SPEC_PATH]: '- **CA-1** algo\n- **D-01 Single tenant.** algo\n',
    'docs/README.md': '# Docs\n\n[Clientes](funciones/clientes.md#qué-resuelve)\n',
    'docs/funciones/clientes.md': PAGE,
    'docs/qa/casos/clientes.md': CASES,
    ...overrides,
  }
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
    writeFileSync(path.join(root, rel), content)
  }
  return root
}
const rules = (overrides) => checkDocs(repo(overrides)).map((e) => e.rule)

test('slugify sigue las anclas de GitHub', () => {
  assert.equal(slugify('Qué resuelve'), 'qué-resuelve')
  assert.equal(slugify('QA-CAL-01 — Apartar una fecha'), 'qa-cal-01--apartar-una-fecha')
  assert.equal(slugify('`Estado` y **saldo**'), 'estado-y-saldo')
})

test('un árbol correcto no tiene problemas', () => {
  assert.deepEqual(checkDocs(repo()), [])
})

test('enlace roto y ancla inexistente', () => {
  assert.deepEqual(rules({ 'docs/README.md': '[x](funciones/no-existe.md)\n' }), ['link'])
  assert.deepEqual(rules({ 'docs/README.md': '[x](funciones/clientes.md#no-hay)\n' }), ['anchor'])
})

test('enlaces dentro de código no se revisan', () => {
  assert.deepEqual(rules({ 'docs/README.md': '```\n[x](no-existe.md)\n```\n' }), [])
  assert.deepEqual(rules({ 'docs/README.md': 'Usa `[x](no.md)` así.\n' }), [])
})

test('cabecera de estado obligatoria y con revisión', () => {
  const sinEstado = PAGE.replace(/^> Estado:.*$/m, '')
  assert.deepEqual(rules({ 'docs/funciones/clientes.md': sinEstado }), ['status'])
  const sinRevision = PAGE.replace(/ · Revisado:.*$/m, '')
  assert.deepEqual(rules({ 'docs/funciones/clientes.md': sinRevision }), ['status'])
})

test('secciones del catálogo: presentes y en orden', () => {
  const sinDonde = PAGE.replace('## Dónde se ve\n\nPantalla Clientes.\n\n', '')
  assert.deepEqual(rules({ 'docs/funciones/clientes.md': sinDonde }), ['sections'])
  const limites = '## Límites actuales\n\nNinguno.\n\n'
  const desordenada = PAGE.replace(limites, '') + '\n' + limites
  assert.deepEqual(rules({ 'docs/funciones/clientes.md': desordenada }), ['sections'])
})

test('IDs duplicados y referencias sin definir', () => {
  assert.deepEqual(rules({ 'docs/funciones/otra.md': PAGE }), ['duplicate-id'])
  assert.deepEqual(rules({ 'docs/qa/casos/clientes.md': CASES + '\nCubre CLI-RN-09.\n' }), [
    'unknown-rule',
  ])
  assert.deepEqual(rules({ 'docs/qa/README.md': 'Ver QA-CLI-07.\n' }), ['unknown-qa'])
})

test('CA y D citados deben existir en el spec; DOC-CA no cuenta', () => {
  assert.deepEqual(rules({ 'docs/qa/casos/clientes.md': CASES.replace('CA-1', 'CA-99') }), [
    'unknown-spec-id',
  ])
  assert.deepEqual(rules({ 'docs/README.md': '# Docs\n\nCumple DOC-CA-01.\n' }), [])
})

test('las decisiones del índice docs/decisions.md también cuentan', () => {
  assert.deepEqual(rules({ 'docs/README.md': 'Según D-26.\n' }), ['unknown-spec-id'])
  assert.deepEqual(
    rules({
      'docs/decisions.md': '| D-26 | Algo | Motivo | §3 |\n',
      'docs/README.md': 'Según D-26.\n',
    }),
    [],
  )
})

test('secretos', () => {
  assert.deepEqual(rules({ 'docs/qa/preparacion.md': 'DATABASE_URL=postgresql://u:p@h/db\n' }), [
    'secret',
  ])
  assert.deepEqual(rules({ 'docs/qa/preparacion.md': 'Define `DATABASE_URL` en `.env`.\n' }), [])
})

test('jerga interna en la guía de producto', () => {
  assert.deepEqual(rules({ 'docs/producto/README.md': 'El evento queda en HOLD.\n' }), ['jargon'])
  assert.deepEqual(rules({ 'docs/producto/README.md': 'Usa `src/`.\n' }), ['jargon'])
  assert.deepEqual(rules({ 'docs/producto/README.md': '[Ver](../funciones/clientes.md)\n' }), [])
})
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `node --test scripts/docs/check.test.mjs`
Expected: FAIL, `Cannot find module '.../scripts/docs/check.mjs'`.

- [ ] **Step 3: Implementar el verificador**

`scripts/docs/check.mjs`:

```js
// Revisa la documentación por audiencias: enlaces, cabeceras de estado, secciones del catálogo,
// IDs de reglas y casos, citas al spec, secretos y jerga en la guía de producto.
// Uso: node scripts/docs/check.mjs [raíz]. Sin dependencias.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const SPEC_PATH = 'docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md'
export const DECISIONS_PATH = 'docs/decisions.md'
export const SCANNED = [
  'README.md',
  'docs/README.md',
  'docs/glosario.md',
  'docs/funciones',
  'docs/producto',
  'docs/manual',
  'docs/qa',
  'docs/tecnica',
]
export const STATUS_LABELS = ['Disponible', 'En construcción', 'Planeado']
export const CATALOG_SECTIONS = [
  'Qué resuelve',
  'Quién puede hacerlo',
  'Estados y cambios de estado',
  'Reglas',
  'Límites actuales',
  'Dónde se ve',
  'Referencias',
]
const OPTIONAL_SECTIONS = new Set(['Estados y cambios de estado'])
const SECRET_PATTERNS = [
  /BETTER_AUTH_SECRET=\S/,
  /DATABASE_URL=\S/,
  /LEBYTEK_[A-Z_]+=\S/,
  /SMTP_[A-Z_]*PASS[A-Z_]*=\S/,
  /postgres(?:ql)?:\/\/[^\s:/@]+:[^\s@]+@/,
]
const JARGON =
  /\b(?:HOLD|DRAFT|QUOTED|CONFIRMED|EXPIRED|COMPLETED|CANCELLED|bps|Prisma|pg-boss|Server Action|usecase|tx)\b|src\//
const RULE_DEF = /^\s*(?:\d+\.|[-*])\s+\*\*([A-Z]{3,4}-RN-\d{2})\*\*/
const RULE_REF = /(?<![\w-])[A-Z]{3,4}-RN-\d{2}(?!\d)/g
const QA_DEF = /^#{2,4}\s+(QA-[A-Z]{3,4}-\d{2})(?!\d)/
const QA_REF = /(?<![\w-])QA-[A-Z]{3,4}-\d{2}(?!\d)/g
const SPEC_REFS = [/(?<![\w-])CA-\d+(?!\d)/g, /(?<![\w-])D-\d{2}(?!\d)/g]
const REVIEWED = /· Revisado: \d{4}-\d{2}-\d{2} contra `[0-9a-f]{7,40}`/
const LINK = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g

export function slugify(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-')
}

// Vacía las líneas dentro de bloques ``` o ~~~; conserva la numeración.
export function stripFences(text) {
  let inFence = false
  return text
    .split('\n')
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence
        return ''
      }
      return inFence ? '' : line
    })
    .join('\n')
}

export function headings(text) {
  const counts = new Map()
  const out = []
  stripFences(text)
    .split('\n')
    .forEach((line, i) => {
      const m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line)
      if (!m) return
      const base = slugify(m[2])
      const n = counts.get(base) ?? 0
      counts.set(base, n + 1)
      out.push({
        level: m[1].length,
        text: m[2].trim(),
        slug: n ? `${base}-${n}` : base,
        line: i + 1,
      })
    })
  return out
}

function walk(root, rel) {
  const abs = path.join(root, rel)
  if (!existsSync(abs)) return []
  if (statSync(abs).isFile()) return rel.endsWith('.md') ? [rel] : []
  return readdirSync(abs)
    .sort()
    .flatMap((name) => walk(root, path.posix.join(rel, name)))
}

export function checkDocs(root) {
  const errors = []
  const add = (file, line, rule, message) => errors.push({ file, line, rule, message })
  const files = SCANNED.flatMap((rel) => walk(root, rel))
  const texts = new Map(files.map((f) => [f, readFileSync(path.join(root, f), 'utf8')]))
  const specFile = path.join(root, SPEC_PATH)
  const specText = existsSync(specFile) ? readFileSync(specFile, 'utf8') : ''
  const decisionsFile = path.join(root, DECISIONS_PATH)
  const decisionsText = existsSync(decisionsFile) ? readFileSync(decisionsFile, 'utf8') : ''
  const specIds = new Set([
    ...[...specText.matchAll(/\*\*((?:CA|D)-\d+)/g)].map((m) => m[1]),
    ...[...decisionsText.matchAll(/^\| (D-\d+) \|/gm)].map((m) => m[1]),
  ])

  const ruleDefs = new Map()
  const qaDefs = new Map()
  const define = (defs, id, file, line) => {
    if (defs.has(id)) add(file, line, 'duplicate-id', `${id} ya está definido en ${defs.get(id)}`)
    else defs.set(id, file)
  }
  for (const [file, text] of texts) {
    stripFences(text)
      .split('\n')
      .forEach((line, i) => {
        const rule = file.startsWith('docs/funciones/') && RULE_DEF.exec(line)
        if (rule) define(ruleDefs, rule[1], file, i + 1)
        const qa = file.startsWith('docs/qa/casos/') && QA_DEF.exec(line)
        if (qa) define(qaDefs, qa[1], file, i + 1)
      })
  }

  for (const [file, text] of texts) {
    const dir = path.posix.dirname(file)
    const lines = stripFences(text).split('\n')
    const isPage = (prefix) => file.startsWith(prefix) && path.posix.basename(file) !== 'README.md'

    const checkLink = (n, target) => {
      if (/^(?:https?|mailto|tel):/i.test(target)) return
      const [rawPath, anchor] = target.split('#')
      const clean = decodeURIComponent(rawPath).replace(/:\d+(?:-\d+)?$/, '')
      const rel =
        clean === ''
          ? file
          : clean.startsWith('/')
            ? clean.slice(1)
            : path.posix.normalize(path.posix.join(dir, clean))
      const abs = path.join(root, rel)
      if (!existsSync(abs)) return add(file, n, 'link', `enlace roto: ${target}`)
      if (!anchor || !rel.endsWith('.md')) return
      const targetText = texts.get(rel) ?? readFileSync(abs, 'utf8')
      if (!headings(targetText).some((h) => h.slug === decodeURIComponent(anchor)))
        add(file, n, 'anchor', `ancla inexistente: ${target}`)
    }

    if (isPage('docs/funciones/') || isPage('docs/manual/') || file.startsWith('docs/qa/casos/')) {
      const status = lines.find((l) => l.startsWith('> Estado: '))
      if (!status || !STATUS_LABELS.some((s) => status.includes(s)) || !REVIEWED.test(status))
        add(
          file,
          1,
          'status',
          'falta «> Estado: <etiqueta> · Revisado: AAAA-MM-DD contra `commit`»',
        )
    }

    if (isPage('docs/funciones/')) {
      const found = headings(text)
        .filter((h) => h.level === 2 && CATALOG_SECTIONS.includes(h.text))
        .map((h) => h.text)
      const missing = CATALOG_SECTIONS.filter(
        (s) => !OPTIONAL_SECTIONS.has(s) && !found.includes(s),
      )
      const ordered = CATALOG_SECTIONS.filter((s) => found.includes(s))
      if (missing.length) add(file, 1, 'sections', `faltan secciones: ${missing.join(', ')}`)
      else if (found.join('|') !== ordered.join('|'))
        add(file, 1, 'sections', `secciones fuera de orden: ${found.join(' → ')}`)
    }

    lines.forEach((line, i) => {
      const n = i + 1
      for (const [m] of line.matchAll(RULE_REF))
        if (!ruleDefs.has(m))
          add(file, n, 'unknown-rule', `${m} no está definida en docs/funciones/`)
      for (const [m] of line.matchAll(QA_REF))
        if (!qaDefs.has(m)) add(file, n, 'unknown-qa', `${m} no está definido en docs/qa/casos/`)
      for (const re of SPEC_REFS)
        for (const [m] of line.matchAll(re))
          if (!specIds.has(m))
            add(file, n, 'unknown-spec-id', `${m} no existe en el spec ni en docs/decisions.md`)
      const noInlineCode = line.replace(/`[^`]*`/g, (s) => ' '.repeat(s.length))
      for (const m of noInlineCode.matchAll(LINK)) checkLink(n, m[1])
      if (file.startsWith('docs/producto/')) {
        const visible = line.replace(/\]\([^)]*\)/g, ']')
        if (visible.includes('`') || JARGON.test(visible))
          add(file, n, 'jargon', 'término interno en la guía de producto; usa el glosario')
      }
    })

    text.split('\n').forEach((line, i) => {
      if (SECRET_PATTERNS.some((re) => re.test(line)))
        add(file, i + 1, 'secret', 'posible secreto o credencial')
    })
  }
  return errors
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
if (isMain) {
  const errors = checkDocs(path.resolve(process.argv[2] ?? '.'))
  for (const e of errors) console.error(`${e.file}:${e.line}: [${e.rule}] ${e.message}`)
  if (errors.length) {
    console.error(`docs:check: ${errors.length} problema(s)`)
    process.exit(1)
  }
  console.log('docs:check OK')
}
```

- [ ] **Step 4: Correr las pruebas y el script sobre el repo**

```bash
node --test scripts/docs/check.test.mjs
node scripts/docs/check.mjs
pnpm exec prettier --check scripts/docs
pnpm lint
```

Expected:

- `pass 11`, `fail 0`;
- `docs:check OK` (hoy solo revisa el `README.md` raíz);
- Prettier sin cambios;
- ESLint sin errores.

- [ ] **Step 5: Commit**

```bash
git add scripts/docs
git commit -m "chore(docs): verificador de documentación sin dependencias

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Entrada, glosario, plantillas e índices de carpeta

Cubre DOC-CA-01 (≤ 2 clics desde `docs/README.md`) y la base de §3 y §4 del spec.

**Files:**
- Create: `docs/plantillas/funcion.md`, `docs/plantillas/caso-qa.md`, `docs/plantillas/tarea-manual.md`
- Create: `docs/README.md`, `docs/glosario.md`
- Create: `docs/funciones/README.md`, `docs/producto/README.md`, `docs/manual/README.md`, `docs/qa/README.md`, `docs/tecnica/README.md`

**Interfaces:**
- Produces:
  - las plantillas exactas de abajo, que copian las Tasks 4–10;
  - los cinco `README.md` de carpeta con una sección `## Páginas`. Cada tarea posterior añade ahí sus enlaces **antes** de escribir sus páginas.

- [ ] **Step 1: Plantillas**

`docs/plantillas/funcion.md`:

````markdown
# <Nombre del área>

> Estado: <Disponible (Vn) | En construcción (Vn) | Planeado (Vn)> · Revisado: AAAA-MM-DD contra `<commit>` · Fuente: spec §x.y

## Qué resuelve

Dos a cuatro frases sin jerga: qué problema del salón resuelve esta área.

## Quién puede hacerlo

| Acción | Propietario | Administrador | Vendedor |
|---|---|---|---|
| <acción en palabras de la interfaz> | Sí | Sí, en sus salones | No |

Detalle por estado: [matriz de permisos](../qa/permisos.md) · spec §4.3.

## Estados y cambios de estado

(Solo si el área tiene estados; si no, borra esta sección.)

```mermaid
stateDiagram-v2
    [*] --> Borrador
```

| Desde | Hacia | Quién | Qué lo dispara |
|---|---|---|---|

## Reglas

1. **PFX-RN-01** Si <situación>, entonces <resultado observable>. La persona ve: «<mensaje exacto>». Fuente: spec §x.y, D-nn, CA-n.

## Límites actuales

- Lo que falta, lo mínimo y lo diferido (O-xx, spec §2.2).

## Dónde se ve

- Pantalla y ruta: Calendario (`/calendario`), pestaña Pagos de `/eventos/[id]`.

## Referencias

- Spec del producto §…, alcance y plan de la entrega, pruebas: `tests/db/…`, `tests/e2e/…`.
````

`docs/plantillas/caso-qa.md`:

```markdown
### QA-PFX-01 — <Qué se comprueba, en una línea>

| Campo | Valor |
|---|---|
| Prioridad | alta / normal |
| Cubre | [PFX-RN-01](../../funciones/<area>.md#reglas) · CA-n |
| Rol | Propietario / Administrador / Vendedor (salón asignado: …) |
| Dispositivo | Móvil 390×844 / Escritorio ≥1280 / Ambos |
| Automatizado | sí: `tests/e2e/x.spec.ts` · parcial · no |

**Precondición:** estado de los datos antes de empezar.

**Pasos:**
1. Entra a «Calendario».
2. Toca «Nueva reserva».

**Resultado esperado:** lo que se ve en pantalla, sin leer la base de datos.

**Negativos:**
- Variante que debe fallar → mensaje exacto.
```

Prioridad `alta`: recorrido principal, dinero, permisos y pérdida de fecha. El resto, `normal`.

`docs/plantillas/tarea-manual.md`:

```markdown
### <Verbo + objeto: «Apartar una fecha»>

**Para qué:** una frase.
**Quién:** roles que pueden ([permisos](../qa/permisos.md)).

1. Paso con el texto exacto del botón: toca «Apartar».
2. …

**Al terminar ves:** …
**Si algo sale mal:** «<mensaje exacto>» significa … ([regla](../funciones/<area>.md#reglas)).
```

- [ ] **Step 2: Índices de carpeta**

Cada `README.md` de carpeta tiene: `# <Título>`, un párrafo de para quién es y cómo leerla, y una sección `## Páginas` vacía, que se llena en su tarea. Títulos:

- `funciones/`: «Catálogo de funciones». Explica que es la fuente legible de reglas, que el spec del producto manda y qué significan las tres etiquetas.
- `producto/`: «Guía de producto».
- `manual/`: «Manual de uso».
- `qa/`: «QA».
- `tecnica/`: «Documentación técnica».

- [ ] **Step 3: `docs/README.md`**

Estructura:

- `# Documentación de Cita Ágil`;
- dos frases de qué es el producto (spec del producto §1.1);
- una tabla «¿Quién eres? → Empieza aquí → Luego» con estas filas:
  - Programador o agente → `tecnica/README.md` → `../AGENTS.md`, `funciones/README.md`;
  - Marketing → `producto/README.md` → `glosario.md`;
  - QA → `qa/README.md` → `funciones/README.md`;
  - Usuario del producto → `manual/README.md`;
- `## Cómo está organizada`: el principio «una regla, un lugar legible» (spec de documentación §2) en tres frases y las etiquetas de §4;
- `## Documentos de coordinación`: enlaces a `superpowers/specs/…` (spec del producto), `status.md`, `decisions.md` y `superpowers/plans/2026-10-12-cita-agil-master-plan.md`, con una línea cada uno.

- [ ] **Step 4: `docs/glosario.md`**

Tabla `Término | Qué es | Nombre interno | Más información`. Términos mínimos:

- personas y estructura: Instalación, Salón, Propietario, Administrador, Vendedor, Cliente, Etapa comercial (`PipelineStage`: Contactado, Cotizado, Seguimiento, Ganado, Perdido);
- reserva: Evento o reserva, Captura rápida, Borrador (`DRAFT`), Cotización (`QUOTED`), Apartado (`HOLD`), Vencimiento del apartado, Confirmado (`CONFIRMED`), Vencido (`EXPIRED`), Cancelado (`CANCELLED`), Realizado (`COMPLETED`), Bloqueo administrativo, Ocupación, Montaje y limpieza (buffers);
- precio: Línea de precio, Paquete, Servicio, Descuento;
- dinero: Contratado, Cobrado, Pendiente, Saldo a favor, Anticipo mínimo, Abono (pago), Método de pago (Efectivo, Transferencia, Otro), Anulación, Devolución;
- documentos: Recibo, Contrato, Estado de cuenta, Folio, Plantilla;
- citas y mensajes: Cita, Recordatorio, Mensaje incierto;
- otros: Comisión, Caja, Gasto, Módulo habilitado, Instalación demo.

Los textos de pantalla salen de los rótulos del código. Búscalos con:

```bash
grep -rn "Apartado\|Confirmado\|Realizado\|Borrador" src/modules/scheduling/status-paint.ts src/modules/events src/modules/prototypes/status.ts
```

La columna «Más información» enlaza al área del catálogo (por ejemplo `funciones/calendario-y-disponibilidad.md`). **En esta tarea esos enlaces todavía no existen**, así que van como texto sin enlace y la Task 7 los convierte en enlaces.

- [ ] **Step 5: Verificar**

```bash
node scripts/docs/check.mjs
pnpm exec prettier --write docs/README.md docs/glosario.md docs/plantillas docs/funciones docs/producto docs/manual docs/qa docs/tecnica
pnpm exec prettier --check docs/README.md docs/glosario.md docs/plantillas docs/funciones docs/producto docs/manual docs/qa docs/tecnica
```

Expected: `docs:check OK`. Si sale `link`, el enlace apunta a una página futura: quítalo hasta su tarea.

- [ ] **Step 6: Commit**

```bash
git add docs/README.md docs/glosario.md docs/plantillas docs/funciones docs/producto docs/manual docs/qa docs/tecnica
git commit -m "docs: entrada por audiencia, glosario, plantillas e índices

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Documentación técnica

Cubre DOC-CA-07 y spec de documentación §5.5.

**Files:**
- Modify: `docs/tecnica/README.md` (sección `## Páginas`)
- Create: `docs/tecnica/arquitectura.md`, `modulos.md`, `datos.md`, `trabajos.md`, `operacion.md`, `como-contribuir.md`

- [ ] **Step 1: Enlazar las páginas que faltan y ver fallar el verificador**

En `docs/tecnica/README.md`, bajo `## Páginas`, añade:

- un orden de lectura con los seis enlaces (`arquitectura.md`, `modulos.md`, `datos.md`, `trabajos.md`, `operacion.md`, `como-contribuir.md`) y una línea cada uno;
- una nota: «Las reglas de arquitectura que no se negocian están en [AGENTS.md](../../AGENTS.md#arquitectura-que-no-se-negocia-en-una-tarea); aquí se explican con ejemplos».

Run: `node scripts/docs/check.mjs`
Expected: FAIL con seis `[link] enlace roto`.

- [ ] **Step 2: Leer las fuentes**

- `AGENTS.md` (arquitectura y comandos);
- spec del producto §5 y §6 (`sed -n 259,447p` del spec);
- plan maestro, «Mapa de archivos»;
- el árbol real:

```bash
ls src/modules src/usecases src/jobs/handlers src/cli/commands src/lib scripts/ops
sed -n 1,20p src/jobs/queues.ts
grep -n "^model \|^enum " prisma/schema.prisma
cat src/lib/config.ts
cat Dockerfile docker-compose.yml
```

- [ ] **Step 3: `arquitectura.md`**

- Un diagrama Mermaid `flowchart` de capas: página (Server Component) → `requireCtx()` → `queries.ts`; formulario → Server Action → `parse(Zod)` → `requireCtx()` → `src/usecases/*` → `service.ts` de módulos → Prisma → PostgreSQL. Aparte, `worker` (pg-boss) y `cli`, misma imagen.
- **Recorrido real de «registrar un abono»:** abre los archivos y nombra cada paso con su archivo. Empieza por `src/app/(app)/eventos/[id]/payments-tab.tsx` → `actions.ts` → `src/usecases/register-payment.ts` → `src/modules/payments/service.ts` → `withIdempotency` (`src/lib/idempotency.ts`) → bloqueo del evento (`src/modules/events/lock.ts`) → `post-payment.ts` y emisión del recibo.
- Secciones cortas: permisos (`src/lib/authz.ts`: roles, `Action`, `authorize`), dinero (`src/lib/money.ts`), tiempo (`src/lib/time.ts`), errores y `Result` (`src/lib/errors.ts`, `src/lib/result.ts`), idempotencia. Para cada una: qué es, un ejemplo y el enlace a la sección del spec del producto.

- [ ] **Step 4: `modulos.md`**

Una tabla con **una fila por cada directorio de `src/modules/`** y otra tabla con **una fila por cada archivo de `src/usecases/`**. Columnas:

- módulos: `Módulo | Qué posee (tablas) | Expone | Lo usan`;
- casos de uso: `Caso de uso | Qué hace | Módulos que coordina`.

«Lo usan» y «Módulos que coordina» salen de:

```bash
grep -rln "@/modules/<m>/" src --include='*.ts' --include='*.tsx'
```

Al final, «Planeados», con los módulos del spec del producto §6.3 que aún no existen (`appointments`, `notifications` En construcción V5; `expenses`, `reports` Planeado), con su etiqueta. `prototypes` se explica como las propuestas visuales de V0.5.

- [ ] **Step 5: `datos.md`**

- Un `erDiagram` de Mermaid con todas las entidades `model` de `prisma/schema.prisma`, solo con relaciones y sin columnas, y una frase por entidad.
- Las entidades de auth (`Session`, `Account`, `Verification`) van juntas, en una línea.
- Enlaza a `../../prisma/schema.prisma` y al spec del producto §5.1–§5.2.
- Comprueba que no falta ninguna:

```bash
grep -c "^model " prisma/schema.prisma
grep -o "^    [A-Z][A-Za-z]* " docs/tecnica/datos.md | sort -u | wc -l
```

- [ ] **Step 6: `trabajos.md`, `operacion.md`, `como-contribuir.md`**

- `trabajos.md`:
  - una fila por cola de `src/jobs/queues.ts` y su handler en `src/jobs/handlers/` (qué hace, cuándo corre y qué acción `system.*` usa);
  - una fila por comando de `src/cli/commands/`, con su uso (`pnpm cli <comando> --…`);
  - las colas de §8.3 del spec que aún no existen (`reminders.*`), etiquetadas En construcción (V5).
- `operacion.md`:
  - lo que hay en `scripts/ops/` y el Dockerfile;
  - `/api/health`;
  - variables de entorno **solo por nombre y propósito**, leídas de `src/lib/config.ts`;
  - lo Planeado de V9 (`upgrade.sh`, demo, `seed-demo`) con etiqueta;
  - ningún valor de ejemplo con `=`.
- `como-contribuir.md`:
  - el ciclo spec → alcance → plan (`writing-plans`) → SDD → revisión → cierre, enlazando `../../AGENTS.md` y `../agent/playbook.md`;
  - comandos de verificación (lista de `AGENTS.md`, enlazada, no copiada);
  - «Documentar una entrega»: la lista de spec de documentación §8, que la Task 14 instala en el playbook. Aquí solo va el enlace al playbook más una frase.

- [ ] **Step 7: Verificar contra el árbol**

```bash
node scripts/docs/check.mjs
for m in $(ls src/modules); do grep -q "\`$m\`" docs/tecnica/modulos.md || echo "falta módulo $m"; done
for u in $(ls src/usecases | sed 's/\.ts$//'); do grep -q "$u" docs/tecnica/modulos.md || echo "falta caso $u"; done
pnpm exec prettier --write docs/tecnica && pnpm exec prettier --check docs/tecnica
```

Expected: `docs:check OK` y ninguna línea «falta …».

- [ ] **Step 8: Commit**

```bash
git add docs/tecnica docs/superpowers/plans/2026-10-21-documentacion-hallazgos.md
git commit -m "docs(tecnica): arquitectura, módulos, datos, trabajos y operación

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tasks 4–7: Catálogo de funciones — procedimiento común

Cada tarea del catálogo sigue estos pasos con sus áreas. Las listas «Reglas mínimas» de cada tarea son el **piso**, no el techo: toda regla con efecto visible que encuentres en el código entra en la página.

1. **Enlazar y ver fallar.** En `docs/funciones/README.md`, sección `## Páginas`, añade una fila por área: `Área | Estado | Qué cubre`, con enlace. Corre `node scripts/docs/check.mjs`; debe dar FAIL `[link]` por cada página nueva.
2. **Decidir el estado** con `docs/status.md` y `git log --oneline -- <rutas del área>`. Escribe la cabecera con `git rev-parse --short HEAD`.
3. **Leer** las fuentes listadas en la tarea: secciones del spec del producto, alcance de la entrega, código y pruebas.
4. **Escribir** la página copiando `docs/plantillas/funcion.md`.
   - La tabla «Quién puede hacerlo» sale de `src/lib/authz.ts`: qué rol tiene cada `Action` y en qué salones (`venueIds`).
   - Los mensajes exactos salen de los `throw`/`err(...)` y de los textos de la UI:

     ```bash
     grep -rn "message:\|toast\|setError\|<FormMessage" <rutas>
     ```

   - Cada regla con fuente.
   - Si el código contradice al spec, marca la regla con `⚠ difiere del spec` y añade un H-xx.
5. **Comprobar las reglas contra las pruebas.** Para cada regla Disponible, busca la prueba que la cubre:

   ```bash
   grep -rln "<palabra clave>" tests/db tests/unit tests/e2e
   ```

   y nómbrala en «Referencias». Si no hay prueba, no pasa nada: QA la cubrirá (Task 10).
6. **Verificar:**

   ```bash
   node scripts/docs/check.mjs
   pnpm exec prettier --write docs/funciones && pnpm exec prettier --check docs/funciones
   ```

7. **Commit** `docs(funciones): <áreas>`, incluyendo el archivo de hallazgos si cambió.

### Task 4: Catálogo — acceso y equipo, configuración, clientes

**Files:**
- Modify: `docs/funciones/README.md`
- Create: `docs/funciones/acceso-y-equipo.md`, `configuracion.md`, `clientes.md`

**Interfaces:**
- Produces: reglas `ACC-RN-*`, `CFG-RN-*`, `CLI-RN-*` que citan las Tasks 8–12.

**`acceso-y-equipo.md`**

- Fuentes:
  - spec del producto: §1.2, §4.1–§4.4, §10 (recuperación de acceso, seguridad), D-05, CA-1, CA-22, CA-23;
  - código: `src/lib/authz.ts`, `src/lib/authz/server.ts`, `src/modules/auth-access/`, `src/app/(auth)/login`, `src/app/(auth)/restablecer`, `src/app/(app)/(v0)/configuracion/equipo/`, `src/cli/commands/{create-owner,reset-access}.ts`;
  - pruebas: `tests/db/auth*.test.ts`, `tests/db/ca1-isolation.test.ts`, `tests/unit/authz.test.ts`.
- Reglas mínimas:
  - tres roles;
  - el propietario ve todos los salones sin asignación;
  - A y V solo ven sus salones asignados, y una URL directa a otro salón no muestra datos (CA-1);
  - solo P gestiona el equipo;
  - el primer propietario se crea por CLI;
  - el enlace de recuperación es de un solo uso y vale 30 min (CA-22);
  - qué pasa al desactivar o archivar un usuario (léelo en `auth-access/service.ts`);
  - el sistema (worker) no puede registrar pagos (CA-23).

**`configuracion.md`**

- Fuentes:
  - spec del producto: §2.1 (fila Configuración), §7.1, D-20, D-23, D-24, D-25, CA-25, CA-26;
  - alcance V0.5 `docs/superpowers/plans/2026-10-12-v0.5-visual-system.md`;
  - código: `src/modules/{settings,venues,appearance,catalog}/`, `src/app/(app)/(v0)/configuracion/{empresa,salones,apariencia}/`, `src/lib/theme/`.
  - Para saber dónde se edita el catálogo: `grep -rln "catalog.manage" src`.
- Reglas mínimas:
  - solo P configura;
  - datos de la empresa y de documentos;
  - salón: modo de ocupación, montaje y limpieza, turnos y capacidad; archivar un salón y qué pasa con sus eventos;
  - políticas: horas de apartado (48 h por defecto) y regla de anticipo;
  - zona horaria bloqueada tras la primera ocupación (D-23);
  - apariencia: color con contraste seguro (CA-26), vista previa y restablecer, menú claro u oscuro, logo;
  - módulos habilitados por instalación (D-24) y qué se oculta al apagar cada uno;
  - catálogo de paquetes y servicios: solo P, solo nombre y precio. En «Límites actuales»: sin categorías, variantes ni imágenes (`docs/status.md`).
  - Onboarding de 6 pasos: Planeado (V8).

**`clientes.md`**

- Fuentes:
  - spec del producto: §2.1, §3.3, §7.2 (Clientes), D-13;
  - alcances V1 y V2 (`2026-10-14-v1-clientes-calendario-scope.md`, `2026-10-14-v2-ocupacion-apartados-scope.md`);
  - código: `src/modules/customers/`, `src/app/(app)/clientes/`;
  - pruebas: `tests/db/customers*.test.ts`, `tests/e2e/quick-capture.spec.ts`.
- Reglas mínimas:
  - alta con nombre y teléfono;
  - búsqueda por nombre o teléfono;
  - aviso de teléfono duplicado y poder elegir al cliente existente (V2);
  - etapa comercial independiente del estado de la reserva (D-13);
  - archivar un cliente: quién puede (`customer.archive`) y qué pasa;
  - crear un evento desde la ficha;
  - la ficha muestra eventos y pagos dentro del alcance del usuario;
  - las citas en la ficha están En construcción (V5).

- [ ] **Step 1: Enlazar las tres páginas en `docs/funciones/README.md` y ver FAIL `[link]` ×3**
- [ ] **Step 2: Escribir `acceso-y-equipo.md` (procedimiento común, pasos 2–5)**
- [ ] **Step 3: Escribir `configuracion.md`**
- [ ] **Step 4: Escribir `clientes.md`**
- [ ] **Step 5: Verificar.** `node scripts/docs/check.mjs` → `docs:check OK`; Prettier sin cambios.
- [ ] **Step 6: Commit**

```bash
git add docs/funciones docs/superpowers/plans/2026-10-21-documentacion-hallazgos.md
git commit -m "docs(funciones): acceso y equipo, configuración, clientes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 5: Catálogo — eventos y cotizaciones, calendario y disponibilidad

**Files:**
- Modify: `docs/funciones/README.md`
- Create: `docs/funciones/eventos-y-cotizaciones.md`, `calendario-y-disponibilidad.md`

**Interfaces:**
- Produces: reglas `EVT-RN-*` y `CAL-RN-*`.

**`eventos-y-cotizaciones.md`**

- Fuentes:
  - spec del producto: §3.2 (borrador y cotización), §7.2 (Captura rápida, Detalle de evento), D-08, D-19, D-20, D-26 (en `docs/decisions.md`);
  - código: `src/modules/events/`, `src/modules/catalog/`, `src/usecases/{quick-capture,quote-event-line}.ts`, `src/app/(app)/eventos/[id]/`, `src/app/(app)/calendario/quick-capture-sheet.tsx`;
  - pruebas: `tests/db/{quick-capture,quote-event-line,line-changes,line-idempotency,events-service}.test.ts`, `tests/unit/event-detail-seller-change.test.ts`.
- Reglas mínimas:
  - la captura rápida crea un borrador que **no** aparta la fecha (texto exacto del aviso);
  - las líneas de precio quedan congeladas y no cambian si cambia el catálogo (D-08);
  - el vendedor solo cotiza con el catálogo, sin importes libres (`event.price.free` es A+);
  - descuento con motivo y límite;
  - con cobrado > 0, V puede agregar líneas sin motivo pero no quitarlas (D-26);
  - cambio de vendedor: quién y qué pasa con la tasa de comisión (D-19);
  - asistentes, tipo y comentarios.
- Estados: `DRAFT → QUOTED`, con el diagrama.

**`calendario-y-disponibilidad.md`**

- Fuentes:
  - spec del producto: §3.2 (completo), §5.3 (solo el comportamiento observable), D-03, D-04, D-14, D-15, D-16, D-17, D-23, CA-2, CA-3, CA-5, CA-14, CA-23;
  - alcances V1, V2 y correcciones (`2026-10-16-v2-correcciones-scope.md`);
  - código: `src/modules/scheduling/`, `src/usecases/{hold-event,extend-hold,expire-hold,inline-expiry,expirable-holds,confirm-without-deposit,reschedule-event,cancel-event,complete-event,admin-block}.ts`, `src/jobs/handlers/{holds-expire,events-complete}.ts`, `src/app/(app)/calendario/`, `src/components/calendar/`, `src/app/(app)/eventos/[id]/scheduling-actions.tsx`;
  - pruebas: `tests/db/{hold-event,hold-lifecycle,expire-hold,reschedule-event,cancel-event,complete-event,admin-block,occupancy-exclusion,scheduling}.test.ts`, `tests/e2e/v2-correcciones.spec.ts`.
- Reglas mínimas:
  - vista mes y agenda, filtros, chips con texto;
  - apartar ocupa el salón con vencimiento (48 h por defecto, configurable);
  - dos apartados que se cruzan: uno falla con salón y fecha (CA-2), y los contiguos no chocan;
  - montaje y limpieza amplían la ocupación;
  - un apartado vencido sin abono pasa a Vencido; **con** abono no vence solo y muestra un aviso para P/A (D-14);
  - extender el apartado (P/A);
  - confirmar sin anticipo (P/A);
  - reprogramar en el mismo evento, sin chocar consigo mismo (CA-5);
  - cancelar con cargo manual y motivo (D-16);
  - Realizado conserva la ocupación (D-17);
  - re-apartar un Vencido;
  - bloqueo administrativo (`venue.block`, A+) y quitarlo;
  - el worker vence y completa sin intervención (CA-23).
- Estados: diagrama completo de `Event.status` con quién y qué dispara cada cambio.

- [ ] **Step 1: Enlazar las dos páginas y ver FAIL `[link]` ×2**
- [ ] **Step 2: Escribir `eventos-y-cotizaciones.md`**
- [ ] **Step 3: Escribir `calendario-y-disponibilidad.md`**
- [ ] **Step 4: Verificar.** `docs:check OK`; Prettier sin cambios.
- [ ] **Step 5: Commit** `docs(funciones): eventos y cotizaciones, calendario y disponibilidad` (más los hallazgos si cambiaron), con el pie `Co-Authored-By`.

### Task 6: Catálogo — pagos y saldo, documentos

**Files:**
- Modify: `docs/funciones/README.md`
- Create: `docs/funciones/pagos-y-saldo.md`, `documentos.md`

**Interfaces:**
- Produces: reglas `PAG-RN-*` y `DCM-RN-*`.

**`pagos-y-saldo.md`**

- Fuentes:
  - spec del producto: §3.4, §3.6, §7.2 (Registrar abono), D-11, D-12, D-14, D-15, CA-4, CA-16, CA-17;
  - alcance `2026-10-16-v3-pagos-saldo-scope.md`;
  - código: `src/modules/payments/`, `src/usecases/{register-payment,post-payment,reverse-payment,register-refund,void-refund}.ts`, `src/app/(app)/eventos/[id]/{payments-tab,payment-fields}.tsx`;
  - pruebas: `tests/db/{register-payment,reverse-payment,register-refund,void-refund,hold-and-pay,hold-payments-expiry,idempotency*}.test.ts`, `tests/unit/{balance,money,movements}.test.ts`, `tests/e2e/v3a-pagos.spec.ts`, `tests/e2e/v3b-devoluciones.spec.ts`.
- Reglas mínimas:
  - no se cobra sobre Borrador ni Cotización;
  - «Apartar y abonar» en un solo paso (D-15);
  - métodos de pago;
  - el importe se escribe como texto decimal, con un máximo de 2 decimales;
  - antes de confirmar se ve el saldo resultante;
  - el botón queda bloqueado hasta la respuesta;
  - llegar al anticipo mínimo confirma solo;
  - el dinero nunca libera ni regresa el estado (D-14);
  - sobrepago → saldo a favor;
  - anular un pago (P/A, motivo) frente a una devolución (dinero real);
  - no se anula un pago con devoluciones (CA-17);
  - anular una devolución;
  - V no abona sobre un apartado vencido; P/A usan «Extender y abonar»;
  - repetir el envío no duplica el pago (CA-4). Solo se explica el efecto; el mecanismo va en `tecnica/`.
- Fórmulas: «Contratado, cobrado, pendiente y saldo a favor» se explican en palabras con un ejemplo de importes, sin la fórmula del spec. Enlaza a spec §3.4.

**`documentos.md`**

- Fuentes:
  - spec del producto: §8.2, CA-6, CA-20, D-27 (en `docs/decisions.md`);
  - alcance `2026-10-19-v4-documentos-scope.md` (incluye O-02 y O-04);
  - código: `src/modules/documents/`, `src/usecases/{issue-document,issue-contract,issue-statement,document-snapshot,render-document,document-access}.ts`, `src/jobs/handlers/documents-render.ts`, `src/app/api/documents/[id]/route.ts`, `src/app/(app)/eventos/[id]/{documents-tab,document-actions,receipt-chip,share-document}.tsx`, `src/app/(app)/(v0)/configuracion/empresa/document-settings-form.tsx`;
  - pruebas: `tests/db/{receipt-issue,contract-statement,auto-contract,document-access,render-document,documents-*}.test.ts`, `tests/e2e/v4a-recibos.spec.ts`, `tests/e2e/v4b-documentos.spec.ts`.
- Reglas mínimas:
  - un recibo por pago, con folio;
  - el recibo dice Pendiente en V4 (D-27, aceptación en V6);
  - el contrato y el estado de cuenta toman una «foto» de los datos al emitirse: cambiar precios después no los altera (CA-6);
  - reemitir (P/A, con motivo) crea una versión nueva con folio nuevo;
  - el PDF se genera aparte y queda listo aunque el worker estuviera detenido (CA-20);
  - el interruptor del contrato automático;
  - descargar respeta el alcance del usuario;
  - compartir por WhatsApp en V4: qué hace exactamente (`share-document.ts`).
  - En «Límites actuales»: lo que dejó el alcance de V4.

- [ ] **Step 1: Enlazar las dos páginas y ver FAIL `[link]` ×2**
- [ ] **Step 2: Escribir `pagos-y-saldo.md`**
- [ ] **Step 3: Escribir `documentos.md`**
- [ ] **Step 4: Verificar.** `docs:check OK`; Prettier sin cambios.
- [ ] **Step 5: Commit** `docs(funciones): pagos y saldo, documentos` (más los hallazgos), con el pie `Co-Authored-By`.

### Task 7: Catálogo — áreas en construcción y planeadas, enlaces del glosario

**Files:**
- Modify: `docs/funciones/README.md`, `docs/glosario.md`
- Create: `docs/funciones/citas.md`, `mensajes-whatsapp.md`, `comisiones.md`, `caja-gastos-cobros.md`, `panel-y-reportes.md`, `operacion.md`

**Interfaces:**
- Produces: reglas `CIT-RN-*`, `MSG-RN-*`, `COM-RN-*`, `CAJ-RN-*`, `REP-RN-*`, `OPE-RN-*`. `docs/funciones/README.md` queda completo, con las 13 áreas.

Para **En construcción** y **Planeado**, las reglas describen lo que fija el documento aprobado. Cada página abre con un aviso en el primer párrafo de «Qué resuelve»: «Esta función aún no está disponible. Lo que sigue describe lo aprobado y puede cambiar».

**`citas.md` y `mensajes-whatsapp.md`**

- Estado En construcción (V5). Si la Task 0 detectó V5 fusionado, el estado es Disponible y se aplica el procedimiento común leyendo el código.
- Fuentes:
  - alcance `docs/superpowers/plans/2026-10-20-v5-citas-whatsapp-scope.md` (decisiones 1–19 y reglas de dominio);
  - spec del producto: §3.5, §3.7, §8.1, D-06, D-07, D-21, CA-7, CA-15, CA-19.
- Reglas mínimas de citas:
  - visita o llamada;
  - salón opcional;
  - duración por defecto de 60 min;
  - solapamiento por vendedor, que bloquea y que A anula con motivo;
  - la cita no ocupa el salón ni aparece en Calendario;
  - cerrar como Realizada o No asistió solo desde la hora de inicio;
  - permisos `appointment.write` y `appointment.manage`.
- Reglas mínimas de mensajes:
  - los cuatro avisos y el de reprogramación, con su hora;
  - un aviso cuya hora ya pasó no se envía;
  - reprogramar cancela los pendientes y crea nuevos (CA-7);
  - los ya enviados se conservan (CA-19);
  - destinatario `52` + 10 dígitos;
  - plantillas editables por P, con variables;
  - estados visibles en Mensajes;
  - reintentar y conciliar inciertos (P/A);
  - el módulo apagado oculta Mensajes.

**`comisiones.md`**

- Resuelve H-04 primero:

  ```bash
  ls -R src/modules/commissions
  grep -rn "commissions" src/usecases src/app | head -40
  sed -n 1,60p tests/db/ca12-commissions.test.ts
  ```

- Si los asientos de comisión ya se generan al registrar pagos (V3) pero no hay pantalla, el estado es «Disponible en parte (V3: asientos internos) · Planeado (V6: pantallas, ajustes y pagos)». Actualiza la fila H-04 con lo encontrado.
- Fuentes: spec del producto §2.1 (Comisiones), D-19, CA-12.
- Reglas mínimas:
  - la tasa se congela al asignar el vendedor y no se edita;
  - la base se limita al contratado: el exceso cobrado no comisiona;
  - una anulación o devolución genera el asiento contrario;
  - ajustes manuales;
  - pago de comisiones (P).

**`caja-gastos-cobros.md`**

- Planeado (V6).
- Fuentes: spec del producto §2.1 (Gastos y caja), §7.2 (Cobros), §8.5, D-18, D-27, CA-13, CA-18.
- Reglas mínimas:
  - cada pago es un movimiento de caja, sin duplicarse;
  - gastos inmutables y anulables;
  - reporte diario por método;
  - comprobante para transferencia o depósito y cola Aceptar / Rechazar / Saltar;
  - el efectivo cuenta al momento;
  - sin cierre de caja en v1 (D-18).

**`panel-y-reportes.md`**

- Lee qué muestra hoy Inicio: `src/app/(app)/(v0)/inicio/page.tsx` y sus componentes.
- Lo existente es Disponible y el resto Planeado (V7).
- Fuentes: spec del producto §7.2 (Inicio, Reportes), §8.4, CA-8.
- Reglas mínimas:
  - tarjetas con texto y número;
  - pendientes de P/A;
  - reportes por fecha del evento frente a fecha del cobro;
  - CSV con permisos.

**`operacion.md`**

- Fuentes: spec del producto §10, D-22, CA-10, CA-21, CA-24; `scripts/ops/`, `src/app/api/health/route.ts`, `src/jobs/handlers/{heartbeat,maintenance-cleanup}.ts`, `src/cli/commands/verify-restore.ts`.
- Disponible: instalación, respaldo, restauración a instalación vacía, health y latido del worker.
- Planeado (V9): demo con la misma imagen, `upgrade.sh` con ventana de mantenimiento y ensayo de restauración mensual.
- Reglas en lenguaje de operador. Los pasos técnicos están en `../tecnica/operacion.md`; esta página enlaza allí.

- [ ] **Step 1: Enlazar las seis páginas y ver FAIL `[link]` ×6**
- [ ] **Step 2: Resolver H-04 y escribir `comisiones.md`**
- [ ] **Step 3: Escribir `citas.md` y `mensajes-whatsapp.md`**
- [ ] **Step 4: Escribir `caja-gastos-cobros.md`, `panel-y-reportes.md` y `operacion.md`**
- [ ] **Step 5: Glosario.** Convierte la columna «Más información» de `docs/glosario.md` en enlaces a las páginas del catálogo.
- [ ] **Step 6: Comprobar la cobertura del spec del producto §2.1 (DOC-CA-02)**

```bash
sed -n '/^### 2.1 Lanzamiento/,/^### 2.2/p' docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md | grep '^| ' | cut -d'|' -f2
```

Cada módulo de esa lista debe aparecer en la tabla de `docs/funciones/README.md`. Añade a esa tabla una columna «Spec §2.1» con el nombre del módulo del spec que cubre cada área.

- [ ] **Step 7: Verificar.** `docs:check OK`; Prettier sin cambios.
- [ ] **Step 8: Commit** `docs(funciones): citas, mensajes, comisiones, caja, panel y operación` (más el glosario y los hallazgos), con el pie `Co-Authored-By`.

---

### Task 8: QA — permisos y preparación

Cubre la entrada de DOC-CA-05 y DOC-CA-06. La matriz de permisos es la referencia que usan el manual y los casos negativos.

**Files:**
- Modify: `docs/qa/README.md`
- Create: `docs/qa/permisos.md`, `docs/qa/preparacion.md`

- [ ] **Step 1: Enlazar y ver fallar.** En `docs/qa/README.md` → `## Páginas`, enlaza `preparacion.md` y `permisos.md`. Run: `node scripts/docs/check.mjs`. Expected: FAIL `[link]` ×2.

- [ ] **Step 2: `permisos.md`**

- Tabla `Acción (en palabras de la interfaz) | Propietario | Administrador | Vendedor | Regla`, **solo con acciones Disponibles**, agrupadas por área.
- Valores de celda:
  - «Permitido»;
  - «Permitido en sus salones»;
  - «Oculto»: no aparece el botón;
  - «Bloqueado: «<mensaje>»»: aparece, pero el servidor lo rechaza;
  - «Solo propias».
- Cómo se obtiene cada celda:
  1. el rol de la `Action` en `src/lib/authz.ts` (listas de P, A+ y V+);
  2. si la pantalla oculta el control (`grep -rn "can(\|authorize\|role ===" src/app/(app)`);
  3. la fila del estado en spec del producto §4.3.
- Si el código y §4.3 discrepan, marca la celda con `⚠` y añade un H-xx.
- Debajo, «Fuera de la interfaz»: lo que hace el sistema (vencer, completar, generar PDF) y lo que hace la CLI.

- [ ] **Step 3: `preparacion.md`**

1. Requisitos y arranque local: enlaza `../../README.md#arranque`, sin copiarlo. Añade que `pnpm worker` debe correr para vencer apartados y generar PDF.
2. Usuarios por rol:
   - propietario con `pnpm cli create-owner` (enlace a `../tecnica/trabajos.md`);
   - administrador y vendedor desde Configuración → Equipo, con el texto exacto de los campos y botones de `src/app/(app)/(v0)/configuracion/equipo/user-form.tsx`;
   - asignar al vendedor solo al «Salón Jardín Demo».
   - Sin contraseñas de ejemplo: «elige una contraseña de prueba».
3. Datos mínimos:
   - dos salones («Salón Jardín Demo», «Salón Terraza Demo») con sus políticas;
   - un paquete en el catálogo;
   - un cliente «Ana Ejemplo», teléfono `55 0000 0000`.
4. Cómo forzar un vencimiento para probar sin esperar 48 h. Léelo en `src/usecases/inline-expiry.ts` y en la configuración de políticas: lo más simple es poner las horas de apartado al mínimo permitido. Si no hay forma desde la interfaz, dilo y marca los casos afectados como «requiere esperar o datos preparados».
5. Staging: «pide acceso al responsable del proyecto». Sin hosts.
6. Cómo reportar un fallo: ID del caso, rol, dispositivo, commit (`/api/health` muestra la versión), pasos, esperado frente a obtenido, captura.

- [ ] **Step 4: Verificar.** `docs:check OK` (ninguna celda cita reglas inexistentes); Prettier sin cambios.
- [ ] **Step 5: Commit** `docs(qa): matriz de permisos y preparación` (más los hallazgos), con el pie `Co-Authored-By`.

---

### Task 9: Manual de uso por rol

Cubre DOC-CA-05.

**Files:**
- Modify: `docs/manual/README.md`
- Create: `docs/manual/propietario.md`, `administrador.md`, `vendedor.md`

**Interfaces:**
- Consumes: `docs/qa/permisos.md` (qué tareas tiene cada rol) y las reglas `*-RN-*`.

- [ ] **Step 1: Enlazar y ver fallar.**
  - En `docs/manual/README.md` → `## Páginas`, enlaza las tres páginas.
  - Añade «Cómo entrar» (login y recuperar acceso) y «Qué ves según tu rol» (navegación de `src/components/shell/app-shell.tsx`; los elementos deshabilitados se anuncian como «próximamente», igual que en la interfaz).
  - FAIL `[link]` ×3.
- [ ] **Step 2: Lista de tareas por rol.** De `permisos.md`, cada acción Permitida para el rol es una tarea. Agrúpalas por momento del trabajo:
  - Vendedor: «Atender a un interesado», «Apartar y cobrar», «Documentos».
  - Administrador: lo del vendedor más «Corregir y cancelar» y «Disponibilidad».
  - Propietario: «Configurar», «Equipo» y lo demás.

  Para no repetir, el manual del administrador **enlaza** las tareas que comparte con el vendedor (`vendedor.md#apartar-una-fecha`) y solo escribe las suyas. Lo mismo hace el propietario respecto al administrador.
- [ ] **Step 3: Escribir cada tarea con `docs/plantillas/tarea-manual.md`.**
  - Los textos de botón y etiqueta se copian del JSX:

    ```bash
    grep -rn ">[A-ZÁÉÍÓÚ][^<{]*</" src/app/(app)/<ruta> | head
    ```

  - Cada «Si algo sale mal» enlaza a la regla del catálogo.
  - Al final de cada página, «Próximamente», con las tareas En construcción y Planeadas del rol, una línea cada una y su etiqueta.
- [ ] **Step 4: Comprobar la cobertura (DOC-CA-05).** Por cada fila de `permisos.md` con «Permitido» en una columna, la página de ese rol (o la que enlaza) tiene la tarea. Anota en tu informe la tabla «acción → página#ancla».
- [ ] **Step 5: Verificar.** `docs:check OK` (comprueba también las anclas cruzadas entre manuales); Prettier sin cambios.
- [ ] **Step 6: Commit** `docs(manual): manual de uso por rol`, con el pie `Co-Authored-By`.

---

### Task 10: QA — casos manuales

Cubre DOC-CA-06 (salvo la ejecución, que es la Task 11).

**Files:**
- Modify: `docs/qa/README.md`
- Create: `docs/qa/casos/acceso-y-equipo.md`, `configuracion.md`, `clientes.md`, `eventos-y-cotizaciones.md`, `calendario-y-disponibilidad.md`, `pagos-y-saldo.md`, `documentos.md`, `panel-y-reportes.md` (solo lo Disponible de Inicio), `operacion.md` (solo lo Disponible), `recorrido-completo.md`, `citas.md`, `mensajes-whatsapp.md`

**Interfaces:**
- Produces: IDs `QA-<PFX>-NN`, que cita la Task 11. El recorrido completo usa el prefijo `QA-REC-`.

- [ ] **Step 1: Enlazar y ver fallar.** En `docs/qa/README.md` → `## Páginas`, añade:
  - una tabla de los archivos de casos con su estado;
  - «Cómo usar los casos»: formato, prioridad y qué hacer si falla, con enlace a `preparacion.md#…`;
  - «Cubierto solo por pruebas automáticas»: carreras (CA-2, CA-15, CA-16), repetición con la misma clave (CA-4), redondeo y dinero (CA-9), rollback de cola (CA-21), aislamiento por URL de Route Handler y Server Action (parte de CA-1). Cada uno con su archivo de prueba (`grep -ln "CA-16" tests -r`).

  FAIL `[link]` por cada archivo de casos.
- [ ] **Step 2: Escribir los casos por área** con `docs/plantillas/caso-qa.md`. Reglas de cobertura (spec de documentación §5.4):
  - un caso de camino feliz por cada tarea del manual del área;
  - cada regla `*-RN-*` con efecto visible está en «Cubre» de al menos un caso;
  - por cada acción no «Permitida» para algún rol en `permisos.md`, un caso negativo con ese rol. Incluye «Vendedor abre por URL directa un evento de un salón no asignado» (CA-1);
  - en cada pantalla con lista o detalle: carga, error, vacío y contenido extenso (nombre de cliente de 80 caracteres, 30 líneas de precio), en móvil y escritorio (D-25);
  - «Automatizado»: busca la prueba e2e o db que lo cubre; si no hay, `no`.
- [ ] **Step 3: `recorrido-completo.md`**
  - `QA-REC-01`, prioridad alta, rol Vendedor en móvil 390×844: cliente nuevo → captura rápida → apartar → abono menor al anticipo (sigue Apartado) → abono que completa el anticipo (pasa a Confirmado solo) → contrato (Listo) y descarga del PDF. Es el equivalente manual de CA-11, sin onboarding (Planeado V8).
  - `QA-REC-02`: el mismo recorrido en escritorio con Administrador, más reprogramar y anular un pago.
- [ ] **Step 4: `citas.md` y `mensajes-whatsapp.md`**
  - Cabecera En construcción (V5).
  - Primer párrafo: «No ejecutar hasta que V5 esté en `main`».
  - Casos de camino feliz y negativos según el alcance de V5.
- [ ] **Step 5: Comprobar la cobertura de reglas**

```bash
for r in $(grep -ohE '\*\*[A-Z]{3}-RN-[0-9]{2}\*\*' docs/funciones/*.md | tr -d '*' | sort -u); do
  grep -rq "$r" docs/qa/casos || echo "sin caso: $r"
done
```

Cada «sin caso» es una regla sin efecto visible (dilo en tu informe con el motivo) o falta un caso: escríbelo. Las reglas de áreas Planeadas no necesitan caso.

- [ ] **Step 6: Verificar.** `docs:check OK`; Prettier sin cambios.
- [ ] **Step 7: Commit** `docs(qa): casos manuales por área y recorrido completo`, con el pie `Co-Authored-By`.

---

### Task 11: Ejecución real de casos (coordinador)

Cubre la parte «ejecutados» de DOC-CA-06 (spec de documentación §7.3). **La ejecuta el coordinador**, porque necesita el navegador integrado (`mcp__Claude_Browser__*`) y la base local. Todo ocurre en `localhost`, con usuarios y datos de prueba creados en esta sesión según `docs/qa/preparacion.md`.

**Files:**
- Create: `docs/qa/ejecuciones.md`
- Modify: `docs/qa/README.md` (enlace), los `docs/qa/casos/*.md` que resulten con errores, y el archivo de hallazgos

- [ ] **Step 1: Levantar local en el worktree, aislado de V5**

V5 puede estar corriendo en paralelo, y aplica su migración a `citaagil_dev`, usa `citaagil_test` y el puerto 3100 en e2e y el 3000 en `pnpm dev`. Esta tarea usa su propia base (`citaagil_docs`) y el puerto 3200, para no pisar ni ser pisada:

```bash
cp ../../.env .env
pnpm db:up
docker compose exec -T postgres createdb -U citaagil citaagil_docs 2>/dev/null || true
sed -i '' -e 's#/citaagil_dev#/citaagil_docs#' \
  -e 's#^BETTER_AUTH_URL=.*#BETTER_AUTH_URL=http://localhost:3200#' \
  -e 's#^APP_URL=.*#APP_URL=http://localhost:3200#' .env
grep -q citaagil_docs .env && pnpm db:deploy
pnpm dev -p 3200   # en segundo plano
pnpm worker        # en segundo plano
```

Abre `http://localhost:3200`. No corras `pnpm db:reset` ni `pnpm db:migrate`: `db:deploy` basta, porque esta rama no crea migraciones.

Crea los usuarios y datos de `preparacion.md`. Si un paso de `preparacion.md` no funciona tal como está escrito, corrígelo primero: es el primer caso de prueba.

- [ ] **Step 2: Enlazar `ejecuciones.md` desde `docs/qa/README.md` y crearlo**

Contenido inicial:

```markdown
# Registro de ejecuciones

Cada fila es una ejecución real. Un caso que falla por error del caso se corrige en su archivo; uno que falla por el producto se registra como hallazgo.

| Fecha | Commit | Caso | Rol | Dispositivo | Resultado | Nota |
|---|---|---|---|---|---|---|
```

- [ ] **Step 3: Ejecutar** `QA-REC-01` (móvil 390×844), `QA-REC-02` (escritorio 1280) y todos los casos `Prioridad: alta` de las áreas Disponibles, en el dispositivo que indique cada caso.
  - Usa `resize_window` para el tamaño de pantalla y vuelve a `desktop` al terminar.
  - Una fila por caso: `pasa`, `falla (caso)` o `falla (producto) → H-xx`.
- [ ] **Step 4: Corregir los casos** que fallaron por error del caso: texto de botón distinto, paso que falta. Si el error viene de una regla del catálogo, corrige también el catálogo y el manual.
- [ ] **Step 5: Verificar.** `docs:check OK`; Prettier sin cambios. Detén `pnpm dev` y `pnpm worker`.
- [ ] **Step 6: Commit** `docs(qa): ejecución real de casos de prioridad alta`, con el pie `Co-Authored-By`.

---

### Task 12: Guía de producto

Cubre DOC-CA-08.

**Files:**
- Modify: `docs/producto/README.md`
- Create: `docs/producto/modulos.md`, `docs/producto/lo-que-no-hace.md`

- [ ] **Step 1: Enlazar y ver fallar.** `## Páginas` en `docs/producto/README.md` → FAIL `[link]` ×2.
- [ ] **Step 2: `README.md` de producto**
  - Qué es Cita Ágil, el problema (libretas, hojas de cálculo y conversaciones de WhatsApp sueltas, spec del producto §1.1), para quién (salones, jardines y espacios de eventos; uno o varios salones) y quién lo usa (dueño, encargados y vendedores; pensado para el celular y para personas con poca experiencia tecnológica).
  - Tres a cinco ideas fuerza, cada una apoyada en una regla o área del catálogo y enlazada:
    - nadie aparta dos veces la misma fecha;
    - el saldo siempre claro;
    - un abono nunca hace perder la fecha;
    - documentos que no cambian después de emitirse;
    - cada empleado ve solo sus salones.
  - Sin precios ni planes.
- [ ] **Step 3: `modulos.md`.** Un apartado por área del catálogo, en el mismo orden, con:
  - qué puedes hacer (3–6 viñetas en lenguaje llano);
  - la etiqueta tal cual (Disponible / En construcción → «Próximamente» / Planeado → «En el plan»);
  - el enlace a la página del catálogo para detalle.

  Sin estados en inglés, rutas ni código: usa los términos del glosario.
- [ ] **Step 4: `lo-que-no-hace.md`.** Tres listas:
  - «No incluido» (spec del producto §2.3, traducido): sin facturación electrónica (CFDI), sin pagos en línea, sin app nativa (funciona en el navegador del celular), sin contabilidad fiscal, sin firma electrónica avanzada, sin IA integrada; una sola empresa por instalación.
  - «Para más adelante» (spec del producto §2.2, una línea por punto).
  - «Hoy es básico»: los «Límites actuales» de las áreas Disponibles, enlazados.
- [ ] **Step 5: Verificar.** `docs:check OK`: sin `[jargon]`. Si aparece, reescribe la frase; no amplíes la lista de excepciones. Prettier sin cambios.
- [ ] **Step 6: Commit** `docs(producto): guía de producto`, con el pie `Co-Authored-By`.

---

### Task 13: Prueba de lectura por audiencia (coordinador)

Cubre DOC-CA-08 y spec de documentación §7.4. Mide que el texto se entiende.

**Files:**
- Modify: las páginas que resulten confusas y `docs/qa/ejecuciones.md` (sección nueva «Pruebas de lectura»)

- [ ] **Step 1: Marketing.** Despacha un subagente nuevo (`general-purpose`) con **solo** el contenido de `docs/producto/*.md` y `docs/glosario.md` pegado en el prompt, la instrucción «responde solo con lo que dicen estos textos; si no lo dicen, responde "no lo dice"» y estas preguntas:
  1. ¿Sirve para un negocio con varios salones?
  2. ¿Se puede cobrar en línea con tarjeta?
  3. ¿Manda recordatorios por WhatsApp hoy?
  4. ¿Emite facturas CFDI?
  5. ¿Hay que instalar una app en el celular?

  Respuestas que deben coincidir con el catálogo:

  1. Sí.
  2. No.
  3. «Próximamente» (En construcción V5), o Sí si V5 ya está Disponible.
  4. No.
  5. No; funciona en el navegador.

- [ ] **Step 2: Vendedor.** Otro subagente nuevo, con solo `docs/manual/vendedor.md` y `docs/glosario.md`:
  1. Enumera los pasos para apartar una fecha y cobrar el anticipo.
  2. ¿Qué pasa si el cliente no paga nada en el plazo del apartado?
  3. ¿Qué pasa si pagó una parte, pero no el anticipo completo, y se acaba el plazo?
  4. ¿Puedes cobrar sobre un borrador?

  Respuestas esperadas: los pasos de la tarea; la fecha se libera (Vencido); la fecha **no** se libera y el administrador decide (D-14); no, hay que apartar (D-15).
- [ ] **Step 3: Corregir** cada respuesta distinta de la esperada en la página que la causó. Repite la pregunta fallida hasta que coincida. Registra preguntas, respuestas y correcciones en `docs/qa/ejecuciones.md` → «Pruebas de lectura».
- [ ] **Step 4: Verificar y commit.** `docs:check OK`; Prettier. Commit `docs: ajustes tras pruebas de lectura`, con el pie `Co-Authored-By`.

---

### Task 14: Mantenimiento, correcciones y cierre (coordinador)

Cubre DOC-CA-01 (README raíz), DOC-CA-10 y DOC-CA-11, y el spec de documentación §8–§9. **Solo el coordinador**: toca documentos de proceso.

**Files:**
- Modify: `AGENTS.md`, `docs/agent/playbook.md`, `docs/superpowers/plans/2026-10-12-cita-agil-master-plan.md`, `package.json`, `README.md`, `docs/superpowers/plans/2026-10-21-documentacion-hallazgos.md`
- Después del merge, el coordinador también actualiza `docs/status.md` y `docs/agent/compilacion.md` (H-01).

- [ ] **Step 1: Traer `main`**

```bash
git merge main
node scripts/docs/check.mjs
```

Si V5 se fusionó mientras tanto, cambia las etiquetas de `citas.md` y `mensajes-whatsapp.md` (catálogo, QA, manual y producto) solo si `docs/status.md` cierra V5. Si no, quedan En construcción y su actualización es parte del cierre de V5.

- [ ] **Step 2: `package.json`.** En `scripts`, después de `"check:versions"`, añade `"docs:check": "node scripts/docs/check.mjs",`. Run: `pnpm docs:check` → `docs:check OK`.

- [ ] **Step 3: `AGENTS.md`**
  - En «Documentos de referencia», añade filas para `docs/README.md` (entrada por audiencia), `docs/funciones/` (catálogo, fuente legible de reglas), `docs/producto/`, `docs/manual/`, `docs/qa/` y `docs/tecnica/`. Columna «Quién lo edita»: «Ejecutor de la entrega que cambia el área; coordinador revisa», y para `producto/` añade «el usuario aprueba».
  - Debajo de la tabla, la excepción, en dos frases: «`docs/funciones/` es el único lugar donde una regla del producto se explica en lenguaje llano; cita el spec y no copia fórmulas ni invariantes. Las demás carpetas de `docs/` enlazan a esas reglas; si discrepan con el spec, gana el spec».
  - En «Cierre», añade una viñeta: «Documentación del área actualizada según `docs/agent/playbook.md` → «Documentar una entrega», y `pnpm docs:check` en verde».
  - En «Comandos de verificación», añade `pnpm docs:check`.
- [ ] **Step 4: `docs/agent/playbook.md`.** Sección nueva «Documentar una entrega», antes de «Compactar», con la lista de spec de documentación §8:
  1. cambiar las etiquetas de estado;
  2. catálogo: reglas nuevas, cambiadas o retiradas (`retirada en Vn`, sin reutilizar el ID);
  3. manual: tareas nuevas;
  4. QA: casos nuevos y matriz de permisos;
  5. técnica: módulos, datos y trabajos si cambiaron;
  6. producto: solo si cambia lo que el producto hace para el cliente, con aprobación del usuario;
  7. glosario;
  8. `pnpm docs:check`.
- [ ] **Step 5: Plan maestro (H-03)**
  - En la tabla de entregas: V2 → «ejecutado y en `main` (`2026-10-15-v2-ocupacion-apartados-implementation.md`)»; V4 → «ejecutado y en `main` (`2026-10-19-v4a-…`, `2026-10-19-v4b-…`)».
  - En «Reglas de avance», añade: «El cierre de cada Vn incluye su documentación (`docs/agent/playbook.md` → «Documentar una entrega»)».
  - Añade al mapa de archivos las carpetas nuevas de `docs/`.
- [ ] **Step 6: `README.md` raíz.** Bajo «Documentación», como primera viñeta: `- Toda la documentación, por audiencia: [docs/README.md](docs/README.md)`.
- [ ] **Step 7: Hallazgos.** Actualiza la columna «Decisión» de H-01 y H-03 («corregido en `<commit>`») y deja el resto como estén.
- [ ] **Step 8: Verificación final de la rama**

```bash
node --test scripts/docs/check.test.mjs
pnpm docs:check
pnpm exec prettier --check docs/README.md docs/glosario.md docs/plantillas docs/funciones docs/producto docs/manual docs/qa docs/tecnica scripts/docs README.md
pnpm lint
git diff --stat main -- src prisma tests     # debe estar vacío (DOC-CA-11)
```

- [ ] **Step 9: Revisión de toda la rama** con `superpowers:requesting-code-review`, contra el spec de documentación §10. Corrige lo Critical e Important antes del merge.
- [ ] **Step 10: Commit** `docs: regla de mantenimiento de documentación y correcciones de índices`, con el pie `Co-Authored-By`. El merge a `main` se hace solo cuando el usuario lo pida y tras revisar `producto/`.
- [ ] **Step 11: Cierre en `docs/status.md` y `docs/agent/compilacion.md` (coordinador, ya en `main`):**
  - en `status.md`, una fila con lo implementado frente a lo verificado (comandos y resultados), los casos ejecutados (`docs/qa/ejecuciones.md`) y los hallazgos abiertos (H-02, H-04, H-05 y nuevos);
  - `compilacion.md` se reescribe según el playbook (H-01).
