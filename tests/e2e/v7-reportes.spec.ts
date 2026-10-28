import { spawnSync } from 'node:child_process'
import { E2E_EMAIL, E2E_PASSWORD } from './global-setup'
import { E2E_SELLER_EMAIL, expect, loginAs, test } from './helpers'

/** El recorrido no crea eventos. El usuario vendedor sí tiene que existir para entrar. */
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

test('el propietario ve los siete bloques y descarga el flujo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/reportes')
  await expect(page.getByRole('heading', { name: 'Reportes' })).toBeVisible()
  for (const name of [
    'Flujo del periodo',
    'Flujo neto del periodo',
    'Venta contratada',
    'Ventas por vendedor',
    'Resultado operativo',
    'Ocupación',
    'Pendiente a 7 y 30 días',
  ]) {
    await expect(page.getByRole('heading', { name })).toBeVisible()
  }
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Exportar CSV' }).first().click()
  expect((await download).suggestedFilename()).toMatch(/\.csv$/)
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(page.getByRole('heading', { name: 'Reportes' })).toBeVisible()
})

test('el vendedor no entra a Reportes', async ({ page }) => {
  await loginAs(page, E2E_SELLER_EMAIL)
  await page.goto('/reportes')
  await expect(page.getByRole('heading', { name: 'Reportes' })).toHaveCount(0)
  await page.goto('/inicio')
  await expect(page.getByText('Pendiente a 7 y 30 días')).toHaveCount(0)
})
