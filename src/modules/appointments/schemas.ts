import { z } from 'zod'
import { mxPhoneSchema } from '@/lib/phone-mx-zod'
import { localDateSchema } from '@/modules/events/schemas'
import { idempotencyKeySchema, reasonSchema } from '@/modules/scheduling/schemas'

const timeSchema = z.string().regex(/^\d{2}:\d{2}$/, 'Hora inválida (HH:mm)')
const durationSchema = z
  .number()
  .int('La duración es en minutos enteros')
  .min(15, 'La duración mínima es de 15 minutos')
  .max(480, 'La duración máxima es de 8 horas')
const kindSchema = z.enum(['VISIT', 'CALL'])
const notesSchema = z.string().trim().max(2000, 'Las notas no pueden pasar de 2000 caracteres')

/** §7.2 Citas: cliente existente o alta rápida (nombre y teléfono a 10 dígitos). */
export const scheduleAppointmentSchema = z
  .object({
    idempotencyKey: idempotencyKeySchema,
    customerId: z.string().min(1).optional(),
    newCustomer: z
      .object({
        name: z.string().trim().min(2, 'Escribe el nombre del cliente').max(120),
        phone: mxPhoneSchema(),
      })
      .optional(),
    sellerId: z.string().min(1).optional(),
    venueId: z.string().min(1).optional(),
    kind: kindSchema,
    date: localDateSchema,
    time: timeSchema,
    durationMin: durationSchema.optional(),
    interestDate: localDateSchema.optional(),
    notes: notesSchema.optional(),
    overlapOverrideReason: reasonSchema.optional(),
  })
  .refine((v) => Boolean(v.customerId) !== Boolean(v.newCustomer), {
    message: 'Elige un cliente o captura uno nuevo',
    path: ['customerId'],
  })
export type ScheduleAppointmentInput = z.input<typeof scheduleAppointmentSchema>

/** Decisión 18: datos sin reprogramar. Reemplaza los cuatro campos. */
export const updateAppointmentSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  kind: kindSchema,
  venueId: z.string().min(1).nullable(),
  interestDate: localDateSchema.nullable(),
  notes: notesSchema.nullable(),
})
export type UpdateAppointmentInput = z.input<typeof updateAppointmentSchema>

export const rescheduleAppointmentSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  date: localDateSchema,
  time: timeSchema,
  durationMin: durationSchema.optional(),
  overlapOverrideReason: reasonSchema.optional(),
})
export type RescheduleAppointmentInput = z.input<typeof rescheduleAppointmentSchema>

export const cancelAppointmentSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
})
export type CancelAppointmentInput = z.input<typeof cancelAppointmentSchema>

export const changeAppointmentSellerSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  sellerId: z.string().min(1, 'Elige un vendedor'),
  reason: reasonSchema,
  overlapOverrideReason: reasonSchema.optional(),
})
export type ChangeAppointmentSellerInput = z.input<typeof changeAppointmentSellerSchema>

export const closeAppointmentSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  outcome: z.enum(['DONE', 'NO_SHOW']),
})
export type CloseAppointmentInput = z.input<typeof closeAppointmentSchema>
