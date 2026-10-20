import { z } from 'zod'
import { ValidationError } from '@/lib/errors'

export const MODULE_KEYS = ['commissions', 'expenses', 'notifications', 'documents'] as const
export type ModuleKey = (typeof MODULE_KEYS)[number]
export type EnabledModules = Record<ModuleKey, boolean>

export const ALL_MODULES_ON: EnabledModules = {
  commissions: true,
  expenses: true,
  notifications: true,
  documents: true,
}

/** La única ruta de logo que existe: `brand/logo.<ext>` dentro de `FILES_DIR` (ver `logo.ts`). */
export const LOGO_PATH_PATTERN = /^brand\/logo\.(png|jpg|webp)$/

/** Igual que `companySchema.name`: trim, 2–120. */
export const appearanceUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  primaryColor: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'El color debe ser #RRGGBB')
    .optional(),
  menuScheme: z.enum(['LIGHT', 'DARK']).optional(),
  // Solo la ruta que escribe `save`: nunca una ruta libre que luego se lea del disco.
  logoPath: z.string().regex(LOGO_PATH_PATTERN, 'Ruta de logo inválida').nullable().optional(),
})

export const setModulesSchema = z.strictObject({
  commissions: z.boolean().optional(),
  expenses: z.boolean().optional(),
  notifications: z.boolean().optional(),
  documents: z.boolean().optional(),
})

const enabledModulesSchema = z.object({
  commissions: z.boolean(),
  expenses: z.boolean(),
  notifications: z.boolean(),
  documents: z.boolean(),
})

export function parseEnabledModules(value: unknown): EnabledModules {
  const parsed = enabledModulesSchema.safeParse(value)
  if (!parsed.success) throw new ValidationError('Módulos inválidos', 'enabledModules')
  return parsed.data
}
