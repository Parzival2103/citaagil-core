import { describe, expect, it } from 'vitest'
import {
  guaranteeRowActions,
  guaranteeStateLabel,
  showGuaranteeBlock,
} from '@/app/(app)/eventos/[id]/guarantee-rules'

const held = { state: 'HELD' } as const

describe('bloque «Garantía de daños» (CA-31 f, h)', () => {
  it('quien no puede resolver no tiene botones', () => {
    expect(guaranteeRowActions(held, { canManage: false, eventStatus: 'CONFIRMED' })).toEqual([])
  })

  it('en custodia se puede devolver, retener y anular', () => {
    expect(guaranteeRowActions(held, { canManage: true, eventStatus: 'CONFIRMED' })).toEqual([
      'return',
      'retain',
      'void',
    ])
  })

  it.each(['CANCELLED', 'EXPIRED'] as const)('en un evento %s no se retiene', (eventStatus) => {
    expect(guaranteeRowActions(held, { canManage: true, eventStatus })).toEqual(['return', 'void'])
  })

  it('resuelta solo permite anular la resolución; en revisión y cerrada, nada', () => {
    const p = { canManage: true, eventStatus: 'COMPLETED' } as const
    expect(guaranteeRowActions({ state: 'RETAINED' }, p)).toEqual(['voidSettlement'])
    expect(guaranteeRowActions({ state: 'IN_REVIEW' }, p)).toEqual([])
    expect(guaranteeRowActions({ state: 'VOIDED' }, p)).toEqual([])
  })

  it('sin filas y sin poder recibir no se pinta', () => {
    expect(showGuaranteeBlock({ rows: [], canReceive: false })).toBe(false)
    expect(showGuaranteeBlock({ rows: [], canReceive: true })).toBe(true)
  })

  it('la retenida dice cuánto se quedó y cuánto se devolvió', () => {
    expect(guaranteeStateLabel({ state: 'RETAINED', retained: '30000', returned: '70000' })).toBe(
      'Retenida $300.00 (devuelto $700.00)',
    )
  })
})
