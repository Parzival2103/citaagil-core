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
  // La pantalla ya no explica a qué eventos aplica cada regla (el aviso «…eventos ya
  // abiertos…» salió en d56beb8): se comprueba que la política se guarda y se vuelve a leer.
  const holdHours = page.getByLabel('Horas de apartado')
  const original = await holdHours.inputValue()
  const changed = String(Number(original) === 720 ? 719 : Number(original) + 1)
  await holdHours.fill(changed)
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Políticas guardadas' })).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Horas de apartado')).toHaveValue(changed)
  // Se deja como estaba: los apartados de los e2e que siguen usan la política original.
  await page.getByLabel('Horas de apartado').fill(original)
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Políticas guardadas' })).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Horas de apartado')).toHaveValue(original)

  await page.goto('/configuracion/catalogo')
  await page.getByRole('button', { name: 'Nuevo paquete' }).click()
  await page.getByLabel('Nombre').fill('Paquete e2e')
  await page.getByLabel('Precio').fill('1500.00')
  await page.getByRole('button', { name: 'Crear paquete' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Paquete creado' })).toBeVisible()
  // La sección «Paquetes» (región etiquetada por su h2) lista el paquete con su precio.
  const paquete = page
    .getByRole('region', { name: 'Paquetes' })
    .getByRole('listitem')
    .filter({ hasText: 'Paquete e2e' })
  await expect(paquete).toBeVisible()
  await expect(paquete).toContainText('$1,500.00')

  await page.goto('/configuracion/salones')
  await page.getByRole('button', { name: 'Nuevo salón' }).click()
  await page.getByLabel('Nombre').fill('Salón turnos e2e')
  // Día completo (por omisión): montaje y limpieza no cuentan y la hoja lo avisa (CFG-RN-05).
  await expect(page.getByText('Montaje y limpieza solo cuentan en «Por horario»')).toBeVisible()
  await page.getByLabel('Cómo se renta').selectOption('TIME_RANGE')
  await expect(page.getByText('Montaje y limpieza solo cuentan en «Por horario»')).toHaveCount(0)
  await page.getByLabel('Cómo se renta').selectOption('SHIFTS')
  await expect(page.getByText('todavía no admite apartados ni bloqueos')).toBeVisible()
  await page.getByRole('button', { name: 'Agregar turno' }).click()
  await page.getByLabel('Nombre del turno').fill('Matutino')
  await page.getByLabel('Inicio').fill('09:00')
  await page.getByLabel('Fin').fill('15:00')
  await page.getByRole('button', { name: 'Crear salón' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Salón creado' })).toBeVisible()

  await page.goto('/configuracion/equipo')
  await page.getByRole('button', { name: 'Nuevo usuario' }).click()
  await page.getByLabel('Nombre').fill('Auxiliar e2e')
  await page.getByLabel('Correo').fill(`auxiliar-e2e-${Date.now()}@citaagil.local`)
  await page.getByLabel('Contraseña temporal (mínimo 10)').fill('ContraseñaLarga123')
  await page.getByRole('button', { name: 'Crear usuario' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Usuario creado' })).toBeVisible()
  await page.getByRole('button', { name: 'Editar acceso de Auxiliar e2e' }).click()
  await page.getByLabel('Rol').selectOption('ADMIN')
  await page.getByRole('button', { name: 'Guardar usuario' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Acceso guardado' })).toBeVisible()

  await loginAs(page, E2E_SELLER_EMAIL)
  await page.getByRole('button', { name: 'Cuenta' }).click()
  await page.getByRole('menuitem', { name: 'Perfil' }).click()
  await expect(page.getByRole('heading', { name: 'Perfil' })).toBeVisible()
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Perfil guardado' })).toBeVisible()
  await page.goto('/configuracion/politicas')
  await expect(page.getByText('No tienes permiso para ver esto')).toBeVisible()
})
