import { expect, type Locator, type Page } from '@playwright/test'
import { e2eDate, longDayLabel, monthStart } from './dates'
import { withPgClient } from '../helpers/db'
import { addFreeLine, appointmentFromCustomer, createDraftAndOpen, login, test } from './helpers'

/**
 * Avisos y confirmaciones en el contenedor central (plan 2026-11-12-dialogo-central).
 * Se corre en móvil (390×844, el dispositivo del proyecto) y en escritorio (1280×800).
 */

const BLOQUEO = e2eDate('dcBloqueo')
const MES = monthStart(BLOQUEO)

/** La caja del diálogo contiene el centro de la ventana. */
async function expectCentered(page: Page, dialog: Locator) {
  const box = await dialog.boundingBox()
  const view = page.viewportSize()
  expect(box).not.toBeNull()
  expect(view).not.toBeNull()
  const cx = view!.width / 2
  const cy = view!.height / 2
  expect(box!.x).toBeLessThanOrEqual(cx)
  expect(box!.x + box!.width).toBeGreaterThanOrEqual(cx)
  expect(box!.y).toBeLessThanOrEqual(cy)
  expect(box!.y + box!.height).toBeGreaterThanOrEqual(cy)
}

/** El toque en el fondo atenuado (esquina de la ventana, fuera del panel). */
async function tapBackdrop(page: Page) {
  await page.mouse.click(4, 4)
}

const modes = [
  {
    name: 'móvil',
    viewport: null,
    // Un día por borrador: el salón E2E es único y no admite dos reservas el mismo día.
    slots: { aviso: 'dcAvisoMovil', linea: 'dcLineaMovil', cita: 'dcCitaMovil' },
  },
  {
    name: 'escritorio',
    viewport: { width: 1280, height: 800 },
    slots: { aviso: 'dcAvisoEscritorio', linea: 'dcLineaEscritorio', cita: 'dcCitaEscritorio' },
  },
] as const

for (const mode of modes) {
  test.describe(`diálogo central — ${mode.name}`, () => {
    // Si el test falla antes de archivar su salón, no debe dejarlo activo: cambiaría la cabecera
    // («Mis salones») y el tope de salones del resto de la suite.
    test.afterEach(async () => {
      await withPgClient((c) =>
        c.query(
          "UPDATE venues SET archived_at = NOW() WHERE name LIKE 'Salón Diálogo%' AND archived_at IS NULL",
        ),
      )
    })

    if (mode.viewport) {
      test.use({ viewport: mode.viewport, isMobile: false, hasTouch: false })
    }

    test('archivar salón: centrada, Esc y fondo cancelan, error sin red, foco, hoja debajo y aviso', async ({
      page,
      context,
    }) => {
      const name = `Salón Diálogo ${mode.name}`
      await login(page)
      await page.goto('/configuracion/salones')
      await page.getByRole('button', { name: 'Nuevo salón' }).click()
      const create = page.getByRole('dialog', { name: 'Nuevo salón' })
      await create.getByLabel('Nombre').fill(name)
      await create.getByRole('button', { name: 'Crear salón' }).click()
      await expect(page.getByRole('dialog', { name: 'Nuevo salón' })).toHaveCount(0)

      const row = page.getByRole('listitem').filter({ hasText: name })
      await row.getByRole('button', { name: 'Editar' }).click()
      const sheet = page.getByRole('dialog', { name })
      const trigger = sheet.getByRole('button', { name: 'Archivar' })
      await trigger.click()

      // (a) centrada, y el botón «Archivar» no se movió ni se reemplazó.
      const confirm = page.getByRole('alertdialog')
      await expect(confirm).toContainText(`¿Archivar ${name}?`)
      await expectCentered(page, confirm)
      // La hoja queda inerte con la confirmación abierta: se busca incluyendo lo oculto al lector.
      await expect(
        page
          .getByRole('dialog', { name, includeHidden: true })
          .getByRole('button', { name: 'Archivar', includeHidden: true }),
      ).toBeVisible()
      // (e) foco inicial en «No, conservar».
      await expect(confirm.getByRole('button', { name: 'No, conservar' })).toBeFocused()
      // (g) la confirmación queda por encima de la hoja.
      const onTop = await confirm.evaluate((el) => {
        const r = el.getBoundingClientRect()
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        return hit !== null && el.contains(hit)
      })
      expect(onTop).toBe(true)

      // (b) Esc cancela y deja la hoja abierta; el foco vuelve al botón «Archivar» (e).
      await page.keyboard.press('Escape')
      await expect(page.getByRole('alertdialog')).toHaveCount(0)
      await expect(sheet).toBeVisible()
      await expect(trigger).toBeFocused()
      // (b) el toque en el fondo también cancela.
      await trigger.click()
      await expect(page.getByRole('alertdialog')).toBeVisible()
      await tapBackdrop(page)
      await expect(page.getByRole('alertdialog')).toHaveCount(0)
      await expect(sheet).toBeVisible()

      // (d) sin red: el error queda dentro del diálogo, que sigue abierto.
      await trigger.click()
      await context.setOffline(true)
      await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, archivar' }).click()
      await expect(page.getByRole('alertdialog').getByRole('alert')).toBeVisible()
      await expect(page.getByRole('alertdialog')).toContainText(`¿Archivar ${name}?`)
      await context.setOffline(false)

      // (c) «Sí, archivar» archiva; el salón sale de la lista.
      await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, archivar' }).click()
      await expect(page.getByRole('alertdialog')).toHaveCount(0)
      await expect(page.getByRole('listitem').filter({ hasText: name })).toHaveCount(0)
    })

    test('aviso «Cliente creado.»: visible, se atenúa y se va antes de 5 s', async ({ page }) => {
      await login(page)
      await page.goto('/clientes')
      await page.getByRole('link', { name: 'Nuevo cliente' }).first().click()
      await page.getByLabel('Nombre', { exact: true }).fill(`Cliente Aviso ${mode.name}`)
      await page
        .getByLabel('Teléfono', { exact: true })
        .fill(mode.viewport ? '6645550813' : '6645550812')
      await page.getByRole('button', { name: 'Crear cliente' }).click()

      const notice = page.getByRole('status').filter({ hasText: 'Cliente creado.' })
      await expect(notice).toBeVisible()
      const shownAt = Date.now()
      const panel = notice.locator('p')
      // El aviso no bloquea clics.
      await expect(notice).toHaveCSS('pointer-events', 'none')
      // Entra con un fundido corto (opacidad 1) y se atenúa al final de sus 4 s (desvanecido) …
      const opacity = async () => Number(await panel.evaluate((el) => getComputedStyle(el).opacity))
      await expect.poll(opacity, { timeout: 2_000 }).toBe(1)
      await expect.poll(opacity, { timeout: 4_000, intervals: [100] }).toBeLessThan(1)
      // … y desaparece antes de 5 s.
      await expect(panel).toHaveCount(0, { timeout: 3_000 })
      expect(Date.now() - shownAt).toBeLessThan(5_000)
    })

    test('borrador: ventana central con cruz y «Completar»; la cruz vuelve al calendario con el día pendiente', async ({
      page,
    }) => {
      const date = e2eDate(mode.slots.aviso)
      await login(page)
      await page.goto('/calendario?reserva=1')
      await page.getByLabel('Nombre').fill(`Cliente Borrador ${mode.name}`)
      await page.getByLabel('Teléfono').fill(mode.viewport ? '6645550811' : '6645550810')
      await page.getByLabel('Fecha de interés').fill(date)
      await page.getByRole('button', { name: 'Guardar borrador' }).click()

      const saved = page.getByRole('alertdialog')
      await expect(saved).toContainText('Guardado como borrador')
      await expect(saved).toContainText('La fecha no está apartada.')
      await expectCentered(page, saved)
      // La cruz mide al menos 44 px y el foco inicial está en «Completar».
      const cross = saved.getByRole('button', { name: 'Cerrar' })
      const box = await cross.boundingBox()
      expect(box).not.toBeNull()
      expect(box!.width).toBeGreaterThanOrEqual(44)
      expect(box!.height).toBeGreaterThanOrEqual(44)
      await expect(saved.getByRole('link', { name: 'Completar' })).toBeFocused()
      // No es un aviso: no se va solo.
      await page.waitForTimeout(4_500)
      await expect(saved).toBeVisible()

      // La cruz cierra la ventana y la hoja; el día queda «Pendiente».
      await cross.click()
      await expect(page.getByRole('alertdialog')).toHaveCount(0)
      await expect(page.getByRole('heading', { name: 'Nueva reserva' })).toHaveCount(0)
      await page.goto(`/calendario?mes=${monthStart(date)}`)
      await expect(
        page.getByRole('link', { name: `${longDayLabel(date)}, 1 pendiente` }),
      ).toBeVisible()
    })

    test('quitar línea de precio: centrada, Esc y fondo cancelan, «Sí, quitar» la quita', async ({
      page,
    }) => {
      await login(page)
      await createDraftAndOpen(page, {
        name: `Cliente Línea ${mode.name}`,
        phone: mode.viewport ? '6645550821' : '6645550820',
        date: e2eDate(mode.slots.linea),
      })
      await addFreeLine(page, `Mesa extra ${mode.name}`, '500')
      const line = page.getByRole('listitem').filter({ hasText: `Mesa extra ${mode.name}` })
      const trigger = line.getByRole('button', { name: 'Quitar' })
      await trigger.click()

      const confirm = page.getByRole('alertdialog')
      await expect(confirm).toContainText('¿Quitar esta línea?')
      await expectCentered(page, confirm)
      await expect(
        page
          .getByRole('listitem', { includeHidden: true })
          .filter({ hasText: `Mesa extra ${mode.name}` })
          .getByRole('button', { name: 'Quitar', includeHidden: true }),
      ).toBeVisible()
      await expect(confirm.getByRole('button', { name: 'No, conservar' })).toBeFocused()

      await page.keyboard.press('Escape')
      await expect(page.getByRole('alertdialog')).toHaveCount(0)
      await expect(line).toBeVisible()
      await trigger.click()
      await tapBackdrop(page)
      await expect(page.getByRole('alertdialog')).toHaveCount(0)
      await expect(line).toBeVisible()

      await trigger.click()
      await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, quitar' }).click()
      await expect(page.getByRole('alertdialog')).toHaveCount(0)
      await expect(line).toHaveCount(0)
    })

    test('quitar bloqueo: centrada, Esc no cierra el panel del día, «Sí, quitar bloqueo» lo quita', async ({
      page,
    }) => {
      await login(page)
      await page.goto(`/calendario?mes=${MES}&dia=${BLOQUEO}&bloqueo=1`)
      await page.getByLabel('Motivo').fill(`Fumigación ${mode.name}`)
      await page.getByRole('button', { name: 'Bloquear fecha' }).click()
      await expect(page.getByRole('heading', { name: 'Fecha bloqueada' })).toBeVisible()
      await page.goto(`/calendario?mes=${MES}&dia=${BLOQUEO}`)
      await expect(page.getByText(`Fumigación ${mode.name}`)).toBeVisible()

      const trigger = page.getByRole('button', { name: 'Quitar bloqueo' })
      await trigger.click()
      const confirm = page.getByRole('alertdialog')
      await expect(confirm).toContainText('¿Quitar este bloqueo?')
      await expect(confirm).toContainText(`Fumigación ${mode.name}`)
      await expectCentered(page, confirm)
      await expect(confirm.getByRole('button', { name: 'No, conservar' })).toBeFocused()

      // Esc cierra solo la confirmación: el panel del día (PanelEscape) sigue abierto.
      await page.keyboard.press('Escape')
      await expect(page.getByRole('alertdialog')).toHaveCount(0)
      await expect(page).toHaveURL(new RegExp(`dia=${BLOQUEO}`))
      await expect(page.getByText(`Fumigación ${mode.name}`)).toBeVisible()
      await trigger.click()
      await tapBackdrop(page)
      await expect(page.getByRole('alertdialog')).toHaveCount(0)
      await expect(page.getByText(`Fumigación ${mode.name}`)).toBeVisible()

      await trigger.click()
      await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Sí, quitar bloqueo' })
        .click()
      await expect(page.getByRole('alertdialog')).toHaveCount(0)
      await expect(page.getByText(`Fumigación ${mode.name}`)).toHaveCount(0)
    })

    test('cancelar cita: pide motivo; Esc y fondo cancelan; con motivo se cancela', async ({
      page,
    }) => {
      await login(page)
      const url = await appointmentFromCustomer(page, {
        name: `Cliente Cancela ${mode.name}`,
        phone: mode.viewport ? '6645550831' : '6645550830',
        date: e2eDate(mode.slots.cita),
        draftDate: e2eDate(mode.slots.cita),
        time: '10:00',
      })
      await page.goto(url)
      const trigger = page.getByRole('button', { name: 'Cancelar cita' })
      await trigger.click()

      const confirm = page.getByRole('alertdialog')
      await expect(confirm).toContainText('¿Cancelar la cita?')
      await expect(confirm).toContainText('Los avisos pendientes no se enviarán')
      await expectCentered(page, confirm)
      await expect(confirm.getByRole('button', { name: 'No cancelar' })).toBeFocused()

      await page.keyboard.press('Escape')
      await expect(page.getByRole('alertdialog')).toHaveCount(0)
      await trigger.click()
      await tapBackdrop(page)
      await expect(page.getByRole('alertdialog')).toHaveCount(0)

      // Sin motivo no envía: el diálogo sigue abierto.
      await trigger.click()
      await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Sí, cancelar la cita' })
        .click()
      await expect(page.getByRole('alertdialog')).toBeVisible()
      await expect(page.getByText('Cancelada', { exact: true })).toHaveCount(0)

      await page.getByLabel('Motivo de la cancelación').fill('El cliente pospuso su visita')
      await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Sí, cancelar la cita' })
        .click()
      await expect(page.getByText('Cancelada', { exact: true })).toBeVisible()
    })
  })
}
