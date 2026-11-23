// tests/e2e/cotizacion-publica.spec.ts
import { execSync } from 'node:child_process'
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
        await expect(bloque.getByRole('link', { name: /Cotizar por WhatsApp/ })).toHaveCount(0)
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

        const enlace = bloque.getByRole('link', { name: /Cotizar por WhatsApp/ })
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
