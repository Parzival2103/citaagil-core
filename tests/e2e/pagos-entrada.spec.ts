import { expect, test } from '@playwright/test'
import { e2eDate } from './dates'
import { addFreeLine, createDraftAndOpen, eventStatus, login, openPaymentEntry } from './helpers'

test('Pagos vacío: el primer abono aparta desde la hoja', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Entrada',
    phone: '6645550721',
    date: e2eDate('pagosEntradaAparta'),
  })
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await expect(page.getByText('Todavía no hay abonos')).toBeVisible()
  await expect(page.getByText('El primer abono aparta la fecha.')).toBeVisible()

  await openPaymentEntry(page)
  const sheet = page.getByRole('dialog', { name: 'Apartar y registrar abono' })
  await expect(sheet.getByLabel('Registrar abono ahora')).toBeChecked()
  await sheet.getByLabel('Importe').fill('4500.00')
  await page.getByRole('button', { name: 'Apartar y abonar' }).click()
  await expect(page.getByText('Fecha apartada')).toBeVisible()
  await expect(eventStatus(page, 'Confirmado')).toBeVisible()
  await expect(page.getByText('Todavía no hay abonos')).toHaveCount(0)
})

test('Datos ya no tiene la sección Reserva', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Datos',
    phone: '6645550722',
    date: e2eDate('pagosEntradaDatos'),
  })
  await page.getByRole('tab', { name: 'Datos' }).click()
  await expect(page.getByRole('heading', { name: 'Reserva' })).toHaveCount(0)
})

test('Reprogramar está en Acciones', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Acciones',
    phone: '6645550723',
    date: e2eDate('pagosEntradaAcciones'),
  })
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await openPaymentEntry(page)
  await page.getByLabel('Registrar abono ahora').uncheck()
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(eventStatus(page, 'Apartado')).toBeVisible()

  await page.getByRole('tab', { name: 'Acciones' }).click()
  await expect(page.getByRole('heading', { name: 'Reprogramar' })).toBeVisible()
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await expect(page.getByRole('heading', { name: 'Reprogramar' })).toHaveCount(0)
})

test.describe('escritorio', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false })

  test('el formulario se abre en la misma pestaña, sin hoja', async ({ page }) => {
    await login(page)
    await createDraftAndOpen(page, {
      name: 'Cliente Escritorio',
      phone: '6645550724',
      date: e2eDate('pagosEntradaEscritorio'),
    })
    await addFreeLine(page, 'Renta del salón', '15000.00')
    await page.getByRole('tab', { name: 'Pagos' }).click()
    await openPaymentEntry(page)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const apartar = page.getByRole('region', { name: 'Apartar y registrar abono' })
    await expect(apartar).toBeVisible()
    await apartar.getByLabel('Importe').fill('4500.00')
    await apartar.getByRole('button', { name: 'Apartar y abonar' }).click()
    await expect(eventStatus(page, 'Confirmado')).toBeVisible()

    // Con abonos, el panel abre bajo el botón y antes de la lista: no queda fuera de la pantalla.
    await openPaymentEntry(page)
    const panel = page.getByRole('region', { name: 'Registrar abono' })
    await expect(panel).toBeInViewport()
    const abono = page.getByRole('listitem').filter({ hasText: '$4,500.00' }).first()
    const [panelBox, abonoBox] = await Promise.all([panel.boundingBox(), abono.boundingBox()])
    expect(panelBox!.y).toBeLessThan(abonoBox!.y)
  })
})
