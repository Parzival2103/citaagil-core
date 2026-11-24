import { expect } from '@playwright/test'
import { withPgClient } from '../helpers/db'
import { e2eDate } from './dates'
import {
  addFreeLine,
  createDraftAndOpen,
  login,
  openPaymentEntry,
  test,
  eventStatus,
} from './helpers'

test('V3b: devolver parte de un abono, no anular el abono con devolución vigente, anular la devolución', async ({
  page,
}) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Devolución',
    phone: '6645550401',
    date: e2eDate('v3bDevolucion'),
  })
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await openPaymentEntry(page)
  await page.getByLabel('Registrar abono ahora').check()
  await page.getByLabel('Importe').fill('4500.00')
  await page.getByRole('button', { name: 'Apartar y abonar' }).click()
  await expect(eventStatus(page, 'Confirmado')).toBeVisible()

  await page.getByRole('tab', { name: 'Pagos' }).click()
  await page.getByRole('button', { name: 'Devolución parcial' }).click()
  await page.getByLabel('Importe a devolver').fill('1000.00')
  await page.getByLabel('Motivo de la devolución').fill('Quitó la mesa de dulces')
  await page.getByRole('button', { name: 'Confirmar devolución' }).click()
  await expect(page.getByText(/Devuelto .* · \$1,000\.00 · Quitó la mesa de dulces/)).toBeVisible()
  await expect(page.getByText('$3,500.00').first()).toBeVisible()

  await page.getByRole('button', { name: 'Anular abono de $4,500.00' }).click()
  await page.getByLabel('Motivo de la anulación').fill('Prueba')
  await page.getByRole('button', { name: 'Confirmar anulación' }).click()
  await expect(page.getByText(/tiene devoluciones vigentes/)).toBeVisible()
  await page.getByRole('button', { name: 'No anular' }).click()

  await page.getByRole('button', { name: 'Anular devolución de $1,000.00' }).click()
  await page.getByLabel('Motivo para anular la devolución').fill('No se entregó el dinero')
  await page.getByRole('button', { name: 'Confirmar anulación de la devolución' }).click()
  await expect(
    page.getByText(/Devolución anulada el .* · Motivo: No se entregó el dinero/),
  ).toBeVisible()
})

test('V3b: en un evento confirmado, P/A cambia el precio con motivo; los datos no mueven la fecha', async ({
  page,
}) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Precio',
    phone: '6645550402',
    date: e2eDate('v3bPrecio'),
  })
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await openPaymentEntry(page)
  await page.getByLabel('Registrar abono ahora').check()
  await page.getByLabel('Importe').fill('4500.00')
  await page.getByRole('button', { name: 'Apartar y abonar' }).click()
  await expect(eventStatus(page, 'Confirmado')).toBeVisible()

  await page.getByRole('tab', { name: 'Datos' }).click()
  // Solo lo que se ve: el calendario queda oculto (no desmontado) detrás del evento tras
  // «Guardar y continuar», con su hoja de «Nueva reserva» dentro.
  await expect(page.getByLabel('Fecha de interés').filter({ visible: true })).toHaveCount(0)
  await page.getByLabel('Asistentes').fill('180')
  await page.getByRole('button', { name: 'Guardar datos' }).click()
  await expect(page.getByLabel('Asistentes')).toHaveValue('180')

  await page.getByRole('tab', { name: 'Precio' }).click()
  await page.getByLabel('Tipo de línea').selectOption('DISCOUNT')
  await page.getByLabel('Descripción').fill('Descuento final')
  await page.getByLabel('Importe').fill('1000.00')
  // Agregar un descuento no pide motivo (cambio aprobado por el usuario, 2026-11-14).
  await page.getByRole('button', { name: 'Agregar línea' }).click()
  await expect(page.getByRole('group', { name: 'Total contratado' })).toContainText('$14,000.00')
  await expect(page.getByLabel('Motivo del cambio')).toHaveCount(0)
})

test('V3b: la ficha del cliente lista sus abonos con enlace al evento', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Ficha Pagos',
    phone: '6645550403',
    date: e2eDate('v3bFichaPagos'),
  })
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await openPaymentEntry(page)
  await page.getByLabel('Registrar abono ahora').check()
  await page.getByLabel('Importe').fill('2000.00')
  await page.getByRole('button', { name: 'Apartar y abonar' }).click()
  await expect(eventStatus(page, 'Apartado')).toBeVisible()

  const customerId = await withPgClient(async (c) => {
    const r = await c.query<{ id: string }>(`SELECT id FROM customers WHERE phone = '6645550403'`)
    return r.rows[0]!.id
  })
  await page.goto(`/clientes/${customerId}`)
  // El historial de la ficha va en pestañas (Eventos, Citas, Pagos): los abonos están en «Pagos».
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await expect(page.getByRole('tab', { name: 'Pagos' })).toHaveAttribute('aria-selected', 'true')
  const pagos = page.getByRole('tabpanel', { name: 'Pagos' })
  await expect(pagos.getByText('Sin pagos registrados')).toHaveCount(0)
  const row = pagos.getByRole('link', { name: /\$2,000\.00/ })
  await expect(row).toBeVisible()
  await row.click()
  await expect(page.getByRole('heading', { name: 'Cliente Ficha Pagos' })).toBeVisible()
})
