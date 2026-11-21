import { expect, test } from '@playwright/test'
import { e2eDate } from '../dates'
import { E2E_EMAIL, E2E_PASSWORD } from '../global-setup'
import {
  addFreeLine,
  createDraftAndOpen,
  currentContract,
  eventStatus,
  openPaymentEntry,
  renderPendingDocuments,
} from '../helpers'
import { resetToFreshInstall } from './fresh-install'

// El recorrido completo (seis pasos + cliente + captura + abono + PDF) pasa de 30 s.
test.setTimeout(120_000)

test.beforeAll(resetToFreshInstall)

test('CA-11: instalación nueva → asistente → cliente → captura rápida → apartar → abono → contrato READY', async ({
  page,
}) => {
  // Entrar: la instalación vacía manda al asistente.
  await page.goto('/inicio')
  await page.getByLabel('Correo').fill(E2E_EMAIL)
  await page.getByLabel('Contraseña').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/empezar\/empresa/)
  await expect(page.getByRole('heading', { name: 'Tu empresa' })).toBeVisible()

  // Un dueño sin terminar no sale por la URL: Configuración lo regresa al asistente.
  await page.goto('/configuracion/politicas')
  await expect(page).toHaveURL(/\/empezar\/empresa/)

  // 1 Empresa
  await expect(page.getByText('Paso 1 de 6')).toBeVisible()
  await expect(page.getByText('Se fija al apartar la primera fecha.')).toBeVisible()
  await page.getByLabel('Nombre de empresa').fill('Villa Aurora')
  await page.getByRole('button', { name: 'Continuar' }).click()

  // 2 Salón
  await expect(page).toHaveURL(/\/empezar\/salon/)
  await expect(page.getByRole('heading', { name: 'Tu primer salón' })).toBeVisible()
  await page.getByLabel('Nombre del salón').fill('Salón Jardín')
  await expect(page.getByLabel('Capacidad (personas)')).toHaveValue('100')
  await page.getByLabel('Capacidad (personas)').fill('150')
  // Día completo: el paso no pide montaje ni limpieza (CFG-RN-30).
  await expect(page.getByText('Montaje y limpieza')).toHaveCount(0)
  await expect(page.getByLabel('Montaje (min antes)')).toHaveCount(0)
  await expect(page.getByLabel('Cómo se renta')).toHaveCount(0)
  await page.getByRole('button', { name: 'Continuar' }).click()

  // 3 Políticas (valores sugeridos)
  await expect(page).toHaveURL(/\/empezar\/politicas/)
  await expect(page.getByRole('heading', { name: 'Políticas' })).toBeVisible()
  await expect(page.getByLabel('Horas de apartado')).toHaveValue('48')
  await page.getByRole('button', { name: 'Continuar' }).click()

  // 4 Catálogo
  await expect(page).toHaveURL(/\/empezar\/catalogo/)
  await expect(page.getByRole('heading', { name: 'Paquetes y servicios' })).toBeVisible()
  await page.locator('#itemName-0').fill('Paquete boda')
  await page.getByLabel('Precio (MXN)').fill('15000.00')
  await page.getByRole('button', { name: 'Continuar' }).click()

  // 5 Equipo
  await expect(page).toHaveURL(/\/empezar\/equipo/)
  await expect(page.getByRole('heading', { name: 'Tu equipo' })).toBeVisible()
  await page.locator('#name').fill('Vendedora Uno')
  await page.getByLabel('Correo').fill('vendedora.uno@citaagil.local')
  await page.getByLabel('Contraseña temporal (mínimo 10)').fill('clave-temporal-12')
  await page.getByRole('button', { name: 'Agregar usuario' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Usuario agregado' })).toBeVisible()
  await page.getByRole('link', { name: 'Continuar' }).click()

  // 6 Listo
  await expect(page).toHaveURL(/\/empezar\/listo/)
  await expect(page.getByRole('heading', { name: 'Listo para operar' })).toBeVisible()
  await expect(page.getByText('Tras apartar')).toBeVisible()
  await page.getByRole('link', { name: 'Ir a Inicio' }).click()

  // Inicio: franja plegada con 5 de 8
  await expect(page).toHaveURL(/\/inicio/)
  const strip = page.getByRole('button', { name: /Primeros pasos/ })
  await expect(strip).toContainText('5 de 8')
  await expect(strip).toHaveAttribute('aria-expanded', 'false')
  await strip.click()
  await expect(strip).toHaveAttribute('aria-expanded', 'true')

  // Primer cliente desde la lista
  await page.getByRole('link', { name: 'Registrar' }).click()
  await expect(page).toHaveURL(/\/clientes\?nuevo=1/)
  // La hoja se abre después de la navegación: se espera y se acota a ella para no
  // tocar campos ocultos de pasos anteriores que siguen en el DOM.
  const sheet = page.getByRole('dialog', { name: 'Nuevo cliente' })
  await expect(sheet).toBeVisible()
  await sheet.getByLabel('Nombre', { exact: true }).fill('Cliente Primero')
  await sheet.getByLabel('Teléfono', { exact: true }).fill('6645550911')
  await sheet.getByRole('button', { name: 'Crear cliente' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Cliente creado.' })).toBeVisible()

  // Captura rápida → apartar y abonar → confirmación automática
  await createDraftAndOpen(page, {
    name: 'Cliente Boda',
    phone: '6645550912',
    date: e2eDate('onboardingCa11'),
  })
  await addFreeLine(page, 'Paquete boda', '15000.00')
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await openPaymentEntry(page)
  await page.getByLabel('Registrar abono ahora').check()
  await page.getByLabel('Importe').fill('4500.00')
  await page.getByRole('button', { name: 'Apartar y abonar' }).click()
  await expect(eventStatus(page, 'Confirmado')).toBeVisible()

  // Contrato PDF READY
  await page.getByRole('tab', { name: 'Documentos' }).click()
  await expect(currentContract(page).getByText('Versión 1', { exact: true })).toBeVisible()
  renderPendingDocuments()
  const contract = currentContract(page)
  const download = contract.getByRole('link', { name: 'Descargar' })
  await expect(download).toBeVisible({ timeout: 15_000 })
  const res = await page.request.get(String(await download.getAttribute('href')))
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('application/pdf')
  expect((await res.body()).subarray(0, 4).toString()).toBe('%PDF')

  // Todo hecho: la franja desaparece
  await page.goto('/inicio')
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: /Primeros pasos/ })).toHaveCount(0)
})

test('el asistente se recorre con teclado', async ({ page }) => {
  await resetToFreshInstall()
  await page.goto('/inicio')
  await page.getByLabel('Correo').fill(E2E_EMAIL)
  await page.getByLabel('Contraseña').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/empezar\/empresa/)
  await page.getByLabel('Nombre de empresa').focus()
  await page.keyboard.type('Villa Teclado')
  await page.getByRole('button', { name: 'Continuar' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/empezar\/salon/)
  await expect(page.getByRole('link', { name: 'Atrás' })).toBeVisible()
})
