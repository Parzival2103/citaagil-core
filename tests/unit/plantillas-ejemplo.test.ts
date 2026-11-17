import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { sampleSnapshot } from '@/modules/documents/domain/sample-snapshot'
import type { CommonSnapshot } from '@/modules/documents/domain/snapshot'
import {
  validateTemplateFiles,
  type TemplateKind,
} from '@/modules/documents/domain/template-format'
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
