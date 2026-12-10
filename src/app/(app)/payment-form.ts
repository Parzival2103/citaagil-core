import type { PaymentInput } from '@/modules/payments/schemas'

type Field = 'amount' | 'method' | 'paidOn' | 'reference' | 'note' | 'proofId' | 'guaranteeAmount'

/** `pay` + campo produce `payAmount`, `payMethod`, …; sin prefijo, el nombre del campo. */
export function paymentFieldName(prefix: '' | 'pay', field: Field): string {
  return prefix ? `${prefix}${field[0]!.toUpperCase()}${field.slice(1)}` : field
}

/** Lee los campos de `PaymentFields`. Con `prefix = 'pay'` (formularios combinados) son `payAmount`… */
export function readPaymentFields(fd: FormData, prefix: '' | 'pay' = ''): PaymentInput {
  const text = (field: Field) => String(fd.get(paymentFieldName(prefix, field)) ?? '').trim()
  return {
    amount: text('amount'),
    method: text('method') as PaymentInput['method'],
    ...(text('paidOn') ? { paidOn: text('paidOn') } : {}),
    ...(text('reference') ? { reference: text('reference') } : {}),
    ...(text('note') ? { note: text('note') } : {}),
    ...(text('proofId') ? { proofId: text('proofId') } : {}),
    ...(text('guaranteeAmount') ? { guaranteeAmount: text('guaranteeAmount') } : {}),
  }
}
