import { execSync } from 'node:child_process'
import { expect } from '@playwright/test'
import { withPgClient } from '../helpers/db'
import { addFreeLine, createDraftAndOpen, login, test } from './helpers'

/** El worker no corre en e2e: el mismo render lo hace la CLI, contra la base y FILES_DIR de la app. */
function renderPending(): void {
  execSync('node --import tsx src/cli/index.ts render-pending', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL ?? '', OPERATOR: 'e2e' },
  })
}

test('V4a: el abono emite su recibo → Generando… → Descargar el PDF', async ({ page }) => {
  await login(page)
  // Brief pedía 6645550401 / 2026-12-26; chocan con v3b (mismo teléfono y fecha ocupada).
  await createDraftAndOpen(page, { name: 'Cliente Recibo', phone: '6645550404', date: '2026-12-29' })
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Datos' }).click()
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(page.getByRole('main').getByText('Apartado', { exact: true })).toBeVisible()

  await page.getByRole('tab', { name: 'Pagos' }).click()
  await page.getByLabel('Importe').fill('1000.00')
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect(page.getByText(/^Recibo R-\d{6}$/)).toBeVisible()
  await expect(page.getByText('Generando…')).toBeVisible()

  renderPending()
  const download = page.getByRole('link', { name: 'Descargar' })
  await expect(download).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('button', { name: 'Compartir' })).toBeVisible()

  const href = await download.getAttribute('href')
  expect(href).toMatch(/^\/api\/documents\//)
  const res = await page.request.get(String(href))
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('application/pdf')
  expect(res.headers()['x-content-type-options']).toBe('nosniff')
  expect(res.headers()['cache-control']).toBe('private, no-store')
  expect((await res.body()).subarray(0, 4).toString()).toBe('%PDF')
  expect((await page.request.get('/api/documents/no-existe')).status()).toBe(404)

  const rows = await withPgClient(async (c) => {
    const r = await c.query<{ status: string; hashed: boolean }>(
      `SELECT d.render_status::text AS status, d.content_hash IS NOT NULL AS hashed
         FROM issued_documents d JOIN events e ON e.id = d.event_id
         JOIN customers cu ON cu.id = e.customer_id
        WHERE cu.phone = '6645550404'`,
    )
    return r.rows
  })
  expect(rows).toEqual([{ status: 'READY', hashed: true }])
})
