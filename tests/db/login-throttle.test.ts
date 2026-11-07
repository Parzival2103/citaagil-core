import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createOwner } from '@/cli/commands/create-owner'
import { auth } from '@/lib/auth'
import { env } from '@/lib/config'
import { setResetLinkHandler } from '@/lib/reset-link-sink'
import { truncateAll } from '../helpers/db'

const PASSWORD = 'ContraseñaLarga123'

function signIn(email: string, password: string) {
  return auth.handler(
    new Request('http://localhost:3000/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
      body: JSON.stringify({ email, password }),
    }),
  )
}

describe('tope de intentos de inicio de sesión por correo', () => {
  // El tope por correo se apaga con APP_MODE=dev, el modo de las pruebas y del E2E.
  const previo = env.APP_MODE
  beforeAll(() => {
    env.APP_MODE = 'rehearsal'
  })
  afterAll(() => {
    env.APP_MODE = previo
  })
  beforeEach(truncateAll)

  it('tras 10 fallos, el 11.º responde 429 aunque la contraseña sea buena; otro correo entra', async () => {
    await createOwner({ email: 'ana@test.local', name: 'Ana', password: PASSWORD, operator: 't' })
    await createOwner({
      email: 'beto@test.local',
      name: 'Beto',
      password: PASSWORD,
      operator: 't',
      allowAdditional: true,
    })

    for (let i = 0; i < 10; i++) {
      const r = await signIn(i % 2 ? 'ANA@test.local' : 'ana@test.local', 'otra-contraseña-mala')
      expect(r.status).toBe(401)
    }
    const bloqueado = await signIn('ana@test.local', PASSWORD)
    expect(bloqueado.status).toBe(429)
    const cuerpo = (await bloqueado.json()) as { message: string }
    expect(cuerpo.message).toMatch(
      /^Demasiados intentos con este correo\. Vuelve a intentar en 15 minutos\.$/,
    )

    const otro = await signIn('beto@test.local', PASSWORD)
    expect(otro.status).toBe(200)
  })

  it('el límite por IP lee X-Real-IP, que pone nginx, y no X-Forwarded-For', () => {
    expect(auth.options.advanced?.ipAddress?.ipAddressHeaders).toEqual(['x-real-ip'])
  })

  it('un inicio de sesión bueno borra los fallos', async () => {
    await createOwner({ email: 'caro@test.local', name: 'Caro', password: PASSWORD, operator: 't' })
    for (let i = 0; i < 9; i++)
      expect((await signIn('caro@test.local', 'mala-mala-1')).status).toBe(401)
    expect((await signIn('caro@test.local', PASSWORD)).status).toBe(200)
    for (let i = 0; i < 9; i++)
      expect((await signIn('caro@test.local', 'mala-mala-1')).status).toBe(401)
    expect((await signIn('caro@test.local', PASSWORD)).status).toBe(200)
  })

  it('restablecer la contraseña con el enlace borra el bloqueo del correo', async () => {
    await createOwner({ email: 'dora@test.local', name: 'Dora', password: PASSWORD, operator: 't' })
    for (let i = 0; i < 10; i++)
      expect((await signIn('dora@test.local', 'mala-mala-1')).status).toBe(401)
    expect((await signIn('dora@test.local', PASSWORD)).status).toBe(429)

    let enlace = ''
    setResetLinkHandler(async (_email, url) => {
      enlace = url
    })
    await auth.api.requestPasswordReset({
      body: { email: 'dora@test.local', redirectTo: 'http://localhost:3000/restablecer' },
    })
    setResetLinkHandler(null)
    const token = new URL(enlace).searchParams.get('token')!
    await auth.api.resetPassword({ body: { newPassword: 'OtraContraseña456', token } })

    expect((await signIn('dora@test.local', 'OtraContraseña456')).status).toBe(200)
  })
})
