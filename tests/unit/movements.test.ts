import { describe, expect, it } from 'vitest'
import { localToInstant } from '@/lib/time'
import {
  assertCanRefund,
  assertCanRegisterPayment,
  lineChangePolicy,
  paymentAvailability,
  resolveEffectiveDate,
} from '@/modules/payments/domain/movements'

/** Devuelve el error lanzado (o null) para compararlo con `toMatchObject`. */
function thrown(fn: () => unknown): unknown {
  try {
    fn()
  } catch (e) {
    return e
  }
  return null
}

const TZ = 'America/Tijuana'
const now = new Date('2030-03-10T20:00:00Z') // 13:00 en Tijuana (PDT)

describe('abonar según estado y rol (§3.4, D-15, decisión 3)', () => {
  it('HOLD vigente, CONFIRMED y COMPLETED: todos', () => {
    for (const status of ['HOLD', 'CONFIRMED', 'COMPLETED'] as const) {
      expect(paymentAvailability({ role: 'SELLER', status, holdExpired: false })).toEqual({
        allowed: true,
      })
    }
  })

  it('HOLD vencido: V pide a un administrador; P/A usan Extender y abonar', () => {
    expect(
      paymentAvailability({ role: 'SELLER', status: 'HOLD', holdExpired: true }),
    ).toMatchObject({
      allowed: false,
      code: 'HOLD_EXPIRED_ADMIN_REQUIRED',
    })
    expect(paymentAvailability({ role: 'ADMIN', status: 'HOLD', holdExpired: true })).toMatchObject(
      {
        allowed: false,
        code: 'HOLD_EXPIRED_USE_EXTEND',
      },
    )
  })

  it('DRAFT, QUOTED y EXPIRED: se aparta y abona en un paso', () => {
    for (const status of ['DRAFT', 'QUOTED', 'EXPIRED'] as const) {
      expect(paymentAvailability({ role: 'OWNER', status, holdExpired: false })).toMatchObject({
        allowed: false,
        code: 'PAYMENT_NOT_ALLOWED_IN_STATE',
      })
    }
  })

  it('CANCELLED: solo P/A y hasta el cargo pendiente', () => {
    expect(
      thrown(() =>
        assertCanRegisterPayment({
          role: 'SELLER',
          status: 'CANCELLED',
          holdExpired: false,
          amount: 1n,
          pending: 100n,
        }),
      ),
    ).toMatchObject({ code: 'FORBIDDEN' })
    expect(
      thrown(() =>
        assertCanRegisterPayment({
          role: 'ADMIN',
          status: 'CANCELLED',
          holdExpired: false,
          amount: 101n,
          pending: 100n,
        }),
      ),
    ).toMatchObject({ code: 'AMOUNT_EXCEEDS_PENDING', field: 'amount' })
    expect(
      thrown(() =>
        assertCanRegisterPayment({
          role: 'ADMIN',
          status: 'CANCELLED',
          holdExpired: false,
          amount: 100n,
          pending: 100n,
        }),
      ),
    ).toBeNull()
  })
})

describe('fecha efectiva (decisión 6)', () => {
  it('hoy (o sin fecha) → la hora real', () => {
    expect(resolveEffectiveDate({ role: 'SELLER', date: null, timeZone: TZ, now })).toEqual(now)
    expect(resolveEffectiveDate({ role: 'SELLER', date: '2030-03-10', timeZone: TZ, now })).toEqual(
      now,
    )
  })

  it('día pasado: P/A sí (12:00 locales); V no', () => {
    expect(resolveEffectiveDate({ role: 'ADMIN', date: '2030-03-01', timeZone: TZ, now })).toEqual(
      localToInstant('2030-03-01', '12:00', TZ),
    )
    expect(
      thrown(() => resolveEffectiveDate({ role: 'SELLER', date: '2030-03-01', timeZone: TZ, now })),
    ).toMatchObject({
      code: 'PAID_AT_INVALID',
      field: 'paidOn',
    })
  })

  it('día futuro: nadie', () => {
    expect(
      thrown(() => resolveEffectiveDate({ role: 'OWNER', date: '2030-03-11', timeZone: TZ, now })),
    ).toMatchObject({
      code: 'PAID_AT_INVALID',
    })
  })
})

describe('devolver según estado (§3.4)', () => {
  it('se devuelve donde puede haber dinero; no en borrador ni cotizado', () => {
    for (const status of ['HOLD', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'EXPIRED'] as const) {
      expect(thrown(() => assertCanRefund(status))).toBeNull()
    }
    for (const status of ['DRAFT', 'QUOTED'] as const) {
      expect(thrown(() => assertCanRefund(status))).toMatchObject({
        code: 'REFUND_NOT_ALLOWED_IN_STATE',
      })
    }
  })
})

describe('cambiar líneas según §4.3 y D-26', () => {
  it('borrador, cotizado y apartado sin pagos: todos, sin motivo', () => {
    for (const status of ['DRAFT', 'QUOTED', 'HOLD'] as const) {
      for (const action of ['add', 'remove'] as const) {
        expect(lineChangePolicy({ role: 'SELLER', status, collected: 0n, action })).toEqual({
          allowed: true,
          reasonToRemove: false,
          catalogOnly: false,
        })
      }
    }
  })

  it('con abono: el vendedor agrega del catálogo y no quita; P/A sí, con motivo al quitar', () => {
    expect(
      lineChangePolicy({ role: 'SELLER', status: 'HOLD', collected: 1n, action: 'add' }),
    ).toEqual({
      allowed: true,
      reasonToRemove: false,
      catalogOnly: true,
    })
    expect(
      lineChangePolicy({ role: 'SELLER', status: 'CONFIRMED', collected: 1n, action: 'add' }),
    ).toEqual({
      allowed: true,
      reasonToRemove: false,
      catalogOnly: true,
    })
    expect(
      lineChangePolicy({ role: 'SELLER', status: 'HOLD', collected: 1n, action: 'remove' }),
    ).toMatchObject({
      allowed: false,
      code: 'FORBIDDEN',
    })
    expect(
      lineChangePolicy({ role: 'ADMIN', status: 'HOLD', collected: 1n, action: 'remove' }),
    ).toEqual({
      allowed: true,
      reasonToRemove: true,
      catalogOnly: false,
    })
  })

  it('confirmado sin abono: solo P/A, con motivo al quitar', () => {
    expect(
      lineChangePolicy({ role: 'OWNER', status: 'CONFIRMED', collected: 0n, action: 'add' }),
    ).toEqual({
      allowed: true,
      reasonToRemove: true,
      catalogOnly: false,
    })
    expect(
      lineChangePolicy({ role: 'SELLER', status: 'CONFIRMED', collected: 0n, action: 'add' }),
    ).toMatchObject({
      allowed: false,
      code: 'FORBIDDEN',
    })
  })

  it('realizado, cancelado y vencido: nadie', () => {
    for (const status of ['COMPLETED', 'CANCELLED', 'EXPIRED'] as const) {
      expect(
        lineChangePolicy({ role: 'OWNER', status, collected: 0n, action: 'add' }),
      ).toMatchObject({
        allowed: false,
        code: 'VALIDATION',
      })
    }
  })
})
