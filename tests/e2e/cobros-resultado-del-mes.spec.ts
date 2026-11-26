import { expect, test } from './helpers'

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1280, height: 900 },
] as const

async function expectNoHorizontalOverflow(page: import('@playwright/test').Page, where: string) {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main')
    return {
      doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      main: main ? main.scrollWidth - main.clientWidth : 0,
    }
  })
  expect(overflow.doc, `${where}: documento`).toBeLessThanOrEqual(0)
  expect(overflow.main, `${where}: main`).toBeLessThanOrEqual(0)
}

test('Cobros e Inicio muestran el resultado del mes por fecha de evento', async ({ page }) => {
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport)

    await page.goto('/cobros')
    await expect(page.getByText('Resultado del mes').first()).toBeVisible()
    await expect(
      page.getByText('Cuenta por fecha del evento; la caja real está en Por día.'),
    ).toBeVisible()
    // Se quitó el desglose por método y la opción «Comisiones» de Movimientos.
    await expect(page.getByLabel('Tipo').locator('option', { hasText: 'Comisiones' })).toHaveCount(
      0,
    )
    await expectNoHorizontalOverflow(page, `Movimientos ${viewport.width}`)

    // «Por día» sigue siendo la caja real.
    await page.goto('/cobros?tab=dia')
    await expect(page.getByRole('heading', { name: 'Resumen del día' })).toBeVisible()
    await expectNoHorizontalOverflow(page, `Por día ${viewport.width}`)

    await page.goto('/inicio')
    await expect(page.getByText('Cobrado de eventos del mes').first()).toBeVisible()
    await expect(page.getByText('Resultado del mes').first()).toBeVisible()
    await expect(page.getByText('Flujo neto del mes')).toHaveCount(0)
    await expectNoHorizontalOverflow(page, `Inicio ${viewport.width}`)
  }
})

test('Por día: los encabezados de día solo capitalizan la primera letra', async ({ page }) => {
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport)
    await page.goto('/cobros?tab=dia')
    await expect(page.getByRole('heading', { name: 'Resumen del día' })).toBeVisible()

    // Ningún h3 del contenido usa text-transform: capitalize (pondría «De» y el mes en mayúscula).
    const transforms = await page.evaluate(() =>
      Array.from(document.querySelectorAll('main h3')).map((el) => ({
        text: el.textContent ?? '',
        transform: getComputedStyle(el).textTransform,
      })),
    )
    for (const h of transforms) {
      expect(h.transform, `h3 «${h.text}» a ${viewport.width}px`).not.toBe('capitalize')
    }

    // Si hay encabezados de día con fecha larga, el texto no trae «De» con mayúscula.
    const dayHeadings = page.locator('main h3', { hasText: /\d{4}$/ })
    const n = await dayHeadings.count()
    for (let i = 0; i < n; i++) {
      const text = (await dayHeadings.nth(i).textContent()) ?? ''
      expect(text, `fecha ${viewport.width}px`).not.toMatch(/ De /)
    }
  }
})
