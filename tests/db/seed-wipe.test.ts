import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { requireSeedPassword } from '../../scripts/dev/seed/password'
import { findKeptOwner, wipeHard } from '../../scripts/dev/seed/wipe'
import { truncateAll } from '../helpers/db'

const TZ = 'America/Tijuana'

async function arrange(): Promise<{ ownerId: string }> {
  await truncateAll()
  await settingsService.ensureDefaults()
  await prisma.settings.update({
    where: { id: 1 },
    data: { holdHours: 1, depositRuleType: 'FIXED', depositRuleValue: 100n },
  })
  const owner = await prisma.user.create({
    data: { id: 'owner-seed', name: 'Dueña Real', email: 'duena@real.test', role: 'OWNER' },
  })
  const other = await prisma.user.create({
    data: {
      id: 'seller-seed',
      name: 'Vendedora',
      email: 'vendedora@citaagil.local',
      role: 'SELLER',
    },
  })
  await prisma.user.create({
    data: { id: 'admin-seed', name: 'Admin', email: 'admin@citaagil.local', role: 'ADMIN' },
  })
  const venue = await prisma.venue.create({
    data: { name: 'Jardín del Lago', occupancyMode: 'FULL_DAY', capacity: 150 },
  })
  await prisma.userVenueAssignment.create({ data: { userId: other.id, venueId: venue.id } })
  const customer = await prisma.customer.create({
    data: { name: 'Patricia Ortega', phone: '6642001101' },
  })
  await prisma.package.create({ data: { name: 'Paquete 100', price: 12_000_00n } })
  await prisma.service.create({ data: { name: 'Música', price: 3_000_00n } })
  await prisma.event.create({
    data: {
      customerId: customer.id,
      venueId: venue.id,
      sellerId: other.id,
      commissionRateBps: 1000,
      status: 'COMPLETED',
      eventDate: '2026-09-12',
      timeZone: TZ,
    },
  })
  return { ownerId: owner.id }
}

describe('wipeHard', () => {
  beforeEach(truncateAll)

  it('deja company + un owner y cero eventos/clientes/paquetes/salones', async () => {
    const { ownerId } = await arrange()
    await wipeHard(ownerId)

    expect(await prisma.event.count()).toBe(0)
    expect(await prisma.customer.count()).toBe(0)
    expect(await prisma.package.count()).toBe(0)
    expect(await prisma.service.count()).toBe(0)
    expect(await prisma.venue.count()).toBe(0)
    expect(await prisma.user.count()).toBe(1)
    expect(await prisma.user.findUniqueOrThrow({ where: { id: ownerId } })).toBeTruthy()
    expect(await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).toBeTruthy()
  })

  it('resetea las políticas y no borra la empresa ni su zona horaria', async () => {
    const { ownerId } = await arrange()
    await prisma.company.update({ where: { id: 1 }, data: { name: 'Salón Real', timeZone: TZ } })

    await wipeHard(ownerId)

    const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    expect(settings.holdHours).toBe(48)
    expect(settings.depositRuleType).toBe('PERCENT')
    expect(settings.depositRuleValue).toBe(3000n)
    expect(settings.settlementDaysBefore).toBe(7)
    const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    expect(company.name).toBe('Salón Real')
    expect(company.timeZone).toBe(TZ)
  })

  it('se puede repetir sin error', async () => {
    const { ownerId } = await arrange()
    await wipeHard(ownerId)
    await expect(wipeHard(ownerId)).resolves.toBeUndefined()
    expect(await prisma.user.count()).toBe(1)
  })
})

describe('findKeptOwner', () => {
  beforeEach(truncateAll)

  it('elige al propietario que no es del seed', async () => {
    await prisma.user.createMany({
      data: [
        { id: 'o-real', name: 'Dueña Real', email: 'duena@real.test', role: 'OWNER' },
        { id: 'o-seed', name: 'Dueño Seed', email: 'dueno@citaagil.local', role: 'OWNER' },
      ],
    })
    await expect(findKeptOwner()).resolves.toMatchObject({ id: 'o-real' })
    await expect(findKeptOwner('dueno@citaagil.local')).resolves.toMatchObject({ id: 'o-seed' })
  })

  it('falla si hay más de uno', async () => {
    await prisma.user.createMany({
      data: [
        { id: 'o-1', name: 'Uno', email: 'uno@real.test', role: 'OWNER' },
        { id: 'o-2', name: 'Dos', email: 'dos@real.test', role: 'OWNER' },
      ],
    })
    await expect(findKeptOwner()).rejects.toThrow(/SEED_OWNER_EMAIL/)
  })
})

describe('requireSeedPassword', () => {
  it('exige al menos 10 caracteres', async () => {
    const before = process.env.SEED_PASSWORD
    try {
      process.env.SEED_PASSWORD = 'corta'
      await expect(requireSeedPassword()).rejects.toThrow(/10/)
      process.env.SEED_PASSWORD = 'una frase de prueba larga'
      await expect(requireSeedPassword()).resolves.toBe('una frase de prueba larga')
    } finally {
      if (before === undefined) delete process.env.SEED_PASSWORD
      else process.env.SEED_PASSWORD = before
    }
  })
})
