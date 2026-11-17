import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { resolveMarkers } from '@/modules/documents/domain/markers'
import type { ReceiptSnapshot } from '@/modules/documents/domain/snapshot'
import {
  inlineSegments,
  parseTemplate,
  templateDataSchema,
  validateTemplateFiles,
} from '@/modules/documents/domain/template-format'
import { receiptSnapshot } from '../helpers/receipt-snapshot'

const DATA = { titulo: 'Contrato' }

function first(errs: { line: number | null; message: string }[]) {
  const e = errs[0]
  if (!e) throw new Error('sin errores')
  return e
}

function errorsOf(kind: Parameters<typeof parseTemplate>[0], text: string, data: unknown = DATA) {
  const r = parseTemplate(kind, text, data)
  if (r.ok) throw new Error('se esperaba error')
  return r.errors
}

describe('parseTemplate: estructura del texto', () => {
  it('párrafos separados por línea vacía, título, lista y salto simple', () => {
    const r = parseTemplate(
      'CONTRACT',
      '# Título\n\nUno **negrita**\nsegunda línea\n\n- a\n- b\n\nFin {{empresa.nombre}}',
      DATA,
    )
    expect(r).toEqual({
      ok: true,
      data: expect.objectContaining({ titulo: 'Contrato' }),
      nodes: [
        { type: 'heading', line: 1, text: 'Título' },
        { type: 'paragraph', line: 3, text: 'Uno **negrita**\nsegunda línea' },
        { type: 'list', line: 6, items: ['a', 'b'] },
        { type: 'paragraph', line: 9, text: 'Fin {{empresa.nombre}}' },
      ],
    })
  })

  it('un trozo puede mezclar encabezado, lista y texto; conserva el orden', () => {
    const r = parseTemplate('CONTRACT', '**2. Reserva:**\n- x\n- y\nEl incumplimiento…', DATA)
    expect(r.ok && r.nodes).toEqual([
      { type: 'paragraph', line: 1, text: '**2. Reserva:**' },
      { type: 'list', line: 2, items: ['x', 'y'] },
      { type: 'paragraph', line: 4, text: 'El incumplimiento…' },
    ])
  })

  it('acepta CRLF y varias líneas vacías', () => {
    const r = parseTemplate('CONTRACT', 'a\r\n\r\n\r\nb', DATA)
    expect(r.ok && r.nodes).toEqual([
      { type: 'paragraph', line: 1, text: 'a' },
      { type: 'paragraph', line: 4, text: 'b' },
    ])
  })

  it('bloques en línea propia, con tabla y clave', () => {
    const data = {
      titulo: 'C',
      tablas: { tab: { titulo: 'T', columnas: ['A'], filas: [['1']] } },
      firmas: ['Cliente'],
      datosEvento: [{ etiqueta: 'N', valor: '{{cliente.nombre}}' }],
    }
    const r = parseTemplate(
      'CONTRACT',
      '{{bloque:datosEvento}}\n\n{{bloque:tabla:tab}}\n\n{{bloque:salto}}\n{{bloque:firmas}}',
      data,
    )
    expect(r.ok && r.nodes).toEqual([
      { type: 'block', line: 1, name: 'datosEvento' },
      { type: 'block', line: 3, name: 'tabla', tableKey: 'tab' },
      { type: 'block', line: 5, name: 'salto' },
      { type: 'block', line: 6, name: 'firmas' },
    ])
  })

  it('paquete sin entrada coincidente es válido', () => {
    expect(parseTemplate('CONTRACT', '{{bloque:paquete}}', DATA).ok).toBe(true)
  })
})

describe('parseTemplate: errores con línea', () => {
  it('variable desconocida', () => {
    expect(errorsOf('CONTRACT', 'ok\n\nHola {{evento.foo}}')).toEqual([
      { line: 3, message: 'Línea 3: variable desconocida {{evento.foo}}' },
    ])
  })

  it('extra sin campos y extra declarado', () => {
    expect(first(errorsOf('CONTRACT', '{{extra.x}}'))).toEqual({
      line: 1,
      message: 'Línea 1: variable desconocida {{extra.x}}',
    })
    expect(parseTemplate('CONTRACT', '{{extra.x}}', { ...DATA, campos: { x: 'v' } }).ok).toBe(true)
  })

  it('bloque desconocido', () => {
    expect(first(errorsOf('CONTRACT', '{{bloque:nada}}')).message).toBe(
      'Línea 1: bloque desconocido {{bloque:nada}}',
    )
  })

  it('bloque que no aplica al tipo', () => {
    expect(first(errorsOf('RECEIPT', '{{bloque:paquete}}')).message).toContain('no aplica')
    expect(first(errorsOf('CONTRACT', '{{bloque:abono}}')).message).toContain('no aplica')
    expect(first(errorsOf('RECEIPT', '{{bloque:movimientos}}')).line).toBe(1)
    expect(parseTemplate('STATEMENT', '{{bloque:movimientos}}', DATA).ok).toBe(true)
    expect(parseTemplate('RECEIPT', '{{bloque:abono}}', DATA).ok).toBe(true)
  })

  it('tabla sin definición, firmas y datosEvento ausentes', () => {
    expect(first(errorsOf('CONTRACT', '{{bloque:tabla:z}}')).message).toContain('tablas.z')
    expect(first(errorsOf('CONTRACT', '{{bloque:firmas}}')).message).toContain('firmas')
    expect(first(errorsOf('CONTRACT', '{{bloque:datosEvento}}')).message).toContain('datosEvento')
  })

  it('bloque en medio de una línea', () => {
    expect(first(errorsOf('CONTRACT', 'texto {{bloque:salto}} más')).message).toBe(
      'Línea 1: el bloque debe ir en una línea sola',
    )
  })

  it('marcadores mal formados', () => {
    expect(first(errorsOf('CONTRACT', '{{cliente}}')).message).toContain('mal formada')
    expect(first(errorsOf('CONTRACT', 'a {{cliente.nombre')).message).toContain('mal formada')
    expect(first(errorsOf('CONTRACT', '{{}}')).line).toBe(1)
  })

  it('recibo.* solo en recibo', () => {
    expect(first(errorsOf('CONTRACT', '{{recibo.importe}}')).message).toContain('recibo')
    expect(parseTemplate('RECEIPT', '{{recibo.importe}}', DATA).ok).toBe(true)
  })

  it('variables nuevas conocidas', () => {
    const t = '{{evento.paquete}} {{saldo.paquete}} {{saldo.extras}} {{saldo.descuentos}}'
    expect(parseTemplate('CONTRACT', t, DATA).ok).toBe(true)
  })

  it('reúne todos los errores, no solo el primero', () => {
    const errs = errorsOf('CONTRACT', '{{a.b}}\n\n{{bloque:nada}}\n\n{{c.d}}')
    expect(errs.map((e) => e.line)).toEqual([1, 3, 5])
  })
})

describe('datos.json', () => {
  it('titulo es obligatorio', () => {
    expect(first(errorsOf('CONTRACT', 'x', {})).message).toContain('titulo')
  })

  it('rechaza claves de más en cualquier nivel', () => {
    expect(first(errorsOf('CONTRACT', 'x', { ...DATA, otra: 1 })).message).toContain('otra')
    const nested = { ...DATA, datosEvento: [{ etiqueta: 'a', valor: 'b', extra: 1 }] }
    expect(first(errorsOf('CONTRACT', 'x', nested)).message).toContain('datosEvento')
  })

  it('fila de distinto largo que columnas nombra tabla y fila', () => {
    const data = {
      ...DATA,
      tablas: { tab: { titulo: 'T', columnas: ['A', 'B'], filas: [['1', '2'], ['solo']] } },
    }
    const m = first(errorsOf('CONTRACT', 'x', data))
    expect(m.line).toBeNull()
    expect(m.message).toContain('tablas.tab')
    expect(m.message).toContain('fila 2')
  })

  it('límites: textos, datosEvento, tablas, columnas, filas', () => {
    const long = 'x'.repeat(2001)
    expect(errorsOf('CONTRACT', 'x', { ...DATA, piePagina: long })).toHaveLength(1)
    const row = { etiqueta: 'a', valor: 'b' }
    expect(parseTemplate('CONTRACT', 'x', { ...DATA, datosEvento: Array(20).fill(row) }).ok).toBe(
      true,
    )
    expect(errorsOf('CONTRACT', 'x', { ...DATA, datosEvento: Array(21).fill(row) })).toHaveLength(1)
    const tabla = { titulo: 'T', columnas: ['A'], filas: [['1']] }
    const cinco = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((k) => [k, tabla]))
    expect(parseTemplate('CONTRACT', 'x', { ...DATA, tablas: cinco }).ok).toBe(true)
    expect(errorsOf('CONTRACT', 'x', { ...DATA, tablas: { ...cinco, f: tabla } })).toHaveLength(1)
    expect(
      errorsOf('CONTRACT', 'x', {
        ...DATA,
        tablas: { t: { titulo: 'T', columnas: [], filas: [] } },
      }),
    ).toHaveLength(1)
    const siete = ['1', '2', '3', '4', '5', '6', '7']
    expect(
      errorsOf('CONTRACT', 'x', {
        ...DATA,
        tablas: { t: { titulo: 'T', columnas: siete, filas: [siete] } },
      }).length,
    ).toBeGreaterThan(0)
    const filas = Array(61).fill(['1'])
    expect(
      errorsOf('CONTRACT', 'x', {
        ...DATA,
        tablas: { t: { titulo: 'T', columnas: ['A'], filas } },
      }),
    ).toHaveLength(1)
  })

  // Un pie o un encabezado de columna más alto que la hoja cuelga react-pdf (son fijos en cada hoja).
  it('piePagina: hasta 6 renglones', () => {
    const renglones = (n: number) => Array.from({ length: n }, (_, i) => `r${i + 1}`).join('\n')
    expect(parseTemplate('CONTRACT', 'x', { ...DATA, piePagina: renglones(6) }).ok).toBe(true)
    expect(errorsOf('CONTRACT', 'x', { ...DATA, piePagina: renglones(7) })).toEqual([
      { line: null, message: 'datos.json → piePagina: tiene más de 6 renglones' },
    ])
  })

  it('encabezados de columna: hasta 100 caracteres y 3 renglones', () => {
    const tabla = (columna: string) => ({
      ...DATA,
      tablas: { t: { titulo: 'T', columnas: [columna], filas: [['1']] } },
    })
    expect(parseTemplate('CONTRACT', 'x', tabla('a\nb\nc')).ok).toBe(true)
    expect(parseTemplate('CONTRACT', 'x', tabla('x'.repeat(100))).ok).toBe(true)
    expect(errorsOf('CONTRACT', 'x', tabla('a\nb\nc\nd'))).toEqual([
      { line: null, message: 'datos.json → tablas.t.columnas[0]: tiene más de 3 renglones' },
    ])
    expect(errorsOf('CONTRACT', 'x', tabla('x'.repeat(101)))).toEqual([
      { line: null, message: 'datos.json → tablas.t.columnas[0]: el texto supera 100 caracteres' },
    ])
  })

  it('claves de campos con formato válido', () => {
    expect(
      first(errorsOf('CONTRACT', 'x', { ...DATA, campos: { 'mala clave': 'v' } })).message,
    ).toContain('mala clave')
    expect(errorsOf('CONTRACT', 'x', { ...DATA, campos: { '1a': 'v' } })).toHaveLength(1)
  })

  it('variables dentro de campos rechazadas', () => {
    const e = errorsOf('CONTRACT', 'x', { ...DATA, campos: { a: 'hola {{cliente.nombre}}' } })
    expect(first(e).line).toBeNull()
    expect(first(e).message).toContain('campos.a')
  })

  it('variables en datos.json se validan con ruta', () => {
    const data = {
      ...DATA,
      datosEvento: [
        { etiqueta: 'a', valor: 'ok' },
        { etiqueta: 'b', valor: '{{x.y}}' },
      ],
      firmas: ['{{recibo.importe}}'],
      piePagina: '{{extra.nope}}',
      tablas: { t: { titulo: 'T', columnas: ['A'], filas: [['{{foo.bar}}']] } },
    }
    const e = errorsOf('CONTRACT', 'x', data)
    expect(e.every((x) => x.line === null)).toBe(true)
    expect(e.map((x) => x.message)).toEqual(
      expect.arrayContaining([
        'datos.json → datosEvento[1].valor: variable desconocida {{x.y}}',
        expect.stringContaining('firmas[0]'),
        expect.stringContaining('piePagina'),
        expect.stringContaining('tablas.t.filas[0][0]'),
      ]),
    )
  })

  it('extra en datos.json válido si está en campos', () => {
    const data = { ...DATA, campos: { wifi: 'x' }, piePagina: '{{extra.wifi}}' }
    expect(parseTemplate('CONTRACT', 'x', data).ok).toBe(true)
  })

  it('esquema exportado es estricto', () => {
    expect(templateDataSchema.safeParse({ titulo: 't', z: 1 }).success).toBe(false)
    expect(templateDataSchema.safeParse({ titulo: 't' }).success).toBe(true)
  })
})

describe('datos.json: tipo equivocado y campo faltante', () => {
  it('campo faltante', () => {
    expect(errorsOf('CONTRACT', 'x', {})).toEqual([
      { line: null, message: 'datos.json: falta "titulo"' },
    ])
    expect(
      errorsOf('CONTRACT', 'x', { ...DATA, tablas: { t: { columnas: ['A'], filas: [] } } }),
    ).toEqual([{ line: null, message: 'datos.json → tablas.t: falta "titulo"' }])
  })

  it('número donde va texto', () => {
    expect(errorsOf('CONTRACT', 'x', { titulo: 5 })).toEqual([
      { line: null, message: 'datos.json → titulo: debe ser texto' },
    ])
    expect(errorsOf('CONTRACT', 'x', { ...DATA, campos: { a: 5 } })).toEqual([
      { line: null, message: 'datos.json → campos.a: debe ser texto' },
    ])
  })

  it('texto donde va lista', () => {
    expect(errorsOf('CONTRACT', 'x', { ...DATA, firmas: 'x' })).toEqual([
      { line: null, message: 'datos.json → firmas: debe ser una lista' },
    ])
  })
})

describe('líneas especiales', () => {
  it('un guion solo es un párrafo, no una lista', () => {
    const r = parseTemplate('CONTRACT', 'a\n-\nb', DATA)
    expect(r.ok && r.nodes).toEqual([{ type: 'paragraph', line: 1, text: 'a\n-\nb' }])
  })
})

describe('validateTemplateFiles', () => {
  it('acepta texto y json válidos', () => {
    expect(validateTemplateFiles('CONTRACT', 'hola', '{"titulo":"T"}').ok).toBe(true)
  })

  it('JSON inválido es un error llano', () => {
    const r = validateTemplateFiles('CONTRACT', 'hola', '{no')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(first(r.errors).message).toContain('datos.json no es JSON válido')
  })

  it('texto > 64 KB y json > 256 KB (bytes UTF-8)', () => {
    const big = 'á'.repeat(33 * 1024)
    const r = validateTemplateFiles('CONTRACT', big, '{"titulo":"T"}')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(first(r.errors).message).toContain('64 KB')
    const j = JSON.stringify({ titulo: 'T', piePagina: 'x'.repeat(1900), campos: {} }).padEnd(
      256 * 1024 + 1,
      ' ',
    )
    const r2 = validateTemplateFiles('CONTRACT', 'a', j)
    expect(r2.ok).toBe(false)
    if (!r2.ok) expect(first(r2.errors).message).toContain('256 KB')
  })

  it('exactamente 64 KB pasa', () => {
    expect(validateTemplateFiles('CONTRACT', 'a'.repeat(64 * 1024), '{"titulo":"T"}').ok).toBe(true)
  })
})

describe('inlineSegments', () => {
  it('parte la negrita', () => {
    expect(inlineSegments('a **b** c **d**')).toEqual([
      { text: 'a ', bold: false },
      { text: 'b', bold: true },
      { text: ' c ', bold: false },
      { text: 'd', bold: true },
    ])
    expect(inlineSegments('sin')).toEqual([{ text: 'sin', bold: false }])
    expect(inlineSegments('a ** b')).toEqual([{ text: 'a ** b', bold: false }])
    expect(inlineSegments('')).toEqual([])
  })
})

describe('ejemplo de contrato', () => {
  const dir = join(process.cwd(), 'scripts/ops/consola/plantillas-ejemplo/contrato')
  const text = readFileSync(join(dir, 'plantilla.txt'), 'utf8')
  const json = readFileSync(join(dir, 'datos.json'), 'utf8')

  it('pasa sin errores', () => {
    const r = validateTemplateFiles('CONTRACT', text, json)
    if (!r.ok) throw new Error(r.errors.map((e) => e.message).join('\n'))
    const bolds = r.nodes.filter(
      (n) => n.type === 'paragraph' && /^\*\*\d+\. /.test(n.text.split('\n')[0] ?? ''),
    )
    expect(bolds).toHaveLength(17)
    const blocks = r.nodes.flatMap((n) => (n.type === 'block' ? [n.name + (n.tableKey ?? '')] : []))
    expect(blocks).toEqual([
      'datosEvento',
      'paquete',
      'extras',
      'tabla' + 'tabulador',
      'salto',
      'abonos',
      'firmas',
    ])
  })
})

describe('resolveMarkers: extra y variables nuevas', () => {
  const ctx = { snapshot: receiptSnapshot, folio: 'R-000001' }

  it('extra.<clave> desde el mapa', () => {
    expect(resolveMarkers('{{extra.wifi2}}', { ...ctx, extra: { wifi2: 'Red' } })).toBe('Red')
    expect(resolveMarkers('{{extra.v}}', { ...ctx, extra: { v: '' } })).toBe('—')
  })

  it('extra faltante lanza', () => {
    expect(() => resolveMarkers('{{extra.x}}', ctx)).toThrow()
    expect(() => resolveMarkers('{{extra.x}}', { ...ctx, extra: {} })).toThrow()
  })

  it('evento.paquete y saldos por clase de línea', () => {
    const snapshot: ReceiptSnapshot = {
      ...receiptSnapshot,
      lines: [
        { description: 'Base', quantity: 1, unitAmount: '100000', amount: '100000', kind: 'BASE' },
        {
          description: 'Para 50',
          quantity: 1,
          unitAmount: '200000',
          amount: '200000',
          kind: 'PACKAGE',
        },
        {
          description: 'Otro',
          quantity: 1,
          unitAmount: '300000',
          amount: '300000',
          kind: 'PACKAGE',
        },
        {
          description: 'Mesa',
          quantity: 2,
          unitAmount: '50000',
          amount: '100000',
          kind: 'SERVICE',
        },
        {
          description: 'Desc',
          quantity: 1,
          unitAmount: '-25000',
          amount: '-25000',
          kind: 'DISCOUNT',
        },
      ],
    }
    const c = { snapshot, folio: 'R-1' }
    expect(resolveMarkers('{{evento.paquete}}', c)).toBe('Para 50')
    expect(resolveMarkers('{{saldo.paquete}}', c)).toBe('$6,000.00')
    expect(resolveMarkers('{{saldo.extras}}', c)).toBe('$1,000.00')
    expect(resolveMarkers('{{saldo.descuentos}}', c)).toBe('$250.00')
  })

  it('sin líneas con kind: sin paquete y ceros', () => {
    expect(resolveMarkers('{{evento.paquete}}', ctx)).toBe('sin paquete')
    expect(resolveMarkers('{{saldo.extras}}', ctx)).toBe('$0.00')
  })
})
