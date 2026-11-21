import { expect, type Locator, type Page } from '@playwright/test'
import { login, test } from './helpers'

/**
 * H-0013: «Editar» de la ficha del cliente abre el formulario en una superficie flotante.
 * En el teléfono (390×844, el dispositivo del proyecto) sube desde abajo sobre la barra y no
 * mueve nada; en escritorio (1280×800) es una ventana centrada. Reglas CLI-RN-05 y CLI-RN-06.
 */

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

/** Alta por la interfaz (funciona igual en móvil, hoja, y en escritorio, panel lateral). */
async function createCustomer(page: Page, name: string, phone: string) {
  await page.goto('/clientes?nuevo=1')
  const panel = page.getByRole('dialog', { name: 'Nuevo cliente' })
  await panel.getByLabel('Nombre', { exact: true }).fill(name)
  await panel.getByLabel('Teléfono', { exact: true }).fill(phone)
  await panel.getByRole('button', { name: 'Crear cliente' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Cliente creado.' })).toBeVisible()
}

async function openFicha(page: Page, name: string, phone: string) {
  await page.goto(`/clientes?q=${phone}`)
  await page.getByRole('link', { name: new RegExp(name) }).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
}

const modes = [
  {
    name: 'móvil',
    viewport: null,
    customer: 'Cliente Editar Móvil',
    phone: '6645550951',
    narrow: true,
  },
  {
    name: 'escritorio',
    viewport: { width: 1280, height: 800 },
    customer: 'Cliente Editar Escritorio',
    phone: '6645550952',
    narrow: false,
  },
] as const

for (const mode of modes) {
  test.describe(`editar cliente — ${mode.name}`, () => {
    if (mode.viewport) {
      test.use({ viewport: mode.viewport, isMobile: false, hasTouch: false })
    }

    test('«Editar» abre una ventana flotante, la tarjeta no cambia y guardar la cierra', async ({
      page,
    }) => {
      await login(page)
      await createCustomer(page, mode.customer, mode.phone)
      await openFicha(page, mode.customer, mode.phone)

      const card = page.getByRole('region', { name: 'Información del cliente' })
      // Con el diálogo modal abierto la tarjeta queda fuera del árbol de accesibilidad: sus datos
      // se leen por CSS, no por rol.
      const cardData = page
        .locator('section')
        .filter({ hasText: 'Información del cliente' })
        .locator('dl')
      const contenido = page.locator('#contenido')
      const nav = page.locator('nav[aria-label="Principal"]:visible')
      const scrollBefore = await contenido.evaluate((el) => el.scrollTop)
      const navBefore = mode.narrow ? await nav.boundingBox() : null

      await card.getByRole('button', { name: 'Editar' }).click()
      const dialog = page.getByRole('dialog', { name: 'Editar cliente' })
      await expect(dialog).toBeVisible()

      // Sin salto de página: sin hash, sin cambio de scroll y la barra inferior no se mueve.
      await expect(page).not.toHaveURL(/#/)
      expect(await contenido.evaluate((el) => el.scrollTop)).toBe(scrollBefore)
      // La tarjeta sigue mostrando los datos mientras la ventana está abierta.
      await expect(cardData).toContainText(mode.customer)

      // El formulario va en una columna.
      const nameBox = await dialog.getByLabel('Nombre', { exact: true }).boundingBox()
      const phoneBox = await dialog.getByLabel('Teléfono', { exact: true }).boundingBox()
      expect(nameBox).not.toBeNull()
      expect(phoneBox).not.toBeNull()
      expect(Math.abs(phoneBox!.x - nameBox!.x)).toBeLessThan(1)
      expect(phoneBox!.y).toBeGreaterThan(nameBox!.y)

      // Objetivos táctiles de 44 px.
      for (const control of [
        dialog.getByRole('button', { name: 'Guardar cambios' }),
        dialog.getByRole('button', { name: 'Cerrar' }),
      ]) {
        const box = await control.boundingBox()
        expect(box!.height).toBeGreaterThanOrEqual(44)
      }

      const box = await dialog.boundingBox()
      expect(box).not.toBeNull()
      if (mode.narrow) {
        // Hoja desde abajo: ancho completo y apoyada justo sobre la barra inferior.
        const view = page.viewportSize()!
        expect(box!.x).toBeLessThan(1)
        expect(box!.width).toBeGreaterThan(view.width - 1)
        expect(navBefore).not.toBeNull()
        expect(box!.y + box!.height).toBeLessThanOrEqual(navBefore!.y + 1)
        expect(await nav.boundingBox()).toEqual(navBefore)
      } else {
        // Ventana centrada, ancha como máximo `max-w-lg` (32rem = 512 px).
        await expectCentered(page, dialog)
        expect(box!.width).toBeLessThanOrEqual(513)
        expect(box!.width).toBeGreaterThan(300)
      }

      // Esc cierra.
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)

      // El toque en el fondo cierra.
      await card.getByRole('button', { name: 'Editar' }).click()
      await expect(dialog).toBeVisible()
      await page.mouse.click(4, 4)
      await expect(dialog).toHaveCount(0)
      expect(await contenido.evaluate((el) => el.scrollTop)).toBe(scrollBefore)

      // Guardar: el aviso confirma, la ventana se cierra y la tarjeta muestra lo nuevo.
      await card.getByRole('button', { name: 'Editar' }).click()
      await expect(dialog).toBeVisible()
      await dialog.getByLabel('Origen').fill('Recomendación')
      await dialog.getByLabel('Etapa').selectOption('COTIZADO')
      await dialog.getByRole('button', { name: 'Guardar cambios' }).click()
      await expect(
        page.getByRole('status').filter({ hasText: 'Cliente actualizado.' }),
      ).toBeVisible()
      await expect(dialog).toHaveCount(0)
      await expect(cardData).toContainText('Recomendación')
      await expect(cardData).toContainText('Cotizado')
    })
  })
}

test('con un teléfono de otro cliente la ventana sigue abierta hasta confirmar (CLI-RN-05)', async ({
  page,
}) => {
  await login(page)
  await createCustomer(page, 'Cliente Editar Uno', '6645550953')
  await createCustomer(page, 'Cliente Editar Dos', '6645550954')
  await openFicha(page, 'Cliente Editar Dos', '6645550954')

  const card = page.getByRole('region', { name: 'Información del cliente' })
  await card.getByRole('button', { name: 'Editar' }).click()
  const dialog = page.getByRole('dialog', { name: 'Editar cliente' })
  await dialog.getByLabel('Teléfono', { exact: true }).fill('6645550953')
  await dialog.getByRole('button', { name: 'Guardar cambios' }).click()

  // Avisa del duplicado, no cierra y conserva lo escrito.
  await expect(dialog.getByText('Ese teléfono ya pertenece a otro cliente:')).toBeVisible()
  await expect(dialog.getByText('Cliente Editar Uno')).toBeVisible()
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Teléfono', { exact: true })).toHaveValue(/555-0953/)

  // Confirmar y guardar de nuevo: ahora sí cierra.
  await dialog.getByRole('button', { name: 'Guardar de todos modos' }).click()
  await dialog.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Cliente actualizado.' })).toBeVisible()
  await expect(dialog).toHaveCount(0)
})
