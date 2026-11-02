import { describe, expect, it } from 'vitest'
import { dayBounds } from '@/app/(app)/cobros/day-panel'

describe('dayBounds', () => {
  it('un día inválido es hoy en Tijuana', () => {
    const now = new Date('2026-10-24T19:00:00Z')
    // La pantalla muestra la fecha larga capitalizada («Sábado 24 de octubre de 2026»).
    expect(dayBounds(undefined, 'America/Tijuana', now).label).toBe('Sábado 24 de octubre de 2026')
  })
})
