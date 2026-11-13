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
        const noLista = ['archivos', 'depende_de', 'hallazgos'].filter(
          (campo) => data[campo] != null && !Array.isArray(data[campo]),
        )
        if (noLista.length) {
          for (const campo of noLista) errores.push(`${file}: ${campo} debe ser una lista [a, b]`)
          continue
        }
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
  if (!/^[0-9a-f]{4,40}$/.test(lote.commit_auditoria))
    throw new Error(`${lote.id}: commit_auditoria no válido: ${lote.commit_auditoria}`)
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

function abortarPorErrores(errores) {
  for (const e of errores) console.error(e)
  return 2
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
      if (b.errores.length) return abortarPorErrores(b.errores)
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
      if (b.errores.length) return abortarPorErrores(b.errores)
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
