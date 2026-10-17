import type { PaymentInput } from '@/modules/payments/schemas'

type Field = 'amount' | 'method' | 'paidOn' | 'reference' | 'note'

/** Lee los campos de `PaymentFields`. Con `prefix = 'pay'` (formularios combinados) son `payAmount`… */
export function readPaymentFields(fd: FormData, prefix: '' | 'pay' = ''): PaymentInput {
  const name = (field: Field) =>
    prefix ? `${prefix}${field[0]!.toUpperCase()}${field.slice(1)}` : field
  const text = (field: Field) => String(fd.get(name(field)) ?? '').trim()
  return {
    amount: text('amount'),
    method: text('method') as PaymentInput['method'],
    ...(text('paidOn') ? { paidOn: text('paidOn') } : {}),
    ...(text('reference') ? { reference: text('reference') } : {}),
    ...(text('note') ? { note: text('note') } : {}),
  }
}
