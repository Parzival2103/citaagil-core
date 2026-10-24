import { describe, expect, it } from 'vitest'
import { canRegisterEventExpense } from '@/modules/expenses/domain'

describe('canRegisterEventExpense', () => {
  it('un borrador no admite gasto y un confirmado sí', () => {
    expect(canRegisterEventExpense('DRAFT')).toBe(false)
    expect(canRegisterEventExpense('QUOTED')).toBe(false)
    expect(canRegisterEventExpense('CONFIRMED')).toBe(true)
    expect(canRegisterEventExpense('CANCELLED')).toBe(true)
  })
})
