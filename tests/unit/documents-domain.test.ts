import { describe, expect, it } from 'vitest'
import { amountInWords } from '@/modules/documents/domain/amount-in-words'
import { formatFolio } from '@/modules/documents/domain/folio'
import { receiptStatusText } from '@/modules/documents/domain/labels'
import { resolveMarkers } from '@/modules/documents/domain/markers'
import { shareText, waLink } from '@/modules/documents/domain/share'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { RECEIPT_BODY_V1, receiptSnapshot } from '../helpers/receipt-snapshot'

describe('folio (O-04)', () => {
  it('prefijo por tipo y seis dígitos; crece a siete', () => {
    expect(formatFolio('RECEIPT', 123n)).toBe('R-000123')
    expect(formatFolio('CONTRACT', 1n)).toBe('C-000001')
    expect(formatFolio('STATEMENT', 1_000_000n)).toBe('E-1000000')
    expect(() => formatFolio('RECEIPT', 0n)).toThrow()
  })
})

describe('importe con letra (decisión 13)', () => {
  it.each([
    [0n, 'CERO PESOS 00/100 M.N.'],
    [100n, 'UN PESO 00/100 M.N.'],
    [2150n, 'VEINTIÚN PESOS 50/100 M.N.'],
    [500_000n, 'CINCO MIL PESOS 00/100 M.N.'],
    [1_500_000n, 'QUINCE MIL PESOS 00/100 M.N.'],
    [2_100_000n, 'VEINTIÚN MIL PESOS 00/100 M.N.'],
    [10_000_000n, 'CIEN MIL PESOS 00/100 M.N.'],
    [12_345_678n, 'CIENTO VEINTITRÉS MIL CUATROCIENTOS CINCUENTA Y SEIS PESOS 78/100 M.N.'],
    [100_000_000n, 'UN MILLÓN DE PESOS 00/100 M.N.'],
    [250_050_000n, 'DOS MILLONES QUINIENTOS MIL QUINIENTOS PESOS 00/100 M.N.'],
  ])('%s centavos → %s', (cents, words) => {
    expect(amountInWords(cents)).toBe(words)
  })

  it('rechaza negativos', () => {
    expect(() => amountInWords(-1n)).toThrow()
  })
})

describe('snapshot y marcadores (I-05)', () => {
  it('el snapshot de ejemplo pasa el esquema', () => {
    expect(parseSnapshot(JSON.parse(JSON.stringify(receiptSnapshot)))).toEqual(receiptSnapshot)
  })

  it('un snapshot con importe no entero no pasa', () => {
    const bad = { ...receiptSnapshot, balance: { ...receiptSnapshot.balance, pending: '10.5' } }
    expect(() => parseSnapshot(bad)).toThrow()
  })

  it('resuelve la plantilla RECEIPT v1', () => {
    expect(resolveMarkers(RECEIPT_BODY_V1, { snapshot: receiptSnapshot, folio: 'R-000123' })).toBe(
      'Recibimos de María Fernanda de la Garza Villarreal la cantidad de $15,000.00 (QUINCE MIL PESOS 00/100 M.N.) como abono al evento del sábado 14 de noviembre de 2026 en Jardín Las Palmas.',
    )
  })

  it('un valor vacío sale como raya; el folio viene del documento', () => {
    expect(
      resolveMarkers('RFC {{empresa.rfc}} · {{ documento.folio }}', {
        snapshot: receiptSnapshot,
        folio: 'R-000123',
      }),
    ).toBe('RFC — · R-000123')
  })

  it('un marcador desconocido es un error', () => {
    expect(() =>
      resolveMarkers('{{cliente.apodo}}', { snapshot: receiptSnapshot, folio: 'R-1' }),
    ).toThrow(/cliente.apodo/)
  })
})

describe('compartir y estado del recibo', () => {
  it('wa.me con lada de México para 10 dígitos', () => {
    expect(waLink('664 555 0101', 'Hola y adiós')).toBe(
      'https://wa.me/526645550101?text=Hola%20y%20adi%C3%B3s',
    )
    expect(waLink('+52 664 555 0101', 'x')).toBe('https://wa.me/526645550101?text=x')
  })

  it('texto para compartir', () => {
    expect(shareText('RECEIPT', 'R-000123', 'Jardín', '$5,000.00')).toBe(
      'Recibo R-000123 de Jardín por $5,000.00',
    )
    expect(shareText('CONTRACT', 'C-000001', 'Jardín')).toBe('Contrato C-000001 de Jardín')
  })

  it('texto por estado técnico', () => {
    expect(receiptStatusText('PENDING')).toBe('Generando…')
    expect(receiptStatusText('READY')).toBeNull()
    expect(receiptStatusText('FAILED')).toBe('No se pudo generar')
    expect(receiptStatusText('MISSING')).toBe('Se está regenerando')
  })
})
