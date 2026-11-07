import { betterAuth } from 'better-auth'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { nextCookies } from 'better-auth/next-js'
import { prismaAdapter } from '@better-auth/prisma-adapter'
import { env } from './config'
import { prisma } from './db'
import { minutosParaVolver } from './limits'
import { createLoginThrottle } from './login-throttle'
import { resetLinkSink } from './reset-link-sink'

// Tope de 10 fallos en 15 min por correo (spec §10 «Seguridad»). Un solo proceso `web` por
// instalación: basta con memoria. Apagado en APP_MODE=dev, donde corren las pruebas y el E2E.
const loginThrottle = createLoginThrottle()
const throttleOn = () => env.APP_MODE !== 'dev'
const correoDe = (body: unknown) =>
  body && typeof body === 'object' && 'email' in body && typeof body.email === 'string'
    ? body.email
    : null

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
      // Quien recupera el acceso con el enlace no debe seguir bloqueado por el tope de su correo.
      loginThrottle.succeed(user.email)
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
    // nginx sobrescribe X-Real-IP con $remote_addr y `web` solo escucha en 127.0.0.1. Con
    // X-Forwarded-For (el valor por defecto) el cliente podía elegir su IP y esquivar el límite.
    ipAddress: { ipAddressHeaders: ['x-real-ip'] },
    useSecureCookies: env.NODE_ENV === 'production',
    defaultCookieAttributes: { sameSite: 'lax', httpOnly: true },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // Las llamadas HTTP traen ctx.request; las llamadas servidor (auth.api.*) no.
      if (ctx.path === '/sign-up/email' && ctx.request) {
        throw new APIError('FORBIDDEN', { message: 'El registro público está deshabilitado' })
      }
      if (throttleOn() && ctx.path === '/sign-in/email' && ctx.request) {
        const email = correoDe(ctx.body)
        const ms = email ? loginThrottle.blockedFor(email) : 0
        if (ms > 0) {
          throw new APIError('TOO_MANY_REQUESTS', {
            message: `Demasiados intentos con este correo. Vuelve a intentar en ${minutosParaVolver(ms)}.`,
          })
        }
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (!throttleOn() || ctx.path !== '/sign-in/email' || !ctx.request) return
      const email = correoDe(ctx.body)
      if (!email) return
      const r = ctx.context.returned
      if (ctx.context.newSession) loginThrottle.succeed(email)
      else if (r instanceof APIError && r.body?.code === 'INVALID_EMAIL_OR_PASSWORD') {
        loginThrottle.fail(email)
      }
    }),
  },
  plugins: [nextCookies()],
})

export type AuthSession = typeof auth.$Infer.Session
