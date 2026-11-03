import { z } from 'zod'

const time = z.string().regex(/^\d{2}:\d{2}$/, 'Hora HH:mm')

/** Capacidad que trae el alta de un salón nuevo; editarlo conserva la suya. */
export const NEW_VENUE_CAPACITY = 100
export const shiftSchema = z.object({
  name: z.string().trim().min(1).max(40),
  start: time,
  end: time,
  endsNextDay: z.boolean().default(false),
})
export const venueSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    capacity: z.number().int().min(0).max(100_000).default(0),
    occupancyMode: z.enum(['FULL_DAY', 'SHIFTS', 'TIME_RANGE']).default('FULL_DAY'),
    shifts: z.array(shiftSchema).default([]),
    bufferBeforeMin: z
      .number()
      .int()
      .min(0)
      .max(24 * 60)
      .default(0),
    bufferAfterMin: z
      .number()
      .int()
      .min(0)
      .max(24 * 60)
      .default(0),
    depositRuleType: z.enum(['PERCENT', 'FIXED']).nullable().optional(),
    depositRuleValue: z
      .string()
      .regex(/^\d+$/)
      .transform((s) => BigInt(s))
      .nullable()
      .optional(),
  })
  .refine((v) => v.occupancyMode !== 'SHIFTS' || v.shifts.length > 0, {
    message: 'Define al menos un turno',
    path: ['shifts'],
  })
export type VenueInput = z.input<typeof venueSchema>
