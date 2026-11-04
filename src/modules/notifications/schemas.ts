import { z } from 'zod'
import { idempotencyKeySchema } from '@/modules/scheduling/schemas'
import { TEMPLATE_KEYS } from './domain/templates'

export const retryMessageSchema = z.object({ idempotencyKey: idempotencyKeySchema })
export type RetryMessageInput = z.input<typeof retryMessageSchema>

/** §8.1: conciliar un incierto. "Confirmar enviado" pide una nota como evidencia. */
export const reconcileMessageSchema = z
  .object({
    idempotencyKey: idempotencyKeySchema,
    action: z.enum(['confirmSent', 'resendAsNew']),
    note: z.string().trim().max(500, 'La nota no puede pasar de 500 caracteres').optional(),
  })
  .refine((v) => v.action !== 'confirmSent' || (v.note?.length ?? 0) >= 3, {
    message: 'Escribe cómo confirmaste el envío (mínimo 3 caracteres)',
    path: ['note'],
  })
export type ReconcileMessageInput = z.input<typeof reconcileMessageSchema>

export const updateMessageTemplateSchema = z.object({
  key: z.enum(TEMPLATE_KEYS),
  body: z
    .string()
    .trim()
    .min(1, 'Escribe el texto del aviso')
    .max(1000, 'El aviso no puede pasar de 1000 caracteres'),
  recipients: z.enum(['STAFF', 'CUSTOMER', 'BOTH']),
  enabled: z.boolean(),
})
export type UpdateMessageTemplateInput = z.input<typeof updateMessageTemplateSchema>
