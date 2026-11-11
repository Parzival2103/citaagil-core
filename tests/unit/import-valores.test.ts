import { describe, expect, it } from 'vitest'
import { leerFecha, leerHora, leerImporte, leerSiNo } from '@/import/valores'

describe('valores', () => {
  it('importe con punto decimal y coma de miles', () => {
    expect(leerImporte('1,250.50', '.')).toBe(125_050n)
    expect(leerImporte('$800', '.')).toBe(80_000n)
  })
  it('importe con coma decimal y punto de miles', () => {
    expect(leerImporte('1.250,50', ',')).toBe(125_050n)
    expect(leerImporte('12,5', ',')).toBe(1_250n)
  })
  it('con coma decimal, un punto que no agrupa miles se rechaza en vez de leer 100 veces más', () => {
    expect(() => leerImporte('12.50', ',')).toThrow(
      'Importe inválido para el separador decimal del mapa',
    )
    expect(() => leerImporte('1.25', ',')).toThrow(
      'Importe inválido para el separador decimal del mapa',
    )
    expect(() => leerImporte('1.250.5', ',')).toThrow(
      'Importe inválido para el separador decimal del mapa',
    )
    expect(leerImporte('800', ',')).toBe(80_000n)
    expect(leerImporte('$ 1.250.000,05', ',')).toBe(125_000_005n)
    expect(leerImporte('12.500', ',')).toBe(1_250_000n)
  })
  it('con punto decimal, una coma decimal ya la rechaza parseMoney', () => {
    expect(() => leerImporte('12,50', '.')).toThrow('Importe inválido')
    expect(leerImporte('12,500', '.')).toBe(1_250_000n)
  })
  it('rechaza tres decimales, negativos, letras y vacío', () => {
    for (const t of ['1.005', '-10', 'diez', '']) expect(() => leerImporte(t, '.')).toThrow()
  })
  it('fechas en los tres formatos, con hora opcional', () => {
    expect(leerFecha('2025-07-19', 'AAAA-MM-DD')).toEqual({ date: '2025-07-19', time: null })
    expect(leerFecha('19/07/2025 16:00', 'DD/MM/AAAA')).toEqual({
      date: '2025-07-19',
      time: '16:00',
    })
    expect(leerFecha('07/19/2025 16:00:59', 'MM/DD/AAAA')).toEqual({
      date: '2025-07-19',
      time: '16:00',
    })
  })
  it('rechaza fechas imposibles', () => {
    for (const t of ['0000-00-00', '2025-02-31', '2025-13-01', '19-07-2025'])
      expect(() => leerFecha(t, 'AAAA-MM-DD')).toThrow()
  })
  it('horas', () => {
    expect(leerHora('09:30')).toBe('09:30')
    expect(leerHora('23:59:10')).toBe('23:59')
    expect(() => leerHora('24:00')).toThrow()
  })
  it('sí/no', () => {
    expect(leerSiNo('si')).toBe(true)
    expect(leerSiNo('Sí')).toBe(true)
    expect(leerSiNo('')).toBe(false)
    expect(() => leerSiNo('tal vez')).toThrow()
  })
})
