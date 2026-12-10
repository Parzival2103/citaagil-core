import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { sampleSnapshot } from '@/modules/documents/domain/sample-snapshot'
import type { CommonSnapshot } from '@/modules/documents/domain/snapshot'
import {
  validateTemplateFiles,
  type TemplateKind,
} from '@/modules/documents/domain/template-format'
import { resolveMarkers } from '@/modules/documents/domain/markers'
import { documentElement } from '@/modules/documents/layouts'
import { renderIssued } from '@/modules/documents/render'

const BASE = path.join(process.cwd(), 'scripts/ops/consola/plantillas-ejemplo')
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

const CASOS: { dir: string; kind: TemplateKind; bloque?: string }[] = [
  { dir: 'contrato', kind: 'CONTRACT' },
  { dir: 'recibo', kind: 'RECEIPT', bloque: 'abono' },
  { dir: 'estado-de-cuenta', kind: 'STATEMENT', bloque: 'movimientos' },
]

describe('plantillas de ejemplo', () => {
  it('el «Total» del contrato muestra el descuento, para que la suma cuadre', () => {
    const json = readFileSync(path.join(BASE, 'contrato', 'datos.json'), 'utf8')
    const data = JSON.parse(json) as { datosEvento: { etiqueta: string; valor: string }[] }
    const total = data.datosEvento.find((d) => d.etiqueta === 'Total')!.valor
    const line = (kind: 'PACKAGE' | 'SERVICE' | 'DISCOUNT', amount: string) => ({
      description: kind,
      quantity: 1,
      unitAmount: amount,
      amount,
      kind,
    })
    const base = sampleSnapshot('CONTRACT', company, issuedAt)
    const snapshot = {
      ...base,
      lines: [line('PACKAGE', '500000'), line('SERVICE', '200000'), line('DISCOUNT', '-100000')],
      balance: { ...base.balance, contracted: '600000' },
    }
    expect(resolveMarkers(total, { snapshot, folio: 'C-1' })).toBe(
      '$6,000.00 ($5,000.00 + $2,000.00 − $1,000.00 de descuento)',
    )
  })

  for (const { dir, kind, bloque } of CASOS) {
    const text = readFileSync(path.join(BASE, dir, 'plantilla.txt'), 'utf8')
    const json = readFileSync(path.join(BASE, dir, 'datos.json'), 'utf8')

    it(`${dir} pasa el validador sin errores`, () => {
      const r = validateTemplateFiles(kind, text, json)
      expect(r.ok).toBe(true)
      if (r.ok && bloque) {
        expect(JSON.stringify(r.nodes)).toContain(`"${bloque}"`)
      }
    })

    if (bloque) {
      it(`${dir} se renderiza a PDF con el layout v2`, async () => {
        const input = {
          kind,
          layoutVersion: 2,
          snapshot: sampleSnapshot(kind, company, issuedAt),
          folio: 'X-000001',
          templateBody: text,
          templateData: JSON.parse(json) as unknown,
          issuedAt,
          logoPath: null,
        } as const
        expect(documentElement(input)).toBeTruthy()
        const pdf = await renderIssued(input)
        expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
      })
    }
  }
})
