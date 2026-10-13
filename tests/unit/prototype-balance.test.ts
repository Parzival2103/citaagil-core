import { describe, expect, it } from 'vitest'
import { balanceAfter, eventBalance } from '@/modules/prototypes/balance'

describe('saldo del prototipo', () => {
  it('e3 queda contratado, cobrado, pendiente y a favor', () => {
    expect(eventBalance('e3')).toEqual({
      contracted: 18640000n,
      collected: 8000000n,
      pending: 10640000n,
      credit: 0n,
    })
  })

  it('un abono de un millón baja el pendiente', () => {
    expect(balanceAfter(10640000n, 0n, 1000000n)).toEqual({
      pending: 9640000n,
      credit: 0n,
    })
  })

  it('un importe ilegible deja el par original', () => {
    expect(balanceAfter(10640000n, 0n, null)).toEqual({
      pending: 10640000n,
      credit: 0n,
    })
  })

  it('el exceso del pendiente se suma al crédito', () => {
    expect(balanceAfter(10640000n, 500n, 11640000n)).toEqual({
      pending: 0n,
      credit: 1000500n,
    })
  })
})
