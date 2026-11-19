import 'dotenv/config'
import { z } from 'zod'
import { GROUP_CHAT_ID } from '@/modules/notifications/domain/group-id'

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),
  APP_URL: z.string().url(),
  APP_MODE: z.enum(['production', 'rehearsal', 'dev']),
  PLAN: z.enum(['starter', 'plus', 'max']),
  MAX_VENUES: z.coerce.number().int().positive(),
  MAX_USERS: z.coerce.number().int().positive(),
  FILES_DIR: z.string().min(1),
  WHATSAPP_PROVIDER: z.enum(['fake', 'lebytek', 'greenapi']),
  LEBYTEK_API_URL: z.string().url().optional(),
  LEBYTEK_API_TOKEN: z.string().min(1).optional(),
  LEBYTEK_INSTANCE_ID: z.string().min(1).optional(),
  GREENAPI_API_URL: z.string().url().optional(),
  GREENAPI_ID_INSTANCE: z.string().regex(/^\d+$/).optional(),
  GREENAPI_API_TOKEN: z.string().min(1).optional(),
  WHATSAPP_HTTP_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(30_000),
  WHATSAPP_GROUP_ID: z
    .string()
    .regex(GROUP_CHAT_ID, 'WHATSAPP_GROUP_ID debe terminar en @g.us')
    .optional(),
  SMTP_URL: z.string().min(1).optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  APP_VERSION: z.string().default('dev'),
})
export type Env = z.infer<typeof schema>

export function planMismatch(
  plan: 'starter' | 'plus' | 'max',
  venues: number,
  users: number,
): string | null {
  const ok =
    (plan === 'starter' && venues === 1 && users === 3) ||
    (plan === 'plus' && venues === 3 && users === 8) ||
    (plan === 'max' && venues >= 5 && users === 20 + (venues - 5) * 6)
  return ok ? null : `PLAN=${plan} con ${venues} salones y ${users} usuarios no cuadra`
}

export function parseEnv(raw: Record<string, string | undefined>): Env {
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
    throw new Error(`Configuración inválida: ${detail}`)
  }
  const e = parsed.data
  const planReason = planMismatch(e.PLAN, e.MAX_VENUES, e.MAX_USERS)
  if (planReason) {
    throw new Error(`Configuración inválida: ${planReason}`)
  }
  if (e.APP_MODE === 'rehearsal') {
    return { ...e, WHATSAPP_PROVIDER: 'fake', SMTP_URL: undefined }
  }
  if (
    e.WHATSAPP_PROVIDER === 'lebytek' &&
    !(e.LEBYTEK_API_URL && e.LEBYTEK_API_TOKEN && e.LEBYTEK_INSTANCE_ID)
  ) {
    throw new Error(
      'Configuración inválida: WHATSAPP_PROVIDER=lebytek requiere LEBYTEK_API_URL, LEBYTEK_API_TOKEN y LEBYTEK_INSTANCE_ID',
    )
  }
  if (
    e.WHATSAPP_PROVIDER === 'greenapi' &&
    !(e.GREENAPI_API_URL && e.GREENAPI_ID_INSTANCE && e.GREENAPI_API_TOKEN)
  ) {
    throw new Error(
      'Configuración inválida: WHATSAPP_PROVIDER=greenapi requiere GREENAPI_API_URL, GREENAPI_ID_INSTANCE y GREENAPI_API_TOKEN',
    )
  }
  if (e.WHATSAPP_GROUP_ID && e.WHATSAPP_PROVIDER === 'lebytek') {
    throw new Error(
      'Configuración inválida: WHATSAPP_GROUP_ID solo funciona con WHATSAPP_PROVIDER=greenapi o fake',
    )
  }
  return e
}

export const env: Env = parseEnv(process.env)
