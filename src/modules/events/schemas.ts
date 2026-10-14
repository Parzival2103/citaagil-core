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

export const newCustomerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^\d{10}$/, 'Teléfono a 10 dígitos'),
})

export const createDraftSchema = z
  .object({
    customerId: z.string().min(1).optional(),
    newCustomer: newCustomerSchema.optional(),
    venueId: z.string().min(1).optional(),
    interestDate: localDateSchema,
    confirmDuplicate: z.boolean().default(false),
  })
  .refine((v) => Boolean(v.customerId) !== Boolean(v.newCustomer), {
    message: 'Indica un cliente existente o uno nuevo, no ambos',
    path: ['customerId'],
  })
export type CreateDraftInput = z.input<typeof createDraftSchema>

export const addLineSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('PACKAGE'),
    sourceId: z.string().min(1),
    quantity: z.number().int().min(1).max(10_000).default(1),
  }),
  z.object({
    kind: z.literal('SERVICE'),
    sourceId: z.string().min(1),
    quantity: z.number().int().min(1).max(10_000).default(1),
  }),
  z.object({
    kind: z.literal('BASE'),
    description: z.string().trim().min(1).max(200),
    unitAmount: z.string(),
    quantity: z.number().int().min(1).max(10_000).default(1),
  }),
  z.object({
    kind: z.literal('DISCOUNT'),
    description: z.string().trim().min(1).max(200),
    amount: z.string(),
  }),
])
export type AddLineInput = z.input<typeof addLineSchema>
