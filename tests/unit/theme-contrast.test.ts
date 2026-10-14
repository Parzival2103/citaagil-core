import { describe, expect, it } from 'vitest'
import { ContrastError, contrastRatio, deriveBrand } from '@/lib/theme/contrast'

describe('deriveBrand', () => {
  it('#0B5FFF deja texto sobre el primario en 4.5 o más', () => {
    const b = deriveBrand('#0B5FFF', 'LIGHT')
    expect(b.onFill).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(b.primary, b.primaryForeground)).toBeGreaterThanOrEqual(4.5)
  })
  it('#FFFF00 elige texto oscuro en 4.5 o más', () => {
    const b = deriveBrand('#FFFF00', 'LIGHT')
    expect(b.primaryForeground).toBe('#14181E')
    expect(b.onFill).toBeGreaterThanOrEqual(4.5)
    expect(b.adjusted).toBe(false)
    // Sigue aceptándose como RELLENO (bg-primary + texto oscuro), pero el amarillo puro
    // casi no se ve como texto/borde plano sobre el fondo de página.
    expect(b.safeAsForeground).toBe(false)
  })
  it('un color de croma alta con onPage bajo no es seguro como texto/borde sobre la página', () => {
    const b = deriveBrand('#F6E27A', 'LIGHT')
    // Pasa como relleno: hay tinta con contraste ≥4.5 contra el propio color.
    expect(b.onFill).toBeGreaterThanOrEqual(4.5)
    // Pero casi no se distingue del fondo de página: no debe usarse como texto/borde plano.
    expect(b.onPage).toBeLessThan(3)
    expect(b.safeAsForeground).toBe(false)
  })
  it('#0B5FFF sí es seguro como texto/borde sobre la página', () => {
    const b = deriveBrand('#0B5FFF', 'LIGHT')
    expect(b.onPage).toBeGreaterThanOrEqual(3)
    expect(b.safeAsForeground).toBe(true)
  })
  it('#F5F5F5 es casi el fondo y se rechaza', () => {
    expect(() => deriveBrand('#F5F5F5', 'LIGHT')).toThrow(ContrastError)
  })
  it('el sello de producto en oscuro se aclara y sigue en 4.5', () => {
    const b = deriveBrand('#1F4D3A', 'DARK')
    expect(b.adjusted).toBe(true)
    expect(b.primary).not.toBe('#1F4D3A')
    expect(b.onFill).toBeGreaterThanOrEqual(4.5)
    expect(b.onPage).toBeGreaterThanOrEqual(4.5)
  })
  it('rechaza un hex inválido', () => {
    expect(() => deriveBrand('verde', 'LIGHT')).toThrow(ContrastError)
  })
})
