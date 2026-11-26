import { execSync } from 'node:child_process'
import { test as base, expect, type Page } from '@playwright/test'
import { formatLongDate } from '@/lib/calendar-format'
import { CLIENTE_CANARIO, prepararCarpetaDosSalones, sembrarSalonLanding } from './landing-setup'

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

  // PUB-RN-02: portada más limpia en móvil (por debajo de `sm`), con indicadores compactos.
  // El fixture trae dos fotos en el carrusel; el subtítulo, la línea y «Consultar fecha» siguen
  // en el HTML (buscadores) aunque no se vean.
  test.describe('portada', () => {
    const SUBTITULO = 'Eventos al aire libre en Tijuana'
    const indicadores = (page: Page) =>
      page.locator('#inicio').getByRole('button', { name: /^Foto \d de \d$/ })

    test.beforeEach(() => {
      cli(`landing load --dir ${process.env.E2E_LANDING_DIR} --apply --operator e2e`)
    })

    test.describe('a 390 px', () => {
      test.use({ viewport: { width: 390, height: 844 } })

      test('oculta subtítulo, línea y «Consultar fecha», pero siguen en el HTML', async ({
        page,
      }) => {
        await page.goto('/')
        const hero = page.locator('#inicio')
        // Se quedan: etiqueta, título y «Cotizar por WhatsApp».
        await expect(hero.getByText('Bodas, XV años y más')).toBeVisible()
        await expect(hero.getByRole('heading', { level: 1 })).toBeVisible()
        await expect(hero.getByRole('link', { name: 'Cotizar por WhatsApp' })).toBeVisible()
        // Se ocultan con CSS: no se ven y no salen del DOM.
        for (const oculto of [
          hero.getByText(SUBTITULO),
          hero.locator('span.h-1\\.5'),
          hero.getByRole('link', { name: 'Consultar fecha', includeHidden: true }),
        ]) {
          await expect(oculto).toHaveCount(1)
          await expect(oculto).toBeHidden()
        }
        expect(await page.content()).toContain(SUBTITULO)
      })

      test('sin flechas ni contador: un indicador por foto, con zona táctil de 44 px', async ({
        page,
      }) => {
        await page.goto('/')
        const hero = page.locator('#inicio')
        await expect(hero.getByRole('button', { name: 'Foto anterior' })).toBeHidden()
        await expect(hero.getByRole('button', { name: 'Foto siguiente' })).toBeHidden()
        await expect(hero.locator('p.tabular-nums')).toBeHidden()

        const puntos = indicadores(page)
        await expect(puntos).toHaveCount(2)
        await expect(puntos.nth(0)).toHaveAttribute('aria-current', 'true')
        await expect(puntos.nth(1)).not.toHaveAttribute('aria-current', 'true')
        await expect(puntos.nth(0)).toHaveAccessibleName('Foto 1 de 2')
        await expect(puntos.nth(1)).toHaveAccessibleName('Foto 2 de 2')
        for (const i of [0, 1]) {
          const caja = (await puntos.nth(i).boundingBox())!
          expect(caja.width).toBeGreaterThanOrEqual(44)
          expect(caja.height).toBeGreaterThanOrEqual(44)
        }

        // Quedan dentro de la portada y no chocan con el botón flotante de WhatsApp.
        const portada = (await hero.boundingBox())!
        // Con la consulta a la vista el botón se aparta (aria-hidden): se busca por atributo.
        const flotante = await page.locator('a[aria-label="Escribir por WhatsApp"]').boundingBox()
        for (const i of [0, 1]) {
          const c = (await puntos.nth(i).boundingBox())!
          expect(c.y + c.height).toBeLessThanOrEqual(portada.y + portada.height)
          if (flotante) {
            const cruza =
              c.x < flotante.x + flotante.width &&
              flotante.x < c.x + c.width &&
              c.y < flotante.y + flotante.height &&
              flotante.y < c.y + c.height
            expect(cruza, 'el indicador no debe quedar bajo el botón flotante').toBe(false)
          }
        }
      })

      test('pulsar un indicador va a esa foto y marca el actual', async ({ page }) => {
        await page.goto('/')
        const puntos = indicadores(page)
        await puntos.nth(1).click()
        await expect(puntos.nth(1)).toHaveAttribute('aria-current', 'true')
        await expect(puntos.nth(0)).not.toHaveAttribute('aria-current', 'true')
        await puntos.nth(0).click()
        await expect(puntos.nth(0)).toHaveAttribute('aria-current', 'true')
      })
    })

    for (const ancho of [768, 1280]) {
      test(`a ${ancho} px siguen las flechas y el contador, sin indicadores móviles`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: ancho, height: 800 })
        await page.goto('/')
        const hero = page.locator('#inicio')
        await expect(hero.getByText(SUBTITULO)).toBeVisible()
        await expect(hero.locator('span.h-1\\.5')).toBeVisible()
        await expect(hero.getByRole('link', { name: 'Consultar fecha' })).toBeVisible()
        await expect(hero.getByRole('button', { name: 'Foto anterior' })).toBeVisible()
        await expect(hero.getByRole('button', { name: 'Foto siguiente' })).toBeVisible()
        await expect(hero.locator('p.tabular-nums')).toBeVisible()
        await expect(indicadores(page)).toHaveCount(0)
      })
    }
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

  // Varios salones: selector, nombre en la respuesta, «Ver disponibilidad» y salida por WhatsApp.
  for (const vista of VISTAS) {
    test.describe(`con dos salones a ${vista.nombre} px`, () => {
      test.use(vista.uso)

      test.beforeEach(async () => {
        const dir = await prepararCarpetaDosSalones(process.env.E2E_LANDING_DIR!)
        try {
          cli(`landing load --dir ${dir} --apply --operator e2e`)
        } catch (e) {
          // Código 3 = cargó con avisos («Salón E2E» no tiene capacidad): no es un fallo.
          if ((e as { status?: number }).status !== 3) throw e
        }
      })

      test('«Ver disponibilidad» deja el salón elegido en la consulta y el foco en la fecha', async ({
        page,
      }) => {
        await page.goto('/')
        const espacios = page.getByRole('region', { name: 'Nuestros espacios' })
        const botones = espacios.getByRole('button', { name: /Ver disponibilidad/ })
        await expect(botones).toHaveCount(2)
        // Zona táctil de 44 px (D-25).
        const caja = await botones.nth(1).boundingBox()
        expect(caja!.height).toBeGreaterThanOrEqual(44)

        const nombre = (await espacios.getByRole('heading', { level: 3 }).nth(1).textContent())!
        await botones.nth(1).click()

        await expect(page.locator('#consulta select option:checked')).toHaveText(nombre)
        await expect(page.locator('#consulta-fecha')).toBeFocused()
        await expect(page.getByRole('region', { name: 'Consulta tu fecha' })).toBeInViewport()
        // No consulta nada: la respuesta sigue vacía hasta pulsar «Consultar».
        await expect(page.getByText('Disponible', { exact: true })).toHaveCount(0)
      })

      test('la respuesta dice el salón consultado', async ({ page }) => {
        await page.goto('/')
        await page.locator('#consulta-fecha').fill(diaSiguiente(process.env.E2E_LANDING_OCUPADO!))
        await page.getByRole('button', { name: 'Consultar' }).click()
        const consulta = page.getByRole('region', { name: 'Consulta tu fecha' })
        await expect(consulta.getByText('Disponible', { exact: true })).toBeVisible()
        await expect(consulta.locator('p', { hasText: /^Salón Jardín$/ })).toBeVisible()
      })

      test('si la consulta falla, ofrece «Escríbenos por WhatsApp» con el mensaje general', async ({
        page,
      }) => {
        await page.route('**/api/disponibilidad*', (ruta) => ruta.abort())
        await page.goto('/')
        await page.locator('#consulta-fecha').fill(process.env.E2E_LANDING_OCUPADO!)
        await page.getByRole('button', { name: 'Consultar' }).click()
        const consulta = page.getByRole('region', { name: 'Consulta tu fecha' })
        await expect(consulta.getByRole('alert')).toContainText('No pudimos consultar')
        const enlace = consulta.getByRole('link', { name: 'Escríbenos por WhatsApp' })
        await expect(enlace).toHaveAttribute('href', /^https:\/\/wa\.me\/52\d{10}\?text=/)
        const texto = new URL((await enlace.getAttribute('href'))!).searchParams.get('text')!
        // Mensaje general: sin fecha ni salón.
        expect(texto).not.toContain('Salón')
        expect(texto).not.toContain(formatLongDate(process.env.E2E_LANDING_OCUPADO!))
      })
    })
  }
})
