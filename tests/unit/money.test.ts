import { describe, expect, it } from 'vitest'
import {
  applyBps,
  assertSafeInteger,
  centsFromJson,
  centsToJson,
  formatMoney,
  parseMoney,
  roundHalfUpDiv,
} from '@/lib/money'

describe('parseMoney', () => {
  it('acepta coma de miles y punto decimal', () => {
    expect(parseMoney('12,500.00')).toBe(1250000n)
  })
  it('suma exacta', () => {
    expect(parseMoney('0.1') + parseMoney('0.2')).toBe(30n)
  })
  it('acepta enteros y un decimal', () => {
    expect(parseMoney('12500')).toBe(1250000n)
    expect(parseMoney('12500.5')).toBe(1250050n)
  })
  it('rechaza más de 2 decimales', () => {
    expect(() => parseMoney('10.005')).toThrow()
  })
  it('rechaza vacío, texto y negativos por defecto', () => {
    expect(() => parseMoney('')).toThrow()
    expect(() => parseMoney('abc')).toThrow()
    expect(() => parseMoney('-5')).toThrow()
  })
  it('permite negativos si se pide', () => {
    expect(parseMoney('-5.25', { allowNegative: true })).toBe(-525n)
  })
  it('acepta el techo inclusive y rechaza un centavo más', () => {
    expect(parseMoney('100000000000.00')).toBe(10n ** 13n)
    expect(() => parseMoney('100000000000.01')).toThrow()
  })
})

describe('applyBps (half-up simétrico)', () => {
  it('333333 × 12.50 % = 41667', () => {
    expect(applyBps(333333n, 1250)).toBe(41667n)
  })
  it('0.5 centavo sube', () => {
    expect(applyBps(100n, 50)).toBe(1n)
  })
  it('simétrico en negativos', () => {
    expect(applyBps(-100n, 50)).toBe(-1n)
  })
  it('por debajo de la frontera baja', () => {
    expect(applyBps(100n, 49)).toBe(0n)
  })
  it('descuento 10 % de 1 250 000', () => {
    expect(-applyBps(1250000n, 1000)).toBe(-125000n)
  })
  it('rechaza bps fuera de 0..10000', () => {
    expect(() => applyBps(1n, 10001)).toThrow()
    expect(() => applyBps(1n, -1)).toThrow()
  })
})

describe('roundHalfUpDiv', () => {
  it('frontera exacta', () => {
    expect(roundHalfUpDiv(5n, 10n)).toBe(1n)
    expect(roundHalfUpDiv(4n, 10n)).toBe(0n)
    expect(roundHalfUpDiv(-5n, 10n)).toBe(-1n)
  })
})

describe('json y formato', () => {
  it('ida y vuelta por cadena', () => {
    expect(centsFromJson(centsToJson(1250000n))).toBe(1250000n)
    expect(centsToJson(-5n)).toBe('-5')
  })
  it('rechaza cadenas no enteras', () => {
    expect(() => centsFromJson('12.5')).toThrow()
    expect(() => centsFromJson('')).toThrow()
  })
  it('formatea MXN es-MX', () => {
    expect(formatMoney(1250000n)).toBe('$12,500.00')
    expect(formatMoney(-525n)).toBe('-$5.25')
  })
  it('assertSafeInteger acota', () => {
    expect(assertSafeInteger(10n)).toBe(10)
    expect(() => assertSafeInteger(2n ** 53n)).toThrow()
  })
})
