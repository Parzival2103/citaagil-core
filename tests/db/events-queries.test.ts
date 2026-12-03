import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { eventsQueries } from '@/modules/events/queries'
import { truncateAll } from '../helpers/db'

async function seed() {
  const venueA = await prisma.venue.create({ data: { name: 'Salón A' } })
  const venueB = await prisma.venue.create({ data: { name: 'Salón B' } })
  const user = await prisma.user.create({
    data: { id: 'u1', name: 'Vendedor', email: 'v@x.test', role: 'SELLER' },
  })
  const customer = await prisma.customer.create({ data: { name: 'Cliente', phone: '6640000000' } })
  const eventA = await prisma.event.create({
    data: {
      customerId: customer.id,
      venueId: venueA.id,
      sellerId: user.id,
      commissionRateBps: 0,
      eventDate: '2026-11-14',
      timeZone: 'America/Tijuana',
    },
  })
  const eventB = await prisma.event.create({
    data: {
      customerId: customer.id,
      venueId: venueB.id,
      sellerId: user.id,
      commissionRateBps: 0,
      eventDate: '2026-11-20',
      timeZone: 'America/Tijuana',
    },
  })
  return { venueA, venueB, customer, eventA, eventB }
}

describe('events queries', () => {
  beforeEach(truncateAll)

  it('listOnDate y listByMonth respetan el alcance del vendedor', async () => {
    const { venueA, eventA } = await seed()
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    const sellerA: Ctx = {
      actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' },
      venueIds: [venueA.id],
    }

    expect(await eventsQueries.listOnDate(owner, 'todos', '2026-11-14')).toHaveLength(1)
    expect(await eventsQueries.listOnDate(sellerA, 'todos', '2026-11-20')).toHaveLength(0)

    const month = await eventsQueries.listByMonth(sellerA, 'todos', '2026-11-01')
    expect(month.map((m) => m.eventId)).toEqual([eventA.id])
  })

  it('listOnDate y listByMonth combinan selector de salón y alcance con AND', async () => {
    const { venueA, venueB, eventA, eventB } = await seed()
    await prisma.event.update({
      where: { id: eventB.id },
      data: { eventDate: '2026-11-14' },
    })
    const sellerBoth: Ctx = {
      actor: { kind: 'user', id: 's3', role: 'SELLER', name: 'S3' },
      venueIds: [venueA.id, venueB.id],
    }

    expect(await eventsQueries.listOnDate(sellerBoth, venueA.id, '2026-11-14')).toEqual([
      {
        visibility: 'row',
        eventId: eventA.id,
        customerName: 'Cliente',
        sellerName: 'Vendedor',
        eventDate: '2026-11-14',
        status: 'DRAFT',
        venueName: 'Salón A',
        startLocal: null,
        endLocal: null,
        endsNextDay: false,
      },
    ])
    expect(await eventsQueries.listOnDate(sellerBoth, 'todos', '2026-11-14')).toHaveLength(2)

    const monthA = await eventsQueries.listByMonth(sellerBoth, venueA.id, '2026-11-01')
    expect(monthA.map((m) => m.eventId)).toEqual([eventA.id])
    const monthTodos = await eventsQueries.listByMonth(sellerBoth, 'todos', '2026-11-01')
    expect(monthTodos.map((m) => m.eventId).sort()).toEqual([eventA.id, eventB.id].sort())
  })

  it('calendario: interés + ocupación real con su estado; vencidos y cancelados no aparecen', async () => {
    const { venueA, customer, eventA } = await seed()
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    const ids: Record<string, string> = { DRAFT: eventA.id }
    for (const status of ['HOLD', 'CONFIRMED', 'COMPLETED', 'EXPIRED', 'CANCELLED'] as const) {
      const e = await prisma.event.create({
        data: {
          customerId: customer.id,
          venueId: venueA.id,
          sellerId: 'u1',
          commissionRateBps: 0,
          eventDate: '2026-11-14',
          timeZone: 'America/Tijuana',
          status,
        },
      })
      ids[status] = e.id
    }
    const onDate = await eventsQueries.listOnDate(owner, venueA.id, '2026-11-14')
    expect(onDate.map((r) => r.status).sort()).toEqual(['COMPLETED', 'CONFIRMED', 'DRAFT', 'HOLD'])
    expect(onDate.every((r) => r.visibility === 'full')).toBe(true)
    const month = await eventsQueries.listByMonth(owner, venueA.id, '2026-11-01')
    expect(month.find((m) => m.eventId === ids.HOLD)?.status).toBe('HOLD')
    expect(month.map((m) => m.eventId)).not.toContain(ids.EXPIRED)
    expect(month.map((m) => m.eventId)).not.toContain(ids.CANCELLED)
    const agenda = await eventsQueries.listAgenda(owner, venueA.id, '2026-11-01', '2026-11-30')
    expect(agenda.map((a) => a.status).sort()).toEqual(['COMPLETED', 'CONFIRMED', 'DRAFT', 'HOLD'])
    const detail = await eventsQueries.getDetailInScope(owner, ids.HOLD!)
    expect(detail.visibility).toBe('full')
    if (detail.visibility !== 'full') throw new Error('expected full')
    expect(detail.event.venue).toEqual({
      name: 'Salón A',
      occupancyMode: 'FULL_DAY',
      capacity: 0,
    })
  })

  it('listAgenda ordena por fecha dentro del rango', async () => {
    await seed()
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    const agenda = await eventsQueries.listAgenda(owner, 'todos', '2026-11-01', '2026-12-31')
    expect(agenda.map((a) => a.eventDate)).toEqual(['2026-11-14', '2026-11-20'])
  })

  it('listHistory devuelve primero el hecho más reciente y desempata por id', async () => {
    const { eventA } = await seed()
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    const base = { entity: 'Event', entityId: eventA.id, actorLabel: 'Sistema' }
    const day1 = new Date('2026-11-03T18:25:00.000Z')
    const day2 = new Date('2026-11-19T11:50:00.000Z')
    await prisma.auditLog.createMany({
      data: [
        { ...base, id: 'a-1', action: 'event.createDraft', at: day1 },
        { ...base, id: 'a-2', action: 'event.addLine', at: day1 },
        { ...base, id: 'a-3', action: 'payment.reverse', at: day2 },
      ],
    })
    const history = await eventsQueries.listHistory(owner, eventA.id)
    expect(history.map((h) => h.action)).toEqual([
      'payment.reverse',
      'event.addLine',
      'event.createDraft',
    ])
  })

  it('getDetailInScope incluye líneas/cliente/salón y respeta Forbidden', async () => {
    const { venueB, eventA } = await seed()
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    const sellerB: Ctx = {
      actor: { kind: 'user', id: 's2', role: 'SELLER', name: 'S2' },
      venueIds: [venueB.id],
    }
    const detail = await eventsQueries.getDetailInScope(owner, eventA.id)
    expect(detail.visibility).toBe('full')
    if (detail.visibility !== 'full') throw new Error('expected full')
    expect(detail.event.customer.name).toBe('Cliente')
    expect(detail.event.venue.name).toBe('Salón A')
    expect(detail.event.lines).toEqual([])
    await expect(eventsQueries.getDetailInScope(sellerB, eventA.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('listSellerCandidates: P/A del salón; solo propietarios y asignados a ese salón (D-05, D-20)', async () => {
    const { venueA, venueB } = await seed()
    await prisma.user.create({ data: { id: 'o', name: 'Dueña', email: 'o@x.test', role: 'OWNER' } })
    await prisma.user.create({
      data: { id: 'vb', name: 'Solo B', email: 'vb@x.test', role: 'SELLER' },
    })
    await prisma.userVenueAssignment.createMany({
      data: [
        { userId: 'u1', venueId: venueA.id },
        { userId: 'vb', venueId: venueB.id },
      ],
    })
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    const adminA: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venueA.id],
    }
    const seller: Ctx = {
      actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' },
      venueIds: [venueA.id],
    }
    expect(
      (await eventsQueries.listSellerCandidates(owner, venueA.id)).map((u) => u.id).sort(),
    ).toEqual(['o', 'u1'])
    expect(
      (await eventsQueries.listSellerCandidates(adminA, venueA.id)).map((u) => u.id).sort(),
    ).toEqual(['o', 'u1'])
    await expect(eventsQueries.listSellerCandidates(adminA, venueB.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(eventsQueries.listSellerCandidates(seller, venueA.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })
})
