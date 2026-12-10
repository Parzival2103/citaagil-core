import { z } from 'zod'
import { ValidationError } from '@/lib/errors'
import { parseMoney, type Cents } from '@/lib/money'
import { localDateSchema } from '@/modules/events/schemas'
import { idempotencyKeySchema, parseInput, reasonSchema } from '@/modules/scheduling/schemas'
import { requiresProof } from './domain/review'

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
  /** Decisión 11: el comprobante ya subido (paso 1). Transferencia y «depósito u otro» lo exigen. */
  proofId: z
    .string()
    .trim()
    .max(64, 'El comprobante no es válido')
    .optional()
    // Vacío = ausente: el efectivo no manda comprobante (decisión 13) y el resto lo exige abajo.
    .transform((value) => value || undefined),
  /** D-38: garantía de daños que entrega junto con el abono. */
  guaranteeAmount: z.string().trim().optional(),
})
export type PaymentInput = z.input<typeof paymentInputSchema>

export type PaymentDraft = {
  amount: Cents
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  paidOn: string | null
  reference: string | null
  note: string | null
  proofId: string | null
  /** Solo existe cuando viene: así no cambia el hash de lo ya registrado (I-11). */
  guaranteeAmount?: Cents
}

/** `parseMoney` con el error puesto en el campo que se capturó. */
export function parseMoneyAt(text: string, field: string): Cents {
  try {
    return parseMoney(text)
  } catch (err) {
    if (err instanceof ValidationError) throw new ValidationError(err.message, field)
    throw err
  }
}

/** Importe en centavos (> 0) y campos opcionales normalizados; se usa también en el hash idempotente. */
export function toPaymentDraft(
  raw: PaymentInput,
  opts?: { skipProof?: boolean; proofMessage?: string },
): PaymentDraft {
  const input = parseInput(paymentInputSchema, raw)
  const amount = parseMoney(input.amount)
  if (amount <= 0n) throw new ValidationError('El importe debe ser mayor que cero', 'amount')
  // Decisión 13: el efectivo no lleva comprobante; si llega uno, se ignora. Starter tampoco exige
  // comprobante: la cuenta corta cobra al momento.
  const proofId = opts?.skipProof || !requiresProof(input.method) ? null : (input.proofId ?? null)
  if (!opts?.skipProof && requiresProof(input.method) && !proofId) {
    throw new ValidationError(opts?.proofMessage ?? 'Adjunta el comprobante del abono', 'proofId')
  }
  const guaranteeAmount = input.guaranteeAmount
    ? parseMoneyAt(input.guaranteeAmount, 'guaranteeAmount')
    : null
  if (guaranteeAmount !== null && guaranteeAmount <= 0n) {
    throw new ValidationError(
      'El importe de la garantía debe ser mayor que cero',
      'guaranteeAmount',
    )
  }
  return {
    ...(guaranteeAmount === null ? {} : { guaranteeAmount }),
    amount,
    method: input.method,
    paidOn: input.paidOn ?? null,
    reference: input.reference || null,
    note: input.note || null,
    proofId,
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

export const acceptPaymentSchema = z.object({ idempotencyKey: idempotencyKeySchema })
export type AcceptPaymentInput = z.input<typeof acceptPaymentSchema>

export const rejectPaymentSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
})
export type RejectPaymentInput = z.input<typeof rejectPaymentSchema>
