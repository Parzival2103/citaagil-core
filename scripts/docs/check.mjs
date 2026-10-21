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
