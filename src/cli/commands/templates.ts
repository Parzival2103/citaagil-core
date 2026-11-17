import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import type { DocumentKind } from '@/generated/prisma/enums'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { isAppError } from '@/lib/errors'
import type { TemplateError } from '@/modules/documents/domain/template-format'

const USO = 'Uso: cli templates <status|export|check|preview|load>'
const USO_EXPORT = 'Uso: cli templates export --kind <contract|receipt|statement> --dir <carpeta>'
const USO_CHECK =
  'Uso: cli templates check --kind <contract|receipt|statement> --dir <carpeta> [--json]'
const USO_PREVIEW =
  'Uso: cli templates preview --kind <contract|receipt|statement> --dir <carpeta> --out <archivo.pdf>'
const USO_LOAD =
  'Uso: cli templates load --kind <contract|receipt|statement> --dir <carpeta> (--dry-run|--apply) --operator <nombre>'

const KINDS: Record<string, DocumentKind> = {
  contract: 'CONTRACT',
  receipt: 'RECEIPT',
  statement: 'STATEMENT',
}
const KIND_NAME: Record<DocumentKind, string> = {
  CONTRACT: 'contract',
  RECEIPT: 'receipt',
  STATEMENT: 'statement',
}
/** Mismos títulos que el encabezado de los layouts v1. */
const DEFAULT_TITLE: Record<DocumentKind, string> = {
  CONTRACT: 'Contrato',
  RECEIPT: 'Recibo',
  STATEMENT: 'Estado de cuenta',
}

type Files = { body: string; data: string }

async function readFiles(dir: string): Promise<Files | string> {
  const out: string[] = []
  const read = async (name: string): Promise<string> => {
    try {
      return await readFile(path.join(dir, name), 'utf8')
    } catch {
      out.push(`No encuentro ${name} en ${dir}`)
      return ''
    }
  }
  const body = await read('plantilla.txt')
  const data = await read('datos.json')
  return out.length ? out.join('\n') : { body, data }
}

function errorLine(e: TemplateError): string {
  return e.message
}

/** Devuelve el código de salida: 0 bien, 1 con error o plantilla inválida. */
export async function templatesCommand(
  argv: string[],
  out: (s: string) => void = console.log,
): Promise<number> {
  let sub: string | undefined
  let values: Record<string, string | boolean | undefined>
  try {
    const r = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        kind: { type: 'string' },
        dir: { type: 'string' },
        out: { type: 'string' },
        json: { type: 'boolean', default: false },
        'dry-run': { type: 'boolean', default: false },
        apply: { type: 'boolean', default: false },
        operator: { type: 'string' },
      },
    })
    sub = r.positionals[0]
    values = r.values
  } catch (e) {
    out(e instanceof Error ? e.message : String(e))
    return 1
  }
  try {
    if (sub === 'status') return await status(values.json === true, out)
    const usage =
      sub === 'export'
        ? USO_EXPORT
        : sub === 'check'
          ? USO_CHECK
          : sub === 'preview'
            ? USO_PREVIEW
            : sub === 'load'
              ? USO_LOAD
              : null
    if (!usage) {
      out(USO)
      return 1
    }
    const kind = values.kind ? KINDS[values.kind as string] : undefined
    const dir = values.dir as string | undefined
    if (!kind || !dir) {
      out(usage)
      return 1
    }
    if (sub === 'export') return await exportActive(kind, dir, out)
    if (sub === 'check') return await check(kind, dir, values.json === true, out)
    if (sub === 'preview') {
      if (!values.out) {
        out(usage)
        return 1
      }
      return await preview(kind, dir, values.out as string, out)
    }
    if (values['dry-run'] === values.apply) {
      out(usage)
      return 1
    }
    if (values['dry-run']) return await check(kind, dir, false, out)
    return await apply(
      kind,
      dir,
      (values.operator as string | undefined) ?? process.env.OPERATOR,
      out,
    )
  } catch (e) {
    if (isAppError(e)) {
      out(e.message)
      return 1
    }
    throw e
  }
}

async function status(json: boolean, out: (s: string) => void): Promise<number> {
  const { documentsQueries } = await import('@/modules/documents/queries')
  const rows = await documentsQueries.templateStatus()
  if (json) {
    out(
      JSON.stringify(
        rows.map((r) => ({
          kind: KIND_NAME[r.kind],
          version: r.version,
          layoutVersion: r.layoutVersion,
          fecha: r.at.toISOString(),
        })),
      ),
    )
    return 0
  }
  for (const r of rows) {
    out(
      `${KIND_NAME[r.kind]}: versión ${r.version}, formato ${r.layoutVersion}, desde ${r.at.toISOString()}`,
    )
  }
  return 0
}

async function exportActive(
  kind: DocumentKind,
  dir: string,
  out: (s: string) => void,
): Promise<number> {
  const { documentsQueries } = await import('@/modules/documents/queries')
  const t = await documentsQueries.activeTemplate(kind)
  if (!t) {
    out('No hay plantilla activa para ese tipo')
    return 1
  }
  const data = t.data ?? { titulo: DEFAULT_TITLE[kind] }
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, 'plantilla.txt'), t.body)
  await writeFile(path.join(dir, 'datos.json'), `${JSON.stringify(data, null, 2)}\n`)
  out(`Exportada la versión ${t.version} de ${KIND_NAME[kind]} en ${dir}`)
  return 0
}

async function validate(kind: DocumentKind, dir: string) {
  const { validateTemplateFiles } = await import('@/modules/documents/domain/template-format')
  const files = await readFiles(dir)
  if (typeof files === 'string') {
    return {
      ok: false as const,
      errors: files.split('\n').map((m) => ({ line: null, message: m })),
    }
  }
  return { files, result: validateTemplateFiles(kind, files.body, files.data) }
}

async function check(
  kind: DocumentKind,
  dir: string,
  json: boolean,
  out: (s: string) => void,
): Promise<number> {
  const v = await validate(kind, dir)
  const errors = 'errors' in v ? v.errors : v.result.ok ? [] : v.result.errors
  if (json) {
    out(JSON.stringify({ ok: errors.length === 0, errors }))
  } else if (errors.length === 0) {
    out('La plantilla es válida')
  } else {
    for (const e of errors) out(errorLine(e))
  }
  return errors.length === 0 ? 0 : 1
}

async function preview(
  kind: DocumentKind,
  dir: string,
  target: string,
  out: (s: string) => void,
): Promise<number> {
  const v = await validate(kind, dir)
  if ('errors' in v || !v.result.ok) {
    const errors = 'errors' in v ? v.errors : v.result.ok ? [] : v.result.errors
    for (const e of errors) out(errorLine(e))
    return 1
  }
  const { companySnapshot } = await import('@/usecases/document-snapshot')
  const { sampleSnapshot } = await import('@/modules/documents/domain/sample-snapshot')
  const { logoAssetPath } = await import('@/modules/documents/assets')
  const { renderIssued } = await import('@/modules/documents/render')
  const company = await companySnapshot()
  const now = new Date()
  const bytes = await renderIssued({
    kind,
    layoutVersion: 2,
    snapshot: sampleSnapshot(kind, company, now),
    folio: 'MUESTRA',
    templateBody: v.files.body,
    templateData: JSON.parse(v.files.data) as unknown,
    issuedAt: now,
    logoPath: logoAssetPath(env.FILES_DIR, company.logo),
  })
  await mkdir(path.dirname(path.resolve(target)), { recursive: true })
  await writeFile(target, bytes)
  out(`Vista previa escrita en ${target}`)
  return 0
}

async function apply(
  kind: DocumentKind,
  dir: string,
  operador: string | undefined,
  out: (s: string) => void,
): Promise<number> {
  if (!operador || operador === 'desconocido') {
    out('Falta --operator')
    return 1
  }
  const files = await readFiles(dir)
  if (typeof files === 'string') {
    out(files)
    return 1
  }
  const { withTx } = await import('@/lib/db')
  const { documentsService } = await import('@/modules/documents/service')
  const ctx = systemCtx('cli:templates', operador)
  const r = await withTx((tx) => documentsService.publishTemplate(tx, ctx, { kind, ...files }))
  out(`Publicada la versión ${r.version} de ${KIND_NAME[kind]}`)
  return 0
}
