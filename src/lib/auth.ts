import { betterAuth } from 'better-auth'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { nextCookies } from 'better-auth/next-js'
import { prismaAdapter } from '@better-auth/prisma-adapter'
import { env } from '@/lib/env'
import { prisma } from '@/lib/db'

/** Try Live / cloud desktop proxies hit random localhost ports — trust them in rehearsal/dev. */
const rehearsalOrigins =
  env.APP_MODE === 'production'
    ? []
    : ['http://localhost:*', 'http://127.0.0.1:*', 'http://[::1]:*']

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.APP_URL, env.BETTER_AUTH_URL, ...rehearsalOrigins],
  emailAndPassword: {
    enabled: true,
    autoSignIn: false,
    minPasswordLength: 10,
  },
  user: {
    additionalFields: {
      role: { type: 'string', required: false, defaultValue: 'OWNER', input: false },
      phone: { type: 'string', required: false, input: false },
    },
  },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  rateLimit: {
    enabled: env.NODE_ENV === 'production' && env.APP_MODE === 'production',
    window: 60,
    max: 30,
  },
  advanced: {
    useSecureCookies: env.NODE_ENV === 'production',
    defaultCookieAttributes: { sameSite: 'lax', httpOnly: true },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === '/sign-up/email' && ctx.request) {
        throw new APIError('FORBIDDEN', { message: 'Public sign-up is disabled' })
      }
    }),
  },
  plugins: [nextCookies()],
})

export type AuthSession = typeof auth.$Infer.Session
