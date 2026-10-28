import { spawnSync } from 'node:child_process'
import { E2E_EMAIL, E2E_PASSWORD } from './global-setup'
import { E2E_SELLER_EMAIL, expect, loginAs, test } from './helpers'

function ensureSeller(): void {
  const script = `
import './tests/helpers/db.ts'
import { prisma } from '@/lib/db'
import { authAccess } from '@/modules/auth-access/service'

const email = ${JSON.stringify(E2E_SELLER_EMAIL)}
const existing = await prisma.user.findFirst({ where: { email } })
if (!existing) {
  const owner = await prisma.user.findFirstOrThrow({ where: { email: ${JSON.stringify(E2E_EMAIL)} } })
  const venue = await prisma.venue.findFirstOrThrow({
    where: { name: 'Salón E2E', archivedAt: null },
  })
  await authAccess.createUser(
    {
      actor: { kind: 'user', id: owner.id, role: 'OWNER', name: owner.name },
      venueIds: 'ALL',
    },
    {
      email,
      name: 'Vendedora de prueba',
      password: ${JSON.stringify(E2E_PASSWORD)},
      role: 'SELLER',
      venueIds: [venue.id],
      mustChangePassword: false,
    },
  )
}
await prisma.\$disconnect()
`
  const result = spawnSync('node', ['--import', 'tsx', '--input-type=module', '-e', script], {
    encoding: 'utf8',
    env: {
      ...process.env,
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? '',
      APP_URL: 'http://127.0.0.1:3100',
      BETTER_AUTH_URL: 'http://127.0.0.1:3100',
    },
  })
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || 'No se pudo preparar al vendedor')
  }
}

test.beforeAll(() => {
  ensureSeller()
})

test('el propietario configura y el vendedor solo ve su perfil', async ({ page }) => {
  await page.goto('/configuracion/politicas')
  await expect(page.getByRole('heading', { name: 'Políticas' })).toBeVisible()
  await expect(page.getByText(/eventos ya abiertos/)).toBeVisible()
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText('Políticas guardadas')).toBeVisible()

  await page.goto('/configuracion/catalogo')
  await page.getByRole('button', { name: 'Nuevo paquete' }).click()
  await page.getByLabel('Nombre').fill('Paquete e2e')
  await page.getByLabel('Precio').fill('1500.00')
  await page.getByRole('button', { name: 'Crear paquete' }).click()
  await expect(page.getByText('Paquete creado')).toBeVisible()
  const paquetes = page.getByRole('heading', { name: 'Paquetes' }).locator('..')
  await expect(paquetes.locator('span.text-base.font-semibold', { hasText: 'Paquete e2e' })).toBeVisible()

  await page.goto('/configuracion/salones')
  await page.getByRole('button', { name: 'Nuevo salón' }).click()
  await page.getByLabel('Nombre').fill('Salón turnos e2e')
  await page.getByLabel('Cómo se renta').selectOption('SHIFTS')
  await expect(page.getByText('todavía no admite apartados ni bloqueos')).toBeVisible()
  await page.getByRole('button', { name: 'Agregar turno' }).click()
  await page.getByLabel('Nombre del turno').fill('Matutino')
  await page.getByLabel('Inicio').fill('09:00')
  await page.getByLabel('Fin').fill('15:00')
  await page.getByRole('button', { name: 'Crear salón' }).click()
  await expect(page.getByText('Salón creado')).toBeVisible()

  await page.goto('/configuracion/equipo')
  await page.getByRole('button', { name: 'Nuevo usuario' }).click()
  await page.getByLabel('Nombre').fill('Auxiliar e2e')
  await page.getByLabel('Correo').fill(`auxiliar-e2e-${Date.now()}@citaagil.local`)
  await page.getByLabel('Contraseña temporal (mínimo 10)').fill('ContraseñaLarga123')
  await page.getByRole('button', { name: 'Crear usuario' }).click()
  await expect(page.getByText('Usuario creado')).toBeVisible()
  await page.getByRole('button', { name: 'Editar acceso de Auxiliar e2e' }).click()
  await page.getByLabel('Rol').selectOption('ADMIN')
  await page.getByRole('button', { name: 'Guardar usuario' }).click()
  await expect(page.getByText('Acceso guardado')).toBeVisible()

  await loginAs(page, E2E_SELLER_EMAIL)
  await page.getByRole('button', { name: 'Cuenta' }).click()
  await page.getByRole('menuitem', { name: 'Perfil' }).click()
  await expect(page.getByRole('heading', { name: 'Perfil' })).toBeVisible()
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText('Perfil guardado')).toBeVisible()
  await page.goto('/configuracion/politicas')
  await expect(page.getByText('No tienes permiso para ver esto')).toBeVisible()
})
