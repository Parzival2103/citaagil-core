import { z } from 'zod'
import { parseMoney } from '@/lib/money'

export const catalogItemSchema = z.object({
  name: z.string().trim().min(2).max(120),
  price: z.string().transform((s) => parseMoney(s)),
})
export type CatalogItemInput = z.input<typeof catalogItemSchema>
