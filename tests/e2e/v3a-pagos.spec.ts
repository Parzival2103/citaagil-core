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

test('V3a: abonos desde la pestaña Pagos → confirmación por anticipo → anular un abono', async ({
  page,
}) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Abonos',
    phone: '6645550301',
    date: e2eDate('v3aAbonos'),
  })
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await openPaymentEntry(page)
  await page.getByLabel('Registrar abono ahora').uncheck()
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(eventStatus(page, 'Apartado')).toBeVisible()

  await expect(page.getByText('Todavía no hay abonos')).toBeVisible()
  await openPaymentEntry(page)
  await expect(page.getByLabel('Fecha efectiva')).toHaveValue('')
  await page.getByLabel('Importe').fill('1000.00')
  await expect(
    page.getByText('Saldo después de este abono: pendiente $14,000.00 · a favor $0.00'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect(page.getByText('Efectivo · E2E')).toBeVisible()
  await expect(page.getByText('Registrado el')).toHaveCount(0)
  await expect(eventStatus(page, 'Apartado')).toBeVisible()

  await openPaymentEntry(page)
  await page.getByLabel('Importe').fill('2500.00')
  await expect(page.getByText('Con este abono el evento queda confirmado.')).toBeVisible()
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect(eventStatus(page, 'Confirmado')).toBeVisible()

  await page.getByRole('button', { name: 'Anular abono de $1,000.00' }).click()
  await page.getByLabel('Motivo de la anulación').fill('Se capturó por error')
  await page.getByRole('button', { name: 'Confirmar anulación' }).click()
  await expect(page.getByText('Abono anulado', { exact: true })).toBeVisible()
  await expect(page.getByText(/Anulado el .* · Motivo: Se capturó por error/)).toBeVisible()
  await expect(page.getByText(/Confirmado sin anticipo completo/)).toBeVisible()

  const rows = await withPgClient(async (c) => {
    const r = await c.query<{ status: string; n: number }>(
      `SELECT p.status::text AS status, count(*)::int AS n FROM payments p
       JOIN events e ON e.id = p.event_id JOIN customers cu ON cu.id = e.customer_id
       WHERE cu.phone = '6645550301' GROUP BY p.status ORDER BY p.status`,
    )
    return r.rows
  })
  expect(rows).toEqual([
    { status: 'POSTED', n: 1 },
    { status: 'REVERSED', n: 1 },
  ])
})

// V6a: el anticipo en efectivo confirma al momento; con transferencia queda en revisión (v6a-comprobantes.spec.ts).
test('CA-11 (tramo V3): cotizar → Apartar y abonar el anticipo → Confirmado en un paso', async ({
  page,
}) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Anticipo',
    phone: '6645550302',
    date: e2eDate('v3aAnticipo'),
  })
  await addFreeLine(page, 'Paquete boda', '15000.00')
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await openPaymentEntry(page)
  await page.getByLabel('Registrar abono ahora').check()
  await page.getByLabel('Importe').fill('4500.00')
  await page.getByLabel('Referencia (opcional)').fill('SPEI 778')
  await page.getByRole('button', { name: 'Apartar y abonar' }).click()
  await expect(eventStatus(page, 'Confirmado')).toBeVisible()
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await expect(page.getByText('Efectivo · E2E · SPEI 778')).toBeVisible()

  const counts = await withPgClient(async (c) => {
    const r = await c.query<{ payments: number; accruals: number; occupancies: number }>(
      `SELECT
         (SELECT count(*)::int FROM payments p WHERE p.event_id = e.id) AS payments,
         (SELECT count(*)::int FROM commission_entries ce WHERE ce.event_id = e.id AND ce.kind = 'ACCRUAL') AS accruals,
         (SELECT count(*)::int FROM occupancies o WHERE o.event_id = e.id) AS occupancies
       FROM events e JOIN customers cu ON cu.id = e.customer_id WHERE cu.phone = '6645550302'`,
    )
    return r.rows[0]
  })
  expect(counts).toEqual({ payments: 1, accruals: 1, occupancies: 1 })
})
