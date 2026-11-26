import { expect } from '@playwright/test'
import { e2eDate } from './dates'
import { createDraftAndOpen, login, test } from './helpers'

test('a 390 px ninguna pantalla desborda horizontalmente (CA-25)', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Ancho',
    phone: '6645550201',
    date: e2eDate('layoutAncho'),
  })
  const eventPath = new URL(page.url()).pathname
  const paths = [
    '/inicio',
    '/calendario',
    '/calendario?vista=agenda',
    '/calendario?reserva=1',
    '/clientes',
    eventPath,
    '/configuracion/empresa',
    '/configuracion/apariencia',
    '/configuracion/salones',
    '/configuracion/equipo',
  ]
  for (const path of paths) {
    await page.goto(path)
    const size = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }))
    expect(size.scroll, path).toBeLessThanOrEqual(size.client)
  }
})

test('una ficha de cliente inexistente responde 404, no 500', async ({ page }) => {
  await login(page)
  const response = await page.goto('/clientes/no-existe')
  expect(response?.status()).not.toBe(500)
  await expect(page.getByRole('heading', { name: '404' })).toBeVisible()
  // Con `not-found` dentro del shell, Next puede emitir más de un `robots` en el head.
  await expect(page.locator('head meta[name="robots"]').first()).toHaveAttribute(
    'content',
    'noindex',
  )
})

test('Inicio: la cifra cabe en su tarjeta y las tarjetas de una fila miden lo mismo (CA-25)', async ({
  page,
}) => {
  await login(page)
  const viewports = [
    { width: 390, height: 844 },
    { width: 1024, height: 768 },
    { width: 1280, height: 900 },
  ] as const
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await page.goto('/inicio')
    const cards = page.locator('[data-kpi-card]')
    await expect(cards.first()).toBeVisible()
    expect(await cards.count(), `${viewport.width}: hay varias tarjetas`).toBeGreaterThanOrEqual(2)

    const measured = await cards.evaluateAll((nodes) =>
      nodes.map((node) => {
        const card = node.getBoundingClientRect()
        const figure = node.querySelector('[data-kpi-figure]')
        let textRight = 0
        let text = ''
        if (figure) {
          const range = document.createRange()
          range.selectNodeContents(figure)
          textRight = range.getBoundingClientRect().right
          text = figure.textContent ?? ''
        }
        return {
          top: Math.round(card.top / 4),
          height: card.height,
          right: card.right,
          textRight,
          text,
        }
      }),
    )

    for (const card of measured) {
      // La cifra termina dentro de la tarjeta, con el relleno `px-3` (12 px) de margen.
      expect(
        card.textRight,
        `${viewport.width}: «${card.text}» cabe en su tarjeta`,
      ).toBeLessThanOrEqual(card.right - 12 + 0.5)
    }

    // Misma fila = mismo `top`; dentro de una fila la altura es igual (1 px de tolerancia).
    const rows = new Map<number, number[]>()
    for (const card of measured) {
      rows.set(card.top, [...(rows.get(card.top) ?? []), card.height])
    }
    for (const [top, heights] of rows) {
      const spread = Math.max(...heights) - Math.min(...heights)
      expect(
        spread,
        `${viewport.width}: fila en y≈${top * 4} con alturas ${heights.join(', ')}`,
      ).toBeLessThanOrEqual(1)
    }
  }
})
