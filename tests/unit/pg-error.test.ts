import { describe, expect, it } from 'vitest'
import { pgErrorCode } from '@/lib/pg-error'

describe('pgErrorCode', () => {
  it('lee el SQLSTATE de un error de pg', () => {
    expect(pgErrorCode({ code: '23P01', message: 'conflicting key value' })).toBe('23P01')
  })
  it('lee el SQLSTATE original de un error de consulta cruda de Prisma (P2010)', () => {
    const prismaError = {
      code: 'P2010',
      clientVersion: '7.10.0',
      meta: { driverAdapterError: { cause: { originalCode: '23P01', kind: 'postgres' } } },
    }
    expect(pgErrorCode(prismaError)).toBe('23P01')
  })
  it('no confunde un código de Prisma con un SQLSTATE', () => {
    expect(pgErrorCode({ code: 'P2002', clientVersion: '7.10.0', meta: {} })).toBeUndefined()
  })
  it('devuelve undefined para cualquier otra cosa', () => {
    expect(pgErrorCode(null)).toBeUndefined()
    expect(pgErrorCode(new Error('x'))).toBeUndefined()
    expect(pgErrorCode('23P01')).toBeUndefined()
  })
})
