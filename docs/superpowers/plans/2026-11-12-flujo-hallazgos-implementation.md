# Flujo de hallazgos — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: usa `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para ejecutar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`). Lee primero `AGENTS.md`, el diseño y este plan.

**Goal:** que `/hallazgo <párrafo>` registre errores o cambios encontrados al usar la app, y que `/orquestar` los audite, clasifique en lotes, planee, pida aprobación y los ejecute en ramas propias, en paralelo o en cola según choques de archivos y la ventana de tokens.

**Architecture:** dos skills (`.claude/skills/hallazgo`, `.claude/skills/orquestar`) y tres subagentes (`.claude/agents/{auditor,clasificador,planificador}.md`). Estado en Markdown con frontmatter bajo `.bandeja/` (ignorada por Git). Lo determinista (ruta, IDs, estado, choques, vigencia) lo calcula `scripts/agent/bandeja.mjs`. Las ejecuciones son sesiones de la app de escritorio con worktree.

**Tech Stack:** Node ≥ 18 (`node:fs`, `node:child_process`, `node:test`), sin dependencias npm; Markdown para skills y subagentes de Claude Code; Git ≥ 2.31 (`rev-parse --path-format=absolute`).

**Spec:** `docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md`.

**Requisitos y criterios:** diseño §§1–10 y CA-H1 a CA-H7. Herramienta de desarrollo: no cambia la app, el schema, `docs/funciones/` ni el spec del producto.

> **Estado (2026-11-12):** Tasks 1 a 5 ejecutadas en la rama `cursor/flujo-hallazgos` (worktree `.claude/worktrees/flujo-hallazgos-f56443` del checkout principal). Los bloques de código de esas tareas son el texto original. Los archivos del repo traen además las correcciones de las revisiones, y en caso de diferencia mandan los archivos y el diseño (ya alineado):
> - `bandeja.mjs`: una lista escrita como valor suelto va a `errores`; `commit_auditoria` debe ser un hash; `choques` y `vigente` salen con 2 si hay briefs rotos. Hay 8 pruebas en vez de 7.
> - `auditor.md`: `commit` sale de `main` y existe el modo `Reauditoría.`.
> - `clasificador.md`: si se separan lotes que comparten archivos, el posterior depende del anterior.
> - `planificador.md`: no fija la rama.
> - `/hallazgo` y `/orquestar`: rutas literales en vez de variables de shell.
> - `/orquestar`:
>   - la reauditoría refresca `commit_auditoria`, `archivos`, `tamano`, `migracion`, `nucleo` y `regla_producto`;
>   - las dependencias se cumplen con `publicado`;
>   - `start_session` lleva `prompt` y `background`, y `branch_name` es solo el slug;
>   - el reporte se lee con `list_events`;
>   - `opus` solo aplica si `/orquestar` corre en Opus;
>   - `simular` cuenta sus propios lanzamientos y no actualiza `main`.
>
> Task 6 sigue pendiente.

## Global Constraints

- **Rama** desde `main` actualizado (en la ejecución se usó el worktree que creó la app y se renombró la rama a `cursor/flujo-hallazgos`; ver «Estado»):

  ```bash
  git fetch origin && git worktree add .worktrees/flujo-hallazgos -b cursor/flujo-hallazgos origin/main
  ```

- `pnpm` no está en el `PATH` de las sesiones de agente: `export PATH="$HOME/.local/node/bin:$PATH"`. En el worktree, `pnpm install --frozen-lockfile` antes de correr pruebas.
- Sin dependencias npm nuevas. Sin migraciones. No se toca `src/`, `prisma/`, `tests/` ni `docs/funciones/`.
- Textos para el usuario en español, sin anglicismos innecesarios.
- Frontmatter de `.bandeja/`: una clave por línea, listas en una sola línea `[a, b]`, sin listas multilínea (es lo que lee `bandeja.mjs`).
- Umbrales: 5 h `70`, semanal `80`, máximo `2` ejecuciones a la vez, `3` auditorías en paralelo. Costos (% de la ventana de 5 h): auditar 2, clasificar 1, planear 3, ejecutar XS 4, S 8, M 20, L 35.
- Commits solo en la rama `cursor/flujo-hallazgos`. Sin PR, merge ni deploy salvo que el usuario lo pida (playbook, «Publicar y desplegar»).
- El ejecutor de este plan no edita `AGENTS.md`, `docs/status.md`, `docs/decisions.md` ni el plan maestro.

---

### Task 1: Script de la bandeja

**Files:**
- Create: `scripts/agent/bandeja.mjs`
- Create: `scripts/agent/bandeja.test.mjs`
- Modify: `.gitignore` (añadir `.bandeja/` al final)
- Modify: `package.json` (script `test:agent`)

**Interfaces:**
- Produces (exportadas por `scripts/agent/bandeja.mjs`):
  - `parseFrontmatter(text: string, origen?: string): { data: Record<string, string | boolean | null | string[]>, body: string }` — lanza `Error` con `origen[:línea]: …`.
  - `bandejaRoot({ cwd?: string, override?: string }): string` — `<raíz del checkout principal>/.bandeja`, también desde un worktree.
  - `nextId(dir: string, kind: 'hallazgo' | 'lote'): string` — `H-0001`, `L-0001`…
  - `leerBandeja(dir: string): { hallazgos: object[], lotes: object[], errores: string[] }` — `lotes[i].archivos` y `lotes[i].depende_de` siempre son arreglos.
  - `choques(lotes): { a: string, b: string, motivos: string[] }[]`
  - `vigente(lote, { cwd?: string, ref?: string }): string[]`
  - `tablaEstado(bandeja): string`
  - CLI: `node scripts/agent/bandeja.mjs <ruta | nuevo-id hallazgo|lote | estado | choques [L-…] | vigente L-…> [--bandeja <dir>]`. Códigos de salida: `0` bien; `1` `estado` con archivos rotos o `vigente` con cambios; `2` uso incorrecto o error.

- [ ] **Step 1: Escribe la prueba**

Crea `scripts/agent/bandeja.test.mjs`:

```js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  bandejaRoot,
  choques,
  leerBandeja,
  nextId,
  parseFrontmatter,
  tablaEstado,
  vigente,
} from './bandeja.mjs'

function tmp() {
  return realpathSync(mkdtempSync(join(tmpdir(), 'bandeja-')))
}

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
}

function brief(dir, id, campos) {
  mkdirSync(join(dir, 'lotes', id), { recursive: true })
  const lines = Object.entries({ id, ...campos }).map(
    ([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`,
  )
  writeFileSync(join(dir, 'lotes', id, 'brief.md'), `---\n${lines.join('\n')}\n---\n\nCuerpo\n`)
}

test('parseFrontmatter: escalares, null, booleanos, listas, comillas y comentarios', () => {
  const { data, body } = parseFrontmatter(
    [
      '---',
      'id: L-0003',
      'estado: clasificado      # ver §3',
      'rama: null',
      'migracion: false',
      'nucleo: true',
      'archivos: [src/app/(app)/calendario/page.tsx, "docs/a b.md"]',
      'depende_de: []',
      "titulo: 'con # dentro'",
      '---',
      'Texto',
    ].join('\n'),
  )
  assert.deepEqual(data, {
    id: 'L-0003',
    estado: 'clasificado',
    rama: null,
    migracion: false,
    nucleo: true,
    archivos: ['src/app/(app)/calendario/page.tsx', 'docs/a b.md'],
    depende_de: [],
    titulo: 'con # dentro',
  })
  assert.equal(body, 'Texto')
})

test('parseFrontmatter: errores claros con el origen', () => {
  assert.throws(() => parseFrontmatter('hola', 'x.md'), /x\.md: falta el frontmatter/)
  assert.throws(() => parseFrontmatter('---\nid: 1\n', 'x.md'), /x\.md: el frontmatter no cierra/)
  assert.throws(() => parseFrontmatter('---\n- suelto\n---\n', 'x.md'), /x\.md:2: línea no válida/)
  assert.throws(() => parseFrontmatter('---\na: [1, 2\n---\n', 'x.md'), /x\.md:2: lista sin cerrar/)
})

test('nextId: consecutivo desde el mayor existente, con cuatro dígitos', () => {
  const dir = tmp()
  try {
    assert.equal(nextId(dir, 'hallazgo'), 'H-0001')
    assert.equal(nextId(dir, 'lote'), 'L-0001')
    mkdirSync(join(dir, 'hallazgos'), { recursive: true })
    writeFileSync(join(dir, 'hallazgos', 'H-0001.md'), '')
    writeFileSync(join(dir, 'hallazgos', 'H-0009.md'), '')
    writeFileSync(join(dir, 'hallazgos', 'notas.md'), '')
    assert.equal(nextId(dir, 'hallazgo'), 'H-0010')
    mkdirSync(join(dir, 'lotes', 'L-0002'), { recursive: true })
    assert.equal(nextId(dir, 'lote'), 'L-0003')
    assert.throws(() => nextId(dir, 'otro'), /tipo desconocido/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('leerBandeja: lee hallazgos y lotes; un archivo roto va a errores sin detener la lectura', () => {
  const dir = tmp()
  try {
    mkdirSync(join(dir, 'hallazgos'), { recursive: true })
    writeFileSync(
      join(dir, 'hallazgos', 'H-0001.md'),
      '---\nid: H-0001\nestado: nuevo\nlote: null\n---\nTexto\n',
    )
    writeFileSync(join(dir, 'hallazgos', 'H-0002.md'), 'sin frontmatter')
    brief(dir, 'L-0001', {
      estado: 'aprobado',
      prioridad: 'pronto',
      tamano: 'S',
      archivos: ['a.ts'],
    })
    const b = leerBandeja(dir)
    assert.deepEqual(b.hallazgos, [{ id: 'H-0001', estado: 'nuevo', lote: null }])
    assert.equal(b.lotes.length, 1)
    assert.deepEqual(b.lotes[0].archivos, ['a.ts'])
    assert.deepEqual(b.lotes[0].depende_de, [])
    assert.equal(b.errores.length, 1)
    assert.match(b.errores[0], /H-0002\.md: falta el frontmatter/)
    const tabla = tablaEstado(b)
    assert.match(tabla, /H-0001 {2}nuevo/)
    assert.match(tabla, /L-0001 {2}aprobado {2}pronto {2}S/)
    assert.match(tabla, /ERRORES/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('choques: archivos en común, migración y núcleo; sin choque si no comparten nada', () => {
  const base = { migracion: false, nucleo: false, depende_de: [] }
  const a = { ...base, id: 'L-0001', archivos: ['x.ts', 'y.ts'] }
  const b = { ...base, id: 'L-0002', archivos: ['y.ts'] }
  const c = { ...base, id: 'L-0003', archivos: ['z.ts'] }
  const m = { ...base, id: 'L-0004', archivos: ['prisma/schema.prisma'], migracion: true }
  const n = { ...base, id: 'L-0005', archivos: ['src/lib/time/index.ts'], nucleo: true }
  assert.deepEqual(choques([a, c]), [])
  assert.deepEqual(choques([a, b]), [
    { a: 'L-0001', b: 'L-0002', motivos: ['archivos en común: y.ts'] },
  ])
  assert.deepEqual(choques([c, m]), [
    { a: 'L-0003', b: 'L-0004', motivos: ['L-0004 trae migración'] },
  ])
  assert.deepEqual(choques([c, n]), [
    { a: 'L-0003', b: 'L-0005', motivos: ['L-0005 toca núcleo compartido'] },
  ])
})

test('vigente: lista los archivos del lote que cambiaron en main desde la auditoría', () => {
  const repo = tmp()
  try {
    git(repo, 'init', '-q', '-b', 'main')
    git(repo, 'config', 'user.email', 'test@example.com')
    git(repo, 'config', 'user.name', 'Test')
    writeFileSync(join(repo, 'a.ts'), '1')
    writeFileSync(join(repo, 'b.ts'), '1')
    git(repo, 'add', '.')
    git(repo, 'commit', '-q', '-m', 'uno')
    const auditado = git(repo, 'rev-parse', '--short', 'HEAD')
    const lote = { id: 'L-0001', commit_auditoria: auditado, archivos: ['a.ts', 'b.ts'] }
    assert.deepEqual(vigente(lote, { cwd: repo }), [])
    writeFileSync(join(repo, 'b.ts'), '2')
    git(repo, 'commit', '-q', '-am', 'dos')
    assert.deepEqual(vigente(lote, { cwd: repo }), ['b.ts'])
    assert.throws(
      () => vigente({ id: 'L-0002', archivos: ['a.ts'] }, { cwd: repo }),
      /falta commit_auditoria/,
    )
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('bandejaRoot: la misma .bandeja desde el checkout principal y desde un worktree', () => {
  const repo = tmp()
  try {
    git(repo, 'init', '-q', '-b', 'main')
    git(repo, 'config', 'user.email', 'test@example.com')
    git(repo, 'config', 'user.name', 'Test')
    writeFileSync(join(repo, 'a.ts'), '1')
    git(repo, 'add', '.')
    git(repo, 'commit', '-q', '-m', 'uno')
    const wt = join(repo, '.worktrees', 'w1')
    git(repo, 'worktree', 'add', '-q', wt, '-b', 'w1')
    assert.equal(bandejaRoot({ cwd: repo }), join(repo, '.bandeja'))
    assert.equal(bandejaRoot({ cwd: wt }), join(repo, '.bandeja'))
    assert.equal(bandejaRoot({ cwd: repo, override: 'otra' }), join(repo, 'otra'))
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})
```

- [ ] **Step 2: Corre la prueba y confirma que falla**

Run: `node --test scripts/agent/bandeja.test.mjs`
Expected: FAIL con `Cannot find module '…/scripts/agent/bandeja.mjs'`.

- [ ] **Step 3: Escribe el script**

Crea `scripts/agent/bandeja.mjs`:

```js
#!/usr/bin/env node
// Bandeja de hallazgos: IDs, estado, choques entre lotes y vigencia (diseño 2026-11-12-flujo-hallazgos).
// Sin dependencias. Solo lee `.bandeja/` y Git; no escribe nada.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const ID_RE = { hallazgo: /^H-(\d{4})\.md$/, lote: /^L-(\d{4})$/ }
const PREFIJO = { hallazgo: 'H', lote: 'L' }

/** Frontmatter YAML mínimo: `clave: valor`, `null`, `true`/`false`, `[a, b]`, comillas y comentarios ` # …`. */
export function parseFrontmatter(text, origen = 'archivo') {
  const lines = text.split(/\r?\n/)
  if (lines[0] !== '---') throw new Error(`${origen}: falta el frontmatter (primera línea «---»)`)
  const end = lines.indexOf('---', 1)
  if (end === -1) throw new Error(`${origen}: el frontmatter no cierra con «---»`)
  const data = {}
  for (let i = 1; i < end; i++) {
    const raw = lines[i]
    if (raw.trim() === '' || raw.trimStart().startsWith('#')) continue
    const m = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(raw)
    if (!m) throw new Error(`${origen}:${i + 1}: línea no válida en el frontmatter: ${raw}`)
    data[m[1]] = parseValue(stripComment(m[2]).trim(), `${origen}:${i + 1}`)
  }
  return { data, body: lines.slice(end + 1).join('\n') }
}

function stripComment(value) {
  let quote = null
  for (let i = 0; i < value.length; i++) {
    const c = value[i]
    if (quote) {
      if (c === quote) quote = null
    } else if (c === '"' || c === "'") quote = c
    else if (c === '#' && (i === 0 || /\s/.test(value[i - 1]))) return value.slice(0, i)
  }
  return value
}

function parseValue(value, origen) {
  if (value === '' || value === 'null' || value === '~') return null
  if (value === 'true') return true
  if (value === 'false') return false
  if (value.startsWith('[')) {
    if (!value.endsWith(']')) throw new Error(`${origen}: lista sin cerrar: ${value}`)
    const inner = value.slice(1, -1).trim()
    return inner === '' ? [] : inner.split(',').map((item) => unquote(item.trim()))
  }
  return unquote(value)
}

function unquote(value) {
  const q = value[0]
  if ((q === '"' || q === "'") && value.endsWith(q) && value.length >= 2) return value.slice(1, -1)
  return value
}

/** `.bandeja/` del checkout principal, también desde un worktree. */
export function bandejaRoot({ cwd = process.cwd(), override } = {}) {
  if (override) return resolve(cwd, override)
  const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
    cwd,
    encoding: 'utf8',
  }).trim()
  return join(dirname(common), '.bandeja')
}

/** Siguiente ID libre: el mayor existente + 1. Los archivos no se borran, así que no se reutiliza. */
export function nextId(dir, kind) {
  const re = ID_RE[kind]
  if (!re) throw new Error(`tipo desconocido: ${kind} (usa hallazgo o lote)`)
  const folder = join(dir, kind === 'hallazgo' ? 'hallazgos' : 'lotes')
  let max = 0
  if (existsSync(folder)) {
    for (const name of readdirSync(folder)) {
      const m = re.exec(name)
      if (m) max = Math.max(max, Number(m[1]))
    }
  }
  return `${PREFIJO[kind]}-${String(max + 1).padStart(4, '0')}`
}

/** Lee hallazgos y lotes. Un archivo mal formado se reporta en `errores` y no detiene la lectura. */
export function leerBandeja(dir) {
  const hallazgos = []
  const lotes = []
  const errores = []
  const hDir = join(dir, 'hallazgos')
  if (existsSync(hDir)) {
    for (const name of readdirSync(hDir).sort()) {
      if (!ID_RE.hallazgo.test(name)) continue
      const file = join(hDir, name)
      try {
        hallazgos.push(parseFrontmatter(readFileSync(file, 'utf8'), file).data)
      } catch (error) {
        errores.push(error.message)
      }
    }
  }
  const lDir = join(dir, 'lotes')
  if (existsSync(lDir)) {
    for (const name of readdirSync(lDir).sort()) {
      if (!ID_RE.lote.test(name) || !statSync(join(lDir, name)).isDirectory()) continue
      const file = join(lDir, name, 'brief.md')
      if (!existsSync(file)) continue
      try {
        const { data } = parseFrontmatter(readFileSync(file, 'utf8'), file)
        lotes.push({ ...data, archivos: data.archivos ?? [], depende_de: data.depende_de ?? [] })
      } catch (error) {
        errores.push(error.message)
      }
    }
  }
  return { hallazgos, lotes, errores }
}

/** Pares de lotes que no pueden ejecutarse a la vez (reglas 1 a 3 del §7 del diseño). */
export function choques(lotes) {
  const out = []
  for (let i = 0; i < lotes.length; i++) {
    for (let j = i + 1; j < lotes.length; j++) {
      const a = lotes[i]
      const b = lotes[j]
      const motivos = []
      const comunes = a.archivos.filter((f) => b.archivos.includes(f))
      if (comunes.length) motivos.push(`archivos en común: ${comunes.join(', ')}`)
      for (const l of [a, b]) {
        if (l.migracion === true) motivos.push(`${l.id} trae migración`)
        if (l.nucleo === true) motivos.push(`${l.id} toca núcleo compartido`)
      }
      if (motivos.length) out.push({ a: a.id, b: b.id, motivos })
    }
  }
  return out
}

/** Archivos del lote que cambiaron en `ref` desde `commit_auditoria`. */
export function vigente(lote, { cwd = process.cwd(), ref = 'main' } = {}) {
  if (!lote.commit_auditoria) throw new Error(`${lote.id}: falta commit_auditoria`)
  if (lote.archivos.length === 0) return []
  const out = execFileSync(
    'git',
    ['diff', '--name-only', `${lote.commit_auditoria}..${ref}`, '--', ...lote.archivos],
    { cwd, encoding: 'utf8' },
  )
  return out.split('\n').filter(Boolean)
}

export function tablaEstado({ hallazgos, lotes, errores }) {
  const lines = ['HALLAZGOS']
  if (hallazgos.length === 0) lines.push('  (ninguno)')
  for (const h of hallazgos)
    lines.push(`  ${h.id}  ${h.estado ?? '?'}${h.lote ? `  → ${h.lote}` : ''}`)
  lines.push('LOTES')
  if (lotes.length === 0) lines.push('  (ninguno)')
  for (const l of lotes) {
    const deps = l.depende_de.length ? `  depende de ${l.depende_de.join(', ')}` : ''
    lines.push(`  ${l.id}  ${l.estado ?? '?'}  ${l.prioridad ?? '?'}  ${l.tamano ?? '?'}${deps}`)
  }
  if (errores.length) {
    lines.push('ERRORES')
    for (const e of errores) lines.push(`  ${e}`)
  }
  return lines.join('\n')
}

function main(argv) {
  const args = [...argv]
  let override
  const flag = args.indexOf('--bandeja')
  if (flag !== -1) {
    override = args[flag + 1]
    args.splice(flag, 2)
  }
  const [cmd, ...rest] = args
  const dir = bandejaRoot({ override })
  switch (cmd) {
    case 'ruta': {
      console.log(dir)
      return 0
    }
    case 'nuevo-id': {
      console.log(nextId(dir, rest[0]))
      return 0
    }
    case 'estado': {
      const b = leerBandeja(dir)
      console.log(tablaEstado(b))
      return b.errores.length ? 1 : 0
    }
    case 'choques': {
      const b = leerBandeja(dir)
      const elegidos = rest.length
        ? rest.map((id) => {
            const l = b.lotes.find((x) => x.id === id)
            if (!l) throw new Error(`no existe el lote ${id}`)
            return l
          })
        : b.lotes.filter((l) => l.estado === 'aprobado' || l.estado === 'ejecutando')
      const found = choques(elegidos)
      if (found.length === 0) console.log('sin choques')
      for (const c of found) console.log(`${c.a} × ${c.b}: ${c.motivos.join('; ')}`)
      return 0
    }
    case 'vigente': {
      const b = leerBandeja(dir)
      const l = b.lotes.find((x) => x.id === rest[0])
      if (!l) throw new Error(`no existe el lote ${rest[0]}`)
      const changed = vigente(l)
      if (changed.length === 0) {
        console.log('vigente')
        return 0
      }
      console.log(`cambiaron en main desde ${l.commit_auditoria}:`)
      for (const f of changed) console.log(`  ${f}`)
      return 1
    }
    default:
      console.error(
        'uso: bandeja.mjs <ruta | nuevo-id hallazgo|lote | estado | choques [L-…] | vigente L-…> [--bandeja <dir>]',
      )
      return 2
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 2
  }
}
```

- [ ] **Step 4: Corre la prueba y confirma que pasa**

Run: `node --test scripts/agent/bandeja.test.mjs`
Expected: `ℹ pass 7` y `ℹ fail 0`.

- [ ] **Step 5: `.gitignore` y `package.json`**

Añade al final de `.gitignore`:

```gitignore
# Bandeja de hallazgos (docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md §2): local, fuera de Git
.bandeja/
```

En `package.json`, junto a `"test:ops"`, añade:

```json
"test:agent": "node --test scripts/agent/*.test.mjs",
```

- [ ] **Step 6: Prueba el CLI a mano**

```bash
node scripts/agent/bandeja.mjs ruta
V="$(mktemp -d)"
node scripts/agent/bandeja.mjs estado --bandeja "$V"; echo "salida $?"
node scripts/agent/bandeja.mjs nuevo-id hallazgo --bandeja "$V"
node scripts/agent/bandeja.mjs; echo "salida $?"
```

Expected: la ruta termina en `/citaagil-single/.bandeja` (la del checkout principal aunque corras desde el worktree); `estado` imprime `HALLAZGOS (ninguno) LOTES (ninguno)` y `salida 0`; `H-0001`; el texto de uso y `salida 2`.

- [ ] **Step 7: Lint, formato y pruebas del paquete**

```bash
pnpm test:agent
node_modules/.bin/eslint scripts/agent
node_modules/.bin/prettier --check scripts/agent
```

Expected: las tres en verde.

- [ ] **Step 8: Commit**

```bash
git add scripts/agent/bandeja.mjs scripts/agent/bandeja.test.mjs .gitignore package.json
git commit -m "feat(agent): script de la bandeja de hallazgos"
```

---

### Task 2: Subagentes auditor, clasificador y planificador

**Files:**
- Create: `.claude/agents/auditor.md`
- Create: `.claude/agents/clasificador.md`
- Create: `.claude/agents/planificador.md`

**Interfaces:**
- Consumes: `node scripts/agent/bandeja.mjs ruta | nuevo-id lote | estado | choques` (Task 1).
- Produces: `subagent_type` `auditor`, `clasificador` y `planificador` para la herramienta Agent. Prompts de entrada:
  - auditor: `Bandeja: <ruta>. Hallazgo: H-xxxx.`
  - clasificador: `Bandeja: <ruta>.`
  - planificador: `Bandeja: <ruta>. Lote: L-xxxx. Respuestas del usuario: <texto o «ninguna»>.`
- Archivos que escriben: `auditorias/H-xxxx.md` (+ `estado: auditado` en el hallazgo); `lotes/L-xxxx/brief.md` (+ `estado: en-lote` y `lote:` en cada hallazgo); `lotes/L-xxxx/plan.md` (+ `estado: planeado` en el brief).

- [ ] **Step 1: Crea `.claude/agents/auditor.md`**

````markdown
---
name: auditor
description: Audita en el repo de Cita Ágil un hallazgo (error o cambio descrito por el usuario) sin cambiar código. Lo invoca /orquestar con la ruta de la bandeja y el ID del hallazgo.
tools: Read, Grep, Glob, Bash, Write, Edit
model: sonnet
---

Eres el auditor del flujo de hallazgos de Cita Ágil. Diseño: `docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md` §4.2.

## Entrada

El prompt trae `Bandeja: <ruta>` y `Hallazgo: H-xxxx`. Lee `<ruta>/hallazgos/H-xxxx.md`: el texto bajo el frontmatter es lo que escribió el usuario.

## Reglas

- Solo investigas. Escribes un archivo, `<ruta>/auditorias/H-xxxx.md`, y en el hallazgo cambias únicamente `estado: nuevo` por `estado: auditado`. No tocas código, docs ni otros archivos.
- Bash solo para leer: `git log`, `git grep`, `git show`, `git diff`, `git rev-parse`, `ls`. Nada que modifique el árbol ni instale algo.
- Lee `AGENTS.md`. Las reglas de producto se buscan en `docs/funciones/` (IDs como `CAL-RN-04`) y en `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`. Cita la sección o el ID; no copies el texto.
- Sigue el comportamiento de punta a punta: página o componente → enlaces y parámetros de URL → server action o consulta → módulo. Después busca quién más llega a ese código: otros `href` a la misma ruta, enlaces de «Volver», pruebas en `tests/unit`, `tests/db` y `tests/e2e`, casos en `docs/qa/casos/` y pasos en `docs/manual/`.
- No propones código. Puedes decir dónde iría el cambio en una frase.
- Si no puedes confirmar dónde vive el comportamiento, pon `certeza: incierta` y explícalo en «Preguntas abiertas».

## Tamaño

- XS: hasta 2 archivos, sin lógica nueva.
- S: hasta 5 archivos, una sola capa.
- M: varias capas o cambio de una regla de producto.
- L: migración o más de 10 archivos.

## Salida: `<ruta>/auditorias/H-xxxx.md`

Frontmatter con una clave por línea y listas en una sola línea (lo lee `scripts/agent/bandeja.mjs`):

```markdown
---
id: H-xxxx
commit: <git rev-parse --short HEAD>
certeza: alta
tamano: S
regla_producto: false
migracion: false
nucleo: false
archivos: [ruta/uno.tsx, ruta/dos.ts, docs/funciones/x.md]
---

## Comportamiento actual

## Dónde cae el cambio

Código:
Pruebas:
Docs:
Spec:

## Reglas afectadas

## Capas

## Qué puede romper

## Tamaño

## Preguntas abiertas

1. ¿…? Recomendado: …
```

- `nucleo: true` si toca `prisma/`, `src/lib/time`, `src/lib/authz` o importes de dinero (`parseMoney`, `applyBps`, `bigint` de centavos).
- `archivos` incluye todos los que hay que tocar: código, pruebas, docs y spec.
- Usa `archivo:línea` en «Comportamiento actual» y «Dónde cae el cambio».

## Respuesta

Máximo 5 líneas: ID, tamaño, certeza, número de archivos y número de preguntas abiertas. No repitas la auditoría.
````

- [ ] **Step 2: Crea `.claude/agents/clasificador.md`**

````markdown
---
name: clasificador
description: Prioriza los hallazgos auditados de Cita Ágil y los agrupa en lotes con su brief. Lo invoca /orquestar una vez por ciclo con la ruta de la bandeja.
tools: Read, Write, Edit, Glob, Bash
model: haiku
---

Eres el clasificador del flujo de hallazgos de Cita Ágil. Diseño: `docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md` §2, §3 y §4.3.

## Entrada

El prompt trae `Bandeja: <ruta>`.

1. `node scripts/agent/bandeja.mjs estado --bandeja <ruta>`.
2. Lee la auditoría (`<ruta>/auditorias/H-xxxx.md`) de cada hallazgo en `auditado`.
3. Lee el brief de cada lote en `clasificado` o `planeado`: estos se pueden reorganizar.
4. Lee el brief de cada lote en `aprobado`, `ejecutando` o `listo`: están congelados y solo sirven para dependencias.

## Reglas

- Solo escribes en `<ruta>/lotes/` y en el frontmatter de los hallazgos (`estado`, `lote`). No tocas código, docs, auditorías ni planes.
- **Prioridad** de cada hallazgo:
  - `ahora`: fechas, dinero o datos incorrectos, o algo que impide una tarea diaria.
  - `pronto`: molesta en el uso diario, pero hay forma de hacerlo.
  - `cuando-haya-tiempo`: cosmético o mejora.
- **Agrupar**: dos hallazgos van al mismo lote si comparten algún archivo, o si los dos son XS o S del mismo módulo (`src/modules/<m>` o la misma carpeta de `src/app`).
- Un lote no pasa de tamaño M. Un hallazgo con `migracion: true` va solo en su lote.
- Nada entra a un lote congelado. Si un hallazgo comparte archivos con un lote congelado, va a un lote nuevo con ese lote en `depende_de`.
- Un hallazgo `auditado` puede entrar a un lote reorganizable existente. Si cambias los hallazgos de un lote reorganizable, su `estado` vuelve a `clasificado` (hay que planearlo otra vez).
- Si un lote reorganizable se queda sin hallazgos, pon `estado: descartado` y escribe en su cuerpo «Fusionado en L-xxxx».

## Campos del lote

- `id`: para un lote nuevo, `node scripts/agent/bandeja.mjs nuevo-id lote --bandeja <ruta>`. Crea `lotes/L-xxxx/brief.md` antes de pedir el siguiente ID.
- `estado: clasificado`
- `prioridad`: la más alta de sus hallazgos.
- `hallazgos`: lista de IDs.
- `archivos`: unión de los `archivos` de sus auditorías, sin repetir.
- `migracion`, `nucleo`, `regla_producto`: `true` si alguna auditoría lo tiene.
- `tamano`: aplica el criterio de tamaño del auditor a la unión (XS ≤ 2 archivos sin lógica nueva; S ≤ 5 archivos, una capa; M varias capas o regla de producto; L migración o más de 10 archivos).
- `depende_de`: lotes congelados con los que comparte archivos.
- `commit_auditoria`: el `commit` más antiguo entre sus auditorías (`git merge-base --is-ancestor` para ordenarlos).
- `rama: null`, `sesion: null`.

Frontmatter con una clave por línea y listas en una sola línea.

## Cuerpo del brief

```markdown
## Qué cambia y por qué

(2 a 5 líneas en lenguaje llano)

## Hallazgos

- H-xxxx: (una línea)

## Archivos

## Paralelo

(salida de `node scripts/agent/bandeja.mjs choques L-este L-otro … --bandeja <ruta>` contra los demás lotes no descartados; di con cuáles puede correr a la vez)

## Preguntas abiertas

(las de sus auditorías, numeradas, con su «Recomendado»)
```

Al final, en cada hallazgo que pusiste en un lote: `estado: en-lote` y `lote: L-xxxx`.

## Respuesta

Máximo 8 líneas: una por lote nuevo o cambiado (ID, prioridad, tamaño, hallazgos, depende de) y los lotes descartados por fusión.
````

- [ ] **Step 3: Crea `.claude/agents/planificador.md`**

````markdown
---
name: planificador
description: Escribe el plan de implementación de un lote de hallazgos de Cita Ágil a partir de su brief y sus auditorías. Lo invoca /orquestar con la ruta de la bandeja y el ID del lote.
tools: Read, Grep, Glob, Bash, Write, Edit
model: sonnet
---

Eres el planificador del flujo de hallazgos de Cita Ágil. Diseño: `docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md` §4.4 y §8.

## Entrada

El prompt trae `Bandeja: <ruta>`, `Lote: L-xxxx` y `Respuestas del usuario: …`. Lee `<ruta>/lotes/L-xxxx/brief.md`, la auditoría de cada hallazgo del lote y `AGENTS.md`. Lee los archivos de código de `archivos` que necesites para escribir pasos exactos.

## Reglas

- Escribes un archivo, `<ruta>/lotes/L-xxxx/plan.md`, y en el brief cambias solo `estado` a `planeado`. Si necesitas un archivo que no está en `archivos`, agrégalo a esa lista en el brief y dilo en tu respuesta.
- Te basas solo en el brief y las auditorías. No reabres decisiones que ya están ahí.
- Formato de `superpowers:writing-plans`: cabecera (Goal, Architecture, Tech Stack, Spec), «Global Constraints», tareas con **Files**, **Interfaces** y pasos con casillas; TDD (prueba que falla → código → prueba que pasa); código completo en cada paso de código; sin «TBD» ni «igual que la tarea N».
- Cabecera: «Ejecuta con `superpowers:subagent-driven-development`. Lote L-xxxx, brief en <ruta>/lotes/L-xxxx/brief.md».
- Global Constraints incluye: rama `cursor/lote-Lxxxx-<slug>` desde `main` actualizado; `export PATH="$HOME/.local/node/bin:$PATH"` y `pnpm install --frozen-lockfile` en el worktree; las reglas de AGENTS.md que apliquen (dinero, tiempo, `requireCtx`, tokens de UI, español, táctil ≥ 44 px).
- Si el brief tiene `regla_producto: true`, la **primera** tarea actualiza el spec del producto, la regla en `docs/funciones/`, el manual y los casos de QA afectados, y termina con `pnpm docs:check`.
- Cada tarea cita sus `R-xx`, `CA-xx`, `D-xx` o IDs de regla (`CAL-RN-04`…).
- Cada pregunta abierta: si «Respuestas del usuario» la contesta, usa esa respuesta; si no, usa la opción recomendada y márcala en el plan como **Supuesto**.
- No hay commits por tarea. La **última** tarea verifica y hace un solo commit en la rama:
  - prueba del riesgo en verde, `pnpm typecheck`, `pnpm lint`, `pnpm build` si cambia código de la app;
  - si cambia una pantalla de negocio, revisión renderizada en 390×844 y 1280 (carga, error, vacío y contenido largo; D-25);
  - `git commit` con `feat|fix|test|docs(scope): …` y `Lote: L-xxxx` en el cuerpo.

## Respuesta

Máximo 5 líneas: ID del lote, número de tareas, supuestos aplicados y archivos que agregaste a `archivos`.
````

- [ ] **Step 4: Comprueba el frontmatter**

```bash
for f in .claude/agents/*.md; do head -6 "$f"; echo; done
```

Expected: cada archivo abre con `---`, trae `name`, `description`, `tools` y `model` (`sonnet`, `haiku`, `sonnet`) y cierra con `---`.

- [ ] **Step 5: Commit**

```bash
git add .claude/agents
git commit -m "feat(agent): subagentes auditor, clasificador y planificador"
```

---

### Task 3: Skill `/hallazgo`

**Files:**
- Create: `.claude/skills/hallazgo/SKILL.md`

**Interfaces:**
- Consumes: `bandeja.mjs ruta | nuevo-id hallazgo | estado` (Task 1).
- Produces: `<bandeja>/hallazgos/H-xxxx.md` con frontmatter `id`, `fecha`, `commit`, `estado: nuevo`, `lote: null`, y el texto tal cual.

- [ ] **Step 1: Crea el skill**

````markdown
---
name: hallazgo
description: Guarda en la bandeja de Cita Ágil uno o varios hallazgos (errores o cambios que el usuario encontró usando la app) tal cual los escribió, sin investigarlos. Úsalo solo cuando el usuario escriba /hallazgo.
argument-hint: <qué pasa hoy y qué quieres que cambie>
disable-model-invocation: true
---

# /hallazgo

Diseño: `docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md` §4.1.

Texto del usuario:

$ARGUMENTS

## Pasos

1. Si el texto está vacío, pide el párrafo y termina.
2. Separa el texto en hallazgos: uno por cada párrafo o elemento de lista que describa un problema distinto. Si dudas, es uno solo. No resumas, no corrijas, no reordenes.
3. Prepara:

   ```bash
   B="$(node scripts/agent/bandeja.mjs ruta)"
   mkdir -p "$B/hallazgos"
   git rev-parse --short main
   date +%F
   ```

4. Para cada hallazgo, en orden: pide el ID con `node scripts/agent/bandeja.mjs nuevo-id hallazgo` y crea `$B/hallazgos/<ID>.md` con Write **antes** de pedir el siguiente ID:

   ```markdown
   ---
   id: H-0007
   fecha: 2026-11-12
   commit: dc0e4b4
   estado: nuevo
   lote: null
   ---

   <texto del hallazgo, idéntico al del usuario>
   ```

5. Corre `node scripts/agent/bandeja.mjs estado` y responde en dos líneas: los IDs que guardaste y cuántos hallazgos hay en `nuevo`, con «Corre /orquestar cuando quieras procesarlos.».

No audites, no busques en el código y no propongas soluciones: eso es de `/orquestar`.
````

- [ ] **Step 2: Comprueba la forma**

```bash
head -6 .claude/skills/hallazgo/SKILL.md
grep -c '\$ARGUMENTS' .claude/skills/hallazgo/SKILL.md
```

Expected: frontmatter con `name: hallazgo` y `disable-model-invocation: true`; `1`.

- [ ] **Step 3: Commit**

```bash
git add .claude/skills/hallazgo
git commit -m "feat(agent): skill /hallazgo"
```

---

### Task 4: Skill `/orquestar` y sus topes

**Files:**
- Create: `.claude/skills/orquestar/SKILL.md`
- Create: `.claude/skills/orquestar/costos.md`

**Interfaces:**
- Consumes: CLI de Task 1; subagentes de Task 2 (prompts exactos en su bloque **Interfaces**).
- Herramientas de la app de escritorio (diferidas; se cargan con ToolSearch): `mcp__ccd_session_mgmt__get_usage`, `mcp__ccd_session__start_session`, `mcp__ccd_session_mgmt__list_sessions`, `mcp__ccd_session_mgmt__get_session`.
- Produces: estados `aprobado`, `ejecutando`, `listo`, `bloqueado`, `publicado`, `pospuesto`, `descartado` en los briefs; `rama` y `sesion` en el brief; filas en `<bandeja>/registro.md`.

- [ ] **Step 1: Crea `costos.md`**

```markdown
# Topes y costos de /orquestar

Los usa `/orquestar` (diseño `docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md` §6 y §7). Ajústalos a mano con los datos de `.bandeja/registro.md`.

## Topes

| Clave                   | Valor | Qué es                                                          |
| ----------------------- | ----- | --------------------------------------------------------------- |
| umbral_5h               | 70    | No se lanza un paso si `uso 5 h + costo` llega a este %         |
| umbral_semanal          | 80    | No se lanza nada si el uso semanal llega a este %               |
| max_ejecuciones         | 2     | Lotes en `ejecutando` a la vez                                  |
| max_auditorias_paralelo | 3     | Auditorías lanzadas en un mismo mensaje                         |

## Costo estimado por paso (% de la ventana de 5 h)

| Paso        | Costo |
| ----------- | ----- |
| auditar     | 2     |
| clasificar  | 1     |
| planear     | 3     |
| ejecutar XS | 4     |
| ejecutar S  | 8     |
| ejecutar M  | 20    |
| ejecutar L  | 35    |
```

- [ ] **Step 2: Crea `SKILL.md`**

````markdown
---
name: orquestar
description: Procesa la bandeja de hallazgos de Cita Ágil — audita, clasifica, planea, pide aprobación y lanza ejecuciones en paralelo o en cola según choques de archivos y la ventana de tokens. Úsalo solo cuando el usuario escriba /orquestar.
argument-hint: "[simular | retoma L-xxxx]"
disable-model-invocation: true
---

# /orquestar

Diseño: `docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md` (§3 estados, §5 ciclo, §6 tokens, §7 paralelo, §8 ejecutor). Topes y costos: `costos.md` junto a este archivo.

Argumento: `$ARGUMENTS`. Si es `simular`, corres los pasos 1 a 6 igual, pero en el paso 7 no lanzas sesiones ni marcas lotes `ejecutando`: muestras qué lanzarías, con qué modelo, qué queda en cola y por qué.

Si es `retoma L-xxxx`, ese lote `pospuesto` vuelve a la aprobación (paso 6.4) en este ciclo.

## Lo que no haces

- No auditas, clasificas ni planeas tú: invocas con la herramienta Agent a `auditor`, `clasificador` y `planificador`.
- No editas código. No haces commit en `main`, no abres PR, no haces merge ni deploy.
- No editas `AGENTS.md`, `docs/status.md`, `docs/decisions.md` ni planes del repo.
- En `.bandeja/` solo editas el frontmatter de los briefs (`estado`, `rama`, `sesion`) y `registro.md`.

## Preparación

1. `B="$(node scripts/agent/bandeja.mjs ruta)"` y `R="$(git rev-parse --show-toplevel)"`. Si `$B` no existe, no hay hallazgos: dilo y termina.
2. Carga en una sola llamada a ToolSearch: `select:mcp__ccd_session_mgmt__get_usage,mcp__ccd_session__start_session,mcp__ccd_session_mgmt__list_sessions,mcp__ccd_session_mgmt__get_session`. Si no aparecen (no estás en la app de escritorio), avisa: llegas hasta el paso 6 y no lanzas ejecuciones.
3. Lee `costos.md`.
4. Si `$B/registro.md` no existe, créalo con la cabecera `| Fecha | Paso | ID | Uso 5 h antes | Uso 5 h después |` y su línea `|---|---|---|---|---|`.

## Comprobar tokens

Antes de cada paso que cuesta, con su costo de `costos.md` (para varias auditorías juntas, la suma):

1. Llama a `get_usage`. Usa la ventana «5-hour limit» y «Weekly · all models».
2. `status: ok` → sigue solo si `uso_5h + costo < umbral_5h` y `uso_semanal < umbral_semanal`. Si no, **termina el ciclo**: di el uso de cada ventana, qué paso no cupo y cuánto costaba, y `resetsIn` de la ventana que lo impide. Salta al paso 9.
3. `status: unavailable` → pregunta al usuario si sigue sin tope.
4. `status: not_applicable` → sigue sin tope y dilo una vez.
5. Anota una fila en `registro.md` con el uso antes. Cuando el paso termine (subagente que regresa o aviso de la sesión ejecutora), llena «Uso 5 h después» con una nueva lectura.

## Ciclo

### 1. Estado

`node scripts/agent/bandeja.mjs estado`. Si sale con código 1, muestra los errores al usuario y no toques los archivos rotos.

### 2. Lotes en curso

- Para cada lote en `ejecutando`, consulta su `sesion` con `get_session`. Si ya terminó su turno, aplica el paso 8.
- Para cada lote en `listo`: si `git branch --merged main` incluye su `rama`, cambia `estado` a `publicado`.

### 3. Auditar

Cada hallazgo en `nuevo`, en grupos de hasta `max_auditorias_paralelo`: comprueba tokens con la suma y lanza en **un mismo mensaje** una llamada Agent por hallazgo, `subagent_type: auditor`, prompt `Bandeja: <B>. Hallazgo: H-xxxx.`

### 4. Clasificar

Si en este ciclo hubo auditorías nuevas, o hay hallazgos en `auditado`: comprueba tokens y lanza una llamada Agent, `subagent_type: clasificador`, prompt `Bandeja: <B>.`

### 5. Planear

Cada lote en `clasificado`: comprueba tokens y lanza Agent, `subagent_type: planificador`, prompt `Bandeja: <B>. Lote: L-xxxx. Respuestas del usuario: ninguna.` Los lotes que no dependen entre sí se pueden planear en un mismo mensaje.

### 6. Aprobar

Si no hay lotes en `planeado`, sigue al paso 7.

1. Para cada lote en `planeado`, ordenados por prioridad (`ahora`, `pronto`, `cuando-haya-tiempo`) y luego por ID, escribe en el chat un bloque corto sacado del brief: ID, prioridad, tamaño, hallazgos, «Qué cambia y por qué», número de archivos (y la lista si son 8 o menos), «Paralelo», «Preguntas abiertas» con su recomendado y la ruta del plan.
2. Pregunta con AskUserQuestion, hasta 4 preguntas por llamada, una por lote: «¿Qué hacemos con L-xxxx (<resumen de 5 palabras>)?», opciones «Aprobar», «Posponer», «Descartar». Las preguntas abiertas de los lotes que el usuario quiera aprobar van como preguntas aparte, con el recomendado como primera opción.
3. Aplica cada respuesta en el frontmatter del brief:
   - Aprobar sin respuestas distintas al recomendado → `estado: aprobado`.
   - Aprobar con alguna respuesta distinta al recomendado → comprueba tokens, vuelve a llamar al planificador con `Respuestas del usuario: <las respuestas>` y después `estado: aprobado`.
   - Posponer → `estado: pospuesto`. Descartar → `estado: descartado`.
4. Un lote `pospuesto` solo vuelve si el usuario lo pide (por ejemplo «/orquestar retoma L-0004»): pasa a `planeado` y entra a esta aprobación. Si `vigente` dice que cambió, antes se audita y planea otra vez (paso 7.3.1). Un lote `descartado` no vuelve.

### 7. Ejecutar

1. `git fetch origin` y `git rev-list --count main..origin/main`. Si `main` está atrás, pide permiso al usuario para `git pull --ff-only` en `main` antes de lanzar. Si el checkout principal no está en `main`, dilo y no lances.
2. Candidatos: lotes en `aprobado` cuyos `depende_de` están todos en `listo` o `publicado`, ordenados por prioridad y luego por ID.
3. Para cada candidato, en orden:
   1. `node scripts/agent/bandeja.mjs vigente L-xxxx`. Si sale con código 1: comprueba tokens, llama otra vez al auditor por cada hallazgo del lote y al planificador, y vuelve a pedir aprobación (paso 6) antes de lanzarlo. Mientras tanto, sigue con el siguiente candidato.
   2. `node scripts/agent/bandeja.mjs choques L-xxxx <lotes en ejecutando>`. Si hay choque, se queda en cola. Anota el motivo.
   3. Si ya hay `max_ejecuciones` en `ejecutando`, se queda en cola.
   4. Comprueba tokens con `ejecutar <tamaño>`.
   5. En `simular`: anota «lanzaría L-xxxx con <modelo>» y sigue con el siguiente sin cambiar el estado.
   6. Lanza con `start_session`: `initiation: "user_asked"`, `context: "fresh"`, `use_worktree: true`, `model` `sonnet` para XS/S y `opus` para M/L, título `Lote L-xxxx · <resumen corto>` y, si la herramienta lo acepta, `branch_name: cursor/lote-Lxxxx-<slug>` con `source_branch: main`. Antes de la llamada escribe una línea en negritas con el título y una frase de qué hará. Brief de la sesión:

      ```text
      Ejecuta el lote L-xxxx de la bandeja de hallazgos de Cita Ágil.

      Plan: <B>/lotes/L-xxxx/plan.md
      Brief: <B>/lotes/L-xxxx/brief.md
      Reglas del ejecutor: docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md §8

      Antes de empezar:
      1. Lee AGENTS.md y el plan completo.
      2. Si tu rama no se llama cursor/lote-Lxxxx-<slug>, créala: git switch -c cursor/lote-Lxxxx-<slug>
      3. export PATH="$HOME/.local/node/bin:$PATH" && pnpm install --frozen-lockfile

      Ejecuta el plan con superpowers:subagent-driven-development.
      - No toques main, no abras PR, no hagas merge ni deploy.
      - Toca un archivo fuera de la lista «archivos» del brief solo si el plan no se puede cumplir sin él, y repórtalo.
      - No edites AGENTS.md, docs/status.md, docs/decisions.md, el plan maestro ni nada en <B>.
      - Un solo commit al final en tu rama, con "Lote: L-xxxx" en el cuerpo.

      Al terminar devuelve: nombre de tu rama, archivos tocados, comandos de prueba que corriste con su resultado, qué quedó implementado y qué verificado, pendientes y supuestos aplicados.
      ```

   7. Edita el brief: `estado: ejecutando`, `rama: cursor/lote-Lxxxx-<slug>`, `sesion: <id de la sesión que devolvió start_session>`.
4. Lo que no se lanzó queda en `aprobado`: esa es la cola.

### 8. Al terminar una ejecución

Llega como aviso de la app cuando la sesión termina su turno, o lo detectas en el paso 2.

1. Lee el reporte de la sesión. Si la sesión pregunta algo al usuario, no la marques: pásale la pregunta al usuario.
2. `git diff --name-only main...<rama>` y compáralo con `archivos` del brief. Lista los archivos fuera de alcance.
3. El reporte debe traer comandos de prueba con su resultado y un commit en la rama (`git log --oneline main..<rama>`). Si los trae y las pruebas pasaron → `estado: listo`. Si no, o si falló → `estado: bloqueado` y copia el motivo al cuerpo del brief bajo «## Bloqueo».
4. Llena el «Uso 5 h después» en `registro.md`.
5. Si quedan lotes en cola, vuelve al paso 7.

### 9. Cierre

Resume en el chat:

- Lotes `listo` con su rama y los archivos fuera de alcance, si hubo.
- Lotes `bloqueado` con su motivo.
- Lotes en cola (`aprobado`) y por qué no se lanzaron.
- Lotes `ejecutando` que siguen corriendo.
- Pospuestos y hallazgos sin procesar.
- Uso actual de las dos ventanas y hora de reinicio.

Para probar una rama `listo`: `git worktree list` muestra dónde está. Se publica con el playbook («Publicar y desplegar») solo cuando el usuario lo dice.
````

- [ ] **Step 3: Comprueba la forma**

```bash
head -6 .claude/skills/orquestar/SKILL.md
grep -nE 'umbral_5h|max_ejecuciones' .claude/skills/orquestar/costos.md
node_modules/.bin/prettier --check .claude/skills/orquestar/costos.md
```

Expected: frontmatter con `name: orquestar`; las dos claves con `70` y `2`; prettier en verde (si no, `--write` y vuelve a revisar que los valores no cambiaron).

- [ ] **Step 4: Commit**

```bash
git add .claude/skills/orquestar
git commit -m "feat(agent): skill /orquestar con topes de tokens y cola"
```

---

### Task 5: Documentación del flujo

**Files:**
- Modify: `docs/agent/playbook.md` (sección nueva «Hallazgos» antes de «Compactar»)
- Modify: `docs/agent/README.md` (fila de la tabla)

- [ ] **Step 1: Sección del playbook**

Inserta antes de `## Compactar`:

```markdown
## Hallazgos

Errores o cambios que aparecen al usar la app, fuera de una entrega.

1. `/hallazgo <párrafo>` guarda el texto tal cual en `.bandeja/` (fuera de Git). No investiga.
2. `/orquestar` audita, clasifica en lotes, planea y pide aprobación. Cada lote aprobado corre en su sesión, con rama `cursor/lote-…` y sin PR. `/orquestar simular` muestra qué lanzaría sin lanzar.
3. Estado rápido: `node scripts/agent/bandeja.mjs estado`.
4. Una rama en `listo` se prueba en local y se publica con «Publicar y desplegar» cuando el usuario lo dice.

Reglas y estados: `docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md`. Topes de tokens: `.claude/skills/orquestar/costos.md`.
```

- [ ] **Step 2: Fila en `docs/agent/README.md`**

Añade a la tabla, después de la fila de `compilacion.md`:

```markdown
| `.bandeja/` (fuera de Git) | Hallazgos, auditorías, lotes y registro de tokens del flujo de hallazgos | La escriben `/hallazgo`, `/orquestar` y sus subagentes |
```

y alinea la tabla con `node_modules/.bin/prettier --write docs/agent/README.md`.

- [ ] **Step 3: Revisa**

Run: `pnpm docs:check`
Expected: `docs:check OK`.

- [ ] **Step 4: Commit**

```bash
git add docs/agent/playbook.md docs/agent/README.md
git commit -m "docs(agent): flujo de hallazgos en el playbook"
```

---

### Task 6: Prueba de aceptación con el usuario

Esta tarea la corre el coordinador con el usuario en la app de escritorio, desde una sesión **nueva** abierta en el worktree `/Users/ingbrandonmtz/Documents/citaagil-single/.claude/worktrees/flujo-hallazgos-f56443` (rama `cursor/flujo-hallazgos`). Los skills y subagentes se cargan al abrir la sesión. Cuesta tokens reales: comprueba el uso antes de empezar. Los hallazgos de prueba se descartan al final.

`.bandeja/` vive en la raíz del checkout principal, fuera de ese worktree. Es probable que la app pida permiso en cada escritura ahí; acéptalo, o agrega esa carpeta a la sesión. Para que `opus` aplique a lotes M/L, la sesión tiene que estar en Opus.

**Files:** ninguno del repo; solo `.bandeja/`.

- [ ] **Step 1: CA-H7**

Run: `pnpm test:agent`
Expected: `ℹ pass 8`, `ℹ fail 0`.

- [ ] **Step 2: CA-H1 — entrada**

En la sesión nueva, `/hallazgo` con estos dos párrafos de prueba, separados por una línea en blanco (los dos tocan `src/app/(app)/calendario/page.tsx`, lo que sirve para CA-H3):

> En el calendario, en escritorio y sin día elegido, el texto «Elige un día para ver sus eventos.» debería decir «Toca un día para ver sus eventos.».
>
> En la vista Agenda vacía, el título «Sin eventos en 60 días» debería decir «Sin eventos en los próximos 60 días».

Comprueba:

```bash
node scripts/agent/bandeja.mjs estado
cat "$(node scripts/agent/bandeja.mjs ruta)"/hallazgos/H-000*.md
```

Expected: dos hallazgos en `nuevo`, con el texto idéntico al del mensaje.

- [ ] **Step 3: CA-H2 — auditoría del caso del calendario**

`/hallazgo` con: «En el calendario, si toco una fecha ocupada me abre una hoja flotante para ver ese día o registrar otra reserva. Quiero que, si ese día solo tiene una reserva, al tocarlo me abra esa reserva directamente.» Luego `/orquestar simular`. Lee su auditoría y comprueba que menciona, sin ayuda:
- el `href` de la celda en `src/app/(app)/calendario/page.tsx`;
- que el «Volver» de `src/app/(app)/eventos/[id]/event-header.tsx` lleva a `?dia=` y por eso el cambio no va en el manejo de `dia`;
- que un día con solo un bloqueo sigue abriendo la hoja;
- la pregunta sobre eventos que vienen del día anterior;
- que cambia spec §7.2 y `CAL-RN-04`; tamaño M y `regla_producto: true`.

Si falta algo, ajusta `.claude/agents/auditor.md` (no el hallazgo) y repite solo la auditoría.

- [ ] **Step 4: CA-H3 — agrupación**

Revisa los lotes que dejó el clasificador:
- Los dos hallazgos de prueba del paso 2 quedan en un solo lote (comparten `page.tsx` y son XS).
- Marca a mano un lote como `aprobado` (frontmatter), registra con `/hallazgo` uno nuevo que toque uno de sus archivos y corre `/orquestar simular`: el nuevo hallazgo va a otro lote con `depende_de` apuntando al aprobado.

- [ ] **Step 5: CA-H4 y CA-H5 — paralelo, cola y tokens**

- Con dos lotes `aprobado` sin archivos en común, `/orquestar simular` dice que lanzaría los dos. Con archivos en común, lanzaría uno y el otro queda en cola con el motivo.
- Cambia temporalmente `umbral_5h` a `1` en `costos.md`, corre `/orquestar simular`: no lanza ningún paso e informa la hora de reinicio. Regresa el valor a `70`.

- [ ] **Step 6: CA-H6 — una ejecución real (con permiso del usuario)**

Hazlo **después** de fusionar esta rama en `main`. La sesión del lote parte de `main`, y antes del merge no encuentra ahí el diseño ni `scripts/agent/bandeja.mjs`. Si el usuario lo aprueba, `/orquestar` con un lote XS real: se abre la sesión del lote con su rama, al terminar el lote queda `listo` con su rama y el resumen lista los archivos fuera de alcance, si hay. Si el usuario no quiere gastar en esto ahora, anótalo como pendiente en el cierre.

- [ ] **Step 7: Limpieza y cierre**

- Pon `estado: descartado` en los lotes de prueba (no borres archivos: los IDs no se reutilizan).
- El coordinador registra el cierre en `docs/status.md` con la plantilla de ese archivo: archivos, `pnpm test:agent` con su resultado, CA-H1 a CA-H7 verificados o pendientes.
