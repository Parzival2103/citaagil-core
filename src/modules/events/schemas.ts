import { z } from 'zod'

export const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida')

export const updateNonMonetarySchema = z.object({
  interestDate: localDateSchema.optional(),
  startLocal: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable()
    .optional(),
  endLocal: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable()
    .optional(),
  endsNextDay: z.boolean().optional(),
  attendees: z.number().int().min(0).max(100_000).nullable().optional(),
  type: z.string().trim().max(60).nullable().optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
})
export type UpdateNonMonetaryInput = z.input<typeof updateNonMonetarySchema>

export const changeSellerSchema = z.object({
  sellerId: z.string().min(1),
  reason: z.string().trim().min(3).max(500),
})
export type ChangeSellerInput = z.input<typeof changeSellerSchema>

export const cancelEventSchema = z.object({
  reason: z.string().trim().min(3).max(500),
})
export type CancelEventInput = z.input<typeof cancelEventSchema>
