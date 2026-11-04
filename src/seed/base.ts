/**
 * Capa base de la semilla: salones, catálogo y equipo.
 *
 * Después del vaciado duro no hay nada de esto; aquí se recrea con los servicios reales (topes de
 * plan incluidos). No abre eventos: eso es `history.ts` (pasado, escritura directa) y `live.ts`
 * (casos de uso).
 */
import { randomUUID } from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import { isRole, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { authAccess, updateUserCommission } from '@/modules/auth-access/service'
import { catalogService } from '@/modules/catalog/service'
import { settingsService } from '@/modules/settings/service'
import { venuesService } from '@/modules/venues/service'
import type { KeptOwner } from './wipe'

export type SeedBase = {
  owner: Ctx
  admin: Ctx
  /** Vendedores en orden: primero jardín, segundo terraza. */
  sellers: Ctx[]
  venues: { jardinId: string; terrazaId: string }
  packageIds: string[]
  serviceIds: string[]
  timeZone: string
}

const TEAM = {
  admin: {
    email: 'lucia.herrera@citaagil.local',
    name: 'Lucía Herrera',
    role: 'ADMIN' as const,
    phone: '6642001003',
    commissionBps: 1000,
  },
  sellers: [
    {
      email: 'andrea.solis@citaagil.local',
      name: 'Andrea Solís',
      role: 'SELLER' as const,
      phone: '6642001001',
      commissionBps: 1000,
    },
    {
      email: 'diego.ramos@citaagil.local',
      name: 'Diego Ramos',
      role: 'SELLER' as const,
      phone: '6642001002',
      commissionBps: 500,
    },
  ],
}

const PACKAGES = [
  { name: 'Paquete 100 personas', price: '14000' },
  { name: 'Paquete 150 personas', price: '18000' },
] as const

const SERVICES = [
  { name: 'Música y sonido', price: '8000' },
  { name: 'Servicio de meseros', price: '3500' },
] as const

function ctxOf(user: { id: string; name: string; role: string }, venueIds: 'ALL' | string[]): Ctx {
  if (!isRole(user.role)) throw new Error(`Rol desconocido: ${user.role}`)
  return { actor: { kind: 'user', id: user.id, role: user.role, name: user.name }, venueIds }
}

/** Contraseña nueva sin pasar por el flujo de «contraseña distinta»: la semilla debe ser repetible. */
async function resetPassword(userId: string, password: string): Promise<void> {
  const hashed = await hashPassword(password)
  const account = await prisma.account.findFirst({ where: { userId, providerId: 'credential' } })
  if (account) {
    await prisma.account.update({ where: { id: account.id }, data: { password: hashed } })
  } else {
    const now = new Date()
    await prisma.account.create({
      data: {
        id: randomUUID(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: hashed,
        createdAt: now,
        updatedAt: now,
      },
    })
  }
  await prisma.user.update({ where: { id: userId }, data: { mustChangePassword: false } })
}

async function ensureVenue(
  ctx: Ctx,
  data: {
    name: string
    capacity: number
    occupancyMode: 'FULL_DAY' | 'TIME_RANGE'
    bufferBeforeMin: number
    bufferAfterMin: number
  },
): Promise<string> {
  const existing = await prisma.venue.findFirst({
    where: { name: data.name, archivedAt: null },
    select: { id: true },
  })
  const input = {
    name: data.name,
    capacity: data.capacity,
    occupancyMode: data.occupancyMode,
    shifts: [],
    bufferBeforeMin: data.bufferBeforeMin,
    bufferAfterMin: data.bufferAfterMin,
  }
  if (existing) {
    await venuesService.update(ctx, existing.id, input)
    return existing.id
  }
  return (await venuesService.create(ctx, input)).id
}

async function ensureCatalogItem(
  ctx: Ctx,
  kind: 'package' | 'service',
  item: { name: string; price: string },
): Promise<string> {
  const existing =
    kind === 'package'
      ? await prisma.package.findFirst({
          where: { name: item.name, archivedAt: null },
          select: { id: true },
        })
      : await prisma.service.findFirst({
          where: { name: item.name, archivedAt: null },
          select: { id: true },
        })
  if (existing) return existing.id
  const created =
    kind === 'package'
      ? await catalogService.createPackage(ctx, item)
      : await catalogService.createService(ctx, item)
  return created.id
}

async function ensureUser(
  owner: Ctx,
  data: {
    email: string
    name: string
    role: 'ADMIN' | 'SELLER'
    phone: string
    commissionBps: number
    venueIds: string[]
    password: string
  },
): Promise<Ctx> {
  const existing = await prisma.user.findUnique({
    where: { email: data.email },
    select: { id: true, name: true, role: true },
  })
  let id: string
  if (existing) {
    id = existing.id
    await authAccess.updateAccess(owner, {
      userId: id,
      role: data.role,
      venueIds: data.venueIds,
    })
    await prisma.user.update({
      where: { id },
      data: { name: data.name, phone: data.phone },
    })
  } else {
    id = (
      await authAccess.createUser(owner, {
        email: data.email,
        name: data.name,
        password: data.password,
        role: data.role,
        venueIds: data.venueIds,
        phone: data.phone,
        defaultCommissionBps: data.commissionBps,
        mustChangePassword: false,
      })
    ).id
  }
  await updateUserCommission(owner, id, data.commissionBps)
  await resetPassword(id, data.password)
  return ctxOf({ id, name: data.name, role: data.role }, data.venueIds)
}

export async function seedBase(opts: { ownerRow: KeptOwner; password: string }): Promise<SeedBase> {
  await settingsService.ensureDefaults()
  const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
  const owner = ctxOf(opts.ownerRow, 'ALL')
  await updateUserCommission(owner, opts.ownerRow.id, 1000)
  await resetPassword(opts.ownerRow.id, opts.password)

  const jardinId = await ensureVenue(owner, {
    name: 'Jardín del Lago',
    capacity: 150,
    occupancyMode: 'FULL_DAY',
    bufferBeforeMin: 0,
    bufferAfterMin: 0,
  })
  const terrazaId = await ensureVenue(owner, {
    name: 'Terraza Poniente',
    capacity: 80,
    occupancyMode: 'TIME_RANGE',
    bufferBeforeMin: 60,
    bufferAfterMin: 30,
  })

  const packageIds: string[] = []
  for (const item of PACKAGES) packageIds.push(await ensureCatalogItem(owner, 'package', item))
  const serviceIds: string[] = []
  for (const item of SERVICES) serviceIds.push(await ensureCatalogItem(owner, 'service', item))

  const admin = await ensureUser(owner, {
    ...TEAM.admin,
    venueIds: [jardinId, terrazaId],
    password: opts.password,
  })
  const sellerOne = await ensureUser(owner, {
    ...TEAM.sellers[0]!,
    venueIds: [jardinId],
    password: opts.password,
  })
  const sellerTwo = await ensureUser(owner, {
    ...TEAM.sellers[1]!,
    venueIds: [jardinId, terrazaId],
    password: opts.password,
  })

  // Asistente hecho, como lo dejaría el Propietario al terminar `/empezar`. Las políticas se quedan
  // en los valores de fábrica que dejó el vaciado; solo se ponen las dos marcas.
  const name = company.name === 'Mi empresa' ? 'Eventos del Valle' : company.name
  await settingsService.updateCompany(owner, { name }, { confirmOnboarding: true })
  const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
  await settingsService.updateSettings(
    owner,
    { holdHours: settings.holdHours },
    { confirmOnboarding: true },
  )

  return {
    owner,
    admin,
    sellers: [sellerOne, sellerTwo],
    venues: { jardinId, terrazaId },
    packageIds,
    serviceIds,
    timeZone: company.timeZone,
  }
}
