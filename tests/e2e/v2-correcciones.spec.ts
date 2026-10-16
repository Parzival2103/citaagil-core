import { expect, test } from '@playwright/test'
import { login } from './helpers'

test('C-7: el aviso de duplicado del servidor no sobrevive a un cambio de teléfono', async ({
  page,
}) => {
  await login(page)
  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill('Ana Ruiz')
  await page.getByLabel('Teléfono').fill('6645550101')
  await page.getByLabel('Fecha de interés').fill('2027-01-10')
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await expect(page.getByRole('heading', { name: 'Guardado como borrador' })).toBeVisible()

  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill('Ana R.')
  await page.getByLabel('Teléfono').fill('6645550101')
  await page.getByLabel('Fecha de interés').fill('2027-01-11')
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  // Aviso del servidor (role=alert) con "Crear uno nuevo de todos modos".
  await expect(page.getByRole('button', { name: 'Crear uno nuevo de todos modos' })).toBeVisible()

  await page.getByLabel('Teléfono').fill('6645550199')
  await expect(page.getByText('Ya existe un cliente con este teléfono')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Usar este cliente/ })).toHaveCount(0)
})
