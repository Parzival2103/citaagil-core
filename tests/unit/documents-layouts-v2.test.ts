import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { sha256 } from '@/modules/documents/domain/hash'
import { sampleSnapshot } from '@/modules/documents/domain/sample-snapshot'
import type { CommonSnapshot } from '@/modules/documents/domain/snapshot'
import { documentElement, type LayoutInput } from '@/modules/documents/layouts'
import { makeResolver, NO_HYPHENATION } from '@/modules/documents/layouts/blocks'
import { inlineSegments } from '@/modules/documents/domain/template-format'
import { renderIssued } from '@/modules/documents/render'
import { RECEIPT_BODY_V1, receiptSnapshot } from '../helpers/receipt-snapshot'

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

type Node = { type: unknown; props?: Record<string, unknown> }
function walk(node: unknown, visit: (n: Node) => void): void {
  if (Array.isArray(node)) return node.forEach((n) => walk(n, visit))
  if (typeof node !== 'object' || node === null) return
  const el = node as Node
  visit(el)
  const props = el.props ?? {}
  walk(
    typeof el.type === 'function' ? (el.type as (p: unknown) => unknown)(props) : props.children,
    visit,
  )
}
const texts = (root: unknown) => {
  const out: string[] = []
  const collect = (n: unknown): void => {
    if (typeof n === 'string') out.push(n)
    else if (Array.isArray(n)) n.forEach(collect)
  }
  walk(root, (el) => collect(el.props?.children))
  return out
}
type RenderFn = (p: { pageNumber: number; totalPages: number }) => string
const renders = (root: unknown) => {
  const out: RenderFn[] = []
  walk(root, (el) => {
    if (typeof el.props?.render === 'function') out.push(el.props.render as RenderFn)
  })
  return out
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

  it('el recibo sin garantía no cambió ni un byte (I-05)', async () => {
    const pdf = await renderIssued(
      v2('RECEIPT', '{{bloque:abono}}\n\n{{bloque:firmas}}', {
        titulo: 'Recibo de abono',
        firmas: ['Recibí'],
      }),
    )
    expect(sha256(pdf)).toBe('f78a2fd5b53bad12f46b9d64e57fec6b0b221b687005b3181c207decb07aaf2b')
  })

  it('con garantía muestra los dos renglones aunque la plantilla no tenga abono (D-38)', () => {
    const base = v2('RECEIPT', 'Gracias por su pago.', { titulo: 'Recibo' })
    if (base.snapshot.kind !== 'RECEIPT') throw new Error('foto inesperada')
    const input: LayoutInput = {
      ...base,
      snapshot: {
        ...base.snapshot,
        guarantee: { amount: '100000', standalone: false, totalDelivered: '600000' },
      },
    }
    const shown = texts(documentElement(input)).join('\n')
    expect(shown).toContain('Garantía de daños (reembolsable, no es abono): $1,000.00')
    expect(shown).toContain('Total entregado: $6,000.00')
  })

  it('en el layout v1 los renglones salen y sigue siendo una hoja', async () => {
    const input: LayoutInput = {
      kind: 'RECEIPT',
      layoutVersion: 1,
      snapshot: {
        ...receiptSnapshot,
        guarantee: { amount: '100000', standalone: false, totalDelivered: '600000' },
      },
      folio: 'R-000124',
      templateBody: RECEIPT_BODY_V1,
      issuedAt,
      logoPath: null,
    }
    expect(texts(documentElement(input))).toContain('Total entregado: $6,000.00')
    expect(pages(await renderIssued(input))).toBe(1)
  })

  it('la garantía sola usa su propio recibo, sin saldo', async () => {
    const input: LayoutInput = {
      kind: 'RECEIPT',
      layoutVersion: 2,
      snapshot: {
        ...receiptSnapshot,
        receipt: { ...receiptSnapshot.receipt, paymentId: null },
        guarantee: { amount: '100000', standalone: true, totalDelivered: null },
      },
      folio: 'R-000125',
      templateBody: 'Texto que habla de un abono',
      issuedAt,
      logoPath: null,
    }
    const shown = texts(documentElement(input)).join('\n')
    expect(shown).toContain('Recibo de garantía de daños')
    expect(shown).not.toContain('Saldo')
    expect(shown).not.toContain('Texto que habla de un abono')
    expect(pages(await renderIssued(input))).toBe(1)
  })

  it('una plantilla inválida falla al renderizar con el mensaje del validador', () => {
    expect(() => renderIssued(v2('CONTRACT', '{{bloque:abono}}', { titulo: 'X' }))).toThrow(
      /bloque \{\{bloque:abono\}\} no aplica/,
    )
    expect(() => renderIssued(v2('CONTRACT', 'Hola', null))).toThrow(/datos\.json/)
  })

  it('un valor con ** no activa la negrita: se parte antes de resolver', () => {
    const snapshot = sampleSnapshot('CONTRACT', company, issuedAt)
    const r = makeResolver(snapshot, 'X-1', { titulo: 'T', campos: { nota: 'a**b**c' } })
    const segs = inlineSegments('**Cliente:** {{extra.nota}}')
    expect(segs).toEqual([
      { text: 'Cliente:', bold: true },
      { text: ' {{extra.nota}}', bold: false },
    ])
    // El valor conserva sus asteriscos literales dentro del segmento no negrita.
    expect(r(segs[1]?.text ?? '')).toBe(' a**b**c')
  })

  it('sin extras ni abonos: filas «Sin extras» / «Sin abonos» y pie con página', async () => {
    const base = sampleSnapshot('CONTRACT', company, issuedAt)
    if (base.kind !== 'CONTRACT') throw new Error('fixture')
    const snapshot = {
      ...base,
      lines: base.lines.filter((l) => l.kind !== 'SERVICE'),
      payments: [],
    }
    const input = {
      ...v2('CONTRACT', '{{bloque:extras}}\n\n{{bloque:abonos}}', { titulo: 'T' }),
      snapshot,
    }
    expect(pages(await renderIssued(input))).toBe(1)
    // El árbol del documento: se expanden los componentes y se juntan los textos y los `render`.
    const tree = documentElement(input)
    const text = texts(tree).join('|')
    expect(text).toContain('Sin extras')
    expect(text).toContain('Sin abonos')
    const footer = renders(tree)[0]
    expect(footer?.({ pageNumber: 1, totalPages: 1 })).toBe('Página 1 de 1')
  })

  it('un pie que se estira al resolver (dirección de 80 renglones) no cuelga el render', async () => {
    const base = sampleSnapshot('STATEMENT', company, issuedAt)
    const address = Array.from({ length: 80 }, (_, i) => `renglón ${i + 1}`).join('\n')
    const input = {
      ...v2('STATEMENT', '{{bloque:movimientos}}', {
        titulo: 'Estado de cuenta',
        piePagina: '{{empresa.direccion}}',
      }),
      snapshot: { ...base, company: { ...base.company, address } },
    }
    // El margen reservado queda acotado (sin el tope pasa la hoja carta de 792 pt y react-pdf no
    // termina); se revisa antes de pintar para que una regresión falle en vez de colgarse.
    let padding = Infinity
    walk(documentElement(input), (el) => {
      if (el.type === 'PAGE')
        padding = Number((el.props?.style as { paddingBottom?: number }).paddingBottom)
    })
    expect(padding).toBeLessThan(400)
    expect(pages(await renderIssued(input))).toBeGreaterThanOrEqual(1)
  })

  it('ningún texto de v2 parte palabras: cada <Text> lleva NO_HYPHENATION', () => {
    let count = 0
    walk(documentElement(contract), (el) => {
      if (el.type !== 'TEXT') return
      count++
      expect(el.props?.hyphenationCallback).toBe(NO_HYPHENATION)
    })
    expect(count).toBeGreaterThan(50)
    expect(NO_HYPHENATION('vigilancia')).toEqual(['vigilancia'])
  })

  it('la foto de muestra se ve como una foto real', () => {
    const s = sampleSnapshot('RECEIPT', company, issuedAt)
    if (s.kind !== 'RECEIPT') throw new Error('fixture')
    expect(s.issuedAtLocal).toMatch(/^\w+ \d+ de \w+ de 2026, \d\d:\d\d$/)
    expect(s.payments?.[0]?.dateLabel).toMatch(/^\d+ \w{3} 2026$/)
    expect(s.balance.pending).toBe('810000')
  })
})
