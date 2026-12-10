import { z } from 'zod'
import { localDateSchema } from '@/modules/events/schemas'
import { paymentInputSchema } from '@/modules/payments/schemas'
import { idempotencyKeySchema, reasonSchema } from '@/modules/scheduling/schemas'

/** La garantía sola se captura con los mismos campos que un abono. */
export const receiveGuaranteeSchema = paymentInputSchema
  .omit({ guaranteeAmount: true })
  .extend({ idempotencyKey: idempotencyKeySchema })
export type ReceiveGuaranteeInput = z.input<typeof receiveGuaranteeSchema>

export const acceptGuaranteeSchema = z.object({ idempotencyKey: idempotencyKeySchema })
export type AcceptGuaranteeInput = z.input<typeof acceptGuaranteeSchema>

export const reasonedGuaranteeSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
})
export type ReasonedGuaranteeInput = z.input<typeof reasonedGuaranteeSchema>

export const settleGuaranteeSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  /** Importe que se queda el salón; «0» es devolver completa. */
  retained: z.string().trim().min(1, 'Escribe el importe retenido'),
  method: z.enum(['CASH', 'TRANSFER', 'OTHER'], { message: 'Elige un método' }).optional(),
  reason: z.string().trim().max(500, 'El motivo no puede pasar de 500 caracteres').optional(),
  settledOn: localDateSchema.optional(),
})
export type SettleGuaranteeInput = z.input<typeof settleGuaranteeSchema>
