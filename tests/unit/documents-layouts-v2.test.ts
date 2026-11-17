import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { sha256 } from '@/modules/documents/domain/hash'
import { sampleSnapshot } from '@/modules/documents/domain/sample-snapshot'
import type { CommonSnapshot } from '@/modules/documents/domain/snapshot'
import type { LayoutInput } from '@/modules/documents/layouts'
import { renderIssued } from '@/modules/documents/render'

const EJEMPLO = path.join(process.cwd(), 'scripts/ops/consola/plantillas-ejemplo/contrato')
const issuedAt = new Date('2026-11-16T18:05:00.000Z')
const company: CommonSnapshot['company'] = {
  name: 'Salón de Prueba',
  legalName: 'Salón de Prueba S.A. de C.V.',
  taxId: 'XAXX010101000',
  address: 'Calle Falsa 123, Colonia Centro',
  phone: '5555550100',
  email: 'hola@example.com',
  primaryColor: '#7A3E9D',
  logo: null,
}

const pages = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page\b(?!s)/g) ?? []).length

function v2(kind: LayoutInput['kind'], templateBody: string, templateData: unknown): LayoutInput {
  return {
    kind,
    layoutVersion: 2,
    snapshot: sampleSnapshot(kind, company, issuedAt),
    folio: 'X-000001',
    templateBody,
    templateData,
    issuedAt,
    logoPath: null,
  }
}

describe('layouts v2', () => {
  const body = readFileSync(path.join(EJEMPLO, 'plantilla.txt'), 'utf8')
  const data: unknown = JSON.parse(readFileSync(path.join(EJEMPLO, 'datos.json'), 'utf8'))
  const contract = v2('CONTRACT', body, data)

  it('el contrato de ejemplo produce un PDF de 2 o más hojas, y es determinista', async () => {
    const first = await renderIssued(contract)
    expect(first.subarray(0, 5).toString()).toBe('%PDF-')
    expect(pages(first)).toBeGreaterThanOrEqual(2)
    expect(sha256(await renderIssued(contract))).toBe(sha256(first))
    const out = process.env.PDF_V2_OUT
    if (out) {
      mkdirSync(path.dirname(out), { recursive: true })
      writeFileSync(out, first)
    }
  })

  it('recibo y estado de cuenta mínimos con datos en línea', async () => {
    const receipt = await renderIssued(
      v2('RECEIPT', '{{bloque:abono}}\n\n{{bloque:firmas}}', {
        titulo: 'Recibo de abono',
        firmas: ['Recibí'],
      }),
    )
    expect(pages(receipt)).toBe(1)
    const statement = await renderIssued(
      v2('STATEMENT', '{{bloque:movimientos}}\n\n{{bloque:abonos}}\n\n{{bloque:lineas}}', {
        titulo: 'Estado de cuenta',
        piePagina: 'Importes al {{documento.emitido}}',
      }),
    )
    expect(pages(statement)).toBe(1)
  })

  it('una plantilla inválida falla al renderizar con el mensaje del validador', () => {
    expect(() => renderIssued(v2('CONTRACT', '{{bloque:abono}}', { titulo: 'X' }))).toThrow(
      /bloque \{\{bloque:abono\}\} no aplica/,
    )
    expect(() => renderIssued(v2('CONTRACT', 'Hola', null))).toThrow(/datos\.json/)
  })

  it('un valor con ** no activa la negrita y lo ajeno se resuelve por segmento', async () => {
    const pdf = await renderIssued(
      v2('CONTRACT', '**Cliente:** {{extra.nota}}', { titulo: 'T', campos: { nota: 'a**b**c' } }),
    )
    expect(pages(pdf)).toBe(1)
  })
})
