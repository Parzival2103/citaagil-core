/**
 * Vaciado duro de la instalación local.
 *
 * Deja la empresa (`company`), la configuración reseteada a los valores de instalación y **un solo
 * Propietario**. Borra negocio, catálogo, salones, equipo y asignaciones; las filas de referencia
 * (`document_templates`, `message_templates`) y la auditoría se conservan.
 *
 * `wipe:local` y `--profile empty` usan esta misma función.
 */
import { prisma } from '@/lib/db'

/**
 * Orden indiferente: `TRUNCATE … CASCADE` arrastra las dependencias. `RESTART IDENTITY` deja los
 * contadores en cero para que un sembrado posterior se vea como una instalación nueva.
 */
const BUSINESS_TABLES = [
  'commission_payment_voids',
  'commission_payments',
  'commission_entries',
  'expense_voids',
  'expenses',
  'refund_voids',
  'refunds',
  'payment_reviews',
  'payment_reversals',
  'payment_proofs',
  'payments',
  'issued_documents',
  'outbound_messages',
  'appointments',
  'occupancies',
  'event_lines',
  'events',
  'customers',
  'fake_whatsapp_messages',
  'idempotency_records',
  'user_venue_assignments',
  'packages',
  'services',
  'venues',
] as const

/** Valores de instalación (D-…): apartado 48 h, anticipo 30 %, liquidación 7 días antes. */
const SETTINGS_DEFAULTS = {
  holdHours: 48,
  depositRuleType: 'PERCENT' as const,
  depositRuleValue: 3000n,
  settlementDaysBefore: 7,
  sellerMaxDiscountBps: 0,
  reminderLateToleranceMin: 15,
  appointmentDefaultDurationMin: 60,
  autoIssueContract: true,
  enabledModules: {
    commissions: true,
    expenses: true,
    notifications: true,
    documents: true,
  },
}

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

export async function wipeHard(ownerId: string): Promise<void> {
  const list = BUSINESS_TABLES.map((t) => `"${t}"`).join(', ')
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`)
  await prisma.user.deleteMany({ where: { NOT: { id: ownerId } } })
  // La empresa no se borra (nombre, logo, zona horaria congelada); solo se reajustan las políticas.
  await prisma.company.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1, name: 'Mi empresa' },
  })
  await prisma.settings.upsert({
    where: { id: 1 },
    update: SETTINGS_DEFAULTS,
    create: { id: 1, ...SETTINGS_DEFAULTS },
  })
}
