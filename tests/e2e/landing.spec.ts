import { execSync } from 'node:child_process'
import { test as base, expect } from '@playwright/test'
import { formatLongDate } from '@/lib/calendar-format'
import { CLIENTE_CANARIO, sembrarSalonLanding } from './landing-setup'

// `FILES_DIR` llega del proceso de Playwright (playwright.config.ts): la carga poda fotos
// en la carpeta del e2e, nunca en ./files de desarrollo.
const env = { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL ?? '', OPERATOR: 'e2e' }
const cli = (args: string) =>
  execSync(`node --import tsx src/cli/index.ts ${args}`, { stdio: 'pipe', env })
// La página es pública: sin la sesión del worker.
const test = base.extend({ storageState: { cookies: [], origins: [] } })

/** Día siguiente al ocupado (aritmética UTC sobre la fecha ISO). Nadie lo ocupa: está libre. */
function diaSiguiente(fecha: string): string {
  const [y, m, d] = fecha.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
}

// Diseño §7: lo principal, en el teléfono y en escritorio.
const VISTAS = [
  { nombre: '390', uso: { viewport: { width: 390, height: 844 } } },
  {
    nombre: '1280',
    uso: { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false },
  },
] as const

test.describe('página pública', () => {
  let limpiar: (() => Promise<void>) | undefined
  let ids: { venueId: string; customerId: string; eventId: string }

  test.beforeAll(async () => {
    ;({ limpiar, ids } = await sembrarSalonLanding(process.env.E2E_LANDING_OCUPADO!))
  })

  // Ninguna otra suite debe ver la landing en `/` ni el segundo salón.
  test.afterAll(async () => {
    try {
      cli('landing unpublish --operator e2e')
    } finally {
      await limpiar?.()
    }
  })

  test('sin contenido, / lleva al login', async ({ page }) => {
    cli('landing unpublish --operator e2e')
    await page.goto('/')
    await expect(page).toHaveURL(/\/login/)
  })

  // CA-29 / §1.3: lo que el servidor manda sin sesión (HTML, carga RSC y la API) no lleva datos
  // del negocio. El evento ocupado de esta suite tiene cliente, teléfono e ids canarios.
  test('el HTML, la carga RSC y la API no filtran al cliente ni al evento', async ({ request }) => {
    cli(`landing load --dir ${process.env.E2E_LANDING_DIR} --apply --operator e2e`)
    const ocupado = process.env.E2E_LANDING_OCUPADO!
    const cuerpos = {
      html: await (await request.get('/')).text(),
      rsc: await (await request.get('/', { headers: { RSC: '1' } })).text(),
      api: await (
        await request.get(`/api/disponibilidad?salon=${ids.venueId}&fecha=${ocupado}`)
      ).text(),
    }
    expect(JSON.parse(cuerpos.api)).toMatchObject({ estado: 'ocupado' })
    // El HTML y la carga RSC sí llevan la página (si no, la prueba no probaría nada).
    expect(cuerpos.html).toContain('Salón Jardín')
    expect(cuerpos.rsc).toContain('Salón Jardín')
    for (const [nombre, cuerpo] of Object.entries(cuerpos))
      for (const secreto of [
        CLIENTE_CANARIO.nombre,
        'Canario Zorzal',
        CLIENTE_CANARIO.telefono,
        ids.customerId,
        ids.eventId,
        'CONFIRMED',
      ])
        expect(cuerpo, `${nombre} no debe contener «${secreto}»`).not.toContain(secreto)
  })

  for (const vista of VISTAS) {
    test.describe(`a ${vista.nombre} px`, () => {
      test.use(vista.uso)

      test('con contenido: hero, paquetes, consulta ocupada con sugerencias, libre y WhatsApp', async ({
        page,
      }) => {
        const ocupado = process.env.E2E_LANDING_OCUPADO!
        // Usa la carpeta que prepara tests/e2e/landing-setup.ts (fotos generadas con sharp) y un día ocupado sembrado.
        cli(`landing load --dir ${process.env.E2E_LANDING_DIR} --apply --operator e2e`)
        await page.goto('/')
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

        // Paquetes del contenido, con su precio «desde».
        const paquetes = page.getByRole('region', { name: 'Paquetes' })
        await expect(paquetes.getByRole('heading', { name: 'Básico' })).toBeVisible()
        await expect(paquetes.getByText('$15,000.00')).toBeVisible()

        // Día ocupado: estado y sugerencias con su enlace de WhatsApp.
        const fecha = page.getByLabel('Fecha', { exact: true })
        await fecha.fill(ocupado)
        await page.getByRole('button', { name: 'Consultar' }).click()
        await expect(page.getByText('Ocupada')).toBeVisible()
        const apartar = page.getByRole('link', { name: /Apartar por WhatsApp/ }).first()
        await expect(apartar).toHaveAttribute('href', /^https:\/\/wa\.me\/52\d{10}\?text=/)
        // La sugerencia lleva su fecha larga en el mensaje (nombre accesible: «… el <fecha>»).
        const nombre = (await apartar.textContent()) ?? ''
        const fechaSugerida = nombre.split(' el ')[1]?.trim()
        expect(fechaSugerida).toBeTruthy()
        const texto = new URL((await apartar.getAttribute('href'))!).searchParams.get('text')
        expect(texto).toContain(fechaSugerida!)

        // Día libre: «Disponible» y su enlace con esa fecha.
        const libre = diaSiguiente(ocupado)
        await fecha.fill(libre)
        await page.getByRole('button', { name: 'Consultar' }).click()
        await expect(page.getByText('Disponible', { exact: true })).toBeVisible()
        const apartarLibre = page.getByRole('link', { name: 'Apartar por WhatsApp' })
        const textoLibre = new URL((await apartarLibre.getAttribute('href'))!).searchParams.get(
          'text',
        )
        expect(textoLibre).toContain(formatLongDate(libre))

        await expect(page.locator('iframe[src*="google.com/maps"]')).toHaveCount(1)
      })
    })
  }
})
