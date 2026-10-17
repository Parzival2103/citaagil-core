import { describe, expect, it } from 'vitest'
import {
  accrualFor,
  consumedBase,
  isOverBase,
  reversalOf,
  type EntryDraft,
} from '@/modules/commissions/domain/entries'

describe('asientos (§5.6, D-19)', () => {
  it('la base no pasa del contratado; el exceso no comisiona', () => {
    expect(accrualFor({ paymentAmount: 700_000n, contracted: 1_500_000n, consumedBase: 1_000_000n, rateBps: 800, beneficiaryUserId: 's2' })).toEqual({
      kind: 'ACCRUAL',
      beneficiaryUserId: 's2',
      rateBps: 800,
      baseAmount: 500_000n,
      amount: 40_000n,
    })
    expect(accrualFor({ paymentAmount: 100n, contracted: 1_000n, consumedBase: 1_000n, rateBps: 1000, beneficiaryUserId: 's1' })).toMatchObject({
      baseAmount: 0n,
      amount: 0n,
    })
  })

  it('el REVERSAL copia en negativo exacto beneficiario, tasa, base e importe', () => {
    const accrual = { beneficiaryUserId: 's1', rateBps: 1000, amount: 100_000n, baseAmount: 1_000_000n }
    expect(reversalOf(accrual)).toEqual({
      kind: 'REVERSAL',
      beneficiaryUserId: 's1',
      rateBps: 1000,
      amount: -100_000n,
      baseAmount: -1_000_000n,
    })
  })

  it('CA-12 (pagos y anulación): S1 1000 bps, cambio a S2 800 bps, contratado 1 500 000', () => {
    const contracted = 1_500_000n
    const entries: EntryDraft[] = []
    const pay = (amount: bigint, rateBps: number, who: string) => {
      const e = accrualFor({ paymentAmount: amount, contracted, consumedBase: consumedBase(entries), rateBps, beneficiaryUserId: who })
      entries.push(e)
      return e
    }
    const p1 = pay(1_000_000n, 1000, 's1')
    expect(p1).toMatchObject({ baseAmount: 1_000_000n, amount: 100_000n })
    const p2 = pay(700_000n, 800, 's2')
    expect(p2).toMatchObject({ baseAmount: 500_000n, amount: 40_000n })
    entries.push(reversalOf(p1))
    expect(consumedBase(entries)).toBe(500_000n)
    const p3 = pay(300_000n, 800, 's2')
    expect(p3).toMatchObject({ baseAmount: 300_000n, amount: 24_000n })
    const balanceOf = (who: string) => entries.filter((e) => e.beneficiaryUserId === who).reduce((s, e) => s + e.amount, 0n)
    expect(balanceOf('s1')).toBe(0n)
    expect(balanceOf('s2')).toBe(64_000n)
  })

  it('comisionSobreBase cuando el contratado baja por debajo de la base consumida', () => {
    expect(isOverBase(200_000n, 800_000n)).toBe(true)
    expect(isOverBase(800_000n, 800_000n)).toBe(false)
  })
})
