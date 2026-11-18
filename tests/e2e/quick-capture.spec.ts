import { expect } from '@playwright/test'
import { withPgClient } from '../helpers/db'
import { e2eDate, longDayLabel, monthStart } from './dates'
import { login, openPaymentEntry, test } from './helpers'

const APARTADO = e2eDate('calendarioApartado')
const BLOQUEO = e2eDate('qcBloqueo')
const MES = monthStart(APARTADO)

test('onboarding (ya cubierto) → cliente → captura rápida (CA-11 parcial)', async ({ page }) => {
  await login(page)
  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill('Cliente E2E')
  await page.getByLabel('Teléfono').fill('6645550001')
  await page.getByLabel('Fecha de interés').fill(e2eDate('qcBorrador'))
  await page.getByRole('button', { name: 'Guardar borrador' }).click()

  await expect(page.getByRole('status').filter({ hasText: 'Guardado como borrador' })).toBeVisible()
  await page.getByRole('link', { name: 'Completar' }).click()
  await expect(page.getByRole('heading', { name: 'Cliente E2E' })).toBeVisible()
})

test('teléfono repetido: la sugerencia aparece antes de guardar y "Usar este cliente" no crea otro (huecos 1 y 2)', async ({
  page,
}) => {
  const phone = '6645550002'
  await login(page)
  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill('Cliente Repetido')
  await page.getByLabel('Teléfono').fill(phone)
  await page.getByLabel('Fecha de interés').fill(e2eDate('qcRepetido'))
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Guardado como borrador' })).toBeVisible()

  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Teléfono').fill(phone)
  // Sin pulsar Guardar: la consulta en vivo ya encontró la coincidencia.
  await expect(page.getByText('Ya existe un cliente con este teléfono')).toBeVisible()
  await page.getByLabel('Fecha de interés').fill(e2eDate('qcRepetidoOtro'))
  await page.getByRole('button', { name: /Usar este cliente/ }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Guardado como borrador' })).toBeVisible()

  const counts = await withPgClient(async (c) => {
    const customers = await c.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM customers WHERE phone = $1',
      [phone],
    )
    const events = await c.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM events e JOIN customers cu ON cu.id = e.customer_id
       WHERE cu.phone = $1`,
      [phone],
    )
    return { customers: customers.rows[0]!.n, events: events.rows[0]!.n }
  })
  expect(counts).toEqual({ customers: 1, events: 2 })
})

test('V2: ficha → nueva reserva → apartar → calendario → bloquear y quitar bloqueo', async ({
  page,
}) => {
  await login(page)
  await page.goto('/clientes')
  await page.getByRole('link', { name: 'Nuevo cliente' }).first().click()
  await page.getByLabel('Nombre', { exact: true }).fill('Cliente Ficha')
  await page.getByLabel('Teléfono', { exact: true }).fill('6645550003')
  await page.getByRole('button', { name: 'Crear cliente' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Cliente creado.' })).toBeVisible()
  // En el teléfono el alta es una hoja modal que sigue abierta (vacía, lista para otro alta) y
  // tapa la lista: se cierra como lo haría una persona.
  const sheet = page.getByRole('dialog', { name: 'Nuevo cliente' })
  await sheet.getByRole('button', { name: 'Cerrar' }).click()
  await expect(sheet).toHaveCount(0)
  await page.getByRole('link', { name: /Cliente Ficha/ }).click()

  await page.getByLabel('Fecha de interés').fill(APARTADO)
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await page.getByRole('link', { name: 'Completar' }).click()
  // La ficha del cliente comparte el h1 con el evento: se confirma la ruta y se recarga para
  // que el detalle esté montado antes de tocar la pestaña Pagos.
  await expect(page).toHaveURL(/\/eventos\//)
  await page.reload()
  await expect(page.getByRole('tab', { name: 'Pagos' })).toBeVisible()
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await openPaymentEntry(page)
  await page.getByLabel('Registrar abono ahora').uncheck()
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(page.getByText('Apartado vence:')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirmar sin anticipo' })).toBeVisible()

  // Un evento Apartado sin confirmar se pinta como pendiente. El apartado y el bloqueo caen en el mismo mes (E2E_MONTH_GROUPS.quickCapture).
  await page.goto(`/calendario?mes=${MES}`)
  await expect(
    page.getByRole('link', { name: `${longDayLabel(APARTADO)}, 1 pendiente` }),
  ).toBeVisible()

  await page.goto(`/calendario?mes=${MES}&dia=${BLOQUEO}&bloqueo=1`)
  await page.getByLabel('Motivo').fill('Fumigación')
  await page.getByRole('button', { name: 'Bloquear fecha' }).click()
  await expect(page.getByRole('heading', { name: 'Fecha bloqueada' })).toBeVisible()

  await page.goto(`/calendario?mes=${MES}&dia=${BLOQUEO}`)
  await expect(
    page.getByRole('link', { name: `${longDayLabel(BLOQUEO)}, 1 bloqueo` }),
  ).toBeVisible()
  await expect(page.getByText('Fumigación')).toBeVisible()
  await page.getByRole('button', { name: 'Quitar bloqueo' }).click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText('¿Quitar este bloqueo?')
  await expect(confirm).toContainText('Fumigación')
  await confirm.getByRole('button', { name: 'No, conservar' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page.getByText('Fumigación')).toBeVisible()

  await page.getByRole('button', { name: 'Quitar bloqueo' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, quitar bloqueo' }).click()
  await expect(page.getByRole('heading', { name: 'Nueva reserva' })).toBeVisible()
})
