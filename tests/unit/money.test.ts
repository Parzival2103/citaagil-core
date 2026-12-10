import { describe, expect, it } from 'vitest'
import {
  applyBps,
  assertSafeInteger,
  centsFromJson,
  centsToJson,
  formatMoney,
  parseMoney,
  roundHalfUpDiv,
} from '@citaagil/platform/money'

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
})

describe('formatMoney / json', () => {
  it('formatea centavos', () => {
    expect(formatMoney(1250050n)).toMatch(/12,?500\.50/)
  })
  it('json round-trip', () => {
    expect(centsFromJson(centsToJson(42n))).toBe(42n)
  })
})

describe('bps / div', () => {
  it('applyBps half-up', () => {
    expect(applyBps(10000n, 1000)).toBe(1000n)
  })
  it('roundHalfUpDiv', () => {
    expect(roundHalfUpDiv(5n, 2n)).toBe(3n)
  })
  it('assertSafeInteger', () => {
    expect(assertSafeInteger(1n)).toBe(1)
    expect(() => assertSafeInteger(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toThrow()
  })
})
