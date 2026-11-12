import { execSync } from 'node:child_process'
import { test as base, expect } from '@playwright/test'
import { sembrarSalonLanding } from './landing-setup'

// `FILES_DIR` llega del proceso de Playwright (playwright.config.ts): la carga poda fotos
// en la carpeta del e2e, nunca en ./files de desarrollo.
const env = { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL ?? '', OPERATOR: 'e2e' }
const cli = (args: string) =>
  execSync(`node --import tsx src/cli/index.ts ${args}`, { stdio: 'pipe', env })
// La página es pública: sin la sesión del worker.
const test = base.extend({ storageState: { cookies: [], origins: [] } })

test.describe('página pública', () => {
  let limpiar: (() => Promise<void>) | undefined

  test.beforeAll(async () => {
    ;({ limpiar } = await sembrarSalonLanding(process.env.E2E_LANDING_OCUPADO!))
  })

  // Ninguna otra suite debe ver la landing en `/` ni el segundo salón.
  test.afterAll(async () => {
    try {
      cli('landing unpublish --operator e2e')
    } finally {
      await limpiar?.()
    }
  })

  test('sin contenido, / lleva al login', async ({ page }) => {
    cli('landing unpublish --operator e2e')
    await page.goto('/')
    await expect(page).toHaveURL(/\/login/)
  })

  test('con contenido: hero, consulta ocupada con sugerencias y WhatsApp', async ({ page }) => {
    // Usa la carpeta que prepara tests/e2e/landing-setup.ts (fotos generadas con sharp) y un día ocupado sembrado.
    cli(`landing load --dir ${process.env.E2E_LANDING_DIR} --apply --operator e2e`)
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.getByLabel('Fecha').fill(process.env.E2E_LANDING_OCUPADO!)
    await page.getByRole('button', { name: 'Consultar' }).click()
    await expect(page.getByText('Ocupada')).toBeVisible()
    const apartar = page.getByRole('link', { name: /Apartar por WhatsApp/ }).first()
    await expect(apartar).toHaveAttribute('href', /^https:\/\/wa\.me\/52\d{10}\?text=/)
    await expect(page.locator('iframe[src*="google.com/maps"]')).toHaveCount(1)
  })
})
