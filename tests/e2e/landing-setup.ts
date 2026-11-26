import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { withPgClient } from '../helpers/db'
import { E2E_TIME_ZONE, resolveE2eToday } from './dates'

/** Nombre del salón del fixture (`tests/fixtures/landing/contenido.json`). */
export const LANDING_SALON = 'Salón Jardín'
/** Teléfonos 66455507xx: no los usa ningún otro e2e. */
const LANDING_TELEFONO = '6645550700'
/** Datos del cliente sembrado: canarios, distintos del WhatsApp, que nunca deben salir en público. */
export const CLIENTE_CANARIO = { nombre: 'Cliente Canario Zorzal', telefono: '6645550733' }

/** Hoy + `days` (aritmética UTC sobre la fecha ISO, sin zona local). */
function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/**
 * Carpeta de carga del landing: el `contenido.json` del fixture con un WhatsApp propio (la
 * empresa del e2e no tiene teléfono), con el `mensajeWhatsapp` del fixture (lleva `{fecha}` y
 * `{salon}`, que la prueba busca en el enlace) y tres fotos generadas con sharp.
 * No toca la base.
 */
export async function prepararCarpetaLanding(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'citaagil-e2e-landing-'))
  const json = JSON.parse(await readFile('tests/fixtures/landing/contenido.json', 'utf8'))
  await writeFile(
    path.join(dir, 'contenido.json'),
    JSON.stringify({ ...json, whatsapp: LANDING_TELEFONO }),
  )
  await mkdir(path.join(dir, 'fotos'))
  for (const [n, r] of [
    ['uno', 200],
    ['dos', 40],
    ['tres', 90],
  ] as const)
    await writeFile(
      path.join(dir, 'fotos', `${n}.jpg`),
      await sharp({
        create: { width: 1800, height: 1000, channels: 3, background: { r, g: 90, b: 120 } },
      })
        .jpeg()
        .toBuffer(),
    )
  return dir
}

/** Día ocupado de la consulta: a 10 días de «hoy» de la corrida. */
export function diaOcupadoLanding(): string {
  return addDays(resolveE2eToday(process.env.E2E_TODAY), 10)
}

/**
 * Siembra el salón del fixture con un evento CONFIRMED (y su ocupación) en `fecha`.
 * Vive solo durante la suite del landing: con un segundo salón activo, las demás suites
 * (que asumen la única sede «Salón E2E») verían el selector de salón. `limpiar` lo borra.
 */
export async function sembrarSalonLanding(fecha: string): Promise<{
  limpiar: () => Promise<void>
  ids: { venueId: string; customerId: string; eventId: string }
}> {
  const ids = await withPgClient(async (c) => {
    await c.query('BEGIN')
    try {
      const venue = await c.query<{ id: string }>(
        `INSERT INTO venues (id, name, capacity, shifts, created_at, updated_at)
         VALUES (gen_random_uuid()::text, $1, 150, '[]'::jsonb, now(), now()) RETURNING id`,
        [LANDING_SALON],
      )
      const venueId = venue.rows[0]!.id
      const customer = await c.query<{ id: string }>(
        `INSERT INTO customers (id, name, phone, created_at, updated_at)
         VALUES (gen_random_uuid()::text, $1, $2, now(), now()) RETURNING id`,
        [CLIENTE_CANARIO.nombre, CLIENTE_CANARIO.telefono],
      )
      const customerId = customer.rows[0]!.id
      const event = await c.query<{ id: string }>(
        `INSERT INTO events (id, customer_id, venue_id, seller_id, commission_rate_bps, status, event_date, time_zone, created_at, updated_at)
         SELECT gen_random_uuid()::text, $1, $2, u.id, 0, 'CONFIRMED', $3, $4, now(), now()
         FROM "user" u WHERE u.role = 'OWNER' ORDER BY u."createdAt" LIMIT 1
         RETURNING id`,
        [customerId, venueId, fecha, E2E_TIME_ZONE],
      )
      const eventId = event.rows[0]!.id
      await c.query(
        `INSERT INTO occupancies (id, venue_id, period, kind, event_id, created_at)
         VALUES (gen_random_uuid()::text, $1,
           tstzrange(($3::date)::timestamp AT TIME ZONE $4, ($3::date + 1)::timestamp AT TIME ZONE $4, '[)'),
           'EVENT', $2, now())`,
        [venueId, eventId, fecha, E2E_TIME_ZONE],
      )
      await c.query('COMMIT')
      return { venueId, customerId, eventId }
    } catch (e) {
      await c.query('ROLLBACK')
      throw e
    }
  })
  return {
    ids,
    limpiar: () =>
      withPgClient(async (c) => {
        await c.query('DELETE FROM occupancies WHERE venue_id = $1', [ids.venueId])
        await c.query('DELETE FROM events WHERE id = $1', [ids.eventId])
        await c.query('DELETE FROM customers WHERE id = $1', [ids.customerId])
        await c.query('DELETE FROM venues WHERE id = $1', [ids.venueId])
      }),
  }
}

/** Nombre de la otra sede de la instalación del E2E (la crea `global-setup.ts`). */
export const SEGUNDO_SALON = 'Salón E2E'

/**
 * Copia de la carpeta de carga con dos salones, para ver el selector, el nombre en la respuesta y
 * «Ver disponibilidad». El segundo reusa la foto del primero. No toca la base.
 */
export async function prepararCarpetaDosSalones(base: string): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'citaagil-e2e-landing2-'))
  await cp(base, dir, { recursive: true })
  const ruta = path.join(dir, 'contenido.json')
  const json = JSON.parse(await readFile(ruta, 'utf8'))
  json.salones = [
    json.salones[0],
    { ...json.salones[0], nombre: SEGUNDO_SALON, descripcion: 'Segundo salón de la prueba.' },
  ]
  await writeFile(ruta, JSON.stringify(json))
  return dir
}
