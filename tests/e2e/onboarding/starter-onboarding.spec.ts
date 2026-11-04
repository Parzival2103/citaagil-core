import { expect, test } from '@playwright/test'
import { E2E_EMAIL, E2E_PASSWORD } from '../global-setup'
import { resetToFreshInstall } from './fresh-install'

test.use({ baseURL: 'http://127.0.0.1:3101' })
test.beforeAll(resetToFreshInstall)

test('Starter: cuatro pasos, Políticas solo pide horas y la lista no ofrece Catálogo ni Equipo', async ({
  page,
}) => {
  await page.goto('/inicio')
  await page.getByLabel('Correo').fill(E2E_EMAIL)
  await page.getByLabel('Contraseña').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/empezar\/empresa/)
  await expect(page.getByText('Paso 1 de 4')).toBeVisible()
  await page.getByLabel('Nombre de empresa').fill('Estudio Starter')
  await page.getByRole('button', { name: 'Continuar' }).click()

  await page.getByLabel('Nombre del salón').fill('Salón único')
  await page.getByRole('button', { name: 'Continuar' }).click()

  await expect(page).toHaveURL(/\/empezar\/politicas/)
  await expect(page.getByLabel('Horas de apartado')).toBeVisible()
  await expect(page.getByLabel('Días para liquidar')).toHaveCount(0)
  await page.getByRole('button', { name: 'Continuar' }).click()

  await expect(page).toHaveURL(/\/empezar\/listo/)
  await expect(page.getByText('Paquetes y servicios')).toHaveCount(0)
  await expect(page.getByText('Tu equipo')).toHaveCount(0)
  await page.getByRole('link', { name: 'Ir a Inicio' }).click()

  await expect(page.getByRole('button', { name: /Primeros pasos/ })).toContainText('3 de 6')
  await page.goto('/empezar/catalogo')
  await expect(page.getByText('No encontramos esta página.')).toBeVisible()
})
