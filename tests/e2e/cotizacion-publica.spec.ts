// tests/e2e/cotizacion-publica.spec.ts
import { execSync } from 'node:child_process'
import { formatLongDate } from '@/lib/calendar-format'
import { withPgClient } from '../helpers/db'
import { expect, test } from './helpers'
import { sembrarSalonLanding } from './landing-setup'

const env = { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL ?? '', OPERATOR: 'e2e' }
const cli = (args: string) =>
  execSync(`node --import tsx src/cli/index.ts ${args}`, { stdio: 'pipe', env })

const STARTER = 'http://127.0.0.1:3101'
const PAQ_A = 'Cotiza Paquete A' // $15,000.00
const PAQ_B = 'Cotiza Paquete B' // $25,000.00
const PAQ_OCULTO = 'Cotiza Paquete Oculto'
const SRV_DULCES = 'Cotiza Servicio Dulces' // $1,800.00
const SRV_OCULTO = 'Cotiza Servicio Oculto'
const TITULO = 'Arma tu cotización'

/** Día siguiente (aritmética UTC sobre la fecha ISO). El del día ocupado del landing está libre. */
function diaSiguiente(fecha: string): string {
  const [y, m, d] = fecha.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
}

const VISTAS = [
  { nombre: '390', uso: { viewport: { width: 390, height: 844 } } },
  {
    nombre: '1280',
    uso: { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false },
  },
] as const

async function sembrarCatalogo(): Promise<void> {
  await withPgClient(async (c) => {
    await borrarCatalogo()
    for (const [nombre, centavos] of [
      [PAQ_A, 1500000],
      [PAQ_B, 2500000],
      [PAQ_OCULTO, 900000],
    ] as const)
      await c.query(
        `INSERT INTO packages (id, name, price, created_at, updated_at)
         VALUES (gen_random_uuid()::text, $1, $2, now(), now())`,
        [nombre, centavos],
      )
    for (const [nombre, centavos] of [
      [SRV_DULCES, 180000],
      [SRV_OCULTO, 50000],
    ] as const)
      await c.query(
        `INSERT INTO services (id, name, price, created_at, updated_at)
         VALUES (gen_random_uuid()::text, $1, $2, now(), now())`,
        [nombre, centavos],
      )
  })
}

async function borrarCatalogo(): Promise<void> {
  await withPgClient(async (c) => {
    await c.query(`DELETE FROM packages WHERE name LIKE 'Cotiza %'`)
    await c.query(`DELETE FROM services WHERE name LIKE 'Cotiza %'`)
  })
}

/** Deja la marca de los ítems del e2e: `publicos` encendidos, el resto apagados, y ninguno archivado. */
async function marcar(publicos: string[]): Promise<void> {
  await withPgClient(async (c) => {
    for (const tabla of ['packages', 'services'])
      await c.query(
        `UPDATE ${tabla} SET is_public = (name = ANY($1)), archived_at = NULL WHERE name LIKE 'Cotiza %'`,
        [publicos],
      )
  })
}

test.describe('cotización rápida en la página pública', () => {
  let limpiar: (() => Promise<void>) | undefined

  test.beforeAll(async () => {
    ;({ limpiar } = await sembrarSalonLanding(process.env.E2E_LANDING_OCUPADO!))
    cli(`landing load --dir ${process.env.E2E_LANDING_DIR} --apply --operator e2e`)
    await sembrarCatalogo()
  })

  // Ninguna otra suite debe ver la landing en `/`, el segundo salón ni este catálogo.
  test.afterAll(async () => {
    try {
      cli('landing unpublish --operator e2e')
    } finally {
      await limpiar?.()
      await borrarCatalogo()
    }
  })

  for (const vista of VISTAS) {
    test.describe(`a ${vista.nombre} px`, () => {
      test.use(vista.uso)

      test('el Propietario marca dos paquetes y un servicio; el visitante cotiza sin red', async ({
        page,
      }) => {
        test.setTimeout(120_000) // sube y baja la cantidad hasta los topes (200 toques)
        await marcar([])

        // --- Propietario: los interruptores (aviso y estado solo tras confirmar el servidor) ---
        await page.goto('/configuracion/catalogo')
        for (const nombre of [PAQ_A, PAQ_B, SRV_DULCES]) {
          const interruptor = page.getByRole('switch', {
            name: `Mostrar en la página pública: ${nombre}`,
            exact: true,
          })
          await expect(interruptor).toHaveAttribute('aria-checked', 'false')
          await interruptor.click()
          await expect(
            page.getByRole('status').filter({ hasText: 'Se muestra en la página pública' }),
          ).toBeVisible()
          await expect(interruptor).toHaveAttribute('aria-checked', 'true')
        }
        for (const nombre of [PAQ_OCULTO, SRV_OCULTO])
          await expect(
            page.getByRole('switch', {
              name: `Mostrar en la página pública: ${nombre}`,
              exact: true,
            }),
          ).toHaveAttribute('aria-checked', 'false')
        const auditadas = await withPgClient(async (c) => {
          const r = await c.query<{ action: string }>(
            `SELECT action FROM audit_log WHERE action LIKE '%.publish' ORDER BY at DESC LIMIT 3`,
          )
          return r.rows.map((x) => x.action).sort()
        })
        expect(auditadas).toEqual(['package.publish', 'package.publish', 'service.publish'])

        // --- Visitante: sin sesión, en la misma ventana ---
        await page.context().clearCookies()
        await page.goto('/')
        const bloque = page.getByRole('region', { name: TITULO })
        await expect(bloque).toBeVisible()
        await expect(bloque.getByRole('radio', { name: new RegExp(PAQ_A) })).toBeVisible()
        await expect(bloque.getByRole('radio', { name: new RegExp(PAQ_B) })).toBeVisible()
        await expect(bloque.getByText(PAQ_OCULTO)).toHaveCount(0)
        await expect(bloque.getByText(SRV_OCULTO)).toHaveCount(0)
        // Sin paquete: ni servicios, ni subtotal, ni botón de WhatsApp.
        await expect(bloque.getByText('Elige un paquete para ver tu subtotal.')).toBeVisible()
        await expect(bloque.getByRole('group', { name: /Cantidad de/ })).toHaveCount(0)
        await expect(bloque.getByRole('status')).toHaveCount(0)
        await expect(
          bloque.getByRole('link', { name: /Enviar mi cotización por WhatsApp/ }),
        ).toHaveCount(0)
        await expect(
          bloque.getByText(
            'Cálculo estimado; el salón confirma el precio y la fecha. Consultar no aparta la fecha.',
          ),
        ).toBeVisible()

        // Cotizar no hace ninguna petición de red (se ignoran las cargas RSC de enlaces de Next).
        await page.waitForLoadState('networkidle')
        const peticiones: string[] = []
        page.on('request', (r) => {
          // Se ignoran las cargas RSC de enlaces de Next, las fotos de la página (`<img loading="lazy">`)
          // y todo lo que pide el mapa incrustado (un iframe de otro origen que el navegador carga al
          // desplazarse hasta él): ninguno lo causa el bloque. Se cuenta lo que pide el documento.
          if (
            r.frame() === page.mainFrame() &&
            !r.url().includes('_rsc=') &&
            r.resourceType() !== 'image'
          )
            peticiones.push(`${r.method()} ${r.url()}`)
        })

        await bloque.getByRole('radio', { name: new RegExp(PAQ_A) }).check()
        await expect(bloque.getByRole('status')).toContainText('$15,000.00')
        const mas = bloque.getByRole('button', { name: `Agregar uno: ${SRV_DULCES}` })
        await mas.click()
        await mas.click()
        await expect(bloque.getByRole('status')).toContainText('$18,600.00')

        const enlace = bloque.getByRole('link', { name: /Enviar mi cotización por WhatsApp/ })
        const href = (await enlace.getAttribute('href'))!
        expect(href).toMatch(/^https:\/\/wa\.me\/52\d{10}\?text=/)
        const texto = new URL(href).searchParams.get('text')!
        expect(texto).toContain(`• ${PAQ_A} — $15,000.00`)
        expect(texto).toContain(`• 2 × ${SRV_DULCES} — $3,600.00`)
        expect(texto).toContain('Subtotal estimado: $18,600.00')

        // El tope de 99 y el 0 apagan sus botones.
        const menos = bloque.getByRole('button', { name: `Quitar uno: ${SRV_DULCES}` })
        for (let i = 0; i < 97; i += 1) await mas.click()
        await expect(mas).toBeDisabled()
        await expect(bloque.getByRole('status')).toContainText('$193,200.00')
        for (let i = 0; i < 99; i += 1) await menos.click()
        await expect(menos).toBeDisabled()
        await expect(bloque.getByRole('status')).toContainText('$15,000.00')

        // «Empezar de nuevo» deja el bloque en blanco; recargar también.
        await bloque.getByRole('button', { name: 'Empezar de nuevo' }).click()
        await expect(bloque.getByRole('status')).toHaveCount(0)
        await expect(bloque.getByRole('radio', { name: new RegExp(PAQ_A) })).not.toBeChecked()
        expect(peticiones).toEqual([])

        await bloque.getByRole('radio', { name: new RegExp(PAQ_B) }).check()
        await page.reload()
        const tras = page.getByRole('region', { name: TITULO })
        await expect(tras.getByRole('radio', { name: new RegExp(PAQ_B) })).not.toBeChecked()
        await expect(tras.getByRole('status')).toHaveCount(0)

        // Sin desborde horizontal.
        const desborda = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        )
        expect(desborda).toBe(false)
      })
    })
  }

  for (const vista of VISTAS) {
    test.describe(`barra de cotización y WhatsApp flotante a ${vista.nombre} px`, () => {
      test.use(vista.uso)

      test('la barra sigue el subtotal en móvil y el flotante se aparta en la sección', async ({
        page,
      }) => {
        await marcar([PAQ_A, PAQ_B, SRV_DULCES])
        await page.context().clearCookies()
        await page.goto('/')
        const movil = vista.nombre === '390'
        const bloque = page.getByRole('region', { name: TITULO })
        const barra = page.getByTestId('barra-cotizacion')
        const flotante = page.getByRole('link', {
          name: 'Escribir por WhatsApp',
          includeHidden: true,
        })

        // Sin paquete no hay barra.
        await expect(barra).toHaveCount(0)

        await bloque.scrollIntoViewIfNeeded()
        await bloque.getByRole('radio', { name: new RegExp(PAQ_A) }).check()
        await expect(barra).toHaveCount(1)

        if (!movil) {
          await expect(barra).toBeHidden() // lg:hidden
          return
        }

        // Con la lista de servicios a la vista y el resumen fuera de pantalla, la barra se ve y muestra el subtotal.
        const mas = bloque.getByRole('button', { name: `Agregar uno: ${SRV_DULCES}` })
        await mas.evaluate((el) => el.scrollIntoView({ block: 'center' }))
        await mas.click()
        await mas.click()
        await bloque
          .getByRole('group', { name: `Cantidad de ${SRV_DULCES}` })
          .evaluate((el) => el.scrollIntoView({ block: 'end' }))
        await expect(barra).toHaveAttribute('data-visible', 'true')
        await expect(barra).toContainText('$18,600.00')
        // La barra termina de subir (transición) y queda dentro del borde inferior de la pantalla.
        await expect
          .poll(async () => {
            const caja = (await barra.boundingBox())!
            return caja.y + caja.height
          })
          .toBeLessThanOrEqual(page.viewportSize()!.height)
        const enlaceBarra = barra.locator('a')
        expect(await barra.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
        const cajaMonto = (await barra.locator('p').boundingBox())!
        const cajaEnlace = (await enlaceBarra.boundingBox())!
        expect(cajaMonto.x + cajaMonto.width).toBeLessThanOrEqual(cajaEnlace.x)
        expect((await enlaceBarra.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        expect(await enlaceBarra.getAttribute('href')).toBe(
          await bloque
            .getByRole('link', { name: /Enviar mi cotización por WhatsApp/ })
            .getAttribute('href'),
        )
        // El flotante se aparta en toda la sección.
        await expect(flotante).toHaveAttribute('aria-hidden', 'true')

        // Al llegar al resumen completo, la barra se esconde.
        await bloque.getByRole('button', { name: 'Empezar de nuevo' }).scrollIntoViewIfNeeded()
        await expect(barra).toHaveAttribute('data-visible', 'false')

        // Con el resumen ya arriba del borde de la pantalla (aún dentro del relleno de la sección), la barra sigue escondida.
        await page.evaluate(() => {
          const r = document.getElementById('cotizacion')!.getBoundingClientRect()
          window.scrollBy(0, r.bottom - 10)
        })
        await expect(barra).toHaveAttribute('data-visible', 'false')

        // Fuera de la sección, la barra no aparece y el flotante vuelve.
        // (La consulta asoma al pie de la portada, así que se baja a «Espacios», entre ella y la cotización.)
        await page
          .locator('#espacios-titulo')
          .evaluate((el) => el.scrollIntoView({ block: 'start' }))
        await expect(barra).toHaveAttribute('data-visible', 'false')
        await expect(flotante).not.toHaveAttribute('aria-hidden', 'true')

        const desborda = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        )
        expect(desborda).toBe(false)
      })
    })
  }

  for (const vista of VISTAS) {
    test.describe(`«Cotizar evento aquí» a ${vista.nombre} px`, () => {
      test.use(vista.uso)

      test('la fecha consultada viaja a la cotización en memoria, se reemplaza y se quita', async ({
        page,
      }) => {
        await marcar([PAQ_A, PAQ_B, SRV_DULCES])
        await page.context().clearCookies()
        await page.goto('/')
        const ocupado = process.env.E2E_LANDING_OCUPADO!
        const libre = diaSiguiente(ocupado)
        const consulta = page.getByRole('region', { name: 'Consulta tu fecha' })
        const bloque = page.getByRole('region', { name: TITULO })
        const resumen = bloque.getByRole('complementary', { name: 'Tu cotización' })
        const lineaFecha = resumen.locator('p', { hasText: 'Fecha:' })
        const consultar = async (fecha: string) => {
          await page.getByLabel('Fecha', { exact: true }).fill(fecha)
          await page.getByRole('button', { name: 'Consultar' }).click()
        }
        const primeraLinea = async () => {
          const href = (await bloque
            .getByRole('link', { name: /Enviar mi cotización por WhatsApp/ })
            .getAttribute('href'))!
          return new URL(href).searchParams.get('text')!.split('\n')[0]!
        }

        // Sin fecha: ni línea «Fecha:» ni «Quitar».
        await expect(lineaFecha).toHaveCount(0)

        // Día libre: «Apartar por WhatsApp» y, debajo, «Cotizar evento aquí».
        await consultar(libre)
        await expect(consulta.getByText('Disponible', { exact: true })).toBeVisible()
        const apartar = consulta.getByRole('link', { name: 'Apartar por WhatsApp' })
        const cotizarAqui = consulta.getByRole('button', { name: 'Cotizar evento aquí' })
        const caja = {
          apartar: (await apartar.boundingBox())!,
          cotizar: (await cotizarAqui.boundingBox())!,
        }
        expect(caja.cotizar.y).toBeGreaterThan(caja.apartar.y + caja.apartar.height - 1)
        expect(caja.cotizar.height).toBeGreaterThanOrEqual(44)

        // Pulsarlo no pide nada a la red, no toca la URL, ni cookies ni almacenamiento.
        const peticiones: string[] = []
        page.on('request', (r) => {
          if (
            r.frame() === page.mainFrame() &&
            !r.url().includes('_rsc=') &&
            r.resourceType() !== 'image'
          )
            peticiones.push(`${r.method()} ${r.url()}`)
        })
        const url = page.url()
        await cotizarAqui.click()

        // Baja al bloque y el foco queda en su título.
        const titulo = bloque.getByRole('heading', { name: TITULO })
        await expect(titulo).toBeFocused()
        await expect(titulo).toBeInViewport()
        await expect(lineaFecha).toContainText(`Fecha: ${formatLongDate(libre)}`)
        const quitar = resumen.getByRole('button', { name: /^Quitar la fecha/ })
        await expect(quitar).toBeVisible()
        expect((await quitar.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        expect(page.url()).toBe(url)
        expect(peticiones).toEqual([])
        expect(await page.context().cookies()).toEqual([])
        expect(
          await page.evaluate(() => window.localStorage.length + window.sessionStorage.length),
        ).toBe(0)

        // El mensaje lleva la fecha (un solo salón: sin salón).
        await bloque.getByRole('radio', { name: new RegExp(PAQ_A) }).check()
        const texto = new URL(
          (await bloque
            .getByRole('link', { name: /Enviar mi cotización por WhatsApp/ })
            .getAttribute('href'))!,
        ).searchParams.get('text')!
        expect(texto.split('\n')[0]).toMatch(
          new RegExp(`^Hola, quiero cotizar con .+ para el ${formatLongDate(libre)}:$`),
        )
        expect(texto).toContain(`• ${PAQ_A} — $15,000.00`)
        expect(texto).toContain('Subtotal estimado: $15,000.00')

        // «Empezar de nuevo» no borra la fecha.
        await bloque.getByRole('button', { name: 'Empezar de nuevo' }).click()
        await expect(bloque.getByRole('radio', { name: new RegExp(PAQ_A) })).not.toBeChecked()
        await expect(lineaFecha).toContainText(formatLongDate(libre))

        // Día ocupado: cada sugerida trae su botón; elegir una reemplaza la fecha anterior.
        await consultar(ocupado)
        await expect(consulta.getByText('Ocupada')).toBeVisible()
        const sugeridas = consulta.getByRole('button', { name: /^Cotizar evento aquí el / })
        expect(await sugeridas.count()).toBeGreaterThan(0)
        expect(
          await consulta.getByRole('link', { name: /^Apartar por WhatsApp el / }).count(),
        ).toBe(await sugeridas.count())
        // La última sugerida: la primera puede ser el día libre de arriba (el siguiente al ocupado).
        const nombre = (await sugeridas.last().textContent())!
        const sugerida = nombre.split(' el ')[1]!.trim()
        await sugeridas.last().click()
        await expect(titulo).toBeFocused()
        await expect(lineaFecha).toContainText(`Fecha: ${sugerida}`)
        await expect(lineaFecha).not.toContainText(formatLongDate(libre))
        await bloque.getByRole('radio', { name: new RegExp(PAQ_B) }).check()
        expect(await primeraLinea()).toContain(`para el ${sugerida}:`)

        // «Quitar» borra la fecha y el mensaje vuelve a ser el de antes.
        await resumen.getByRole('button', { name: /^Quitar la fecha/ }).click()
        await expect(lineaFecha).toHaveCount(0)
        expect(await primeraLinea()).toMatch(/^Hola, quiero cotizar con [^:]+:$/)
        expect(await primeraLinea()).not.toContain(' para el ')

        // Sin desborde horizontal con la fecha puesta y recargar la deja en blanco.
        await consultar(libre)
        await cotizarAqui.click()
        await expect(lineaFecha).toHaveCount(1)
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
        ).toBe(false)
        await page.reload()
        await expect(
          page.getByRole('region', { name: TITULO }).locator('p', { hasText: 'Fecha:' }),
        ).toHaveCount(0)
      })
    })
  }

  test('con «reducir movimiento» el salto es inmediato y el foco llega al título', async ({
    page,
  }) => {
    await marcar([PAQ_A])
    await page.context().clearCookies()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await page
      .getByLabel('Fecha', { exact: true })
      .fill(diaSiguiente(process.env.E2E_LANDING_OCUPADO!))
    await page.getByRole('button', { name: 'Consultar' }).click()
    await page.getByRole('button', { name: 'Cotizar evento aquí' }).click()
    const titulo = page.getByRole('region', { name: TITULO }).getByRole('heading', { name: TITULO })
    await expect(titulo).toBeFocused()
    await expect(titulo).toBeInViewport()
  })

  test('sin cotización en la página no hay «Cotizar evento aquí»', async ({ page }) => {
    await marcar([])
    await page.context().clearCookies()
    await page.goto('/')
    const libre = diaSiguiente(process.env.E2E_LANDING_OCUPADO!)
    await page.getByLabel('Fecha', { exact: true }).fill(libre)
    await page.getByRole('button', { name: 'Consultar' }).click()
    await expect(page.getByText('Disponible', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Apartar por WhatsApp' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Cotizar evento aquí/ })).toHaveCount(0)
    await page.getByLabel('Fecha', { exact: true }).fill(process.env.E2E_LANDING_OCUPADO!)
    await page.getByRole('button', { name: 'Consultar' }).click()
    await expect(page.getByText('Ocupada')).toBeVisible()
    await expect(page.getByRole('button', { name: /Cotizar evento aquí/ })).toHaveCount(0)
  })

  test('con la marca apagada o sin paquetes públicos, el bloque no aparece', async ({
    page,
    request,
  }) => {
    await marcar([])
    await page.context().clearCookies()
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('region', { name: TITULO })).toHaveCount(0)
    expect(await (await request.get('/')).text()).not.toContain(TITULO)

    // Un servicio público sin ningún paquete público tampoco pinta el bloque.
    await marcar([SRV_DULCES])
    expect(await (await request.get('/')).text()).not.toContain(TITULO)
  })

  test('«Cotizar» está en el menú de anclas solo si hay catálogo público', async ({ page }) => {
    const ancla = page.locator('nav[aria-label="Secciones"] a[href="#cotizacion"]')

    await marcar([])
    await page.context().clearCookies()
    await page.goto('/')
    await expect(ancla).toHaveCount(0)

    await marcar([PAQ_A, SRV_DULCES])
    await page.goto('/')
    await expect(ancla.first()).toHaveText('Cotizar')
    await expect(ancla).toHaveCount(2) // escritorio y menú móvil
  })

  test('lo no marcado y lo archivado no llegan al HTML ni a la carga RSC; Starter no pinta el bloque', async ({
    request,
  }) => {
    await marcar([PAQ_A, PAQ_B, SRV_DULCES])
    await withPgClient((c) =>
      c.query(`UPDATE packages SET archived_at = now() WHERE name = $1`, [PAQ_B]),
    )
    const html = await (await request.get('/')).text()
    const rsc = await (await request.get('/', { headers: { RSC: '1' } })).text()
    for (const [nombre, cuerpo] of Object.entries({ html, rsc })) {
      expect(cuerpo, `${nombre} lleva el paquete marcado`).toContain(PAQ_A)
      for (const secreto of [PAQ_B, PAQ_OCULTO, SRV_OCULTO])
        expect(cuerpo, `${nombre} no debe contener «${secreto}»`).not.toContain(secreto)
    }
    expect(html).toContain(TITULO)

    // Misma base y mismo contenido, pero con el plan Starter (sin catálogo): no hay bloque.
    const starter = await (await request.get(`${STARTER}/`)).text()
    expect(starter).toContain('Salón Jardín')
    expect(starter).not.toContain(TITULO)
    expect(starter).not.toContain(PAQ_A)
  })
})
