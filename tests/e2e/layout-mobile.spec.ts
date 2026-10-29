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
