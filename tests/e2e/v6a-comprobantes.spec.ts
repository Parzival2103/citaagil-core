import { randomUUID } from 'node:crypto'
import { expect, request as playwrightRequest, type Page } from '@playwright/test'
import sharp from 'sharp'
import { withPgClient } from '../helpers/db'
import { e2eDate } from './dates'
import {
  addFreeLine,
  createDraftAndOpen,
  eventStatus,
  login,
  openPaymentEntry,
  test,
} from './helpers'

const REJECT_REASON = 'El monto no coincide con el comprobante'

const proofImage = () =>
  sharp({ create: { width: 40, height: 30, channels: 3, background: '#2255aa' } })
    .png()
    .toBuffer()

/** Borrador con 15 000.00 contratados y apartado; deja la pestaña Pagos abierta. */
async function heldEventOnPayments(page: Page, p: { name: string; phone: string; date: string }) {
  await login(page)
  await createDraftAndOpen(page, p)
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await openPaymentEntry(page)
  await page.getByLabel('Registrar abono ahora').uncheck()
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(eventStatus(page, 'Apartado')).toBeVisible()
  await openPaymentEntry(page)
}

async function attachProof(page: Page) {
  await page.getByLabel('Comprobante (imagen o PDF)').setInputFiles({
    name: 'transferencia.png',
    mimeType: 'image/png',
    buffer: await proofImage(),
  })
  await expect(page.getByText('Comprobante listo: transferencia.png')).toBeVisible()
}

/** Un PDF mínimo: el servidor decide por los primeros bytes (`%PDF-`), no valida el contenido. */
async function attachPdfProof(page: Page) {
  await page.getByLabel('Comprobante (imagen o PDF)').setInputFiles({
    name: 'transferencia.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n'),
  })
  await expect(page.getByText('Comprobante listo: transferencia.pdf')).toBeVisible()
}

/** Abonos del cliente en la base (por teléfono, único por prueba). */
async function paymentCount(phone: string): Promise<number> {
  return withPgClient(async (c) => {
    const r = await c.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM payments p JOIN events e ON e.id = p.event_id
         JOIN customers cu ON cu.id = e.customer_id WHERE cu.phone = $1`,
      [phone],
    )
    return r.rows[0]?.n ?? 0
  })
}

/** Recibos del abono, del más viejo al más nuevo: [{ reviewStatus, snapshot }]. */
async function receiptsOf(phone: string) {
  return withPgClient(async (c) => {
    const r = await c.query<{ review_status: string; snapshot: unknown }>(
      `SELECT d.data_snapshot->'receipt'->>'reviewStatus' AS review_status, d.data_snapshot AS snapshot
         FROM issued_documents d JOIN payments p ON p.id = d.payment_id
         JOIN events e ON e.id = p.event_id JOIN customers cu ON cu.id = e.customer_id
        WHERE cu.phone = $1 AND d.kind = 'RECEIPT'
        ORDER BY d.issued_at ASC, d.id ASC`,
      [phone],
    )
    return r.rows.map((row) => ({ reviewStatus: row.review_status, snapshot: row.snapshot }))
  })
}

/** El envío sin comprobante lo frena el propio formulario: no hay abono, y el campo lo dice. */
async function expectBlockedWithoutProof(page: Page, phone: string) {
  const proof = page.getByLabel('Comprobante (imagen o PDF)')
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect
    .poll(() => proof.evaluate((el: HTMLInputElement) => el.validationMessage))
    .toBe('Adjunta el comprobante del abono')
  expect(await proof.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false)
  expect(await paymentCount(phone)).toBe(0)
}

async function registerTransfer(page: Page, amount: string, phone: string, attach = attachProof) {
  await page.getByLabel('Importe').fill(amount)
  await page.getByLabel('Método').selectOption('TRANSFER')
  await expect(page.getByText('Este abono quedará «En revisión»')).toBeVisible()
  await expectBlockedWithoutProof(page, phone)
  await attach(page)
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect(page.getByText('En revisión · todavía no cuenta como cobrado')).toBeVisible()
}

test('V6a: transferencia con comprobante → «En revisión» → se acepta en Cobros → el evento queda confirmado', async ({
  page,
}) => {
  await heldEventOnPayments(page, {
    name: 'Cliente Revisión',
    phone: '6645550851',
    date: e2eDate('v6aRevision'),
  })
  const eventUrl = page.url()
  await registerTransfer(page, '4500.00', '6645550851')
  await expect(eventStatus(page, 'Apartado')).toBeVisible()
  await expect(page.getByText(/En revisión: \$4,500\.00/)).toBeVisible()
  // «Ver comprobante» es un botón que abre el archivo en un diálogo de la app (no un enlace).
  const proofButton = page.getByRole('button', { name: 'Ver comprobante' })
  await expect(proofButton).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ver comprobante' })).toHaveCount(0)
  await proofButton.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Cerrar' })).toBeFocused()
  const href = await dialog.getByRole('img').getAttribute('src')

  // La ruta de descarga sirve el archivo con tipo fijo y sin que el navegador adivine otro.
  expect(href).toMatch(/^\/api\/payment-proofs\/[0-9a-f-]{36}$/)
  const proof = await page.request.get(href!)
  expect(proof.status()).toBe(200)
  // El servidor re-codifica la imagen y la sirve con un tipo fijo (JPEG), no el que mandó el cliente.
  expect(proof.headers()['content-type']).toBe('image/jpeg')
  expect(proof.headers()['x-content-type-options']).toBe('nosniff')
  expect(proof.headers()['cache-control']).toContain('no-store')
  expect((await proof.body()).length).toBeGreaterThan(0)

  // Escape cierra el diálogo y el foco vuelve al botón.
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(proofButton).toBeFocused()

  await page.goto('/cobros?tab=revisar')
  await expect(page.getByRole('heading', { name: 'Cobros' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Cliente Revisión' })).toBeVisible()
  await expect(
    page.getByRole('img', { name: /Comprobante del abono de Cliente Revisión/ }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Aceptar', exact: true }).click()
  // El efecto se lee en el panel de confirmación, antes de aceptar.
  await expect(page.getByText('Con este abono el apartado se confirma')).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar aceptación' }).click()
  // La cola es global y otras pruebas dejan abonos: se mira solo la tarjeta de este cliente.
  await expect(page.getByRole('heading', { name: 'Cliente Revisión' })).toHaveCount(0)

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
  // D-27: el recibo original salió «Pendiente» y al aceptar se emitió otro «Aceptado».
  const receipts = await receiptsOf('6645550851')
  expect(receipts.map((r) => r.reviewStatus)).toEqual(['PENDING', 'ACCEPTED'])
})

test('V6a: rechazar con motivo deja el abono rechazado, sin comisión, y el apartado sigue', async ({
  page,
}) => {
  await heldEventOnPayments(page, {
    name: 'Cliente Rechazo',
    phone: '6645550852',
    date: e2eDate('v6aRechazo'),
  })
  const eventUrl = page.url()
  await registerTransfer(page, '1000.00', '6645550852')

  await page.goto('/cobros?tab=revisar')
  await expect(page.getByRole('heading', { name: 'Cliente Rechazo' })).toBeVisible()
  await page.getByRole('button', { name: 'Rechazar', exact: true }).click()
  await page.getByLabel('Motivo del rechazo').fill(REJECT_REASON)
  await page.getByRole('button', { name: 'Confirmar rechazo' }).click()
  // La cola es global y otras pruebas dejan abonos: se mira solo la tarjeta de este cliente.
  await expect(page.getByRole('heading', { name: 'Cliente Rechazo' })).toHaveCount(0)

  await page.goto(eventUrl)
  await expect(eventStatus(page, 'Apartado')).toBeVisible()
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await expect(
    page.getByText(new RegExp(`Rechazado el .* · Motivo: ${REJECT_REASON}`)),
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
  // El recibo de la revisión sale «Rechazado» y el motivo (interno) no se imprime en ningún recibo.
  const receipts = await receiptsOf('6645550852')
  expect(receipts.map((r) => r.reviewStatus)).toEqual(['PENDING', 'REJECTED'])
  for (const r of receipts) expect(JSON.stringify(r.snapshot)).not.toContain(REJECT_REASON)
})

test('V6a: si otra persona ya revisó el abono, el aviso se queda y la cola se actualiza sola', async ({
  page,
  browser,
}) => {
  await heldEventOnPayments(page, {
    name: 'Cliente Doble Revisión',
    phone: '6645550854',
    date: e2eDate('v6aDobleRevision'),
  })
  await registerTransfer(page, '800.00', '6645550854')

  // Dos revisores abren la misma tarjeta (es el único abono de la cola).
  await page.goto('/cobros?tab=revisar')
  await expect(page.getByRole('heading', { name: 'Cliente Doble Revisión' })).toBeVisible()
  const other = await browser.newContext({ storageState: await page.context().storageState() })
  try {
    const second = await other.newPage()
    await second.goto('http://127.0.0.1:3100/cobros?tab=revisar')
    await second.getByRole('button', { name: 'Aceptar', exact: true }).click()
    await second.getByRole('button', { name: 'Confirmar aceptación' }).click()
    await expect(second.getByRole('heading', { name: 'Cliente Doble Revisión' })).toHaveCount(0)
  } finally {
    await other.close()
  }

  // El primero intenta decidir un abono que ya no está en revisión.
  await page.getByRole('button', { name: 'Aceptar', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar aceptación' }).click()
  // El mensaje sigue a la vista fuera de la tarjeta, una sola vez, y la tarjeta vieja se fue
  // sin recargar (era la última: «Saltar» no existía).
  await expect(page.getByText(/Ya fue revisado por E2E/)).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Cliente Doble Revisión' })).toHaveCount(0)
  await expect(page.getByText('No hay abonos por revisar.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirmar aceptación' })).toHaveCount(0)
  // «Entendido» descarta el aviso.
  await page.getByRole('button', { name: 'Entendido' }).click()
  await expect(page.getByText(/Ya fue revisado por/)).toHaveCount(0)
})

test('V6a: el comprobante en PDF se puede abrir o descargar', async ({ page }) => {
  // «Abrir» es un botón que muestra el PDF en un diálogo; «Descargar» es un enlace a la misma
  // ruta autenticada con el atributo `download`, y también está dentro del diálogo.
  await heldEventOnPayments(page, {
    name: 'Cliente Comprobante Pdf',
    phone: '6645550855',
    date: e2eDate('v6aPdf'),
  })
  await registerTransfer(page, '600.00', '6645550855', attachPdfProof)
  await page.goto('/cobros?tab=revisar')
  await expect(page.getByRole('heading', { name: 'Cliente Comprobante Pdf' })).toBeVisible()
  const open = page.getByRole('button', { name: 'Abrir el comprobante (PDF)' })
  const download = page.getByRole('link', { name: 'Descargar el PDF' })
  await expect(open).toBeVisible()
  await expect(download).toBeVisible()
  const href = await download.getAttribute('href')
  expect(href).toMatch(/^\/api\/payment-proofs\/[0-9a-f-]{36}$/)
  expect(await download.getAttribute('download')).not.toBeNull()
  expect((await download.boundingBox())!.height).toBeGreaterThanOrEqual(44)

  await open.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Cerrar' })).toBeFocused()
  // El PDF del diálogo es el mismo archivo que el de la descarga.
  expect(await dialog.locator('iframe').getAttribute('src')).toBe(href)
  const dialogDownload = dialog.getByRole('link', { name: 'Descargar el PDF' })
  await expect(dialogDownload).toBeVisible()
  expect(await dialogDownload.getAttribute('href')).toBe(href)
  expect(await dialogDownload.getAttribute('download')).not.toBeNull()
  expect((await dialogDownload.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  await page.getByRole('button', { name: 'Rechazar', exact: true }).click()
  await page.getByLabel(/Motivo del rechazo/).fill(REJECT_REASON)
  await page.getByRole('button', { name: 'Confirmar rechazo' }).click()
  await expect(page.getByRole('heading', { name: 'Cliente Comprobante Pdf' })).toHaveCount(0)
})

test('V6a: la imagen del comprobante que no carga lo dice con palabras', async ({ page }) => {
  // La descarga falla (se aborta la petición de la imagen) → mensaje claro y enlace.
  await heldEventOnPayments(page, {
    name: 'Cliente Imagen Rota',
    phone: '6645550856',
    date: e2eDate('v6aImagenRota'),
  })
  await registerTransfer(page, '700.00', '6645550856')
  await page.route(/\/api\/payment-proofs\/[0-9a-f-]{36}$/, (route) => route.abort())
  await page.goto('/cobros?tab=revisar')
  await expect(page.getByRole('heading', { name: 'Cliente Imagen Rota' })).toBeVisible()
  await expect(page.getByText(/No se pudo cargar el comprobante/)).toBeVisible()
  const openFull = page.getByRole('button', { name: 'Abrir la imagen completa' })
  await expect(openFull).toBeVisible()
  await openFull.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Cerrar' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  // Con la red de vuelta, la imagen carga y no hay mensaje; se deja la cola limpia.
  await page.unroute(/\/api\/payment-proofs\/[0-9a-f-]{36}$/)
  await page.goto('/cobros?tab=revisar')
  await expect(
    page.getByRole('img', { name: /Comprobante del abono de Cliente Imagen Rota/ }),
  ).toBeVisible()
  await expect(page.getByText(/No se pudo cargar el comprobante/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Rechazar', exact: true }).click()
  await page.getByLabel(/Motivo del rechazo/).fill(REJECT_REASON)
  await page.getByRole('button', { name: 'Confirmar rechazo' }).click()
  await expect(page.getByRole('heading', { name: 'Cliente Imagen Rota' })).toHaveCount(0)
})

test('V6a: tras un fallo de subida se puede elegir el mismo archivo otra vez', async ({ page }) => {
  await heldEventOnPayments(page, {
    name: 'Cliente Reintento',
    phone: '6645550853',
    date: e2eDate('v6aReintento'),
  })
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
  // Tras el fallo el control queda vacío (si no, el navegador no dispararía `change` con el mismo archivo).
  await expect(input).toHaveValue('')
  await expectBlockedWithoutProof(page, '6645550853')

  // Mismo archivo, mismo control: vuelve a disparar la subida.
  await input.setInputFiles(file)
  await expect(page.getByText('Comprobante listo: transferencia.png')).toBeVisible()
  await expect(page.getByText('Falla simulada. No se guardó nada.')).toHaveCount(0)
  expect(uploads).toBe(2)
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect(page.getByText('En revisión · todavía no cuenta como cobrado')).toBeVisible()
})

test('V6a: las rutas del comprobante exigen sesión y no filtran nada de otros', async ({
  page,
  baseURL,
}) => {
  await login(page)
  // Sin sesión: 401 en la subida y en la descarga.
  const anon = await playwrightRequest.newContext({
    baseURL: baseURL!,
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
  expect(malformed.status()).toBe(404)
})
