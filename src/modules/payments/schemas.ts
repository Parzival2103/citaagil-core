import { z } from 'zod'
import { ValidationError } from '@/lib/errors'
import { parseMoney, type Cents } from '@/lib/money'
import { localDateSchema } from '@/modules/events/schemas'
import { idempotencyKeySchema, parseInput, reasonSchema } from '@/modules/scheduling/schemas'

export const paymentInputSchema = z.object({
  amount: z.string().trim().min(1, 'Escribe el importe'),
  method: z.enum(['CASH', 'TRANSFER', 'OTHER'], { message: 'Elige un método' }),
  paidOn: localDateSchema.optional(),
  reference: z
    .string()
    .trim()
    .max(120, 'La referencia no puede pasar de 120 caracteres')
    .optional(),
  note: z.string().trim().max(500, 'La nota no puede pasar de 500 caracteres').optional(),
})
export type PaymentInput = z.input<typeof paymentInputSchema>

export type PaymentDraft = {
  amount: Cents
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  paidOn: string | null
  reference: string | null
  note: string | null
}

/** Importe en centavos (> 0) y campos opcionales normalizados; se usa también en el hash idempotente. */
export function toPaymentDraft(raw: PaymentInput): PaymentDraft {
  const input = parseInput(paymentInputSchema, raw)
  const amount = parseMoney(input.amount)
  if (amount <= 0n) throw new ValidationError('El importe debe ser mayor que cero', 'amount')
  return {
    amount,
    method: input.method,
    paidOn: input.paidOn ?? null,
    reference: input.reference || null,
    note: input.note || null,
  }
}

export const registerPaymentSchema = paymentInputSchema.extend({
  idempotencyKey: idempotencyKeySchema,
})
export type RegisterPaymentInput = z.input<typeof registerPaymentSchema>

export const reversePaymentSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
})
export type ReversePaymentInput = z.input<typeof reversePaymentSchema>

export const registerRefundSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  amount: z.string().trim().min(1, 'Escribe el importe'),
  method: z.enum(['CASH', 'TRANSFER', 'OTHER'], { message: 'Elige un método' }),
  refundedOn: localDateSchema.optional(),
  reason: reasonSchema,
})
export type RegisterRefundInput = z.input<typeof registerRefundSchema>

export const voidRefundSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
})
export type VoidRefundInput = z.input<typeof voidRefundSchema>
