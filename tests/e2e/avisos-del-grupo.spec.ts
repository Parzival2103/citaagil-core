import { randomUUID } from 'node:crypto'
import { expect } from '@playwright/test'
import { withPgClient } from '../helpers/db'
import { login, test } from './helpers'

/**
 * Pantalla «Avisos del grupo» (spec avisos-del-sistema §9). El servidor E2E no lleva
 * `WHATSAPP_GROUP_ID`, así que aquí se ve el estado «sin grupo» con avisos sembrados; los
 * estados «con grupo» (vacío y con avisos) los cubre `tests/db/system-notifications-queries.test.ts`
 * y la revisión renderizada.
 */

type Seed = { concept: string; status: 'PENDING' | 'FAILED' | 'SENT'; minutes: number }

/** Siembra tres avisos en el futuro cercano, para que queden arriba de lo que dejaron otras corridas. */
async function seed(tag: string, extra: Partial<Seed> = {}) {
  const rows: Seed[] = [
    { concept: `${tag} NUEVO`, status: 'PENDING', minutes: 3 },
    { concept: `${tag} MEDIO`, status: 'FAILED', minutes: 2 },
    { concept: `${tag} VIEJO`, status: 'SENT', minutes: 1 },
  ]
  await withPgClient(async (c) => {
    for (const r of rows) {
      const concept = extra.concept && r.minutes === 3 ? extra.concept : r.concept
      const body = `🧾 Nuevo gasto registrado\n\n📝 ${concept}\n💵 $850.00\n✍️ Registró: Laura`
      await c.query(
        `INSERT INTO system_notifications
           (id, kind, payload, dedupe_key, provider_idempotency_key, status, rendered_body,
            last_error_detail, created_at, updated_at)
         VALUES (gen_random_uuid(), 'expense.registered', $1::jsonb, $2, $3, $4::"MessageStatus", $5, $6,
                 NOW() + interval '1 day' + make_interval(mins => $7), NOW())`,
        [
          JSON.stringify({
            kind: 'expense.registered',
            actor: 'Laura',
            concept,
            amount: '85000',
            event: null,
          }),
          `e2e:${randomUUID()}`,
          randomUUID(),
          r.status,
          r.status === 'SENT' ? body : null,
          r.status === 'FAILED' ? 'Prueba avisos: el grupo ya no existe' : null,
          r.minutes,
        ],
      )
    }
  })
}

test('avisos del grupo: del más nuevo al más viejo, con el estado en texto y la causa de la falla', async ({
  page,
}) => {
  const tag = `E2E-${randomUUID().slice(0, 8)}`
  await seed(tag)
  await login(page)

  // Desde Mensajes se llega con un enlace de 44 px.
  await page.goto('/mensajes')
  const enlace = page.getByRole('link', { name: 'Avisos del grupo' })
  await expect(enlace).toBeVisible()
  expect((await enlace.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await enlace.click()
  await expect(page).toHaveURL(/\/mensajes\/avisos-del-grupo$/)
  await expect(page).toHaveTitle('Avisos del grupo · Cita Ágil')
  await expect(page.getByRole('heading', { level: 1, name: 'Avisos del grupo' })).toBeVisible()
  await expect(page.getByText('El operador aún no configuró el grupo de avisos.')).toBeVisible()

  const items = page.getByRole('main').getByRole('listitem')
  const texts = await items.allInnerTexts()
  const at = (marker: string) => texts.findIndex((t) => t.includes(`${tag} ${marker}`))
  expect(at('NUEVO')).toBeGreaterThanOrEqual(0)
  expect(at('NUEVO')).toBeLessThan(at('MEDIO'))
  expect(at('MEDIO')).toBeLessThan(at('VIEJO'))

  const nuevo = items.filter({ hasText: `${tag} NUEVO` })
  await expect(nuevo).toContainText('Gasto registrado')
  await expect(nuevo).toContainText('Pendiente')
  await expect(nuevo).toContainText('Texto por enviar')

  const fallido = items.filter({ hasText: `${tag} MEDIO` })
  await expect(fallido).toContainText('Falló')
  await expect(fallido).toContainText('No se pudo enviar: Prueba avisos: el grupo ya no existe')

  const enviado = items.filter({ hasText: `${tag} VIEJO` })
  await expect(enviado).toContainText('Enviado')
  await expect(enviado).toContainText('Texto enviado')
  await expect(enviado).not.toContainText('No se pudo enviar')

  // Solo lectura: sin botones de acción dentro de las tarjetas.
  await expect(items.filter({ hasText: tag }).getByRole('button')).toHaveCount(0)
  // El enlace de regreso también es táctil.
  const volver = page.getByRole('link', { name: 'Volver a Mensajes' })
  expect((await volver.boundingBox())!.height).toBeGreaterThanOrEqual(44)
})

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1280, height: 900 },
] as const) {
  test.describe(`avisos del grupo a ${viewport.width} px`, () => {
    test.use({ viewport, isMobile: viewport.width < 768, hasTouch: viewport.width < 768 })

    test('sin scroll horizontal con un texto largo sin espacios', async ({ page }) => {
      const tag = `E2E-${randomUUID().slice(0, 8)}`
      await seed(tag, { concept: `${tag}-${'larguísimo'.repeat(14)}` })
      await login(page)
      for (const path of ['/mensajes', '/mensajes/avisos-del-grupo']) {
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
