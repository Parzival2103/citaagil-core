import { describe, expect, it } from 'vitest'
import { dayBounds } from '@/app/(app)/cobros/day-panel'

describe('dayBounds', () => {
  it('un día inválido es hoy en Tijuana', () => {
    const now = new Date('2026-10-24T19:00:00Z')
    expect(dayBounds(undefined, 'America/Tijuana', now).label).toBe('24 oct 2026')
  })
})
