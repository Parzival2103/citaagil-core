import 'dotenv/config'
import { z } from 'zod'

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),
  APP_URL: z.string().url(),
  APP_MODE: z.enum(['production', 'rehearsal', 'dev']).default('rehearsal'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  DEMO_EMAIL: z.string().email().default('demo@citaagil.local'),
  DEMO_PASSWORD: z.string().min(10).default('DemoPass123!'),
  DEMO_NAME: z.string().min(1).default('Demo Owner'),
})

export type Env = z.infer<typeof schema>

export function parseEnv(raw: Record<string, string | undefined> = process.env): Env {
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
    throw new Error(`Invalid configuration: ${detail}`)
  }
  return parsed.data
}

export const env: Env = parseEnv()
