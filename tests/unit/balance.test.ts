import { describe, expect, it } from 'vitest'
import {
  balanceOf,
  collected,
  contracted,
  depositRuleFor,
  indicators,
  isExpirable,
  minDeposit,
  refundAvailable,
  reviewAmount,
} from '@/modules/payments/domain/balance'

const settings = { depositRuleType: 'PERCENT' as const, depositRuleValue: 3000n }
const now = new Date('2030-03-10T18:00:00Z')

describe('saldo (§3.4)', () => {
  it('contratado suma solo líneas vigentes; cobrado solo pagos POSTED', () => {
    expect(
      contracted([
        { amount: 1_000_000n },
        { amount: -100_000n },
        { amount: 50_000n, removedAt: now },
      ]),
    ).toBe(900_000n)
    expect(
      collected([
        { amount: 300_000n, status: 'POSTED' },
        { amount: 200_000n, status: 'REVERSED' },
      ]),
    ).toBe(300_000n)
  })

  it('el cobrado resta devoluciones POSTED; el disponible de un pago es su importe menos sus devoluciones', () => {
    const payments = [{ amount: 200_000n, status: 'POSTED' as const }]
    const refunds = [
      { amount: 50_000n, status: 'POSTED' as const },
      { amount: 30_000n, status: 'VOIDED' as const },
    ]
    expect(collected(payments, refunds)).toBe(150_000n)
    expect(refundAvailable(payments[0]!, refunds)).toBe(150_000n)
    expect(refundAvailable({ amount: 200_000n, status: 'REVERSED' }, [])).toBe(0n)
  })

  it('exigible = contratado; en CANCELLED, el cargo (D-16)', () => {
    expect(
      balanceOf({
        status: 'CONFIRMED',
        cancellationChargeAmount: null,
        contracted: 1_500_000n,
        collected: 400_000n,
      }),
    ).toEqual({
      contracted: 1_500_000n,
      collected: 400_000n,
      exigible: 1_500_000n,
      pending: 1_100_000n,
      credit: 0n,
    })
    expect(
      balanceOf({
        status: 'CANCELLED',
        cancellationChargeAmount: 200_000n,
        contracted: 1_500_000n,
        collected: 500_000n,
      }),
    ).toEqual({
      contracted: 1_500_000n,
      collected: 500_000n,
      exigible: 200_000n,
      pending: 0n,
      credit: 300_000n,
    })
    expect(
      balanceOf({
        status: 'CANCELLED',
        cancellationChargeAmount: null,
        contracted: 1_500_000n,
        collected: 0n,
      }).exigible,
    ).toBe(0n)
  })
})

describe('anticipo mínimo (decisión 5)', () => {
  it('la regla del salón gana; si no, la de Settings', () => {
    expect(
      depositRuleFor({ depositRuleType: 'FIXED', depositRuleValue: 100_000n }, settings),
    ).toEqual({ type: 'FIXED', value: 100_000n })
    expect(depositRuleFor({ depositRuleType: null, depositRuleValue: null }, settings)).toEqual({
      type: 'PERCENT',
      value: 3000n,
    })
  })

  it('PERCENT con applyBps; FIXED topado al contratado; contratado 0 → null', () => {
    expect(minDeposit({ type: 'PERCENT', value: 3000n }, 1_500_000n)).toBe(450_000n)
    expect(minDeposit({ type: 'PERCENT', value: 3333n }, 100n)).toBe(33n)
    expect(minDeposit({ type: 'FIXED', value: 2_000_000n }, 1_500_000n)).toBe(1_500_000n)
    expect(minDeposit({ type: 'FIXED', value: 100_000n }, 1_500_000n)).toBe(100_000n)
    expect(minDeposit({ type: 'PERCENT', value: 3000n }, 0n)).toBeNull()
  })
})

describe('indicadores (§3.4, decisiones 2, 7, 10)', () => {
  const base = {
    eventDate: '2030-03-20',
    settlementDaysBefore: 7,
    today: '2030-03-10',
    now,
    inReview: 0n,
  }
  const bal = (status: 'HOLD' | 'CONFIRMED', got: bigint) =>
    balanceOf({ status, cancellationChargeAmount: null, contracted: 1_500_000n, collected: got })

  it('confirmado sin el anticipo (aun por excepción) → anticipoInsuficiente', () => {
    const r = indicators({
      ...base,
      status: 'CONFIRMED',
      holdExpiresAt: null,
      balance: bal('CONFIRMED', 0n),
      minDeposit: 450_000n,
    })
    expect(r).toMatchObject({ sinPagos: true, conAnticipo: false, anticipoInsuficiente: true })
    const ok = indicators({
      ...base,
      status: 'CONFIRMED',
      holdExpiresAt: null,
      balance: bal('CONFIRMED', 450_000n),
      minDeposit: 450_000n,
    })
    expect(ok).toMatchObject({ conAnticipo: true, anticipoInsuficiente: false })
  })

  it('HOLD vencido con cobrado > 0 → apartadoVencidoConAbono; sin cobro, no', () => {
    const due = new Date(now.getTime() - 1_000)
    expect(
      indicators({
        ...base,
        status: 'HOLD',
        holdExpiresAt: due,
        balance: bal('HOLD', 1n),
        minDeposit: 450_000n,
      }).apartadoVencidoConAbono,
    ).toBe(true)
    expect(
      indicators({
        ...base,
        status: 'HOLD',
        holdExpiresAt: due,
        balance: bal('HOLD', 0n),
        minDeposit: 450_000n,
      }).apartadoVencidoConAbono,
    ).toBe(false)
  })

  it('liquidar antes de eventDate − N; vencida solo pasada esa fecha con pendiente', () => {
    const r = indicators({
      ...base,
      status: 'CONFIRMED',
      holdExpiresAt: null,
      balance: bal('CONFIRMED', 450_000n),
      minDeposit: 450_000n,
    })
    expect(r).toMatchObject({ settleBy: '2030-03-13', liquidacionVencida: false })
    const late = indicators({
      ...base,
      today: '2030-03-14',
      status: 'CONFIRMED',
      holdExpiresAt: null,
      balance: bal('CONFIRMED', 450_000n),
      minDeposit: 450_000n,
    })
    expect(late.liquidacionVencida).toBe(true)
    const paid = indicators({
      ...base,
      today: '2030-03-14',
      status: 'CONFIRMED',
      holdExpiresAt: null,
      balance: bal('CONFIRMED', 1_500_000n),
      minDeposit: 450_000n,
    })
    expect(paid).toMatchObject({ liquidacionVencida: false, liquidado: true })
  })
})

describe('isExpirable (D-14 con cobrado > 0, decisión 2)', () => {
  const due = new Date(now.getTime() - 1)
  it('HOLD vencido sin cobro → sí; con cobro, vigente u otro estado → no', () => {
    expect(
      isExpirable({
        status: 'HOLD',
        holdExpiresAt: due,
        collected: 0n,
        inReview: 0n,
        guaranteeInPlay: false,
        now,
      }),
    ).toBe(true)
    expect(
      isExpirable({
        status: 'HOLD',
        holdExpiresAt: due,
        collected: 1n,
        inReview: 0n,
        guaranteeInPlay: false,
        now,
      }),
    ).toBe(false)
    expect(
      isExpirable({
        status: 'HOLD',
        holdExpiresAt: new Date(now.getTime() + 1),
        collected: 0n,
        inReview: 0n,
        guaranteeInPlay: false,
        now,
      }),
    ).toBe(false)
    expect(
      isExpirable({
        status: 'CONFIRMED',
        holdExpiresAt: null,
        collected: 0n,
        inReview: 0n,
        guaranteeInPlay: false,
        now,
      }),
    ).toBe(false)
  })

  it('V6a: un abono en revisión impide expirar aunque el cobrado sea 0 (decisión 5)', () => {
    const due = new Date(now.getTime() - 1)
    expect(
      isExpirable({
        status: 'HOLD',
        holdExpiresAt: due,
        collected: 0n,
        inReview: 1n,
        guaranteeInPlay: false,
        now,
      }),
    ).toBe(false)
    expect(
      isExpirable({
        status: 'HOLD',
        holdExpiresAt: due,
        collected: 0n,
        inReview: 0n,
        guaranteeInPlay: false,
        now,
      }),
    ).toBe(true)
  })
})

describe('isExpirable con garantía (D-38)', () => {
  it('una garantía en juego impide expirar', () => {
    const base = {
      status: 'HOLD',
      holdExpiresAt: new Date(now.getTime() - 1),
      collected: 0n,
      inReview: 0n,
      now,
    } as const
    expect(isExpirable({ ...base, guaranteeInPlay: true })).toBe(false)
    expect(isExpirable({ ...base, guaranteeInPlay: false })).toBe(true)
  })
})

describe('abonos en revisión (V6a)', () => {
  it('reviewAmount suma solo los PENDING_REVIEW y nunca entra al cobrado', () => {
    const payments = [
      { amount: 100_000n, status: 'POSTED' as const },
      { amount: 250_000n, status: 'PENDING_REVIEW' as const },
      { amount: 70_000n, status: 'REJECTED' as const },
      { amount: 30_000n, status: 'REVERSED' as const },
    ]
    expect(reviewAmount(payments)).toBe(250_000n)
    expect(collected(payments)).toBe(100_000n)
    expect(refundAvailable({ amount: 250_000n, status: 'PENDING_REVIEW' }, [])).toBe(0n)
    expect(refundAvailable({ amount: 70_000n, status: 'REJECTED' }, [])).toBe(0n)
  })

  it('apartadoVencidoEnRevision: HOLD vencido, dinero solo en revisión y cobrado 0', () => {
    const due = new Date(now.getTime() - 1)
    const base = {
      eventDate: '2030-03-20',
      settlementDaysBefore: 7,
      today: '2030-03-10',
      now,
      minDeposit: 450_000n,
    }
    const hold = (collectedNow: bigint) =>
      balanceOf({
        status: 'HOLD',
        cancellationChargeAmount: null,
        contracted: 1_500_000n,
        collected: collectedNow,
      })
    expect(
      indicators({ ...base, status: 'HOLD', holdExpiresAt: due, balance: hold(0n), inReview: 100n })
        .apartadoVencidoEnRevision,
    ).toBe(true)
    expect(
      indicators({ ...base, status: 'HOLD', holdExpiresAt: due, balance: hold(0n), inReview: 0n })
        .apartadoVencidoEnRevision,
    ).toBe(false)
    expect(
      indicators({ ...base, status: 'HOLD', holdExpiresAt: due, balance: hold(1n), inReview: 100n })
        .apartadoVencidoEnRevision,
    ).toBe(false)
    expect(
      indicators({
        ...base,
        status: 'HOLD',
        holdExpiresAt: new Date(now.getTime() + 1),
        balance: hold(0n),
        inReview: 100n,
      }).apartadoVencidoEnRevision,
    ).toBe(false)
  })
})
