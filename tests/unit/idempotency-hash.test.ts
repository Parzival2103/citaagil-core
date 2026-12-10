import { expect, test } from 'vitest'
import { hashRequest } from '@citaagil/platform/idempotency'

test('hash estable ante orden de claves y bigint', () => {
  expect(hashRequest({ b: 1n, a: 'x' })).toBe(hashRequest({ a: 'x', b: 1n }))
  expect(hashRequest({ amount: 100n })).not.toBe(hashRequest({ amount: 101n }))
})
