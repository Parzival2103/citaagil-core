import { describe, expect, it } from 'vitest'
import { isRetryableTxError } from '@/lib/pg-error'

describe('isRetryableTxError (§5.4)', () => {
  it('pg directo: 40P01 y 40001 sí; 23P01, 23505 y otros no', () => {
    expect(isRetryableTxError({ code: '40P01' })).toBe(true)
    expect(isRetryableTxError({ code: '40001' })).toBe(true)
    expect(isRetryableTxError({ code: '23P01' })).toBe(false)
    expect(isRetryableTxError({ code: '23505' })).toBe(false)
    expect(isRetryableTxError(new Error('x'))).toBe(false)
    expect(isRetryableTxError(null)).toBe(false)
  })

  it('Prisma: P2010 con SQLSTATE 40P01 dentro, y P2034 (conflicto de escritura o deadlock)', () => {
    expect(
      isRetryableTxError({
        clientVersion: '7.10.0',
        code: 'P2010',
        meta: { driverAdapterError: { cause: { originalCode: '40P01' } } },
      }),
    ).toBe(true)
    expect(isRetryableTxError({ clientVersion: '7.10.0', code: 'P2034' })).toBe(true)
    expect(
      isRetryableTxError({
        clientVersion: '7.10.0',
        code: 'P2010',
        meta: { driverAdapterError: { cause: { originalCode: '23P01' } } },
      }),
    ).toBe(false)
  })
})
