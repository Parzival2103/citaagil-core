import { z } from 'zod'
import { isValidTimeZone } from '@/lib/time'

export const companySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  legalName: z.string().trim().max(200).nullable().optional(),
  taxId: z.string().trim().max(20).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  email: z.string().email().nullable().optional(),
  timeZone: z.string().refine(isValidTimeZone, 'Zona horaria inválida').optional(),
  currency: z.literal('MXN').optional(),
})
export type CompanyInput = z.infer<typeof companySchema>

const centsOrBps = z
  .string()
  .regex(/^\d+$/, 'Debe ser un entero')
  .transform((s) => BigInt(s))
export const settingsSchema = z
  .object({
    holdHours: z
      .number()
      .int()
      .min(1)
      .max(24 * 30)
      .optional(),
    depositRuleType: z.enum(['PERCENT', 'FIXED']).optional(),
    depositRuleValue: centsOrBps.optional(),
    settlementDaysBefore: z.number().int().min(0).max(365).optional(),
    sellerMaxDiscountBps: z.number().int().min(0).max(10_000).optional(),
    reminderLateToleranceMin: z.number().int().min(0).max(240).optional(),
    appointmentDefaultDurationMin: z.number().int().min(15).max(480).optional(),
    autoIssueContract: z.boolean().optional(),
  })
  .refine(
    (s) =>
      s.depositRuleType !== 'PERCENT' ||
      s.depositRuleValue === undefined ||
      s.depositRuleValue <= 10_000n,
    { message: 'El porcentaje no puede exceder 100 %', path: ['depositRuleValue'] },
  )
export type SettingsInput = z.input<typeof settingsSchema>
