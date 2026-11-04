import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { eventsQueries } from '@/modules/events/queries'
import { eventsService } from '@/modules/events/service'
import { truncateAll } from '../helpers/db'

describe('CA-1 aislamiento por salón', () => {
  beforeEach(truncateAll)

  it('P con 2 salones ve ambos; V asignado solo a A no lista ni edita el evento de B', async () => {
    const venueA = await prisma.venue.create({ data: { name: 'A' } })
    const venueB = await prisma.venue.create({ data: { name: 'B' } })
    const seller = await prisma.user.create({
      data: { id: 's1', name: 'V', email: 'v@x.test', role: 'SELLER' },
    })
    const customer = await prisma.customer.create({ data: { name: 'C', phone: '6640000000' } })
    const eventA = await prisma.event.create({
      data: {
        customerId: customer.id,
        venueId: venueA.id,
        sellerId: seller.id,
        commissionRateBps: 0,
        eventDate: '2026-11-14',
        timeZone: 'America/Tijuana',
      },
    })
    const eventB = await prisma.event.create({
      data: {
        customerId: customer.id,
        venueId: venueB.id,
        sellerId: seller.id,
        commissionRateBps: 0,
        eventDate: '2026-11-20',
        timeZone: 'America/Tijuana',
      },
    })

    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    const sellerA: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'V' },
      venueIds: [venueA.id],
    }

    expect(
      (await eventsQueries.listByMonth(owner, 'todos', '2026-11-01')).map((m) => m.eventId).sort(),
    ).toEqual([eventA.id, eventB.id].sort())

    expect(
      (await eventsQueries.listByMonth(sellerA, 'todos', '2026-11-01')).map((m) => m.eventId),
    ).toEqual([eventA.id])
    expect(await eventsQueries.listByMonth(sellerA, venueB.id, '2026-11-01')).toEqual([])

    await expect(eventsQueries.getDetailInScope(sellerA, eventB.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(
      eventsService.updateNonMonetary(sellerA, eventB.id, { attendees: 1 }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })

    const eventBAfter = await prisma.event.findUnique({ where: { id: eventB.id } })
    expect(eventBAfter?.attendees).toBeNull()
  })
})
