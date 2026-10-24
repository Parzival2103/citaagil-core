import { execSync } from 'node:child_process'
import path from 'node:path'
import { expect, type Page } from '@playwright/test'
import { E2E_EMAIL } from './global-setup'
import {
  E2E_ADMIN_EMAIL,
  E2E_SELLER_EMAIL,
  loginAs,
  test,
} from './helpers'

const EXPENSE_CONCEPT = 'Reparación del aire acondicionado'
const VOID_EXPENSE_REASON = 'Importe equivocado'

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1280, height: 900 },
] as const

function parseMoneyLabel(label: string): number {
  return Number(label.replace(/[$,−]/g, '').replace(/-/g, ''))
}

async function cashOutflowsOnDayTab(page: Page): Promise<number> {
  await page.goto('/cobros?tab=dia')
  await expect(page.getByRole('tab', { name: 'Por día' })).toHaveAttribute('aria-selected', 'true')
  if (await page.getByText('Sin movimientos este día.').isVisible()) return 0
  const text = await page.getByRole('row', { name: /Efectivo/ }).getByRole('cell').nth(2).innerText()
  return parseMoneyLabel(text)
}

let sellerUserId = ''

test.beforeAll(() => {
  const seedScript = path.join(process.cwd(), 'tests/helpers/v6b-e2e-seed.ts')
  sellerUserId = execSync(`node --import tsx "${seedScript}"`, {
    encoding: 'utf8',
    env: {
      ...process.env,
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? '',
      BETTER_AUTH_URL: 'http://127.0.0.1:3100',
      APP_URL: 'http://127.0.0.1:3100',
    },
  }).trim()
})

async function registerVenueExpense(page: Page) {
  await page.goto('/cobros?tab=dia')
  await expect(page.getByRole('tab', { name: 'Por día' })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('button', { name: 'Registrar gasto' }).click()
  await page.getByLabel('Importe').fill('850')
  await page.getByLabel('Categoría').selectOption('MAINTENANCE')
  await page.getByLabel('Concepto').fill(EXPENSE_CONCEPT)
  await page.getByLabel('Destino').selectOption({ label: 'Salón E2E' })
  await page.getByRole('button', { name: 'Guardar gasto' }).click()
  await expect
    .poll(async () => {
      await page.goto('/cobros')
      await page.getByRole('tab', { name: 'Movimientos' }).click()
      return await page.getByText('Gasto · Mantenimiento').count()
    })
    .toBeGreaterThan(0)
}

async function voidExpenseFromMovements(page: Page) {
  await page.goto('/cobros')
  await page.getByRole('tab', { name: 'Movimientos' }).click()
  await page
    .getByRole('button')
    .filter({ hasText: 'Gasto · Mantenimiento' })
    .filter({ hasText: EXPENSE_CONCEPT })
    .filter({ hasText: '−$850.00' })
    .last()
    .click()
  await page.getByRole('button', { name: 'Anular gasto' }).click()
  await page.getByLabel('Motivo de la anulación').fill(VOID_EXPENSE_REASON)
  await page.getByRole('button', { name: 'Confirmar anulación' }).click()
  await expect(page.getByRole('button', { name: 'Confirmar anulación' })).toHaveCount(0, {
    timeout: 15_000,
  })
}

async function adminExpenseFlow(page: Page) {
  const outBefore = await cashOutflowsOnDayTab(page)
  await registerVenueExpense(page)
  expect(await cashOutflowsOnDayTab(page) - outBefore).toBe(850)
  await page.getByRole('tab', { name: 'Movimientos' }).click()
  await expect(page.getByText('Gasto · Mantenimiento').first()).toBeVisible()
  await expect(page.getByText(EXPENSE_CONCEPT).first()).toBeVisible()
  await voidExpenseFromMovements(page)
  await expect(page.getByText('Anulación de gasto').first()).toBeVisible()
}

async function ownerCommissionFlow(page: Page) {
  await page.goto(`/comisiones?vendedor=${sellerUserId}`)
  await expect(page.getByRole('button', { name: 'Pagar' })).toBeVisible()
  await page.getByRole('button', { name: 'Pagar' }).click()
  await page.getByLabel('Importe').fill('200')
  await page.getByRole('button', { name: 'Registrar pago' }).click()
  await expect(page.getByRole('button', { name: 'Anular', exact: true })).toBeVisible({
    timeout: 15_000,
  })
  await page.getByRole('button', { name: 'Anular', exact: true }).click()
  await page.getByLabel('Motivo').fill('Pago duplicado en prueba')
  await page.getByRole('button', { name: 'Anular pago' }).click()
  await expect(page.getByText('Anulado')).toBeVisible({ timeout: 15_000 })
  await page.goto('/cobros')
  await page.getByRole('tab', { name: 'Movimientos' }).click()
  await expect(page.getByText('Anulación de pago de comisión').first()).toBeVisible()
}

async function sellerScopeFlow(page: Page) {
  await page.goto('/comisiones')
  await expect(page.getByRole('heading', { name: 'Mis comisiones' })).toBeVisible()
  await page.goto('/cobros')
  await expect(page.getByRole('tab', { name: 'Movimientos' })).toHaveCount(0)
  const nav = page.getByRole('navigation', { name: 'Principal' })
  await expect(nav.getByRole('link', { name: /^Cobros$/ })).toHaveCount(0)
  await expect(nav.locator('[aria-disabled="true"]').filter({ hasText: 'Cobros' })).toBeVisible()
}

test.describe('V6b caja y comisiones', () => {
  test.use({ storageState: { cookies: [], origins: [] } })
  test.setTimeout(120_000)

  test('recorrido en 390 y 1280 px', async ({ page }) => {
    await loginAs(page, E2E_ADMIN_EMAIL)
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport)
      await adminExpenseFlow(page)
    }

    await loginAs(page, E2E_EMAIL)
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport)
      await ownerCommissionFlow(page)
    }

    await loginAs(page, E2E_SELLER_EMAIL)
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport)
      await sellerScopeFlow(page)
    }
  })
})
