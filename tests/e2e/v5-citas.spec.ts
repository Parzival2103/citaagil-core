import { expect, type Page } from '@playwright/test'
import { MESSAGE_TEMPLATE_DEFAULTS } from '@/modules/notifications/domain/templates'
import { createDraftAndOpen, login, test } from './helpers'

/** Fecha local de la empresa (America/Tijuana, la zona por defecto) a `days` de hoy. */
function localDate(days: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Tijuana',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() + days * 86_400_000))
}

/** Teléfonos 66455506xx: no los usa ningún otro e2e. Los borradores no ocupan fecha. */
async function appointmentFromCustomer(
  page: Page,
  p: { name: string; phone: string; date: string; time: string },
): Promise<string> {
  await createDraftAndOpen(page, { name: p.name, phone: p.phone, date: '2027-03-15' })
  await page.goto(`/clientes?q=${p.phone}`)
  await page.getByRole('link', { name: new RegExp(p.name) }).click()
  await page.getByRole('link', { name: 'Nueva cita' }).click()
  await expect(page.getByText(`Cliente: ${p.name}`)).toBeVisible()
  await page.getByLabel('Fecha', { exact: true }).fill(p.date)
  await page.getByLabel('Hora', { exact: true }).fill(p.time)
  await page.getByRole('button', { name: 'Agendar cita' }).click()
  await expect(page.getByRole('heading', { name: p.name })).toBeVisible()
  return page.url()
}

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
  })
  await expect(page.getByText('Estado: Programada')).toBeVisible()
  await page.goto(`/citas?vista=semana&fecha=${date}`)
  await expect(page.getByRole('link', { name: /17:00 · Cliente Cita Uno/ })).toBeVisible()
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
  })
  await page.getByRole('button', { name: 'Reprogramar' }).click()
  await page.getByLabel('Nueva fecha').fill(localDate(4))
  await page.getByLabel('Nueva hora').fill('12:00')
  await page.getByRole('button', { name: 'Guardar nueva hora' }).click()
  await expect(page.getByText(/· 12:00 · 60 min/)).toBeVisible()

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
  await expect(page.getByText('Estado: Cancelada')).toBeVisible()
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

test('plantillas: P edita y apaga un aviso; una variable desconocida se rechaza; los destinatarios guardados se conservan', async ({
  page,
}) => {
  await login(page)
  await page.goto('/configuracion/plantillas-whatsapp')
  const h1 = () => page.getByRole('region', { name: '1 hora antes' })
  const recipients = () => h1().getByLabel('Destinatarios')
  const original = await recipients().inputValue()
  const changed = original === 'BOTH' ? 'CUSTOMER' : 'BOTH'
  try {
    // Los campos son controlados: se espera a que la página hidrate antes de interactuar.
    await expect(async () => {
      await h1().getByLabel('Texto de "1 hora antes"').fill('Hola {{cliente.rfc}}')
      await expect(h1().getByLabel('Texto de "1 hora antes"')).toHaveValue('Hola {{cliente.rfc}}', {
        timeout: 1000,
      })
    }).toPass()
    await h1().getByLabel('Habilitada').uncheck()
    await recipients().selectOption(changed)
    await h1().getByRole('button', { name: 'Guardar' }).click()
    await expect(h1().getByRole('alert')).toHaveText('Variable desconocida: {{cliente.rfc}}')
    // Tras un error de validación se conserva lo que el usuario puso, no lo guardado.
    await expect(h1().getByLabel('Habilitada')).not.toBeChecked()
    await expect(recipients()).toHaveValue(changed)

    await h1()
      .getByLabel('Texto de "1 hora antes"')
      .fill('Recordatorio: {{cliente.nombre}} en una hora.')
    await expect(h1().getByText('Recordatorio: María Fernanda López en una hora.')).toBeVisible()
    await h1().getByRole('button', { name: 'Guardar' }).click()
    // «Guardado» se ve a la vez que los valores guardados.
    await expect(h1().getByRole('status')).toHaveText('Guardado')
    await expect(h1().getByLabel('Habilitada')).not.toBeChecked()
    await expect(recipients()).toHaveValue(changed)
    await page.reload()
    await expect(h1().getByLabel('Habilitada')).not.toBeChecked()
    await expect(recipients()).toHaveValue(changed)

    // Editar solo el texto no revierte los destinatarios guardados.
    await h1().getByLabel('Texto de "1 hora antes"').fill('Recordatorio 2: {{cliente.nombre}}.')
    await h1().getByRole('button', { name: 'Guardar' }).click()
    await expect(h1().getByRole('status')).toHaveText('Guardado')
    await expect(h1().getByLabel('Texto de "1 hora antes"')).toHaveValue(
      'Recordatorio 2: {{cliente.nombre}}.',
    )
    await expect(recipients()).toHaveValue(changed)
    await page.reload()
    await expect(recipients()).toHaveValue(changed)
    await expect(h1().getByLabel('Habilitada')).not.toBeChecked()
  } finally {
    await page.goto('/configuracion/plantillas-whatsapp')
    // Con la máquina cargada, rellenar antes de la hidratación puede dejar el texto viejo pegado:
    // se reintenta hasta que el campo tenga exactamente el texto original.
    await expect(async () => {
      await h1()
        .getByLabel('Texto de "1 hora antes"')
        .fill(MESSAGE_TEMPLATE_DEFAULTS['appointment.h1'])
      await expect(h1().getByLabel('Texto de "1 hora antes"')).toHaveValue(
        MESSAGE_TEMPLATE_DEFAULTS['appointment.h1'],
        { timeout: 1000 },
      )
    }).toPass()
    await h1().getByLabel('Habilitada').check()
    await recipients().selectOption(original)
    await h1().getByRole('button', { name: 'Guardar' }).click()
    // Confirma que la restauración llegó al servidor antes de terminar.
    await expect(h1().getByRole('status')).toHaveText('Guardado')
    await expect(h1().getByLabel('Texto de "1 hora antes"')).toHaveValue(
      MESSAGE_TEMPLATE_DEFAULTS['appointment.h1'],
    )
    await expect(recipients()).toHaveValue(original)
  }
})
