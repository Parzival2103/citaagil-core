import { expect, type Page } from '@playwright/test'
import { E2E_EMAIL, E2E_PASSWORD } from './global-setup'

export async function login(page: Page): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('Correo').fill(E2E_EMAIL)
  await page.getByLabel('Contraseña').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/inicio/)
}

/** Crea un borrador con cliente nuevo desde la captura rápida y abre su Detalle. */
export async function createDraftAndOpen(
  page: Page,
  p: { name: string; phone: string; date: string },
): Promise<void> {
  await page.goto('/calendario?reserva=1')
  await page.getByLabel('Nombre').fill(p.name)
  await page.getByLabel('Teléfono').fill(p.phone)
  await page.getByLabel('Fecha de interés').fill(p.date)
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await expect(page.getByRole('heading', { name: 'Guardado como borrador' })).toBeVisible()
  await page.getByRole('link', { name: 'Completar' }).click()
  await expect(page.getByRole('heading', { name: p.name })).toBeVisible()
}
