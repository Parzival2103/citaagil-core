import { z } from 'zod'
import { ROLES } from '@/lib/authz'

export const createUserSchema = z.object({
  email: z
    .string()
    .email()
    .transform((s) => s.trim().toLowerCase()),
  name: z.string().trim().min(1).max(120),
  password: z.string().min(10).max(128),
  role: z.enum(ROLES),
  venueIds: z.array(z.string().min(1)).default([]),
  phone: z.string().trim().min(8).max(20).optional(),
  defaultCommissionBps: z.number().int().min(0).max(10_000).default(1000),
  /** El alta de Equipo la deja en true. Los sembrados de prueba la dejan en false. */
  mustChangePassword: z.boolean().default(true),
})
/** Entrada de `parse`: los `.default()` hacen opcionales `venueIds` y `defaultCommissionBps`. */
export type CreateUserInput = z.input<typeof createUserSchema>
export const setAssignmentsSchema = z.object({
  userId: z.string().min(1),
  venueIds: z.array(z.string().min(1)),
})

/** Decisión 12 de V5: el teléfono del personal recibe los avisos; vacío lo borra. */
const profilePhoneSchema = z.union([
  z.literal(''),
  z
    .string()
    .trim()
    .regex(/^\d{10}$/, 'Teléfono a 10 dígitos'),
])

export const setPhoneSchema = z.object({
  userId: z.string().min(1),
  phone: profilePhoneSchema,
})

export const ownProfileSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z
    .string()
    .trim()
    .email()
    .transform((s) => s.toLowerCase()),
  phone: profilePhoneSchema,
})
