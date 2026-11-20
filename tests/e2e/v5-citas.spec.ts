import { expect, type Page } from '@playwright/test'
import { MESSAGE_TEMPLATE_DEFAULTS } from '@/modules/notifications/domain/templates'
import { e2eDate } from './dates'
import { appointmentFromCustomer, localDate, login, test } from './helpers'

test('desde la ficha: nueva cita → aparece en Citas y en Próximas citas de Inicio', async ({
  page,
}) => {
  await login(page)
  const date = localDate(2)
  await appointmentFromCustomer(page, {
    name: 'Cliente Cita Uno',
    phone: '6645550601',
    date,
    time: '17:00',
    draftDate: e2eDate('v5CitaUno'),
  })
  await expect(page.getByText('Programada', { exact: true })).toBeVisible()
  await page.goto(`/citas?vista=semana&fecha=${date}`)
  await expect(page.getByRole('link', { name: /Cliente Cita Uno.*17:00/ })).toBeVisible()
  await page.goto('/inicio')
  await expect(
    page.getByRole('region', { name: 'Próximas citas' }).getByText('Cliente Cita Uno'),
  ).toBeVisible()
})

test('reprogramar y cancelar: Mensajes muestra cancelados y el aviso de reprogramación', async ({
  page,
}) => {
  await login(page)
  const url = await appointmentFromCustomer(page, {
    name: 'Cliente Cita Dos',
    phone: '6645550602',
    date: localDate(3),
    time: '11:00',
    draftDate: e2eDate('v5CitaDos'),
  })
  await page.getByRole('button', { name: 'Reprogramar' }).click()
  await page.getByLabel('Nueva fecha').fill(localDate(4))
  await page.getByLabel('Nueva hora').fill('12:00')
  await page.getByRole('button', { name: 'Guardar nueva hora' }).click()
  await expect(page.getByText(/12:00 · 60 minutos/)).toBeVisible()

  const mine = (p: Page) => p.getByRole('listitem').filter({ hasText: 'Cita de Cliente Cita Dos' })
  await page.goto('/mensajes?estado=cancelados')
  await expect(mine(page).filter({ hasText: 'Motivo: Cita reprogramada' })).toHaveCount(4)
  await page.goto('/mensajes?estado=pendientes')
  await expect(mine(page).filter({ hasText: 'Reprogramación' })).toHaveCount(1)

  await page.goto(url)
  await page.getByRole('button', { name: 'Cancelar cita' }).click()
  await expect(page.getByText(/Los avisos pendientes no se enviarán/)).toBeVisible()
  await page.getByLabel('Motivo de la cancelación').fill('El cliente pospuso su visita')
  await page.getByRole('button', { name: 'Sí, cancelar la cita' }).click()
  await expect(page.getByText('Cancelada', { exact: true })).toBeVisible()
  await page.goto('/mensajes?estado=cancelados')
  await expect(mine(page).filter({ hasText: 'Motivo: Cita cancelada' })).toHaveCount(4)
})

test('CA-15 en pantalla: una cita encimada pide motivo y se agenda con permiso', async ({
  page,
}) => {
  await login(page)
  const date = localDate(5)
  await appointmentFromCustomer(page, {
    name: 'Cliente Cita Tres',
    phone: '6645550603',
    date,
    time: '10:00',
    draftDate: e2eDate('v5CitaTres'),
  })
  await page.goto('/citas/nueva')
  await page.getByLabel('Nombre').fill('Cliente Cita Cuatro')
  await page.getByLabel('Teléfono').fill('6645550604')
  await page.getByLabel('Fecha', { exact: true }).fill(date)
  await page.getByLabel('Hora', { exact: true }).fill('10:30')
  await page.getByRole('button', { name: 'Agendar cita' }).click()
  const overlapAlert = page.getByRole('alert').filter({ hasText: 'Se encima con otra cita' })
  await expect(overlapAlert).toBeVisible()
  // Al cambiar la hora el aviso se va junto con el campo del motivo.
  await page.getByLabel('Hora', { exact: true }).fill('14:00')
  await expect(overlapAlert).toBeHidden()
  await expect(page.getByLabel('Motivo para encimar')).toBeHidden()
  await page.getByLabel('Hora', { exact: true }).fill('10:30')
  await page.getByRole('button', { name: 'Agendar cita' }).click()
  await expect(overlapAlert).toBeVisible()
  await page.getByLabel('Motivo para encimar').fill('El cliente llega temprano')
  await page.getByRole('button', { name: 'Agendar de todos modos' }).click()
  await expect(page.getByRole('heading', { name: 'Cliente Cita Cuatro' })).toBeVisible()
  await expect(page.getByText('Encimada con permiso: El cliente llega temprano')).toBeVisible()
})

/** La tarjeta nace cerrada: el texto y el interruptor solo existen al abrirla. */
async function openTemplate(page: Page, name: string) {
  const region = page.getByRole('region', { name })
  const toggle = region.getByRole('button', { name: new RegExp(name) })
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
  return region
}

test('plantillas: P edita y apaga un aviso; una variable desconocida se rechaza; los destinatarios guardados se conservan', async ({
  page,
}) => {
  await login(page)
  await page.goto('/configuracion/plantillas-whatsapp')
  const h1 = () => page.getByRole('region', { name: '1 hora antes' })
  const text = () => h1().getByLabel('Texto del mensaje')
  const enabled = () => h1().getByLabel('Habilitar mensaje automático')
  const recipients = () => h1().getByLabel('Destinatarios')
  await openTemplate(page, '1 hora antes')
  const original = await recipients().inputValue()
  const changed = original === 'BOTH' ? 'CUSTOMER' : 'BOTH'
  try {
    // Los campos son controlados: se espera a que la página hidrate antes de interactuar.
    await expect(async () => {
      await text().fill('Hola {{cliente.rfc}}')
      await expect(text()).toHaveValue('Hola {{cliente.rfc}}', { timeout: 1000 })
    }).toPass()
    await enabled().uncheck()
    await recipients().selectOption(changed)
    await h1().getByRole('button', { name: 'Guardar' }).click()
    await expect(h1().getByRole('alert')).toHaveText('Variable desconocida: {{cliente.rfc}}')
    // Tras un error de validación se conserva lo que el usuario puso, no lo guardado.
    await expect(enabled()).not.toBeChecked()
    await expect(recipients()).toHaveValue(changed)

    await text().fill('Recordatorio: {{cliente.nombre}} en una hora.')
    await expect(h1().getByText('Recordatorio: María Fernanda López en una hora.')).toBeVisible()
    await h1().getByRole('button', { name: 'Guardar' }).click()
    // El aviso «Guardado» se ve a la vez que los valores guardados.
    await expect(page.getByRole('status').filter({ hasText: /^Guardado$/ })).toBeVisible()
    await expect(enabled()).not.toBeChecked()
    await expect(recipients()).toHaveValue(changed)
    await page.reload()
    await openTemplate(page, '1 hora antes')
    await expect(enabled()).not.toBeChecked()
    await expect(recipients()).toHaveValue(changed)

    // Editar solo el texto no revierte los destinatarios guardados.
    await text().fill('Recordatorio 2: {{cliente.nombre}}.')
    await h1().getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByRole('status').filter({ hasText: /^Guardado$/ })).toBeVisible()
    await expect(text()).toHaveValue('Recordatorio 2: {{cliente.nombre}}.')
    await expect(recipients()).toHaveValue(changed)
    await page.reload()
    await openTemplate(page, '1 hora antes')
    await expect(recipients()).toHaveValue(changed)
    await expect(enabled()).not.toBeChecked()
  } finally {
    await page.goto('/configuracion/plantillas-whatsapp')
    await openTemplate(page, '1 hora antes')
    // Con la máquina cargada, rellenar antes de la hidratación puede dejar el texto viejo pegado:
    // se reintenta hasta que el campo tenga exactamente el texto original.
    await expect(async () => {
      await text().fill(MESSAGE_TEMPLATE_DEFAULTS['appointment.h1'])
      await expect(text()).toHaveValue(MESSAGE_TEMPLATE_DEFAULTS['appointment.h1'], {
        timeout: 1000,
      })
    }).toPass()
    await enabled().check()
    await recipients().selectOption(original)
    await h1().getByRole('button', { name: 'Guardar' }).click()
    // Confirma que la restauración llegó al servidor antes de terminar.
    await expect(page.getByRole('status').filter({ hasText: /^Guardado$/ })).toBeVisible()
    await expect(text()).toHaveValue(MESSAGE_TEMPLATE_DEFAULTS['appointment.h1'])
    await expect(recipients()).toHaveValue(original)
  }
})
