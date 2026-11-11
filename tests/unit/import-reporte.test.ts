import { describe, expect, it } from 'vitest'
import { centavosAPesos, codigoSalida } from '@/import/reporte'

describe('reporte', () => {
  it('pesos sin number', () => {
    expect(centavosAPesos(125_050n)).toBe('1250.50')
    expect(centavosAPesos(5n)).toBe('0.05')
    expect(centavosAPesos(-100n)).toBe('-1.00')
  })
  it('código de salida', () => {
    const r = (incidencias: unknown[], error: string | null = null) => ({ incidencias, error }) as never
    expect(codigoSalida(r([]))).toBe(0)
    expect(codigoSalida(r([{ nivel: 'omitida' }]))).toBe(0)
    expect(codigoSalida(r([{ nivel: 'aviso' }]))).toBe(3)
    expect(codigoSalida(r([], 'falló'))).toBe(1)
  })
})
