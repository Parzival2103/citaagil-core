import { randomUUID } from 'node:crypto'
import { expect, request as playwrightRequest, type Page } from '@playwright/test'
import sharp from 'sharp'
import { withPgClient } from '../helpers/db'
import { addFreeLine, createDraftAndOpen, eventStatus, login, test } from './helpers'

const proofImage = () =>
  sharp({ create: { width: 40, height: 30, channels: 3, background: '#2255aa' } }).png().toBuffer()

/** Borrador con 15 000.00 contratados y apartado; deja la pestaña Pagos abierta. */
async function heldEventOnPayments(page: Page, p: { name: string; phone: string; date: string }) {
  await login(page)
  await createDraftAndOpen(page, p)
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Datos' }).click()
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(eventStatus(page, 'Apartado')).toBeVisible()
  await page.getByRole('tab', { name: 'Pagos' }).click()
}

async function attachProof(page: Page) {
  await page.getByLabel('Comprobante (imagen o PDF)').setInputFiles({
    name: 'transferencia.png',
    mimeType: 'image/png',
    buffer: await proofImage(),
  })
  await expect(page.getByText('Comprobante listo: transferencia.png')).toBeVisible()
}

async function registerTransfer(page: Page, amount: string) {
  await page.getByLabel('Importe').fill(amount)
  await page.getByLabel('Método').selectOption('TRANSFER')
  await expect(page.getByText('Este abono quedará «En revisión»')).toBeVisible()
  // Sin comprobante el formulario no se envía: no se crea ningún abono.
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect(page.getByText('Todavía no hay abonos.')).toBeVisible()
  await attachProof(page)
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect(page.getByText('En revisión · todavía no cuenta como cobrado')).toBeVisible()
}

test('V6a: transferencia con comprobante → «En revisión» → se acepta en Cobros → el evento queda confirmado', async ({
  page,
}) => {
  await heldEventOnPayments(page, { name: 'Cliente Revisión', phone: '6645550851', date: '2027-03-20' })
  const eventUrl = page.url()
  await registerTransfer(page, '4500.00')
  await expect(eventStatus(page, 'Apartado')).toBeVisible()
  await expect(page.getByText(/En revisión: \$4,500\.00/)).toBeVisible()
  const proofLink = page.getByRole('link', { name: 'Ver comprobante' })
  await expect(proofLink).toBeVisible()

  // La ruta de descarga sirve el archivo con tipo fijo y sin que el navegador adivine otro.
  const href = await proofLink.getAttribute('href')
  expect(href).toMatch(/^\/api\/payment-proofs\/[0-9a-f-]{36}$/)
  const proof = await page.request.get(href!)
  expect(proof.status()).toBe(200)
  // El servidor re-codifica la imagen y la sirve con un tipo fijo (JPEG), no el que mandó el cliente.
  expect(proof.headers()['content-type']).toBe('image/jpeg')
  expect(proof.headers()['x-content-type-options']).toBe('nosniff')
  expect(proof.headers()['cache-control']).toContain('no-store')
  expect((await proof.body()).length).toBeGreaterThan(0)

  await page.goto('/cobros')
  await expect(page.getByRole('heading', { name: 'Cobros' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Cliente Revisión' })).toBeVisible()
  await expect(page.getByRole('img', { name: /Comprobante del abono de Cliente Revisión/ })).toBeVisible()
  await page.getByRole('button', { name: 'Aceptar' }).click()
  // El efecto se lee en el panel de confirmación, antes de aceptar.
  await expect(page.getByText('Con este abono el apartado se confirma')).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar aceptación' }).click()
  await expect(page.getByText('No hay abonos por revisar.')).toBeVisible()

  await page.goto(eventUrl)
  await expect(eventStatus(page, 'Confirmado')).toBeVisible()
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await expect(page.getByText(/Aceptado el .* por E2E/)).toBeVisible()
  await expect(page.getByText('En revisión · todavía no cuenta como cobrado')).toHaveCount(0)

  const rows = await withPgClient(async (c) => {
    const r = await c.query<{ status: string; accruals: number; receipts: number }>(
      `SELECT p.status::text AS status,
         (SELECT count(*)::int FROM commission_entries ce WHERE ce.event_id = e.id AND ce.kind = 'ACCRUAL') AS accruals,
         (SELECT count(*)::int FROM issued_documents d WHERE d.payment_id = p.id AND d.kind = 'RECEIPT') AS receipts
       FROM payments p JOIN events e ON e.id = p.event_id JOIN customers cu ON cu.id = e.customer_id
       WHERE cu.phone = '6645550851'`,
    )
    return r.rows
  })
  expect(rows).toEqual([{ status: 'POSTED', accruals: 1, receipts: 2 }])
})

test('V6a: rechazar con motivo deja el abono rechazado, sin comisión, y el apartado sigue', async ({
  page,
}) => {
  await heldEventOnPayments(page, { name: 'Cliente Rechazo', phone: '6645550852', date: '2027-03-21' })
  const eventUrl = page.url()
  await registerTransfer(page, '1000.00')

  await page.goto('/cobros')
  await expect(page.getByRole('heading', { name: 'Cliente Rechazo' })).toBeVisible()
  await page.getByRole('button', { name: 'Rechazar' }).click()
  await page.getByLabel('Motivo del rechazo').fill('El monto no coincide con el comprobante')
  await page.getByRole('button', { name: 'Confirmar rechazo' }).click()
  await expect(page.getByText('No hay abonos por revisar.')).toBeVisible()

  await page.goto(eventUrl)
  await expect(eventStatus(page, 'Apartado')).toBeVisible()
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await expect(
    page.getByText(/Rechazado el .* · Motivo: El monto no coincide con el comprobante/),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: /Anular abono de/ })).toHaveCount(0)

  const rows = await withPgClient(async (c) => {
    const r = await c.query<{ status: string; accruals: number }>(
      `SELECT p.status::text AS status,
         (SELECT count(*)::int FROM commission_entries ce WHERE ce.event_id = e.id) AS accruals
       FROM payments p JOIN events e ON e.id = p.event_id JOIN customers cu ON cu.id = e.customer_id
       WHERE cu.phone = '6645550852'`,
    )
    return r.rows
  })
  expect(rows).toEqual([{ status: 'REJECTED', accruals: 0 }])
})

test('V6a: tras un fallo de subida se puede elegir el mismo archivo otra vez', async ({ page }) => {
  await heldEventOnPayments(page, { name: 'Cliente Reintento', phone: '6645550853', date: '2027-03-22' })
  await page.getByLabel('Importe').fill('500.00')
  await page.getByLabel('Método').selectOption('TRANSFER')
  // La primera subida falla en el servidor; la siguiente pasa tal cual.
  let uploads = 0
  await page.route('**/api/payment-proofs', async (route) => {
    if (route.request().method() === 'POST' && uploads++ === 0) {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'INTERNAL', message: 'Falla simulada' }),
      })
      return
    }
    await route.continue()
  })
  const file = { name: 'transferencia.png', mimeType: 'image/png', buffer: await proofImage() }
  const input = page.getByLabel('Comprobante (imagen o PDF)')
  await input.setInputFiles(file)
  await expect(page.getByText('Falla simulada. No se guardó nada.')).toBeVisible()
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect(page.getByText('Todavía no hay abonos.')).toBeVisible()

  // Mismo archivo, mismo control: el campo se vació y vuelve a disparar la subida.
  await input.setInputFiles(file)
  await expect(page.getByText('Comprobante listo: transferencia.png')).toBeVisible()
  await expect(page.getByText('Falla simulada. No se guardó nada.')).toHaveCount(0)
  expect(uploads).toBe(2)
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect(page.getByText('En revisión · todavía no cuenta como cobrado')).toBeVisible()
})

test('V6a: las rutas del comprobante exigen sesión y no filtran nada de otros', async ({ page }) => {
  await login(page)
  // Sin sesión: 401 en la subida y en la descarga.
  const anon = await playwrightRequest.newContext({
    baseURL: 'http://127.0.0.1:3100',
    storageState: { cookies: [], origins: [] },
  })
  try {
    const up = await anon.post('/api/payment-proofs', {
      multipart: { file: { name: 'x.png', mimeType: 'image/png', buffer: await proofImage() } },
    })
    expect(up.status()).toBe(401)
    expect(await up.json()).toEqual({ error: 'UNAUTHENTICATED' })
    const down = await anon.get(`/api/payment-proofs/${randomUUID()}`)
    expect(down.status()).toBe(401)
  } finally {
    await anon.dispose()
  }
  // Con sesión, un id que no existe (o fuera de alcance) da 404 sin cuerpo que distinga el caso.
  const missing = await page.request.get(`/api/payment-proofs/${randomUUID()}`)
  expect(missing.status()).toBe(404)
  expect(missing.headers()['content-type']).toContain('application/json')
  const body = await missing.json()
  expect(Object.keys(body).sort()).toEqual(['error', 'message'])
  expect(missing.headers()['content-disposition']).toBeUndefined()
  const malformed = await page.request.get('/api/payment-proofs/no-es-un-id')
  expect([400, 404]).toContain(malformed.status())
})
