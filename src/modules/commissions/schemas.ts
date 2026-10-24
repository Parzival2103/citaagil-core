import { z } from 'zod'
import { ValidationError } from '@/lib/errors'
import { parseMoney, type Cents } from '@/lib/money'
import { localDateSchema } from '@/modules/events/schemas'
import { idempotencyKeySchema, reasonSchema } from '@/modules/scheduling/schemas'

function parseSignedMoney(raw: string): Cents {
  const trimmed = raw.trim()
  const negative = trimmed.startsWith('-')
  const body = (negative ? trimmed.slice(1) : trimmed).trim()
  if (!body) throw new ValidationError('Escribe el importe', 'amount')
  try {
    const cents = parseMoney(body)
    return negative ? -cents : cents
  } catch {
    throw new ValidationError('Importe inválido', 'amount')
  }
}

export const adjustCommissionSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  beneficiaryUserId: z.string().min(1, 'Elige un beneficiario'),
  amount: z
    .string()
    .trim()
    .min(1, 'Escribe el importe')
    .transform((s) => parseSignedMoney(s)),
  reason: reasonSchema,
})

export type AdjustCommissionInput = z.input<typeof adjustCommissionSchema>

export const payCommissionSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  beneficiaryUserId: z.string().min(1, 'Elige un beneficiario'),
  amount: z
    .string()
    .trim()
    .min(1, 'Escribe el importe')
    .transform((s) => parseMoney(s)),
  method: z.enum(['CASH', 'TRANSFER', 'OTHER'], { message: 'Elige un método' }),
  paidOn: localDateSchema.optional(),
  note: z
    .string()
    .trim()
    .max(500, 'La nota no puede pasar de 500 caracteres')
    .optional()
    .transform((v) => v || undefined),
})

export type PayCommissionInput = z.input<typeof payCommissionSchema>

export const voidCommissionPaymentSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
})

export type VoidCommissionPaymentInput = z.input<typeof voidCommissionPaymentSchema>
