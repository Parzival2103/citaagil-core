import { z } from 'zod'
import { ValidationError } from '@/lib/errors'
import { localDateSchema } from '@/modules/events/schemas'

const timeSchema = z.string().regex(/^\d{2}:\d{2}$/, 'Hora inválida (HH:mm)')
export const reasonSchema = z
  .string()
  .trim()
  .min(3, 'Escribe el motivo (mínimo 3 caracteres)')
  .max(500, 'El motivo no puede pasar de 500 caracteres')

/** La genera el cliente al abrir el formulario (§5.5). */
export const idempotencyKeySchema = z.uuid('Clave de operación inválida; recarga la página')

/** Horario: solo se usa si el salón es TIME_RANGE (ver `slotTimesFor`). */
const slotTimesSchema = z.object({
  startLocal: timeSchema.optional(),
  endLocal: timeSchema.optional(),
  endsNextDay: z.boolean().default(false),
})

export const holdEventSchema = slotTimesSchema.extend({ idempotencyKey: idempotencyKeySchema })
export type HoldEventInput = z.input<typeof holdEventSchema>

export const rescheduleEventSchema = slotTimesSchema.extend({
  idempotencyKey: idempotencyKeySchema,
  venueId: z.string().min(1, 'Elige un salón'),
  eventDate: localDateSchema,
})
export type RescheduleEventInput = z.input<typeof rescheduleEventSchema>

export const cancelEventSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
  cancellationCharge: z.string().trim().max(20).optional(),
})
export type CancelEventInput = z.input<typeof cancelEventSchema>

export const reasonOnlySchema = z.object({ reason: reasonSchema })
export type ReasonOnlyInput = z.input<typeof reasonOnlySchema>

export const adminBlockSchema = slotTimesSchema.extend({
  venueId: z.string().min(1, 'Elige un salón'),
  date: localDateSchema,
  reason: z
    .string()
    .trim()
    .min(3, 'Escribe el motivo (mínimo 3 caracteres)')
    .max(200, 'El motivo no puede pasar de 200 caracteres'),
})
export type AdminBlockInput = z.input<typeof adminBlockSchema>

export function parseInput<S extends z.ZodType>(schema: S, raw: unknown): z.output<S> {
  const result = schema.safeParse(raw)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new ValidationError(issue?.message ?? 'Datos inválidos', String(issue?.path[0] ?? ''))
  }
  return result.data
}
