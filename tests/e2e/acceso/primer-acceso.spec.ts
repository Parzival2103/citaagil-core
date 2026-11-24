import { expect, test } from '../helpers'

const BASE = 'http://127.0.0.1:3100'
const TEMPORAL = 'TemporalE2E-12345'
const NUEVA = 'NuevaClaveE2E-67890'
const NEXT_ERROR = 'This page couldn’t load'

test('primer acceso con contraseña temporal: elige la suya y llega a Inicio sin pantalla de error', async ({
  page,
  browser,
}) => {
  const email = `primer-acceso-${Date.now()}@citaagil.local`

  // El Propietario da de alta al Vendedor (mustChangePassword queda en true por defecto).
  await page.goto('/configuracion/equipo')
  await page.getByRole('button', { name: 'Nuevo usuario' }).click()
  await page.getByLabel('Nombre').fill('Vendedor Primer Acceso')
  await page.getByLabel('Correo').fill(email)
  await page.getByLabel('Contraseña temporal (mínimo 10)').fill(TEMPORAL)
  await page.getByLabel('Salón E2E').check()
  await page.getByRole('button', { name: 'Crear usuario' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Usuario creado' })).toBeVisible()

  // La persona nueva entra en un navegador limpio, en móvil.
  const context = await browser.newContext({
    baseURL: BASE,
    storageState: { cookies: [], origins: [] },
    viewport: { width: 390, height: 844 },
  })
  try {
    const nuevo = await context.newPage()
    const fallos: string[] = []
    nuevo.on('response', (res) => {
      if (res.status() >= 500) fallos.push(`${res.status()} ${res.request().method()} ${res.url()}`)
    })

    await nuevo.goto('/inicio') // sin sesión: manda a /login y deja la caché del router caliente
    await expect(nuevo).toHaveURL(/\/login/)
    await nuevo.getByLabel('Correo').fill(email)
    await nuevo.getByLabel('Contraseña').fill(TEMPORAL)
    await nuevo.getByRole('button', { name: 'Entrar' }).click()

    await expect(nuevo).toHaveURL(/\/cambiar-contrasena/)
    await expect(nuevo.getByRole('heading', { name: 'Elige tu contraseña' })).toBeVisible()
    await expect(nuevo.getByText(NEXT_ERROR)).toHaveCount(0)

    await nuevo.getByLabel('Nueva contraseña (mínimo 10)').fill(NUEVA)
    await nuevo.getByLabel('Confirmar contraseña').fill(NUEVA)
    await nuevo.getByRole('button', { name: 'Guardar' }).click()

    await expect(nuevo).toHaveURL(/\/inicio/)
    // En móvil el título de Inicio es el nombre del salón; «Agendar cita» solo existe ahí.
    await expect(nuevo.getByRole('heading', { level: 1, name: 'Salón E2E' })).toBeVisible()
    await expect(nuevo.getByRole('link', { name: 'Agendar cita' })).toBeVisible()
    await expect(nuevo.getByText(NEXT_ERROR)).toHaveCount(0)
    expect(fallos, 'peticiones con 5xx').toEqual([])

    // El desvío no vuelve: con la contraseña ya elegida, /cambiar-contrasena lleva a Inicio.
    await nuevo.goto('/cambiar-contrasena')
    await expect(nuevo).toHaveURL(/\/inicio/)
  } finally {
    await context.close()
  }
})
