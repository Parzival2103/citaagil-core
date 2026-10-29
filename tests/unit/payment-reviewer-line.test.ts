import { describe, expect, it } from 'vitest'
import { reviewerLine } from '@/app/(app)/cobros/reviewer-line'

describe('quién revisó el abono', () => {
  it('un efectivo no tiene autorizador', () => {
    expect(reviewerLine(null, null)).toBeNull()
  })

  it('un aceptado nombra a quien aceptó', () => {
    expect(reviewerLine('ACCEPTED', 'Ana López')).toBe('Aceptado por Ana López')
  })

  it('un rechazado nombra a quien rechazó', () => {
    expect(reviewerLine('REJECTED', 'Ana López')).toBe('Rechazado por Ana López')
  })
})
