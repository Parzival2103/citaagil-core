import { expect, type Page } from '@playwright/test'
import { withPgClient } from '../helpers/db'
import { e2eDate } from './dates'
import {
  addFreeLine,
  createDraftAndOpen,
  currentContract,
  login,
  openPaymentEntry,
  renderPendingDocuments,
  test,
  eventStatus,
} from './helpers'

/** Cotiza 15 000.00 y usa "Apartar y abonar" con el anticipo (4 500.00): queda Confirmado. */
async function confirmWithDeposit(page: Page, p: { name: string; phone: string; date: string }) {
  await createDraftAndOpen(page, p)
  await addFreeLine(page, 'Paquete boda', '15000.00')
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await openPaymentEntry(page)
  await page.getByLabel('Registrar abono ahora').check()
  await page.getByLabel('Importe').fill('4500.00')
  await page.getByRole('button', { name: 'Apartar y abonar' }).click()
  await expect(eventStatus(page, 'Confirmado')).toBeVisible()
}

// El plan pedía las fechas de v3bFichaPagos y v4aRecibo, que ya ocupan v3b y v4a en la misma
// sede: cada confirmado tiene su propio uso en `E2E_SLOTS` (tests/e2e/dates.ts).
test('CA-11 (tramo V4): apartar y abonar → confirmado → contrato READY descargado', async ({
  page,
}) => {
  await login(page)
  await confirmWithDeposit(page, {
    name: 'Cliente Contrato',
    phone: '6645550501',
    date: e2eDate('v4bContrato'),
  })
  await page.getByRole('tab', { name: 'Documentos' }).click()
  await expect(currentContract(page).getByText('Versión 1', { exact: true })).toBeVisible()
  await expect(page.getByText('Generando…').first()).toBeVisible()

  renderPendingDocuments()
  const contract = currentContract(page)
  const download = contract.getByRole('link', { name: 'Descargar' })
  await expect(download).toBeVisible({ timeout: 15_000 })

  // H-0012: los botones del contrato vigente arrancan en la columna del texto, no en el borde de la tarjeta.
  const titleBox = await contract.getByRole('heading', { name: /^Contrato C-\d{6}$/ }).boundingBox()
  const shareBox = await contract.getByRole('button', { name: 'Compartir' }).boundingBox()
  expect(titleBox).not.toBeNull()
  expect(shareBox).not.toBeNull()
  expect(Math.abs(shareBox!.x - titleBox!.x)).toBeLessThan(2)

  const res = await page.request.get(String(await download.getAttribute('href')))
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('application/pdf')
  expect((await res.body()).subarray(0, 4).toString()).toBe('%PDF')
})

test('CA-6 en pantalla: nueva versión con motivo y estado de cuenta', async ({ page }) => {
  await login(page)
  await confirmWithDeposit(page, {
    name: 'Cliente Versiones',
    phone: '6645550502',
    date: e2eDate('v4bVersiones'),
  })
  await page.getByRole('tab', { name: 'Documentos' }).click()
  await expect(currentContract(page).getByText('Versión 1', { exact: true })).toBeVisible()

  // H-0011: «Nueva versión» abre la ventana flotante; «No emitir» la cierra sin cambios.
  await page.getByRole('button', { name: 'Nueva versión' }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('Nueva versión del contrato', { exact: true })).toBeVisible()
  await expect(dialog.getByText(/El contrato C-\d{6} queda sustituido/)).toBeVisible()
  await dialog.getByRole('button', { name: 'No emitir' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(currentContract(page).getByText('Versión 1', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Nueva versión' }).click()
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Motivo de la nueva versión').fill('Cambió el horario')
  await dialog.getByRole('button', { name: 'Emitir nueva versión' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: 'Nueva versión emitida' })).toBeVisible()
  await expect(currentContract(page).getByText('Versión 2', { exact: true })).toBeVisible()
  await expect(page.getByText('Motivo: Cambió el horario')).toBeVisible()
  await page.getByText('Versiones anteriores (1)').click()
  await expect(page.getByText(/^Sustituido por C-\d{6}$/)).toBeVisible()

  await page.getByRole('button', { name: 'Generar estado de cuenta' }).click()
  await expect(page.getByText(/^Estado de cuenta E-\d{6}$/)).toBeVisible()

  renderPendingDocuments()
  await expect(page.getByRole('link', { name: 'Descargar' })).toHaveCount(4, { timeout: 15_000 })

  // Un documento sustituido usa los mismos botones que el vigente: Compartir (principal) y luego
  // Descargar (con borde), en ese orden.
  const superseded = page.getByRole('listitem').filter({ hasText: /Sustituido por C-\d{6}/ })
  const sharePrimary = superseded.getByRole('button', { name: 'Compartir' })
  const sharePrimaryDisplay = currentContract(page).getByRole('button', { name: 'Compartir' })
  await expect(sharePrimary).toBeVisible()
  const order = await superseded
    .locator('button, a')
    .evaluateAll((els) => els.map((el) => (el.textContent ?? '').trim()))
  expect(order).toEqual(['Compartir', 'Descargar'])
  const bg = (loc: typeof sharePrimary) =>
    loc.evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(await bg(sharePrimary)).toBe(await bg(sharePrimaryDisplay))
  const transparent = await superseded
    .getByRole('link', { name: 'Descargar' })
    .evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(await bg(sharePrimary)).not.toBe(transparent)

  const kinds = await withPgClient(async (c) => {
    const r = await c.query<{ kind: string; n: number }>(
      `SELECT d.kind::text AS kind, count(*)::int AS n FROM issued_documents d
         JOIN events e ON e.id = d.event_id JOIN customers cu ON cu.id = e.customer_id
        WHERE cu.phone = '6645550502' AND d.render_status = 'READY'
        GROUP BY d.kind ORDER BY d.kind`,
    )
    return r.rows
  })
  expect(kinds).toEqual([
    { kind: 'CONTRACT', n: 2 },
    { kind: 'RECEIPT', n: 1 },
    { kind: 'STATEMENT', n: 1 },
  ])
})

test('O-02 en pantalla: con el interruptor apagado el contrato se emite a mano', async ({
  page,
}) => {
  await login(page)
  await page.goto('/configuracion/empresa')
  const toggle = page.getByLabel('Emitir el contrato automáticamente al confirmar')
  await expect(toggle).toBeChecked()
  try {
    await toggle.uncheck()
    await page.getByRole('button', { name: 'Guardar' }).last().click()
    await expect(page.getByRole('status').filter({ hasText: 'Guardado' })).toBeVisible()
    await page.reload()
    await expect(toggle).not.toBeChecked()
    await confirmWithDeposit(page, {
      name: 'Cliente Manual',
      phone: '6645550503',
      date: e2eDate('v4bManual'),
    })
    await page.getByRole('tab', { name: 'Documentos' }).click()
    await expect(page.getByText('Sin contrato', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Emitir contrato' }).click()
    await expect(currentContract(page).getByText('Versión 1', { exact: true })).toBeVisible()
  } finally {
    await page.goto('/configuracion/empresa')
    await page.getByLabel('Emitir el contrato automáticamente al confirmar').check()
    await page.getByRole('button', { name: 'Guardar' }).last().click()
    await expect(page.getByRole('status').filter({ hasText: 'Guardado' })).toBeVisible()
  }
})
