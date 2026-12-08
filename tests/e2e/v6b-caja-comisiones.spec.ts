import { execSync } from 'node:child_process'
import path from 'node:path'
import { expect, type Page } from '@playwright/test'
import { E2E_EMAIL } from './global-setup'
import { E2E_ADMIN_EMAIL, E2E_SELLER_EMAIL, loginAs, test } from './helpers'

const EXPENSE_CONCEPT = 'Reparación del aire acondicionado'
const VOID_EXPENSE_REASON = 'Importe equivocado'

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1280, height: 900 },
] as const

function parseMoneyLabel(label: string): number {
  return Number(label.replace(/[$,−]/g, '').replace(/-/g, ''))
}

/** Secciones de Cobros: enlaces en una barra segmentada (el activo lleva `aria-current`). */
function cobrosSection(page: Page, name: 'Movimientos' | 'Por día') {
  return page.getByRole('navigation', { name: 'Secciones de Cobros' }).getByRole('link', { name })
}

async function openCobrosSection(page: Page, name: 'Movimientos' | 'Por día') {
  await cobrosSection(page, name).click()
  await expect(cobrosSection(page, name)).toHaveAttribute('aria-current', 'true')
}

/**
 * Movimientos muestra los 5 más recientes del mes y, tras «Ver todos (N)», el resto por día plegado:
 * se despliega todo, como haría una persona que busca un movimiento.
 */
async function expandAllMovements(page: Page) {
  const all = page.getByRole('button', { name: /^Ver todos \(\d+\)$/ })
  if ((await all.count()) > 0) await all.first().click()
  const days = page.locator('details > summary')
  const total = await days.count()
  for (let i = 0; i < total; i++) {
    const day = days.nth(i)
    if (!(await day.evaluate((el) => (el.parentElement as HTMLDetailsElement).open))) {
      await day.click()
    }
  }
  await page.waitForFunction(() => document.getAnimations().length === 0)
}

/**
 * «Resumen del día» de Cobros › Por día: salidas del día (todos los métodos) y neto en
 * efectivo. Antes era una tabla por método con su columna de salidas; hoy el resumen da las
 * salidas totales y el neto de cada método.
 */
async function cashOnDayTab(page: Page): Promise<{ outflows: number; cashNet: number }> {
  await page.goto('/cobros?tab=dia')
  await expect(cobrosSection(page, 'Por día')).toHaveAttribute('aria-current', 'true')
  const summary = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Resumen del día' }) })
  const outflows = await summary
    .getByText('Salidas', { exact: true })
    .locator('xpath=following-sibling::p[1]')
    .innerText()
  const cashNet = await summary
    .getByRole('listitem')
    .filter({ hasText: 'Efectivo' })
    .locator('span')
    .nth(1)
    .innerText()
  return { outflows: parseMoneyLabel(outflows), cashNet: signedMoney(cashNet) }
}

function signedMoney(label: string): number {
  const negative = /^[-−]/.test(label.trim())
  return (negative ? -1 : 1) * parseMoneyLabel(label)
}

/** CA-25: sin scroll horizontal en el documento ni en `main` (se mide en cualquier ancho). */
async function expectNoHorizontalOverflow(page: Page, where: string) {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main')
    return {
      doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      main: main ? main.scrollWidth - main.clientWidth : 0,
    }
  })
  expect(overflow.doc, `${where}: documento`).toBeLessThanOrEqual(0)
  expect(overflow.main, `${where}: main`).toBeLessThanOrEqual(0)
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
  await expect(cobrosSection(page, 'Por día')).toHaveAttribute('aria-current', 'true')
  await page.getByRole('button', { name: 'Registrar gasto' }).click()
  const sheet = page.getByRole('dialog', { name: 'Registrar gasto' })
  // MoneyField: solo dígitos y dos decimales.
  await sheet.getByLabel('Importe').fill('850')
  await expect(sheet.getByLabel('Importe')).toHaveValue('850')
  await sheet.getByLabel('Categoría').selectOption('MAINTENANCE')
  await expect(sheet.getByLabel('Método')).toHaveValue('CASH')
  await sheet.getByLabel('Concepto').fill(EXPENSE_CONCEPT)
  await sheet.getByLabel('Destino').selectOption({ label: 'Salón E2E' })
  await sheet.getByRole('button', { name: 'Guardar gasto' }).click()
  await expect(page.getByRole('dialog', { name: 'Registrar gasto' })).toHaveCount(0)
  await expect
    .poll(async () => {
      await page.goto('/cobros')
      await openCobrosSection(page, 'Movimientos')
      return await page.getByText('Gasto · Mantenimiento').count()
    })
    .toBeGreaterThan(0)
}

async function voidExpenseFromMovements(page: Page) {
  await page.goto('/cobros')
  await openCobrosSection(page, 'Movimientos')
  await expandAllMovements(page)
  await page
    .getByRole('button')
    .filter({ hasText: 'Gasto · Mantenimiento' })
    .filter({ hasText: EXPENSE_CONCEPT })
    .filter({ hasText: '−$850.00' })
    // La lista va de más nuevo a más viejo: el gasto recién registrado es el primero.
    .first()
    .click()
  // Detalle del movimiento: hoja con el título del movimiento.
  const detail = page.getByRole('dialog', { name: 'Gasto · Mantenimiento' })
  await expect(detail).toContainText(EXPENSE_CONCEPT)
  await expect(detail).toContainText('−$850.00')
  await detail.getByRole('button', { name: 'Anular gasto' }).click()
  await detail.getByLabel('Motivo de la anulación').fill(VOID_EXPENSE_REASON)
  await detail.getByRole('button', { name: 'Confirmar anulación' }).click()
  await expect(page.getByRole('button', { name: 'Confirmar anulación' })).toHaveCount(0, {
    timeout: 15_000,
  })
}

async function adminExpenseFlow(page: Page) {
  const before = await cashOnDayTab(page)
  await registerVenueExpense(page)
  const after = await cashOnDayTab(page)
  expect(after.outflows - before.outflows).toBe(850)
  expect(after.cashNet - before.cashNet).toBe(-850)
  await openCobrosSection(page, 'Movimientos')
  await expandAllMovements(page)
  await expect(page.getByText('Gasto · Mantenimiento').first()).toBeVisible()
  await expect(page.getByText(EXPENSE_CONCEPT).first()).toBeVisible()
  await voidExpenseFromMovements(page)
  await expandAllMovements(page)
  await expect(page.getByText('Anulación de gasto').first()).toBeVisible()
}

async function ownerCommissionFlow(page: Page) {
  await page.goto(`/comisiones?vendedor=${sellerUserId}`)
  await expect(page.getByRole('button', { name: 'Pagar' })).toBeVisible()
  await expect(page.getByText('Disponible', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/^Por liberar/).first()).toBeVisible()
  // Detalle por evento: el cliente es el título del evento (jerarquía, H-0014).
  await expect(
    page.getByRole('heading', { name: 'Cliente comisión E2E', level: 3 }).first(),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page, 'comisiones detalle (antes de pagar)')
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
  // Con un pago anulado y otro vigente (fila de pago con importe, estado y acción).
  await expectNoHorizontalOverflow(page, 'comisiones detalle (con pagos)')
  await page.goto('/cobros?tab=dia')
  await expect(cobrosSection(page, 'Por día')).toHaveAttribute('aria-current', 'true')
  await expect(page.getByText('Anulación de pago de comisión').first()).toBeVisible()
}

async function sellerScopeFlow(page: Page, viewport: (typeof VIEWPORTS)[number]) {
  await page.goto('/comisiones')
  await expect(page.getByRole('heading', { name: 'Mis comisiones' })).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Cliente comisión E2E', level: 3 }).first(),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page, 'mis comisiones')
  await page.goto('/cobros')
  await expect(page.getByRole('navigation', { name: 'Secciones de Cobros' })).toHaveCount(0)
  const nav = page.getByRole('navigation', { name: 'Principal' })
  await expect(nav.getByRole('link', { name: /^Cobros$/ })).toHaveCount(0)
  const disabledCobros = nav.locator('[aria-disabled="true"]').filter({ hasText: 'Cobros' })
  if (viewport.width < 768) {
    // Barra inferior del teléfono: sin Cobros ni Más; Citas y Comisiones van en la barra.
    await expect(disabledCobros).toHaveCount(0)
    await expect(nav.getByRole('link', { name: 'Citas' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Comisiones' })).toBeVisible()
    await expect(nav.getByRole('button', { name: 'Más' })).toHaveCount(0)
  } else {
    // Barra lateral (md+): sin permiso de caja, Cobros no aparece (side-nav-model.ts).
    await expect(disabledCobros).toHaveCount(0)
    await expect(nav).not.toContainText('Cobros')
  }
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
      await sellerScopeFlow(page, viewport)
    }
  })
})
