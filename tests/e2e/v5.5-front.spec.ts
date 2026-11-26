import { randomUUID } from 'node:crypto'
import { expect, type Locator, type Page } from '@playwright/test'
import { withPgClient } from '../helpers/db'
import { e2eDate, longDayLabel, monthStart, nextMonthStart } from './dates'
import { E2E_EMAIL } from './global-setup'
import { appointmentFromCustomer, createDraftAndOpen, localDate, login, test } from './helpers'

const venueSelect = (page: Page) =>
  page.getByRole('banner').getByRole('combobox', { name: 'Salón' })

/** V6a: «Cobros» es un enlace para quien revisa abonos (el Propietario de estos e2e), de 44 px. */
async function expectCobrosEnabled(nav: Locator) {
  const cobros = nav.getByRole('link', { name: /^Cobros$/ })
  await expect(cobros).toBeVisible()
  await expect(cobros).toHaveAttribute('href', /\/cobros/)
  await expect(nav.locator('[aria-disabled="true"]')).toHaveCount(0)
  const box = await cobros.boundingBox()
  expect(box!.height).toBeGreaterThanOrEqual(44)
}

test('el shell persiste y la navegación marca la sección', async ({ page }) => {
  await login(page)
  await page.goto('/inicio')
  const nav = page.getByRole('navigation', { name: 'Principal' })
  await expect(nav).toBeVisible()
  await nav.getByRole('link', { name: 'Calendario' }).click()
  await expect(page).toHaveURL(/\/calendario/)
  await expect(nav.getByRole('link', { name: 'Calendario' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  // «Más» es un menú flotante: no cambia de pantalla.
  await page.goto('/calendario?vista=agenda')
  const mas = nav.getByRole('button', { name: 'Más' })
  await mas.click()
  const menu = page.getByRole('menu', { name: 'Más opciones' })
  await expect(menu).toBeVisible()
  await expect(page).toHaveURL(/\/calendario\?vista=agenda$/)
  await expect(menu.getByRole('menuitem', { name: /Citas/ })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: /Mensajes/ })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: /Configuración/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(mas).toBeFocused()
  await mas.click()
  await menu.getByRole('menuitem', { name: /Configuración/ }).click()
  await expect(page).toHaveURL(/\/configuracion\/empresa$/)
  await expect(menu).toHaveCount(0)
  await expect(mas).toHaveAttribute('aria-current', 'page')
  await expect(nav.getByRole('link', { name: 'Más' })).toHaveCount(0)
  await expectCobrosEnabled(nav)
  await page.goto('/configuracion/salones')
  const sub = page.getByRole('navigation', { name: 'Configuración' })
  await expect(sub.getByRole('link', { name: 'Salones' })).toHaveAttribute('aria-current', 'page')
  await expect(sub.getByRole('link', { name: 'Equipo' })).toBeVisible()
  await expect(nav.getByRole('button', { name: 'Más' })).toHaveAttribute('aria-current', 'page')
})

test.describe('barra lateral a 1280 px', () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false })

  test('Cobros se ve habilitado en la barra lateral', async ({ page }) => {
    await login(page)
    await page.goto('/inicio')
    const nav = page.getByRole('navigation', { name: 'Principal' })
    await expect(nav.getByRole('link', { name: 'Inicio' })).toHaveAttribute('aria-current', 'page')
    await expectCobrosEnabled(nav)
  })
})

test('el selector de salón conserva los filtros y solo aparece donde filtra (M-6)', async ({
  page,
}) => {
  await login(page)
  const id = randomUUID()
  await withPgClient((c) =>
    c.query('INSERT INTO venues (id, name, updated_at) VALUES ($1, $2, NOW())', [
      id,
      'Salón E2E B',
    ]),
  )
  // Solo una vista: no hay citas sembradas ese día; la fecha es relativa para no caducar.
  const fecha = e2eDate('citasVistaDia')
  try {
    await page.goto(`/citas?vista=dia&fecha=${fecha}`)
    await venueSelect(page).selectOption({ label: 'Salón E2E B' })
    await expect(page).toHaveURL(new RegExp(`salon=${id}`))
    const citas = new URL(page.url())
    expect(citas.pathname).toBe('/citas')
    expect(citas.searchParams.get('vista')).toBe('dia')
    expect(citas.searchParams.get('fecha')).toBe(fecha)

    await page.goto('/calendario?vista=agenda')
    await venueSelect(page).selectOption({ label: 'Salón E2E B' })
    await expect(page).toHaveURL(new RegExp(`salon=${id}`))
    expect(new URL(page.url()).searchParams.get('vista')).toBe('agenda')

    for (const path of ['/clientes', '/mensajes', '/citas/nueva', '/configuracion/empresa']) {
      await page.goto(path)
      await expect(page.getByRole('banner')).toBeVisible()
      await expect(page.getByRole('main')).toBeVisible()
      await expect(venueSelect(page), path).toHaveCount(0)
    }
  } finally {
    await withPgClient((c) => c.query('UPDATE venues SET archived_at = NOW() WHERE id = $1', [id]))
  }
})

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 900 },
] as const

const RESPONSIVE_PATHS = [
  '/inicio',
  '/calendario',
  '/clientes',
  '/citas',
  '/mensajes',
  '/configuracion',
  '/configuracion/empresa',
]

for (const viewport of VIEWPORTS) {
  test.describe(`a ${viewport.width} px`, () => {
    test.use({ viewport, isMobile: viewport.width < 768, hasTouch: viewport.width < 768 })

    test('sin scroll horizontal en documento ni en main', async ({ page }) => {
      await login(page)
      for (const path of RESPONSIVE_PATHS) {
        await page.goto(path)
        await expect(page.getByRole('main')).toBeVisible()
        const overflow = await page.evaluate(() => {
          const main = document.querySelector('main')
          return {
            doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            main: main ? main.scrollWidth - main.clientWidth : 0,
          }
        })
        expect(overflow.doc, `${path} documento`).toBeLessThanOrEqual(0)
        expect(overflow.main, `${path} main`).toBeLessThanOrEqual(0)
      }
    })

    test('el contenido en px horizontal lo pone Page, no main', async ({ page }) => {
      await login(page)
      await page.goto('/clientes')
      const pad = await page.evaluate(
        () => getComputedStyle(document.querySelector('main')!).paddingLeft,
      )
      expect(pad).toBe('0px')
    })
  })
}

test('Inicio: cifra del mes, secciones y acciones sin datos inventados', async ({ page }) => {
  await login(page)
  await page.goto('/inicio')
  // El fixture tiene un solo salón: su nombre es el título y no se repite en la fecha.
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Salón E2E')
  const time = page.locator('main time[datetime]')
  await expect(time).toHaveCount(1)
  await expect(time).not.toContainText('Salón E2E')
  await expect(time).toHaveText(/^Hoy es /)
  await expect(time).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/)
  await expect(page.getByText(/^Hoy es .* · /)).toHaveCount(0)

  const resumen = page.getByRole('region', { name: 'Resumen' })
  await expect(resumen).toContainText(/Eventos del mes\s*\d+/)
  await expect(resumen).not.toContainText('Borradores')
  await expect(resumen.getByRole('link', { name: /^eventos del mes/i })).toHaveAttribute(
    'href',
    /^\/calendario\?mes=\d{4}-\d{2}-01$/,
  )
  const card = page.locator('main time[datetime]').locator('..')
  await expect(card.getByText('Hoy', { exact: true })).toBeVisible()
  await expect(card).not.toContainText("'26")
  const box = await card.boundingBox()
  const viewport = page.viewportSize()
  expect(box).not.toBeNull()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport!.width)
  expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)

  await expect(page.getByRole('region', { name: 'Próximas citas' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Próximos eventos' })).toBeVisible()
  const actions = page.getByRole('group', { name: 'Acciones' })
  await expect(actions.getByRole('link', { name: 'Nueva reserva' })).toHaveAttribute(
    'href',
    '/calendario?reserva=1',
  )
  await expect(actions.getByRole('link', { name: 'Agendar cita' })).toHaveAttribute(
    'href',
    '/citas/nueva',
  )
  await expect(page.getByRole('main').getByText('—', { exact: true })).toHaveCount(0)

  // La suite comparte la base. V3a deja un confirmado con anticipo corto: es un
  // pendiente real y sigue en su salón. Esta comprobación usa un salón sin
  // eventos, abonos ni documentos; si ahí aparece Pendientes, el producto falla.
  const emptyId = randomUUID()
  await withPgClient((c) =>
    c.query('INSERT INTO venues (id, name, updated_at) VALUES ($1, $2, NOW())', [
      emptyId,
      'Salón Sin Pendientes',
    ]),
  )
  try {
    await page.goto(`/inicio?salon=${emptyId}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible()
    await expect(venueSelect(page)).toHaveValue(emptyId)
    await expect(page.getByText('Cliente Abonos')).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Pendientes' })).toHaveCount(0)
  } finally {
    await withPgClient((c) =>
      c.query('UPDATE venues SET archived_at = NOW() WHERE id = $1', [emptyId]),
    )
  }
})

test('calendario: el panel del día no oculta la retícula y Escape lo cierra', async ({ page }) => {
  await login(page)
  // Un día con un borrador abre el panel del día; un día libre abriría la captura rápida.
  // Día propio: el salón E2E no admite otro borrador en el día del apartado de quick-capture.
  const dia = e2eDate('v55Panel')
  const label = longDayLabel(dia)
  await createDraftAndOpen(page, { name: 'Cliente Panel', phone: '6645550704', date: dia })
  await page.goto(`/calendario?mes=${monthStart(dia)}&dia=${dia}`)
  const panel = page.getByRole('dialog', { name: new RegExp(label) })
  await expect(panel).toBeVisible()
  await expect(panel).not.toHaveAttribute('aria-modal', 'true')
  await expect(page.getByRole('link', { name: new RegExp(`^${label}`) })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).not.toHaveURL(/dia=/)
  await expect(page.getByRole('dialog', { name: new RegExp(label) })).toHaveCount(0)
})

test('calendario: tocar un día con una sola reserva abre la reserva y «Volver» abre la hoja del día', async ({
  page,
}) => {
  await login(page)
  const dia = e2eDate('calendarioUnaReserva')
  const label = longDayLabel(dia)
  await createDraftAndOpen(page, { name: 'Cliente Salto', phone: '6645550725', date: dia })
  await page.goto(`/calendario?mes=${monthStart(dia)}`)
  await page.getByRole('link', { name: new RegExp(`^${label}, 1 pendiente`) }).click()
  await expect(page).toHaveURL(/\/eventos\//)
  await expect(page.getByRole('heading', { name: 'Cliente Salto' })).toBeVisible()
  await page.getByRole('link', { name: 'Volver' }).first().click()
  await expect(page).toHaveURL(/dia=/)
  await expect(page.getByRole('dialog', { name: new RegExp(label) })).toBeVisible()
})

test('calendario: vista, mes anterior/siguiente y Hoy conservan el contexto', async ({ page }) => {
  await login(page)
  // Un mes futuro cualquiera y el siguiente, derivados de la misma fecha.
  const mes = monthStart(e2eDate('calendarioApartado'))
  const siguiente = nextMonthStart(mes)
  await page.goto(`/calendario?mes=${mes}`)
  const vista = page.getByRole('navigation', { name: 'Vista' })
  await expect(vista.getByRole('link', { name: 'Mes' })).toHaveAttribute('aria-current', 'true')
  await expect(vista.getByRole('link', { name: 'Agenda' })).not.toHaveAttribute(
    'aria-current',
    'true',
  )
  await page.getByRole('link', { name: /^Mes siguiente/ }).click()
  await expect(page).toHaveURL(new RegExp(`mes=${siguiente}`))
  await page.getByRole('link', { name: /^Mes anterior/ }).click()
  await expect(page).toHaveURL(new RegExp(`mes=${mes}`))
  await page.getByRole('link', { name: /^Ir a hoy/ }).click()
  await expect(page).not.toHaveURL(/mes=/)
  await vista.getByRole('link', { name: 'Agenda' }).click()
  await expect(page).toHaveURL(/vista=agenda/)
  await expect(vista.getByRole('link', { name: 'Agenda' })).toHaveAttribute('aria-current', 'true')
})

test.describe('calendario en escritorio', () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false })

  test('en lg el panel siempre está: sin día elegido muestra la pista', async ({ page }) => {
    await login(page)
    // Un mes que nunca contiene «hoy» (36 meses adelante), para que la pista sea determinista.
    await page.goto(`/calendario?mes=${monthStart(e2eDate('mesLejano'))}`)
    await expect(page.getByText('Toca un día para ver sus eventos.')).toBeVisible()
    await expect(
      page.getByRole('navigation', { name: 'Vista' }).getByRole('link', { name: 'Mes' }),
    ).toHaveAttribute('aria-current', 'true')
  })

  test('en lg, el mes actual resume hoy en el panel', async ({ page }) => {
    await login(page)
    await page.goto('/calendario')
    await expect(page.getByRole('complementary')).toContainText(/Hoy · /)
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})

test('detalle: pestañas con teclado y panel etiquetado', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Pestañas',
    phone: '6645550701',
    date: e2eDate('v55Pestanas'),
  })
  const datos = page.getByRole('tab', { name: 'Datos' })
  await expect(datos).toHaveAttribute('aria-selected', 'true')
  await datos.focus()
  await page.keyboard.press('ArrowRight')
  const precio = page.getByRole('tab', { name: 'Precio' })
  await expect(precio).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(precio).toHaveAttribute('aria-selected', 'true')
  const panelId = await precio.getAttribute('aria-controls')
  expect(panelId).toBeTruthy()
  await expect(page.locator(`[id="${panelId}"]`)).toHaveAttribute('role', 'tabpanel')
  await expect(page.locator(`[id="${panelId}"]`)).toHaveAttribute(
    'aria-labelledby',
    (await precio.getAttribute('id'))!,
  )
  // Home/End: la última pestaña de P es «Acciones» (solo P/A la tienen).
  await page.keyboard.press('End')
  await expect(page.getByRole('tab', { name: 'Acciones' })).toBeFocused()
})

test('detalle: las pestañas caben sin desplazarse (móvil) y «Acciones» es una pestaña aparte', async ({
  page,
}) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Riel',
    phone: '6645550702',
    date: e2eDate('v55Riel'),
  })
  const tablist = page.getByRole('tablist', { name: 'Secciones del evento' })
  const fits = await tablist.evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(fits).toBeLessThanOrEqual(0)
  const viewportWidth = page.viewportSize()!.width
  for (const tab of await page.getByRole('tab').all()) {
    const box = await tab.boundingBox()
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewportWidth)
    expect(box!.height).toBeGreaterThanOrEqual(44)
  }
  // Las acciones de P/A no están en Datos: viven en su pestaña.
  await expect(page.getByLabel('Motivo de cancelación')).toHaveCount(0)
  await page.getByRole('tab', { name: 'Acciones' }).click()
  const acciones = page.getByRole('region', { name: 'Acciones de la reserva' })
  await expect(acciones.getByLabel('Motivo de cancelación')).toBeVisible()
  await expect(acciones.getByRole('button', { name: 'Cambiar vendedor' })).toBeVisible()
  await page.getByRole('tab', { name: 'Datos' }).click()
  await expect(page.getByLabel('Motivo de cancelación')).toHaveCount(0)
})

test('detalle: al cancelar el evento en Acciones solo queda «Ajustar comisión»', async ({
  page,
}) => {
  await login(page)
  await createDraftAndOpen(page, {
    name: 'Cliente Cancela Tab',
    phone: '6645550711',
    date: e2eDate('v55CancelaTab'),
  })
  await page.getByRole('tab', { name: 'Acciones' }).click()
  await page.getByLabel('Motivo de cancelación').fill('Prueba de pestaña')
  await page.getByRole('button', { name: 'Cancelar evento' }).click()
  const acciones = page.getByRole('region', { name: 'Acciones de la reserva' })
  await expect(acciones.getByRole('button', { name: 'Cancelar evento' })).toHaveCount(0)
  await expect(acciones.getByRole('button', { name: 'Cambiar vendedor' })).toHaveCount(0)
  await expect(acciones.getByRole('heading', { name: 'Ajustar comisión' })).toBeVisible()
})

test.describe('detalle en escritorio', () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false })

  test('sin riel: el detalle usa una sola columna', async ({ page }) => {
    await login(page)
    await createDraftAndOpen(page, {
      name: 'Cliente Una Columna',
      phone: '6645550710',
      date: e2eDate('v55UnaColumna'),
    })
    await expect(page.getByRole('region', { name: 'Acciones de la reserva' })).toHaveCount(0)
    await page.getByRole('tab', { name: 'Acciones' }).click()
    await expect(page.getByRole('region', { name: 'Acciones de la reserva' })).toBeVisible()
  })
})

test('clientes: búsqueda con etiqueta visible, ancla al alta y archivar con confirmación', async ({
  page,
}) => {
  await login(page)
  await page.goto('/clientes')
  await expect(page.getByRole('search', { name: 'Buscar clientes' })).toBeVisible()
  await expect(page.getByLabel('Buscar por nombre o teléfono')).toBeVisible()
  const nuevo = page
    .getByRole('group', { name: 'Acciones' })
    .getByRole('link', { name: 'Nuevo cliente' })
  await expect(nuevo.locator('svg')).toBeVisible()
  await nuevo.click()
  await expect(page).toHaveURL(/nuevo=1/)
  // En el teléfono el alta es una hoja modal: mientras está abierta, la lista y sus acciones
  // quedan detrás; al cerrarla vuelven el grupo «Acciones» y su enlace con icono.
  const sheet = page.getByRole('dialog', { name: 'Nuevo cliente' })
  await expect(sheet).toBeVisible()
  await sheet.getByLabel('Nombre', { exact: true }).fill('Cliente Archivo')
  await sheet.getByLabel('Teléfono', { exact: true }).fill('6645550703')
  await sheet.getByRole('button', { name: 'Crear cliente' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Cliente creado.' })).toBeVisible()
  await sheet.getByRole('button', { name: 'Cerrar' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page).not.toHaveURL(/nuevo=1/)
  await expect(nuevo.locator('svg')).toBeVisible()
  await page.goto('/clientes?q=6645550703')
  await page.getByRole('link', { name: /Cliente Archivo/ }).click()
  await page.getByRole('button', { name: 'Archivar' }).click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText('Cliente Archivo')
  await confirm.getByRole('button', { name: 'No, conservar' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: 'Cliente Archivo' })).toBeVisible()
  await page.getByRole('button', { name: 'Archivar' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, archivar' }).click()
  await expect(page).toHaveURL(/\/clientes$/)
  await page.goto('/clientes?q=6645550703')
  await expect(page.getByText('Sin clientes que coincidan.')).toBeVisible()
})

test.describe('clientes en escritorio', () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false })

  test('la lista son tarjetas en escritorio', async ({ page }) => {
    await login(page)
    await page.goto('/clientes')
    await expect(page.getByRole('list', { name: 'Clientes' })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Clientes' })).toHaveCount(0)
  })
})

test('configuración: hub con tarjetas para P', async ({ page }) => {
  await login(page)
  await page.goto('/configuracion')
  await expect(page.getByRole('heading', { level: 1, name: 'Configuración' })).toBeVisible()
  // Las tarjetas del hub, no la subnavegación (que también enlaza a Empresa, Salones…).
  const cards = page.getByRole('list', { name: 'Secciones de configuración' })
  for (const name of ['Empresa', 'Apariencia', 'Salones', 'Equipo']) {
    await expect(cards.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible()
  }
})

test('M-1: un teléfono inválido en Equipo conserva lo tecleado', async ({ page }) => {
  const ownerPhone = () =>
    withPgClient(async (c) => {
      const r = await c.query<{ phone: string | null }>(
        'SELECT phone FROM "user" WHERE email = $1',
        [E2E_EMAIL],
      )
      return r.rows[0]!.phone
    })
  // El teléfono del propietario lo leen los avisos de otros e2e: se deja como estaba.
  const before = await ownerPhone()
  try {
    await login(page)
    await page.goto('/configuracion/equipo')
    // El teléfono de aviso vive en la hoja «Editar» de cada persona del equipo.
    await page.getByRole('button', { name: 'Editar acceso de E2E' }).click()
    const sheet = page.getByRole('dialog', { name: 'E2E', exact: true })
    const phone = sheet.getByLabel('Teléfono de aviso')
    await phone.fill('12345')
    await sheet.getByRole('button', { name: 'Guardar usuario' }).click()
    await expect(sheet.getByRole('alert')).toContainText('10 dígitos')
    await expect(phone).toHaveValue('12345')
    expect(await ownerPhone()).toBe(before)

    // Con lada +52 se acepta: al salir del campo queda con máscara y se guarda en 10 dígitos.
    await phone.fill('+52 664 555 0791')
    await phone.blur()
    await expect(phone).toHaveValue('(664) 555-0791')
    await sheet.getByRole('button', { name: 'Guardar usuario' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Acceso guardado' })).toBeVisible()
    await expect(sheet).toHaveCount(0)
    expect(await ownerPhone()).toBe('6645550791')
  } finally {
    await withPgClient((c) =>
      c.query('UPDATE "user" SET phone = $1 WHERE email = $2', [before, E2E_EMAIL]),
    )
  }
})

test('hoja modal: foco dentro, Escape cierra, el foco vuelve y el fondo queda bloqueado', async ({
  page,
}) => {
  await login(page)
  await page.goto('/configuracion/salones')
  const mainOverflow = () =>
    page.evaluate(() => getComputedStyle(document.querySelector('main')!).overflowY)
  expect(await mainOverflow()).toBe('auto')
  const trigger = page.getByRole('button', { name: 'Nuevo salón' })
  await trigger.click()
  const sheet = page.getByRole('dialog', { name: 'Nuevo salón' })
  await expect(sheet).toBeVisible()
  await expect(sheet).toHaveAttribute('aria-modal', 'true')
  await expect(sheet.getByLabel('Nombre')).toBeFocused()
  // El scroll es del `main`, no del documento: mientras la hoja está abierta, `main` no desplaza.
  expect(await mainOverflow()).toBe('hidden')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Nuevo salón' })).toHaveCount(0)
  await expect(trigger).toBeFocused()
  expect(await mainOverflow()).toBe('auto')
})

test('salones: el alta en hoja se cierra con éxito y archivar pide confirmación', async ({
  page,
}) => {
  await login(page)
  await page.goto('/configuracion/salones')
  await page.getByRole('button', { name: 'Nuevo salón' }).click()
  const sheet = page.getByRole('dialog', { name: 'Nuevo salón' })
  await sheet.getByLabel('Nombre').fill('Salón Hoja')
  await sheet.getByRole('button', { name: 'Crear salón' }).click()
  await expect(page.getByRole('dialog', { name: 'Nuevo salón' })).toHaveCount(0)
  await expect(page.getByText('Salón creado')).toBeVisible()
  const row = page.getByRole('listitem').filter({ hasText: 'Salón Hoja' })
  await row.getByRole('button', { name: 'Editar' }).click()
  const edit = page.getByRole('dialog', { name: 'Salón Hoja' })
  await edit.getByRole('button', { name: 'Archivar' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('Salón Hoja')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, archivar' }).click()
  await expect(page.getByText('Salón Hoja')).toHaveCount(0)
})

test('citas: Día/Semana con activo visible (M-8) y confirmación al cerrar (M-5)', async ({
  page,
}) => {
  await login(page)
  const url = await appointmentFromCustomer(page, {
    name: 'Cliente Cierre',
    phone: '6645550706',
    date: localDate(6),
    time: '09:00',
    draftDate: e2eDate('v55CitaCierre'),
  })
  const id = new URL(url).pathname.split('/').pop()!
  await withPgClient((c) =>
    c.query("UPDATE appointments SET starts_at = NOW() - interval '1 hour' WHERE id = $1", [id]),
  )
  await page.goto(url)
  await page.getByRole('button', { name: 'Marcar realizada' }).click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText('Cliente Cierre')
  await confirm.getByRole('button', { name: 'No, volver' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page.getByText('Programada', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Marcar realizada', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, marcar realizada' }).click()
  await expect(page.getByText('Realizada', { exact: true })).toBeVisible()

  await page.goto(`/citas?vista=dia&fecha=${localDate(1)}`)
  const periodo = page.getByRole('navigation', { name: 'Periodo' })
  await expect(periodo.getByRole('link', { name: 'Día' })).toHaveAttribute('aria-current', 'true')
  await expect(periodo.getByRole('link', { name: 'Semana' })).not.toHaveAttribute(
    'aria-current',
    'true',
  )
})

test('mensajes: seis estados, resumen con destinatario, confirmación tras reintento (M-3) y texto enviado de un aviso stale (M-9)', async ({
  page,
}) => {
  await login(page)
  const url = await appointmentFromCustomer(page, {
    name: 'Cliente Avisos',
    phone: '6645550707',
    date: localDate(7),
    time: '16:00',
    draftDate: e2eDate('v55CitaAvisos'),
  })
  const id = new URL(url).pathname.split('/').pop()!
  const [failed, stale] = await withPgClient(async (c) => {
    const first = await c.query<{ id: string }>(
      'SELECT id FROM outbound_messages WHERE appointment_id = $1 ORDER BY scheduled_for, id LIMIT 2',
      [id],
    )
    return [first.rows[0]!.id, first.rows[1]!.id]
  })
  await withPgClient(async (c) => {
    await c.query(
      "UPDATE outbound_messages SET status = 'FAILED', attempts = 1, last_error_detail = 'Prueba V5.5' WHERE id = $1",
      [failed],
    )
    await c.query(
      "UPDATE outbound_messages SET status = 'SENT', sent_at = NOW(), stale_at = NOW(), rendered_body = 'Texto como se envió' WHERE id = $1",
      [stale],
    )
  })

  await page.goto('/mensajes')
  const estados = page.getByRole('navigation', { name: 'Estado de los avisos' })
  for (const name of [
    'Pendientes',
    'Aceptados',
    'Enviados',
    'Fallidos',
    'Inciertos',
    'Cancelados',
  ]) {
    await expect(estados.getByRole('link', { name })).toBeVisible()
  }

  await page.goto('/mensajes?estado=enviados')
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Cita de Cliente Avisos' }).first(),
  ).toContainText('Texto enviado: «Texto como se envió»')

  await page.goto('/mensajes?estado=fallidos')
  const fallido = page.getByRole('listitem').filter({ hasText: 'Cita de Cliente Avisos' })
  await fallido.getByRole('button', { name: 'Reintentar' }).click()
  await expect(fallido).toContainText(/para el (Cliente|Vendedor)/)
  await fallido.getByRole('button', { name: 'Sí, reintentar' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Reintento programado' })).toBeVisible()
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Cita de Cliente Avisos' }),
  ).toHaveCount(0)
})

test('enlace de salto y títulos por página', async ({ page }) => {
  await login(page)
  await page.goto('/inicio')
  await expect(page).toHaveTitle('Inicio · Cita Ágil')
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Saltar al contenido' })
  await expect(skip).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('main#contenido')).toBeFocused()
  for (const [path, title] of [
    ['/calendario', 'Calendario · Cita Ágil'],
    ['/clientes', 'Clientes · Cita Ágil'],
    ['/citas', 'Citas · Cita Ágil'],
    ['/mensajes', 'Mensajes · Cita Ágil'],
    ['/configuracion', 'Configuración · Cita Ágil'],
  ] as const) {
    await page.goto(path)
    await expect(page).toHaveTitle(title)
  }
})

for (const [viewport, phone, slot] of [
  [{ width: 390, height: 844 }, '6645550708', 'v55MedidasMovil'],
  [{ width: 1280, height: 900 }, '6645550709', 'v55MedidasEscritorio'],
] as const) {
  test.describe(`detalle, citas y mensajes a ${viewport.width} px`, () => {
    test.use({ viewport, isMobile: viewport.width < 768, hasTouch: viewport.width < 768 })

    test('sin scroll horizontal con un nombre largo', async ({ page }) => {
      await login(page)
      await createDraftAndOpen(page, {
        name: `Cliente Medidas Con Un Nombre Muy Largo Para Probar El Ajuste ${viewport.width}`,
        phone,
        date: e2eDate(slot),
      })
      const paths = [
        new URL(page.url()).pathname,
        '/citas',
        '/citas/nueva',
        '/mensajes?estado=cancelados',
      ]
      for (const path of paths) {
        await page.goto(path)
        await expect(page.getByRole('main')).toBeVisible()
        const overflow = await page.evaluate(() => {
          const main = document.querySelector('main')!
          return Math.max(
            document.documentElement.scrollWidth - document.documentElement.clientWidth,
            main.scrollWidth - main.clientWidth,
          )
        })
        expect(overflow, path).toBeLessThanOrEqual(0)
      }
    })
  })
}

test('la barra inferior no tapa el contenido', async ({ page }) => {
  await login(page)
  for (const path of ['/inicio', '/clientes', '/citas']) {
    await page.goto(path)
    const mainBox = await page.getByRole('main').boundingBox()
    const navBox = await page.getByRole('navigation', { name: 'Principal' }).boundingBox()
    expect(mainBox!.y + mainBox!.height, path).toBeLessThanOrEqual(navBox!.y + 1)
  }
})
