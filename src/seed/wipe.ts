/**
 * Vaciado duro: deja la instalación como recién creada.
 *
 * Conserva la fila `company` (nombre, datos fiscales, logo, color, tema y zona) y **un solo
 * Propietario**. Todo lo demás vuelve a fábrica: negocio, catálogo, salones, equipo, auditoría y
 * sesiones se borran; las políticas toman los defaults del schema; las plantillas de WhatsApp sus
 * textos de origen; y se borran las marcas del asistente y el bloqueo de zona, así que el
 * Propietario vuelve a caer en `/empezar`.
 *
 * `wipe:local` y `--profile empty` usan esta misma función.
 */
import { prisma } from '@/lib/db'
import { MESSAGE_TEMPLATE_DEFAULTS } from '@/modules/notifications/domain/templates'
import { settingsService } from '@/modules/settings/service'

/**
 * Tablas que el vaciado conserva. Todas las demás del esquema `public` se truncan, así que una
 * tabla nueva entra sola. Para conservar una tabla nueva, agrégala aquí con su motivo.
 *
 * - `_prisma_migrations`: historial de migraciones.
 * - `document_templates`, `message_templates`: datos de referencia sembrados por migración.
 * - `company`: identidad de la empresa; solo se borran sus marcas.
 * - `settings`: se recrea abajo con los defaults del schema.
 * - `user`, `account`: el Propietario conservado y su credencial; el resto se borra con DELETE.
 * - `worker_heartbeats`: latido del worker, no es dato de negocio.
 */
const KEEP_TABLES = [
  '_prisma_migrations',
  'document_templates',
  'message_templates',
  'company',
  'settings',
  'user',
  'account',
  'worker_heartbeats',
] as const

export type KeptOwner = { id: string; name: string; email: string; role: string }

/**
 * El Propietario a conservar: `SEED_OWNER_EMAIL` si está definido; si no, el único OWNER activo que
 * no sea `@citaagil.local` (los sembrados se recrean). Exige exactamente uno.
 */
export async function findKeptOwner(email?: string): Promise<KeptOwner> {
  const wanted = (email ?? process.env.SEED_OWNER_EMAIL ?? '').trim().toLowerCase()
  const owners = await prisma.user.findMany({
    where: {
      role: 'OWNER',
      archivedAt: null,
      ...(wanted ? { email: wanted } : { NOT: { email: { endsWith: '@citaagil.local' } } }),
    },
    select: { id: true, name: true, email: true, role: true },
    orderBy: { createdAt: 'asc' },
  })
  if (owners.length !== 1) {
    const list = owners.map((o) => `${o.name} <${o.email}>`).join(', ') || 'ninguno'
    throw new Error(
      `Hace falta un solo propietario a conservar (encontré: ${list}). Define SEED_OWNER_EMAIL.`,
    )
  }
  return owners[0]!
}

async function truncateBusinessTables(): Promise<void> {
  const rows = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'`
  const keep = new Set<string>(KEEP_TABLES)
  const list = rows
    .map((r) => r.tablename)
    .filter((t) => !keep.has(t))
    .map((t) => `"${t}"`)
  if (list.length > 0) {
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list.join(', ')} RESTART IDENTITY CASCADE`)
  }
}

export async function wipeHard(ownerId: string): Promise<void> {
  await truncateBusinessTables()
  // `account` y `session` del resto caen en cascada.
  await prisma.user.deleteMany({ where: { NOT: { id: ownerId } } })

  // La empresa se conserva; solo pierde las marcas que el asistente y el primer apartado ponen.
  await settingsService.ensureDefaults()
  await prisma.company.update({
    where: { id: 1 },
    data: { onboardingConfirmedAt: null, timeZoneLockedAt: null },
  })

  // Políticas a fábrica: el schema es la única fuente de los valores.
  await prisma.settings.deleteMany({})
  await settingsService.ensureDefaults()

  for (const [key, body] of Object.entries(MESSAGE_TEMPLATE_DEFAULTS)) {
    await prisma.messageTemplate.updateMany({
      where: { key },
      data: { body, recipients: 'STAFF', enabled: true },
    })
  }
}
