import { expect, test } from 'vitest'
import { hashRequest } from '@/lib/idempotency'
import { toPaymentDraft } from '@/modules/payments/schemas'

test('un abono sin garantía conserva el hash de siempre (D-38, I-11)', () => {
  const draft = toPaymentDraft({ amount: '100', method: 'CASH', guaranteeAmount: '' })
  expect('guaranteeAmount' in draft).toBe(false)
  expect(hashRequest({ eventId: 'e1', ...draft })).toBe(
    '5ddf9d2c2b23a97106f9cda1f15600c94e5e69a2af0ae01a6a81203e9088789b',
  )
})
test('hash estable ante orden de claves y bigint', () => {
  expect(hashRequest({ b: 1n, a: 'x' })).toBe(hashRequest({ a: 'x', b: 1n }))
  expect(hashRequest({ amount: 100n })).not.toBe(hashRequest({ amount: 101n }))
  expect(hashRequest({ d: new Date('2026-01-01T00:00:00Z') })).toBe(
    hashRequest({ d: '2026-01-01T00:00:00.000Z' }),
  )
})
