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
  await page.getByRole('button', { name: 'Exportar CSV' }).first().click()
  expect((await download).suggestedFilename()).toMatch(/\.csv$/)
  await expect(page).toHaveURL(/\/reportes/)
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(page.getByRole('heading', { name: 'Reportes' })).toBeVisible()
})

test('con hoja de compartir el CSV sale por share y la pantalla no cambia', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __shared?: { name: string; type: string } }
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true })
    Object.defineProperty(navigator, 'share', {
      value: async (data: ShareData) => {
        const file = data.files?.[0]
        if (file) w.__shared = { name: file.name, type: file.type }
      },
      configurable: true,
    })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/reportes')
  await page.getByRole('button', { name: 'Exportar CSV' }).first().click()
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { __shared?: { name: string } }).__shared?.name ?? '',
      ),
    )
    .toMatch(/\.csv$/)
  await expect(page).toHaveURL(/\/reportes/)
  await expect(page.getByRole('heading', { name: 'Reportes' })).toBeVisible()
})

test('un error de la ruta se muestra en Reportes y no abre el JSON', async ({ page }) => {
  await page.route('**/api/exports/flujo?*', (route) =>
    route.fulfill({
      status: 403,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'FORBIDDEN', message: 'No tienes permiso para exportar.' }),
    }),
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/reportes')
  await page.getByRole('button', { name: 'Exportar CSV' }).first().click()
  await expect(
    page.getByRole('alert').filter({ hasText: 'No tienes permiso para exportar.' }),
  ).toBeVisible()
  await expect(page).toHaveURL(/\/reportes/)
  await expect(page.getByRole('heading', { name: 'Reportes' })).toBeVisible()
})

test('el vendedor no entra a Reportes', async ({ page }) => {
  await loginAs(page, E2E_SELLER_EMAIL)
  await page.goto('/reportes')
  await expect(page.getByRole('heading', { name: 'Reportes' })).toHaveCount(0)
  await page.goto('/inicio')
  await expect(page.getByText('Pendiente a 7 y 30 días')).toHaveCount(0)
})
