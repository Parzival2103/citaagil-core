import { expect, test } from '@playwright/test'
import { E2E_EMAIL, E2E_PASSWORD } from './global-setup'

test('onboarding (ya cubierto) → cliente → captura rápida (CA-11 parcial)', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Correo').fill(E2E_EMAIL)
  await page.getByLabel('Contraseña').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/inicio/)

  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill('Cliente E2E')
  await page.getByLabel('Teléfono').fill('6645550001')
  await page.getByLabel('Fecha de interés').fill('2026-12-15')
  await page.getByRole('button', { name: 'Guardar borrador' }).click()

  await expect(page.getByRole('heading', { name: 'Guardado como borrador' })).toBeVisible()
  await page.getByRole('link', { name: 'Completar' }).click()
  await expect(page.getByRole('heading', { name: 'Cliente E2E' })).toBeVisible()
})
