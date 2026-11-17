import { z } from 'zod'
import { MARKERS, MARKER_KEY } from './markers'

// Parte del layout v2 publicado: el layout v2 llama a `parseTemplate` al pintar, así que las reglas
// de v2 solo pueden crecer (aceptar más), nunca rechazar lo que antes aceptaban; una regla más
// estricta es un layout v3 (I-05).

/** Formato de plantilla v2 (diseño §2): `plantilla.txt` + `datos.json`. */
export type TemplateKind = 'CONTRACT' | 'RECEIPT' | 'STATEMENT'

export type BlockName =
  | 'datosEvento'
  | 'paquete'
  | 'extras'
  | 'lineas'
  | 'abonos'
  | 'abono'
  | 'movimientos'
  | 'tabla'
  | 'firmas'
  | 'salto'

export type TemplateNode =
  | { type: 'heading'; line: number; text: string }
  | { type: 'paragraph'; line: number; text: string }
  | { type: 'list'; line: number; items: string[] }
  | { type: 'block'; line: number; name: BlockName; tableKey?: string }

export type TemplateError = { line: number | null; message: string }

export const MAX_TEXT_BYTES = 64 * 1024
export const MAX_JSON_BYTES = 256 * 1024

const MAX_CHARS = 2000
/**
 * Renglones (`\n`) del pie. El pie es fijo y reserva su alto en cada hoja: uno muy alto deja la hoja
 * sin espacio y react-pdf no termina (con ~70 renglones se cuelga el worker).
 */
export const MAX_FOOTER_LINES = 6
/**
 * Encabezado de columna de `tablas`: se repite en cada hoja (`fixed`) y uno más alto que la hoja
 * cuelga react-pdf (~70 renglones, o ~500 caracteres en una columna angosta).
 */
const MAX_COLUMN_CHARS = 100
const MAX_COLUMN_LINES = 3
const KEY = /^[A-Za-z][A-Za-z0-9]*$/

const KIND_LABEL: Record<TemplateKind, string> = {
  CONTRACT: 'el contrato',
  RECEIPT: 'el recibo',
  STATEMENT: 'el estado de cuenta',
}

const ALL: TemplateKind[] = ['CONTRACT', 'RECEIPT', 'STATEMENT']
/** Diseño §2.1: tipos a los que aplica cada bloque. */
const BLOCK_KINDS: Record<BlockName, TemplateKind[]> = {
  datosEvento: ALL,
  paquete: ['CONTRACT'],
  extras: ['CONTRACT', 'STATEMENT'],
  lineas: ['CONTRACT', 'STATEMENT'],
  abonos: ['CONTRACT', 'STATEMENT'],
  abono: ['RECEIPT'],
  movimientos: ['STATEMENT'],
  tabla: ALL,
  firmas: ALL,
  salto: ALL,
}

const text = z.string().max(MAX_CHARS)
const lineCount = (v: string) => v.split('\n').length
const columnText = z
  .string()
  .max(MAX_COLUMN_CHARS)
  .refine((v) => lineCount(v) <= MAX_COLUMN_LINES, {
    message: `tiene más de ${MAX_COLUMN_LINES} renglones`,
  })

const tableSchema = z
  .object({
    titulo: text,
    columnas: z.array(columnText).min(1).max(6),
    filas: z.array(z.array(text)).max(60),
  })
  .strict()
  .superRefine((t, ctx) => {
    t.filas.forEach((fila, i) => {
      if (fila.length !== t.columnas.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['filas', i],
          message: `la fila ${i + 1} tiene ${fila.length} celdas y la tabla ${t.columnas.length} columnas`,
        })
      }
    })
  })

export const templateDataSchema = z
  .object({
    titulo: text.min(1),
    campos: z
      .record(z.string(), text)
      .superRefine((campos, ctx) => {
        for (const k of Object.keys(campos)) {
          if (!KEY.test(k)) {
            ctx.addIssue({
              code: 'custom',
              path: [k],
              message: `la clave "${k}" no es válida (letras y números, empieza con letra)`,
            })
          }
        }
      })
      .optional(),
    datosEvento: z
      .array(z.object({ etiqueta: text, valor: text }).strict())
      .max(20)
      .optional(),
    paquetes: z.record(z.string(), text).optional(),
    tablas: z
      .record(z.string(), tableSchema)
      .superRefine((tablas, ctx) => {
        const keys = Object.keys(tablas)
        if (keys.length > 5) {
          ctx.addIssue({ code: 'custom', message: 'hay más de 5 tablas' })
        }
        for (const k of keys) {
          if (!KEY.test(k)) {
            ctx.addIssue({
              code: 'custom',
              path: [k],
              message: `la clave "${k}" no es válida (letras y números, empieza con letra)`,
            })
          }
        }
      })
      .optional(),
    firmas: z.array(text).max(6).optional(),
    piePagina: text
      .refine((v) => lineCount(v) <= MAX_FOOTER_LINES, {
        message: `tiene más de ${MAX_FOOTER_LINES} renglones`,
      })
      .optional(),
  })
  .strict()

export type TemplateData = z.infer<typeof templateDataSchema>

function pathLabel(path: ReadonlyArray<PropertyKey>): string {
  let out = ''
  for (const seg of path) {
    out += typeof seg === 'number' ? `[${seg}]` : out ? `.${String(seg)}` : String(seg)
  }
  return out
}

function valueAt(data: unknown, path: ReadonlyArray<PropertyKey>): unknown {
  let cur: unknown = data
  for (const seg of path) {
    if (typeof cur !== 'object' || cur === null) return undefined
    cur = (cur as Record<PropertyKey, unknown>)[seg]
  }
  return cur
}

function mapIssue(issue: z.core.$ZodIssue, data: unknown): string {
  const base = (p: ReadonlyArray<PropertyKey>) =>
    p.length ? `datos.json → ${pathLabel(p)}: ` : 'datos.json: '
  const where = base(issue.path)
  switch (issue.code) {
    case 'unrecognized_keys':
      return `${where}clave desconocida ${issue.keys.map((k) => `"${k}"`).join(', ')}`
    case 'invalid_type': {
      const missing = valueAt(data, issue.path) === undefined
      const last = issue.path[issue.path.length - 1]
      if (missing && typeof last === 'string') {
        return `${base(issue.path.slice(0, -1))}falta "${last}"`
      }
      return `${where}debe ser ${typeName(issue.expected)}`
    }
    case 'too_big':
      return issue.origin === 'string'
        ? `${where}el texto supera ${issue.maximum} caracteres`
        : `${where}máximo ${issue.maximum} elementos`
    case 'too_small':
      return issue.origin === 'string'
        ? `${where}no puede estar vacío`
        : `${where}necesita al menos ${issue.minimum} elemento${issue.minimum === 1 ? '' : 's'}`
    default:
      return `${where}${issue.message}`
  }
}

function typeName(expected: string): string {
  const names: Record<string, string> = {
    string: 'texto',
    array: 'una lista',
    object: 'un objeto',
    record: 'un objeto',
    number: 'un número',
  }
  return names[expected] ?? expected
}

type Scan = { errors: TemplateError[] }

/** Valida cada `{{…}}` de un texto. `where` prefija el mensaje; `line` es null en datos.json. */
function checkMarkers(
  kind: TemplateKind,
  src: string,
  campos: Set<string>,
  line: number | null,
  where: string,
  scan: Scan,
  allowBlocks: boolean,
): void {
  const fail = (msg: string) => scan.errors.push({ line, message: `${where}${msg}` })
  const re = /\{\{([^{}]*)\}\}/g
  let rest = src
  for (const m of src.matchAll(re)) {
    const inner = (m[1] ?? '').trim()
    rest = rest.replace(m[0], '')
    if (inner.startsWith('bloque:')) {
      if (!allowBlocks) fail(`no se admiten bloques aquí ${m[0]}`)
      continue
    }
    if (!MARKER_KEY.test(inner)) {
      fail(`variable mal formada ${m[0]}`)
      continue
    }
    if (inner.startsWith('extra.')) {
      if (!campos.has(inner.slice('extra.'.length))) fail(`variable desconocida {{${inner}}}`)
    } else if (!Object.hasOwn(MARKERS, inner)) {
      fail(`variable desconocida {{${inner}}}`)
    } else if (inner.startsWith('recibo.') && kind !== 'RECEIPT') {
      fail(`la variable {{${inner}}} solo aplica al recibo`)
    }
  }
  if (rest.includes('{{') || rest.includes('}}')) fail('variable mal formada: llaves sin cerrar')
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function camposOf(data: unknown): Set<string> {
  if (isPlainObject(data) && isPlainObject(data.campos)) return new Set(Object.keys(data.campos))
  return new Set()
}

const BLOCK_LINE = /^\{\{\s*bloque:([^{}]*?)\s*\}\}$/

function parseBlock(
  kind: TemplateKind,
  spec: string,
  line: number,
  data: TemplateData | null,
  scan: Scan,
): TemplateNode | null {
  const err = (m: string) => scan.errors.push({ line, message: `Línea ${line}: ${m}` })
  const [head, ...restParts] = spec.split(':')
  const name = head as BlockName
  if (!head || !Object.hasOwn(BLOCK_KINDS, head)) {
    err(`bloque desconocido {{bloque:${spec}}}`)
    return null
  }
  if (name === 'tabla') {
    const key = restParts.join(':')
    if (!key) {
      err('el bloque tabla necesita una clave: {{bloque:tabla:<clave>}}')
      return null
    }
    if (!BLOCK_KINDS.tabla.includes(kind)) return null
    if (data && !(data.tablas && Object.hasOwn(data.tablas, key))) {
      err(`el bloque {{bloque:tabla:${key}}} no tiene tablas.${key} en datos.json`)
      return null
    }
    return { type: 'block', line, name, tableKey: key }
  }
  if (restParts.length) {
    err(`bloque desconocido {{bloque:${spec}}}`)
    return null
  }
  if (!BLOCK_KINDS[name].includes(kind)) {
    err(`el bloque {{bloque:${name}}} no aplica a ${KIND_LABEL[kind]}`)
    return null
  }
  if (name === 'firmas' && data && !data.firmas) {
    err('el bloque {{bloque:firmas}} necesita "firmas" en datos.json')
    return null
  }
  if (name === 'datosEvento' && data && !data.datosEvento) {
    err('el bloque {{bloque:datosEvento}} necesita "datosEvento" en datos.json')
    return null
  }
  return { type: 'block', line, name }
}

function parseText(
  kind: TemplateKind,
  src: string,
  data: TemplateData | null,
  campos: Set<string>,
  scan: Scan,
): TemplateNode[] {
  const nodes: TemplateNode[] = []
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  let para: { line: number; rows: string[] } | null = null
  let list: { line: number; items: string[] } | null = null
  const flush = () => {
    if (para) nodes.push({ type: 'paragraph', line: para.line, text: para.rows.join('\n') })
    if (list) nodes.push({ type: 'list', line: list.line, items: list.items })
    para = null
    list = null
  }
  lines.forEach((raw, idx) => {
    const n = idx + 1
    const row = raw.trimEnd()
    if (row.trim() === '') return flush()
    const block = BLOCK_LINE.exec(row.trim())
    if (block) {
      flush()
      const node = parseBlock(kind, block[1] ?? '', n, data, scan)
      if (node) nodes.push(node)
      return
    }
    if (/\{\{\s*bloque:/.test(row)) {
      scan.errors.push({
        line: n,
        message: `Línea ${n}: el bloque debe ir en una línea sola`,
      })
    }
    checkMarkers(kind, row, campos, n, `Línea ${n}: `, scan, true)
    if (row.startsWith('# ')) {
      flush()
      nodes.push({ type: 'heading', line: n, text: row.slice(2).trim() })
    } else if (row.startsWith('- ')) {
      if (para) {
        nodes.push({ type: 'paragraph', line: para.line, text: para.rows.join('\n') })
        para = null
      }
      list ??= { line: n, items: [] }
      list.items.push(row.slice(2).trim())
    } else {
      if (list) {
        nodes.push({ type: 'list', line: list.line, items: list.items })
        list = null
      }
      para ??= { line: n, rows: [] }
      para.rows.push(row)
    }
  })
  flush()
  return nodes
}

/** Recorre los textos de datos.json: con variables (`vars`) o planos (`plain`). */
function checkData(kind: TemplateKind, data: TemplateData, campos: Set<string>, scan: Scan) {
  const vars = (value: string, path: string) =>
    checkMarkers(kind, value, campos, null, `datos.json → ${path}: `, scan, false)
  const plain = (value: string, path: string) => {
    if (value.includes('{{')) {
      scan.errors.push({
        line: null,
        message: `datos.json → ${path}: es texto plano, no admite variables`,
      })
    }
  }
  for (const [k, v] of Object.entries(data.campos ?? {})) plain(v, `campos.${k}`)
  data.datosEvento?.forEach((row, i) => {
    plain(row.etiqueta, `datosEvento[${i}].etiqueta`)
    vars(row.valor, `datosEvento[${i}].valor`)
  })
  for (const [k, v] of Object.entries(data.paquetes ?? {})) plain(v, `paquetes.${k}`)
  for (const [k, t] of Object.entries(data.tablas ?? {})) {
    plain(t.titulo, `tablas.${k}.titulo`)
    t.columnas.forEach((c, i) => plain(c, `tablas.${k}.columnas[${i}]`))
    t.filas.forEach((fila, r) =>
      fila.forEach((cell, c) => vars(cell, `tablas.${k}.filas[${r}][${c}]`)),
    )
  }
  data.firmas?.forEach((f, i) => vars(f, `firmas[${i}]`))
  if (data.piePagina !== undefined) vars(data.piePagina, 'piePagina')
}

export type ParseResult =
  { ok: true; nodes: TemplateNode[]; data: TemplateData } | { ok: false; errors: TemplateError[] }

/** Valida plantilla.txt y datos.json juntos; reúne todos los errores. */
export function parseTemplate(kind: TemplateKind, textSrc: string, data: unknown): ParseResult {
  const scan: Scan = { errors: [] }
  const parsed = templateDataSchema.safeParse(data)
  const campos = camposOf(data)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      scan.errors.push({ line: null, message: mapIssue(issue, data) })
    }
  } else {
    checkData(kind, parsed.data, campos, scan)
  }
  const nodes = parseText(kind, textSrc, parsed.success ? parsed.data : null, campos, scan)
  if (!parsed.success || scan.errors.length) return { ok: false, errors: scan.errors }
  return { ok: true, nodes, data: parsed.data }
}

/** Para la CLI: tamaños, JSON y luego `parseTemplate`. */
export function validateTemplateFiles(
  kind: TemplateKind,
  textSrc: string,
  json: string,
): ParseResult {
  const errors: TemplateError[] = []
  if (Buffer.byteLength(textSrc, 'utf8') > MAX_TEXT_BYTES) {
    errors.push({ line: null, message: 'plantilla.txt pesa más de 64 KB' })
  }
  if (Buffer.byteLength(json, 'utf8') > MAX_JSON_BYTES) {
    errors.push({ line: null, message: 'datos.json pesa más de 256 KB' })
  }
  if (errors.length) return { ok: false, errors }
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch (e) {
    const detail = e instanceof Error ? ` (${e.message})` : ''
    return {
      ok: false,
      errors: [{ line: null, message: `datos.json no es JSON válido${detail}` }],
    }
  }
  return parseTemplate(kind, textSrc, data)
}

/** Parte `**negrita**` para los layouts; el resto queda como texto. */
export function inlineSegments(src: string): { text: string; bold: boolean }[] {
  const out: { text: string; bold: boolean }[] = []
  let last = 0
  for (const m of src.matchAll(/\*\*(.+?)\*\*/g)) {
    const at = m.index ?? 0
    if (at > last) out.push({ text: src.slice(last, at), bold: false })
    out.push({ text: m[1] ?? '', bold: true })
    last = at + m[0].length
  }
  if (last < src.length) out.push({ text: src.slice(last), bold: false })
  return out
}
