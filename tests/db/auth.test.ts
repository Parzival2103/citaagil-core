import { beforeEach, describe, expect, it } from 'vitest'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { setResetLinkHandler } from '@/lib/reset-link-sink'
import { truncateAll } from '../helpers/db'

const creds = { email: 'ana@test.local', password: 'ContraseñaLarga123', name: 'Ana' }

describe('Better Auth', () => {
  beforeEach(truncateAll)

  it('crea usuario desde servidor y rechaza registro público por HTTP', async () => {
    const r = await auth.api.signUpEmail({ body: creds })
    expect(r.user.email).toBe(creds.email)
    const res = await auth.handler(
      new Request('http://localhost:3000/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
        body: JSON.stringify({
          email: 'otro@test.local',
          password: 'ContraseñaLarga123',
          name: 'Otro',
        }),
      }),
    )
    expect(res.status).toBe(403)
    expect(await prisma.user.count()).toBe(1)
  })

  it('inicia sesión, restablece contraseña con enlace de un solo uso y revoca sesiones (CA-22)', async () => {
    await auth.api.signUpEmail({ body: creds })
    await auth.api.signInEmail({ body: { email: creds.email, password: creds.password } })
    expect(await prisma.session.count()).toBe(1)

    let captured = ''
    setResetLinkHandler(async (_email, url) => {
      captured = url
    })
    await auth.api.requestPasswordReset({
      body: { email: creds.email, redirectTo: 'http://localhost:3000/restablecer' },
    })
    setResetLinkHandler(null)
    const token = new URL(captured).searchParams.get('token')!
    expect(token).toBeTruthy()

    await auth.api.resetPassword({ body: { newPassword: 'OtraContraseña456', token } })
    expect(await prisma.session.count()).toBe(0)
    await expect(
      auth.api.resetPassword({ body: { newPassword: 'TerceraContraseña789', token } }),
    ).rejects.toThrow()
    const ok = await auth.api.signInEmail({
      body: { email: creds.email, password: 'OtraContraseña456' },
    })
    expect(ok.user.email).toBe(creds.email)
  })
})
