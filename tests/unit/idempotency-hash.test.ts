import { expect, test } from 'vitest'
import { hashRequest } from '@/lib/idempotency'
test('hash estable ante orden de claves y bigint', () => {
  expect(hashRequest({ b: 1n, a: 'x' })).toBe(hashRequest({ a: 'x', b: 1n }))
  expect(hashRequest({ amount: 100n })).not.toBe(hashRequest({ amount: 101n }))
  expect(hashRequest({ d: new Date('2026-01-01T00:00:00Z') })).toBe(
    hashRequest({ d: '2026-01-01T00:00:00.000Z' }),
  )
})
