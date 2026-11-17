import { cp, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { templatesCommand } from '@/cli/commands/templates'
import { prisma } from '@/lib/db'
import { resetScheduling } from '../helpers/scheduling-seed'
import { restoreV1Templates } from '../helpers/template-state'

const EJEMPLO = 'scripts/ops/consola/plantillas-ejemplo/contrato'

async function run(...argv: string[]) {
  const lines: string[] = []
  const code = await templatesCommand(argv, (s) => lines.push(s))
  return { code, text: lines.join('\n') }
}
const tmp = () => mkdtemp(path.join(tmpdir(), 'templates-'))
async function exampleDir() {
  const dir = await tmp()
  await cp(EJEMPLO, dir, { recursive: true })
  return dir
}

describe('cli templates', () => {
  beforeEach(async () => {
    await resetScheduling()
    await restoreV1Templates()
  })
  afterEach(async () => {
    await resetScheduling()
    await restoreV1Templates()
  })

  it('status --json: una fila por tipo con su versión activa', async () => {
    const { code, text } = await run('status', '--json')
    expect(code).toBe(0)
    const rows = JSON.parse(text) as Record<string, unknown>[]
    expect(rows.map((r) => r.kind).sort()).toEqual(['contract', 'receipt', 'statement'])
    for (const r of rows) {
      expect(r).toEqual({
        kind: expect.any(String) as unknown,
        version: expect.any(Number) as unknown,
        layoutVersion: 1,
        fecha: expect.stringMatching(/^\d{4}-\d\d-\d\dT/) as unknown,
      })
    }
    expect((await run('status')).text).toContain('contract: versión')
  })

  it('export de una v1 trae su texto y un datos.json con título; el resultado pasa check', async () => {
    for (const [kind, titulo] of [
      ['contract', 'Contrato'],
      ['receipt', 'Recibo'],
      ['statement', 'Estado de cuenta'],
    ] as const) {
      const dir = await tmp()
      expect((await run('export', '--kind', kind, '--dir', dir)).code).toBe(0)
      const raw = await readFile(path.join(dir, 'datos.json'), 'utf8')
      expect(raw).toBe(`${JSON.stringify({ titulo }, null, 2)}\n`)
      expect(
        (await readFile(path.join(dir, 'plantilla.txt'), 'utf8').then((t) => t.length)) > 0,
      ).toBe(true)
      expect((await run('check', '--kind', kind, '--dir', dir)).code).toBe(0)
    }
  })

  it('check del ejemplo: 0; con variable desconocida: 1 y dice la línea; --json', async () => {
    const dir = await exampleDir()
    expect((await run('check', '--kind', 'contract', '--dir', dir)).code).toBe(0)
    const body = await readFile(path.join(dir, 'plantilla.txt'), 'utf8')
    await writeFile(path.join(dir, 'plantilla.txt'), `${body}\n{{cosa.rara}}\n`)
    const bad = await run('check', '--kind', 'contract', '--dir', dir)
    expect(bad.code).toBe(1)
    expect(bad.text).toMatch(/Línea \d+: .*cosa\.rara/)
    const json = await run('check', '--kind', 'contract', '--dir', dir, '--json')
    expect(json.code).toBe(1)
    const parsed = JSON.parse(json.text) as { ok: boolean; errors: { line: number }[] }
    expect(parsed.ok).toBe(false)
    expect(parsed.errors[0]?.line).toBeGreaterThan(0)
  })

  it('check con un archivo faltante o un tipo inválido falla con mensaje', async () => {
    const dir = await tmp()
    const r = await run('check', '--kind', 'contract', '--dir', dir)
    expect(r.code).toBe(1)
    expect(r.text).toContain('No encuentro plantilla.txt')
    const k = await run('check', '--kind', 'otro', '--dir', dir)
    expect(k.code).toBe(1)
    expect(k.text).toContain('Uso: cli templates check')
  })

  it('preview escribe un PDF y no toca la base', async () => {
    const dir = await exampleDir()
    const out = path.join(await tmp(), 'muestra.pdf')
    const before = await prisma.documentTemplate.count()
    const r = await run('preview', '--kind', 'contract', '--dir', dir, '--out', out)
    expect(r.code).toBe(0)
    const bytes = await readFile(out)
    expect(bytes.length).toBeGreaterThan(1000)
    expect(bytes.subarray(0, 4).toString()).toBe('%PDF')
    expect(await prisma.documentTemplate.count()).toBe(before)
    expect(await prisma.auditLog.count({ where: { action: 'document.template.publish' } })).toBe(0)
  })

  it('preview con errores no escribe el PDF', async () => {
    const dir = await exampleDir()
    await writeFile(path.join(dir, 'datos.json'), '{ no es json')
    const out = path.join(await tmp(), 'x.pdf')
    expect((await run('preview', '--kind', 'contract', '--dir', dir, '--out', out)).code).toBe(1)
    await expect(stat(out)).rejects.toThrow()
  })

  it('load --dry-run valida sin publicar; --apply exige operador', async () => {
    const dir = await exampleDir()
    const n = await prisma.documentTemplate.count()
    expect((await run('load', '--kind', 'contract', '--dir', dir, '--dry-run')).code).toBe(0)
    expect(await prisma.documentTemplate.count()).toBe(n)
    const prev = process.env.OPERATOR
    delete process.env.OPERATOR
    try {
      const r = await run('load', '--kind', 'contract', '--dir', dir, '--apply')
      expect(r.code).toBe(1)
      expect(r.text).toContain('Falta --operator')
    } finally {
      if (prev !== undefined) process.env.OPERATOR = prev
    }
    expect(await prisma.documentTemplate.count()).toBe(n)
  })

  it('load --apply publica y status lo muestra', async () => {
    const dir = await exampleDir()
    const r = await run('load', '--kind', 'contract', '--dir', dir, '--apply', '--operator', 'ana')
    expect(r.code).toBe(0)
    expect(r.text).toMatch(/^Publicada la versión \d+ de contract$/)
    const rows = JSON.parse((await run('status', '--json')).text) as {
      kind: string
      layoutVersion: number
    }[]
    expect(rows.find((x) => x.kind === 'contract')?.layoutVersion).toBe(2)
    const exp = await tmp()
    expect((await run('export', '--kind', 'contract', '--dir', exp)).code).toBe(0)
    expect(JSON.parse(await readFile(path.join(exp, 'datos.json'), 'utf8'))).toHaveProperty(
      'titulo',
    )
  })
})
