import { expect } from '@playwright/test'
import { e2eDate, monthStart } from './dates'
import { createDraftAndOpen, login, openPaymentEntry, test } from './helpers'

test('C-7: el aviso de duplicado del servidor no sobrevive a un cambio de teléfono', async ({
  page,
}) => {
  await login(page)
  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill('Ana Ruiz')
  await page.getByLabel('Teléfono').fill('6645550101')
  await page.getByLabel('Fecha de interés').fill(e2eDate('v2DuplicadoPrimero'))
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await expect(
    page.getByRole('alertdialog').filter({ hasText: 'Guardado como borrador' }),
  ).toBeVisible()

  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill('Ana R.')
  await page.getByLabel('Teléfono').fill('6645550101')
  await page.getByLabel('Fecha de interés').fill(e2eDate('v2DuplicadoSegundo'))
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  // Aviso del servidor (role=alert) con "Crear uno nuevo de todos modos".
  await expect(page.getByRole('button', { name: 'Crear uno nuevo de todos modos' })).toBeVisible()

  await page.getByLabel('Teléfono').fill('6645550199')
  await expect(page.getByText('Ya existe un cliente con este teléfono')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Usar este cliente/ })).toHaveCount(0)
})

test('C-9: cancelar con error conserva motivo y cargo', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Cancela',
    phone: '6645550102',
    date: e2eDate('v2Cancela'),
  })
  await page.getByRole('tab', { name: 'Acciones' }).click()
  await page.getByLabel('Motivo de cancelación').fill('Cliente desistió')
  await page.getByLabel('Cargo por cancelación (opcional)').fill('1')
  await page.getByRole('button', { name: 'Cancelar evento' }).click()
  await expect(page.getByText('El cargo no puede exceder lo contratado')).toBeVisible()
  await expect(page.getByLabel('Motivo de cancelación')).toHaveValue('Cliente desistió')
  await expect(page.getByLabel('Cargo por cancelación (opcional)')).toHaveValue('1')
})

test('C-9: bloquear una fecha ocupada conserva el motivo', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Bloqueo',
    phone: '6645550103',
    date: e2eDate('v2Bloqueo'),
  })
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await openPaymentEntry(page)
  await page.getByLabel('Registrar abono ahora').uncheck()
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(page.getByText('Apartado vence:')).toBeVisible()
  const bloqueo = e2eDate('v2Bloqueo')
  await page.goto(`/calendario?mes=${monthStart(bloqueo)}&dia=${bloqueo}&bloqueo=1`)
  await page.getByLabel('Motivo').fill('Fumigación')
  await page.getByRole('button', { name: 'Bloquear fecha' }).click()
  await expect(page.getByText(/ya está ocupado/)).toBeVisible()
  await expect(page.getByLabel('Motivo')).toHaveValue('Fumigación')
})

test('C-8: si la red falla, el reintento de Apartar reutiliza la misma clave', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Red',
    phone: '6645550104',
    date: e2eDate('v2Red'),
  })
  const keys: string[] = []
  let abortNext = true
  await page.route(/\/eventos\//, async (route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.continue()
    const key =
      /idempotencyKey[\s\S]*?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/.exec(
        request.postData() ?? '',
      )?.[1]
    if (key) keys.push(key)
    if (abortNext) {
      abortNext = false
      return route.abort()
    }
    return route.continue()
  })
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await openPaymentEntry(page)
  await page.getByLabel('Registrar abono ahora').uncheck()
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(page.getByText('No se pudo completar')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Apartar', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(page.getByText('Apartado vence:')).toBeVisible()
  expect(keys).toHaveLength(2)
  expect(keys[1]).toBe(keys[0])
})
