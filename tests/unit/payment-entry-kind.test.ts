import { describe, expect, it } from 'vitest'
import { paymentEntryKind } from '@/app/(app)/eventos/[id]/payment-entry-kind'

const base = { canHold: true, canManage: true, occupancyMode: 'FULL_DAY' as const }

describe('paymentEntryKind', () => {
  it('evento apartado o confirmado: registro normal', () => {
    for (const status of ['HOLD', 'CONFIRMED', 'COMPLETED'] as const) {
      expect(paymentEntryKind({ ...base, status, paymentAllowed: true })).toBe('register')
    }
  })
  it('sin apartar: el primer abono aparta', () => {
    for (const status of ['DRAFT', 'QUOTED', 'EXPIRED'] as const) {
      expect(paymentEntryKind({ ...base, status, paymentAllowed: false })).toBe('hold')
    }
  })
  it('vendedor en vencido: no re-aparta con abono', () => {
    expect(
      paymentEntryKind({ ...base, canManage: false, status: 'EXPIRED', paymentAllowed: false }),
    ).toBe('none')
    expect(
      paymentEntryKind({ ...base, canManage: false, status: 'QUOTED', paymentAllowed: false }),
    ).toBe('hold')
  })
  it('sin permiso de apartar o salón por turnos: nada', () => {
    expect(
      paymentEntryKind({ ...base, canHold: false, status: 'QUOTED', paymentAllowed: false }),
    ).toBe('none')
    expect(
      paymentEntryKind({
        ...base,
        occupancyMode: 'SHIFTS',
        status: 'QUOTED',
        paymentAllowed: false,
      }),
    ).toBe('none')
  })
  it('apartado vencido o cancelado sin permiso: nada', () => {
    expect(paymentEntryKind({ ...base, status: 'HOLD', paymentAllowed: false })).toBe('none')
    expect(paymentEntryKind({ ...base, status: 'CANCELLED', paymentAllowed: false })).toBe('none')
  })
})
