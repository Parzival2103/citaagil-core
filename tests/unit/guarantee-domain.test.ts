import { describe, expect, it } from 'vitest'
import {
  assertSettlement,
  guaranteeAvailability,
  guaranteeState,
} from '@/modules/guarantees/domain'

describe('guaranteeAvailability (CA-31 f)', () => {
  it.each([
    ['HOLD', false, true],
    ['HOLD', true, false],
    ['CONFIRMED', false, true],
    ['COMPLETED', false, true],
    ['DRAFT', false, false],
    ['QUOTED', false, false],
    ['EXPIRED', false, false],
    ['CANCELLED', false, false],
  ] as const)('%s (vencido: %s) → %s', (status, holdExpired, allowed) => {
    const result = guaranteeAvailability({ status, holdExpired })
    expect(result.allowed).toBe(allowed)
    if (!result.allowed) expect(result.code).toBe('GUARANTEE_NOT_ALLOWED_IN_STATE')
  })
})

describe('guaranteeState', () => {
  const held = { status: 'HELD', amount: 100_000n } as const

  it('sin resolución está en custodia', () => {
    expect(guaranteeState({ ...held, settlement: null }).state).toBe('HELD')
  })

  it('retenido 0 es devuelta', () => {
    expect(guaranteeState({ ...held, settlement: { retained: 0n } })).toEqual({
      state: 'RETURNED',
      retained: 0n,
      returned: 100_000n,
    })
  })

  it('retenido parcial es retenida y se devuelve el resto', () => {
    expect(guaranteeState({ ...held, settlement: { retained: 30_000n } })).toEqual({
      state: 'RETAINED',
      retained: 30_000n,
      returned: 70_000n,
    })
  })

  it.each([
    ['PENDING_REVIEW', 'IN_REVIEW'],
    ['REJECTED', 'REJECTED'],
    ['VOIDED', 'VOIDED'],
  ] as const)('%s → %s', (status, state) => {
    expect(guaranteeState({ status, amount: 1n, settlement: null }).state).toBe(state)
  })
})

describe('assertSettlement', () => {
  const base = {
    amount: 100_000n,
    retained: 0n,
    method: 'CASH',
    reason: null,
    eventStatus: 'COMPLETED',
  } as const

  it('devolver entera pasa sin motivo', () => {
    expect(() => assertSettlement(base)).not.toThrow()
  })

  it('retener todo no pide método', () => {
    expect(() =>
      assertSettlement({ ...base, retained: 100_000n, method: null, reason: 'Vidrio roto' }),
    ).not.toThrow()
  })

  it.each([
    ['retenido negativo', { retained: -1n }, 'retained'],
    ['más que el total', { retained: 100_001n, reason: 'Daño' }, 'retained'],
    ['retener sin motivo', { retained: 1n }, 'reason'],
    ['motivo de 2 letras', { retained: 1n, reason: 'ya' }, 'reason'],
    ['motivo de 501', { retained: 1n, reason: 'x'.repeat(501) }, 'reason'],
    ['devolver sin método', { method: null }, 'method'],
    [
      'cancelado con retención',
      { eventStatus: 'CANCELLED', retained: 1n, reason: 'Daño' },
      'retained',
    ],
    ['vencido con retención', { eventStatus: 'EXPIRED', retained: 1n, reason: 'Daño' }, 'retained'],
  ] as const)('rechaza %s', (_name, change, field) => {
    expect(() => assertSettlement({ ...base, ...change })).toThrow(
      expect.objectContaining({ field }),
    )
  })
})
