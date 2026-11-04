import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { instantToLocal } from '@/lib/time'
import { seedBase, type SeedBase } from '@/seed/base'
import { seedLive } from '@/seed/live'
import { truncateAll } from '../helpers/db'

const PASSWORD = 'una frase de prueba larga'

async function arrange(): Promise<SeedBase> {
  await truncateAll()
  const owner = await prisma.user.create({
    data: { id: 'owner-live', name: 'Dueña Real', email: 'duena@real.test', role: 'OWNER' },
  })
  return seedBase({
    ownerRow: { id: owner.id, name: owner.name, email: owner.email, role: owner.role },
    password: PASSWORD,
  })
}

describe('seedLive', () => {
  beforeEach(truncateAll)

  it('smoke deja eventos futuros y una cita próxima', async () => {
    const base = await arrange()
    await seedLive({ base, profile: 'smoke', password: PASSWORD, seed: 1 })
    const today = instantToLocal(new Date(), base.timeZone).date

    const live = await prisma.event.count({
      where: { status: { in: ['HOLD', 'CONFIRMED'] }, eventDate: { gte: today } },
    })
    expect(live).toBeGreaterThanOrEqual(1)
    expect(await prisma.occupancy.count()).toBeGreaterThanOrEqual(2)
    expect(await prisma.appointment.count()).toBeGreaterThanOrEqual(1)
    expect(await prisma.payment.count({ where: { status: 'POSTED' } })).toBeGreaterThanOrEqual(3)
    // El evento Ortega queda con saldo visible.
    const ortega = await prisma.event.findFirstOrThrow({
      where: { notes: { contains: 'Patricia Ortega' } },
      select: { id: true },
    })
    const paid = await prisma.payment.aggregate({
      where: { eventId: ortega.id, status: 'POSTED' },
      _sum: { amount: true },
    })
    const line = await prisma.eventLine.aggregate({
      where: { eventId: ortega.id, removedAt: null },
      _sum: { amount: true },
    })
    expect(paid._sum.amount ?? 0n).toBeLessThan(line._sum.amount ?? 0n)
  })

  it('metrics añade transferencia por revisar con comprobante y un apartado activo', async () => {
    const base = await arrange()
    await seedLive({ base, profile: 'metrics', password: PASSWORD, seed: 1 })

    expect(
      await prisma.payment.count({ where: { status: 'PENDING_REVIEW' } }),
    ).toBeGreaterThanOrEqual(1)
    expect(await prisma.paymentProof.count()).toBeGreaterThanOrEqual(1)
    expect(await prisma.event.count({ where: { status: 'HOLD' } })).toBeGreaterThanOrEqual(1)
  })

  it('full suma cotizado, cita con aviso y comisión de Andrea en el mes en curso', async () => {
    const base = await arrange()
    await seedLive({ base, profile: 'full', password: PASSWORD, seed: 1 })

    expect(
      await prisma.event.count({ where: { status: { in: ['DRAFT', 'QUOTED'] } } }),
    ).toBeGreaterThanOrEqual(1)
    expect(await prisma.appointment.count()).toBeGreaterThanOrEqual(1)
    const andrea = await prisma.user.findUniqueOrThrow({
      where: { email: 'andrea.solis@citaagil.local' },
    })
    const month = instantToLocal(new Date(), base.timeZone).date.slice(0, 7)
    const entries = await prisma.commissionEntry.findMany({
      where: { beneficiaryUserId: andrea.id },
      select: { createdAt: true },
    })
    const thisMonth = entries.filter(
      (e) => instantToLocal(e.createdAt, base.timeZone).date.slice(0, 7) === month,
    )
    expect(thisMonth.length).toBeGreaterThanOrEqual(1)
  })
})
