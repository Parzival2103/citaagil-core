import { describe, expect, it } from 'vitest'
import { monthRange } from '@/app/(app)/cobros/month'

describe('monthRange', () => {
  it('un mes inválido cae en el mes actual de Tijuana', () => {
    const now = new Date('2026-10-24T19:00:00Z')
    const range = monthRange('no', 'America/Tijuana', now)
    expect(range.label).toBe('octubre 2026')
    expect(range.prev).toBe('2026-09')
    expect(range.next).toBe('2026-11')
  })
})
