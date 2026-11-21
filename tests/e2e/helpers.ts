import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { expect, test as base, type Page } from '@playwright/test'
import { E2E_EMAIL, E2E_PASSWORD } from './global-setup'

export { expect }

// Mismo origen que `playwright.config.ts`. El worker entra una vez y guarda la cookie.
const baseURL = 'http://127.0.0.1:3100'

type WorkerFixtures = {
  workerStorageState: string
}

/**
 * Una sesión por worker. `next start` deja activo el tope de 5 logins por minuto;
 * el resto de los tests reutiliza esta storageState y `login` no vuelve a entrar.
 */
export const test = base.extend<object, WorkerFixtures>({
  storageState: async ({ workerStorageState }, consume) => {
    await consume(workerStorageState)
  },
  workerStorageState: [
    async ({ browser }, consume) => {
      const fileName = path.resolve(
        test.info().project.outputDir,
        `.auth/${test.info().parallelIndex}.json`,
      )
      fs.mkdirSync(path.dirname(fileName), { recursive: true })
      const page = await browser.newPage({ baseURL, storageState: { cookies: [], origins: [] } })
      await login(page)
      await page.context().storageState({ path: fileName })
      await page.close()
      await consume(fileName)
    },
    { scope: 'worker' },
  ],
})

export const E2E_ADMIN_EMAIL = 'e2e-admin@citaagil.local'
export const E2E_SELLER_EMAIL = 'e2e-seller@citaagil.local'

/** Entra solo si esta página no tiene sesión. Con la storageState del worker no gasta otro intento. */
export async function login(page: Page): Promise<void> {
  await page.goto('/inicio')
  if (new URL(page.url()).pathname === '/inicio') return
  await page.getByLabel('Correo').fill(E2E_EMAIL)
  await page.getByLabel('Contraseña').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/inicio/)
}

/** Cambia de usuario (limpia cookies y vuelve a entrar). */
export async function loginAs(page: Page, email: string, password = E2E_PASSWORD): Promise<void> {
  await page.context().clearCookies()
  await page.goto('/inicio')
  if (new URL(page.url()).pathname === '/inicio') return
  await page.getByLabel('Correo').fill(email)
  await page.getByLabel('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/inicio/)
}

/** Crea un borrador con cliente nuevo desde la captura rápida y abre su Detalle. La fecha debe ser un día que ningún otro borrador de este salón use (EVT-RN-03). */
export async function createDraftAndOpen(
  page: Page,
  p: { name: string; phone: string; date: string },
): Promise<void> {
  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill(p.name)
  await page.getByLabel('Teléfono').fill(p.phone)
  await page.getByLabel('Fecha de interés').fill(p.date)
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Guardado como borrador' })).toBeVisible()
  await page.getByRole('link', { name: 'Completar' }).click()
  await expect(page.getByRole('heading', { name: p.name })).toBeVisible()
}

/** Abre el formulario de abono de la pestaña Pagos (en línea o en hoja según el ancho). */
export async function openPaymentEntry(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Registrar abono', exact: true }).click()
}

/**
 * Chip de estado del detalle del evento. Con el shell en el layout, la leyenda
 * del calendario puede quedar oculta en el DOM tras soft-nav; no usar getByText suelto.
 */
export function eventStatus(
  page: Page,
  label: 'Apartado' | 'Confirmado' | 'Cotizado' | 'Borrador',
) {
  return page
    .getByRole('main')
    .locator('span')
    .filter({ hasText: new RegExp(`^${label}$`) })
}

/** Agrega una línea de importe libre desde la pestaña Precio (solo P/A). */
export async function addFreeLine(page: Page, description: string, amount: string): Promise<void> {
  await page.getByRole('tab', { name: 'Precio' }).click()
  await page.getByLabel('Tipo de línea').selectOption('BASE')
  await page.getByLabel('Descripción').fill(description)
  await page.getByLabel('Importe unitario').fill(amount)
  await page.getByRole('button', { name: 'Agregar línea' }).click()
  await expect(page.getByText(description)).toBeVisible()
}

/** Tarjeta del contrato vigente en la pestaña Documentos (su nombre es «Contrato C-000123»). */
export function currentContract(page: Page) {
  return page.getByRole('article', { name: /^Contrato C-\d{6}$/ })
}

/** El worker no corre en e2e: el mismo render lo hace la CLI, contra la base y FILES_DIR de la app. */
export function renderPendingDocuments(): void {
  execSync('node --import tsx src/cli/index.ts render-pending', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL ?? '', OPERATOR: 'e2e' },
  })
}

/** Fecha local de la empresa (America/Tijuana, la zona por defecto) a `days` de hoy. */
export function localDate(days: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Tijuana',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() + days * 86_400_000))
}

/**
 * Teléfonos 66455506xx: no los usa ningún otro e2e. El borrador previo a la cita toma su propio
 * día (`draftDate`): el salón E2E es único y la captura rechaza un día ya tomado (EVT-RN-03).
 */
export async function appointmentFromCustomer(
  page: Page,
  p: { name: string; phone: string; date: string; time: string; draftDate: string },
): Promise<string> {
  await createDraftAndOpen(page, { name: p.name, phone: p.phone, date: p.draftDate })
  await page.goto(`/clientes?q=${p.phone}`)
  await page.getByRole('link', { name: new RegExp(p.name) }).click()
  await page.getByRole('link', { name: 'Nueva cita' }).first().click()
  await expect(page.getByText(`Cliente: ${p.name}`)).toBeVisible()
  await page.getByLabel('Fecha', { exact: true }).fill(p.date)
  await page.getByLabel('Hora', { exact: true }).fill(p.time)
  await page.getByRole('button', { name: 'Agendar cita' }).click()
  await expect(page.getByRole('heading', { name: p.name })).toBeVisible()
  return page.url()
}
