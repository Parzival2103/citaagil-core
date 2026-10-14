import { z } from 'zod'

export const pipelineStages = [
  'CONTACTADO',
  'COTIZADO',
  'SEGUIMIENTO',
  'GANADO',
  'PERDIDO',
] as const

export const customerInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^\d{10}$/, 'Teléfono a 10 dígitos'),
  email: z.string().trim().email().optional(),
  origin: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(2000).optional(),
})
export type CustomerInput = z.input<typeof customerInputSchema>

export const customerUpdateSchema = customerInputSchema.extend({
  pipelineStage: z.enum(pipelineStages),
})
export type CustomerUpdateInput = z.input<typeof customerUpdateSchema>
