import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { seedBase, type SeedBase } from '@/seed/base'
import { needsOnboarding } from '@/usecases/onboarding-progress'
import { truncateAll } from '../helpers/db'

const PASSWORD = 'una frase de prueba larga'

async function ownerRow() {
  return prisma.user.create({
    data: { id: 'owner-base', name: 'Dueña Real', email: 'duena@real.test', role: 'OWNER' },
  })
}

async function arrange(): Promise<SeedBase> {
  await truncateAll()
  return seedBase({ ownerRow: await ownerRow(), password: PASSWORD })
}

describe('seedBase', () => {
  beforeEach(truncateAll)

  it('crea salones, catálogo y equipo (owner + admin + 2 vendedores)', async () => {
    const base = await arrange()

    expect(base.venues.jardinId).toBeTruthy()
    expect(base.venues.terrazaId).toBeTruthy()
    expect(await prisma.venue.count()).toBe(2)
    expect(await prisma.package.count()).toBeGreaterThanOrEqual(2)
    expect(await prisma.service.count()).toBeGreaterThanOrEqual(2)
    expect(await prisma.user.count()).toBe(4)
    expect(await prisma.userVenueAssignment.count()).toBeGreaterThan(0)
    expect(base.timeZone).toBe('America/Tijuana')
  })

  it('marca el asistente como hecho y da nombre a la empresa nueva', async () => {
    const base = await arrange()
    const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    expect(company.name).toBe('Eventos del Valle')
    expect(company.onboardingConfirmedAt).not.toBeNull()
    expect(settings.policiesConfirmedAt).not.toBeNull()
    expect(await needsOnboarding(base.owner)).toBe(false)
  })

  it('deja políticas y comisiones legibles', async () => {
    await arrange()
    const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    expect(settings.holdHours).toBe(48)
    expect(settings.depositRuleType).toBe('PERCENT')
    expect(settings.depositRuleValue).toBe(2000n)
    expect(settings.settlementDaysBefore).toBe(14)

    const users = await prisma.user.findMany({ orderBy: { email: 'asc' } })
    const byEmail = new Map(users.map((u) => [u.email, u]))
    expect(byEmail.get('andrea.solis@citaagil.local')?.defaultCommissionBps).toBe(1000)
    expect(byEmail.get('diego.ramos@citaagil.local')?.defaultCommissionBps).toBe(500)
    expect(byEmail.get('lucia.herrera@citaagil.local')?.role).toBe('ADMIN')
    expect(byEmail.get('duena@real.test')?.defaultCommissionBps).toBe(1000)
    expect(byEmail.get('andrea.solis@citaagil.local')?.mustChangePassword).toBe(false)
  })

  it('asigna el jardín a los vendedores y ambos salones al admin', async () => {
    const base = await arrange()
    const assignments = await prisma.userVenueAssignment.groupBy({
      by: ['userId'],
      _count: { venueId: true },
    })
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'lucia.herrera@citaagil.local' },
    })
    expect(assignments.find((a) => a.userId === admin.id)?._count.venueId).toBe(2)
    const andrea = await prisma.user.findUniqueOrThrow({
      where: { email: 'andrea.solis@citaagil.local' },
    })
    const andreaVenues = await prisma.userVenueAssignment.findMany({
      where: { userId: andrea.id },
      select: { venueId: true },
    })
    expect(andreaVenues.map((v) => v.venueId)).toEqual([base.venues.jardinId])
  })

  it('se puede repetir sin duplicar (--no-wipe)', async () => {
    const base = await arrange()
    const owner = await prisma.user.findUniqueOrThrow({ where: { email: 'duena@real.test' } })
    const again = await seedBase({
      ownerRow: { id: owner.id, name: owner.name, email: owner.email, role: owner.role },
      password: PASSWORD,
    })
    expect(again.venues).toEqual(base.venues)
    expect(await prisma.venue.count()).toBe(2)
    expect(await prisma.package.count()).toBe(2)
    expect(await prisma.service.count()).toBe(2)
    expect(await prisma.user.count()).toBe(4)
  })
})
