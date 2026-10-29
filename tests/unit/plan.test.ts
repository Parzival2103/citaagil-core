import { describe, expect, it } from 'vitest'
import { areaOn, assertArea, resolvePlan, userCapMessage, venueCapMessage } from '@/lib/plan'

describe('plan', () => {
  it('Starter no enciende áreas de pago formal; Plus enciende ventas; Max enciende operación', () => {
    const areas = [
      'catalog',
      'documents',
      'appointments',
      'cobros',
      'commissions',
      'expenses',
      'reports',
      'whatsapp',
    ] as const
    for (const area of areas) expect(areaOn('starter', area)).toBe(false)
    for (const area of ['catalog', 'documents', 'appointments', 'cobros'] as const) {
      expect(areaOn('plus', area)).toBe(true)
    }
    for (const area of ['commissions', 'expenses', 'reports', 'whatsapp'] as const) {
      expect(areaOn('plus', area)).toBe(false)
      expect(areaOn('max', area)).toBe(true)
    }
  })

  it('assertArea nombra el área', () => {
    expect(() => assertArea('starter', 'documents')).toThrow(/Tu plan no incluye documentos/)
    expect(() => assertArea('starter', 'appointments')).toThrow(/Tu plan no incluye citas/)
    expect(() => assertArea('starter', 'cobros')).toThrow(/Tu plan no incluye Cobros/)
    expect(() => assertArea('plus', 'expenses')).toThrow(/Tu plan no incluye gastos/)
    expect(() => assertArea('plus', 'commissions')).toThrow(/Tu plan no incluye comisiones/)
    expect(() => assertArea('plus', 'reports')).toThrow(/Tu plan no incluye reportes/)
    expect(() => assertArea('plus', 'whatsapp')).toThrow(/Tu plan no incluye avisos de WhatsApp/)
    expect(() => assertArea('plus', 'catalog')).not.toThrow()
  })

  it('resolvePlan copia los topes ya validados', () => {
    expect(resolvePlan({ PLAN: 'max', MAX_VENUES: 7, MAX_USERS: 32 })).toEqual({
      name: 'max',
      maxVenues: 7,
      maxUsers: 32,
    })
  })

  it('los textos del tope usan el número del archivo', () => {
    expect(venueCapMessage(1)).toBe('Tu plan permite 1 salón. Archiva uno para crear otro.')
    expect(venueCapMessage(3)).toBe('Tu plan permite 3 salones. Archiva uno para crear otro.')
    expect(venueCapMessage(5)).toBe('Tu plan permite 5 salones. Archiva uno para crear otro.')
    expect(userCapMessage(3)).toBe('Tu plan permite 3 usuarios. Archiva uno para crear otro.')
  })
})
