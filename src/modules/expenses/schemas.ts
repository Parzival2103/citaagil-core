import { z } from 'zod'
import type { ExpenseCategory } from '@/modules/reports/domain/cash'
import { localDateSchema } from '@/modules/events/schemas'
import { idempotencyKeySchema, reasonSchema } from '@/modules/scheduling/schemas'

const expenseCategorySchema = z.enum([
  'STAFF',
  'EVENT_SUPPLIERS',
  'MAINTENANCE',
  'UTILITIES',
  'SUPPLIES',
  'RENT',
  'ADVERTISING',
  'OTHER',
] satisfies readonly [ExpenseCategory, ...ExpenseCategory[]])

export const registerExpenseSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  amount: z.string().trim().min(1, 'Escribe el importe'),
  category: expenseCategorySchema,
  method: z.enum(['CASH', 'TRANSFER', 'OTHER'], { message: 'Elige un método' }),
  spentOn: localDateSchema.optional(),
  concept: z
    .string()
    .trim()
    .min(1, 'Escribe el concepto')
    .max(160, 'El concepto no puede pasar de 160 caracteres'),
  supplierName: z
    .string()
    .trim()
    .max(120, 'El proveedor no puede pasar de 120 caracteres')
    .optional()
    .transform((v) => v || undefined),
  note: z
    .string()
    .trim()
    .max(500, 'La nota no puede pasar de 500 caracteres')
    .optional()
    .transform((v) => v || undefined),
  venueId: z.string().min(1).optional(),
  eventId: z.string().min(1).optional(),
})

export type RegisterExpenseInput = z.input<typeof registerExpenseSchema>

export const voidExpenseSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
})

export type VoidExpenseInput = z.input<typeof voidExpenseSchema>
