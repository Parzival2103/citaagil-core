import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { seedBase, type SeedBase } from '@/seed/base'
import { seedHistory } from '@/seed/history'
import { truncateAll } from '../helpers/db'

const PASSWORD = 'una frase de prueba larga'

async function arrange(): Promise<SeedBase> {
  await truncateAll()
  const owner = await prisma.user.create({
    data: { id: 'owner-history', name: 'Dueña Real', email: 'duena@real.test', role: 'OWNER' },
  })
  return seedBase({
    ownerRow: { id: owner.id, name: owner.name, email: owner.email, role: owner.role },
    password: PASSWORD,
  })
}

describe('seedHistory', () => {
  beforeEach(truncateAll)

  it('inserta eventos, abonos y gastos relativos a hoy', async () => {
    const base = await arrange()
    const result = await seedHistory({
      base,
      monthsBack: 1,
      seed: 42,
      today: new Date(),
      scale: 0.15,
    })

    const completed = await prisma.event.count({ where: { status: 'COMPLETED' } })
    const posted = await prisma.payment.count({ where: { status: 'POSTED' } })
    const occupancy = await prisma.occupancy.count()
    expect(result.events).toBeGreaterThanOrEqual(1)
    expect(await prisma.event.count()).toBe(result.events)
    expect(posted).toBe(result.payments)
    expect(posted).toBeGreaterThanOrEqual(completed)
    expect(await prisma.expense.count()).toBeGreaterThanOrEqual(3)
    expect(await prisma.commissionEntry.count()).toBe(result.payments)
    expect(occupancy).toBe(completed)
    const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    expect(company.timeZoneLockedAt === null).toBe(occupancy === 0)
  })

  it('no deja eventos en el futuro y las ocupaciones no se solapan', async () => {
    const base = await arrange()
    await seedHistory({ base, monthsBack: 2, seed: 3, today: new Date(), scale: 0.3 })
    const today = new Date()
    const todayLocal = new Intl.DateTimeFormat('en-CA', {
      timeZone: base.timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(today)
    const events = await prisma.event.findMany({ select: { eventDate: true } })
    expect(events.every((e) => e.eventDate <= todayLocal)).toBe(true)
    const overlaps = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*)::bigint AS n FROM occupancies a JOIN occupancies b
        ON a.venue_id = b.venue_id AND a.id < b.id AND a.period && b.period`
    expect(overlaps[0]?.n ?? 0n).toBe(0n)
  })

  it('reproduce la misma forma con la misma semilla', async () => {
    const counts = async () => ({
      events: await prisma.event.count(),
      payments: await prisma.payment.count(),
      expenses: await prisma.expense.count(),
      // Sin orderBy, PostgreSQL devuelve los grupos en cualquier orden y la comparación falla al azar.
      byStatus: await prisma.event.groupBy({
        by: ['status'],
        _count: { _all: true },
        orderBy: { status: 'asc' },
      }),
    })

    const firstBase = await arrange()
    const first = await seedHistory({
      base: firstBase,
      monthsBack: 2,
      seed: 42,
      today: new Date(),
      scale: 0.2,
    })
    const firstCounts = await counts()

    const secondBase = await arrange()
    const second = await seedHistory({
      base: secondBase,
      monthsBack: 2,
      seed: 42,
      today: new Date(),
      scale: 0.2,
    })
    const secondCounts = await counts()

    expect(second.events).toBe(first.events)
    expect(second.payments).toBe(first.payments)
    expect(second.expenses).toBe(first.expenses)
    expect(secondCounts).toEqual(firstCounts)
  })
})
