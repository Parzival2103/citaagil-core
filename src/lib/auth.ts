import { betterAuth } from 'better-auth'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { nextCookies } from 'better-auth/next-js'
import { prismaAdapter } from '@better-auth/prisma-adapter'
import { env } from './config'
import { prisma } from './db'
import { resetLinkSink } from './reset-link-sink'

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.APP_URL],
  emailAndPassword: {
    enabled: true,
    autoSignIn: false,
    minPasswordLength: 10,
    resetPasswordTokenExpiresIn: 30 * 60,
    revokeSessionsOnPasswordReset: true,
    onPasswordReset: async ({ user }) => {
      await prisma.user.update({
        where: { id: user.id },
        data: { mustChangePassword: false },
      })
    },
    sendResetPassword: async ({ user, url, token }) => {
      // Better Auth pone el token en la ruta (/reset-password/:token). El enlace que se entrega
      // lleva ?token= para que la página /restablecer y las pruebas lo lean del query.
      const parsed = new URL(url)
      const callback = parsed.searchParams.get('callbackURL')
      const link = callback ? new URL(callback) : parsed
      link.searchParams.set('token', token)
      await resetLinkSink.deliver(user.email, link.toString())
    },
  },
  user: {
    additionalFields: {
      role: { type: 'string', required: false, defaultValue: 'SELLER', input: false },
      phone: { type: 'string', required: false, input: false },
      defaultCommissionBps: { type: 'number', required: false, defaultValue: 0, input: false },
    },
  },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  rateLimit: {
    enabled: env.NODE_ENV === 'production' && env.APP_MODE !== 'dev',
    window: 60,
    max: 30,
    customRules: {
      '/sign-in/email': { window: 60, max: 5 },
      '/request-password-reset': { window: 300, max: 3 },
    },
  },
  advanced: {
    useSecureCookies: env.NODE_ENV === 'production',
    defaultCookieAttributes: { sameSite: 'lax', httpOnly: true },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // Las llamadas HTTP traen ctx.request; las llamadas servidor (auth.api.*) no.
      if (ctx.path === '/sign-up/email' && ctx.request) {
        throw new APIError('FORBIDDEN', { message: 'El registro público está deshabilitado' })
      }
    }),
  },
  plugins: [nextCookies()],
})

export type AuthSession = typeof auth.$Infer.Session
