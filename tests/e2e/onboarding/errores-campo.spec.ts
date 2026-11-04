import { expect, test } from '@playwright/test'
import { E2E_EMAIL, E2E_PASSWORD } from '../global-setup'
import { resetToFreshInstall } from './fresh-install'

test.setTimeout(60_000)
test.beforeAll(resetToFreshInstall)

test('el error de un campo se quita al corregirlo', async ({ page }) => {
  await page.goto('/inicio')
  await page.getByLabel('Correo').fill(E2E_EMAIL)
  await page.getByLabel('Contraseña').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/empezar\/empresa/)
  await expect(page.getByRole('heading', { name: 'Tu empresa' })).toBeVisible()

  await expect(page.getByLabel('Nombre de empresa')).toHaveValue('')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByText('El nombre debe tener al menos 2 caracteres.')).toBeVisible()

  await page.getByLabel('Nombre de empresa').fill('A')
  await expect(page.getByText('El nombre debe tener al menos 2 caracteres.')).toHaveCount(0)
})
