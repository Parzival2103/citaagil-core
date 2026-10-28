import { describe, expect, it } from 'vitest'
import { policiesFromForm } from '@/app/(app)/(v0)/configuracion/politicas/parse'

function fd(entries: Record<string, string>): FormData {
  const form = new FormData()
  for (const [key, value] of Object.entries(entries)) form.set(key, value)
  return form
}

describe('policiesFromForm', () => {
  it('convierte porcentajes a puntos base y no manda otras claves', () => {
    const parsed = policiesFromForm(
      fd({
        holdHours: '24',
        depositRuleType: 'PERCENT',
        depositPercent: '30',
        settlementDaysBefore: '7',
        sellerDiscountPercent: '10',
        autoIssueContract: 'on',
        reminderLateToleranceMin: '1',
      }),
    )
    expect(parsed).toEqual({
      holdHours: 24,
      depositRuleType: 'PERCENT',
      depositRuleValue: '3000',
      settlementDaysBefore: 7,
      sellerMaxDiscountBps: 1000,
    })
  })

  it('el importe fijo sale en centavos', () => {
    expect(
      policiesFromForm(
        fd({
          holdHours: '48',
          depositRuleType: 'FIXED',
          depositAmount: '5000.00',
          settlementDaysBefore: '0',
          sellerDiscountPercent: '0',
        }),
      ).depositRuleValue,
    ).toBe('500000')
  })

  it('un porcentaje de 101 no pasa', () => {
    expect(() =>
      policiesFromForm(
        fd({
          holdHours: '48',
          depositRuleType: 'PERCENT',
          depositPercent: '101',
          settlementDaysBefore: '7',
          sellerDiscountPercent: '0',
        }),
      ),
    ).toThrow(/100/)
  })
})
