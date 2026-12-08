import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { commissionsQueries } from '@/modules/commissions/queries'
import {
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const range = {
  from: new Date('2020-01-01T00:00:00.000Z'),
  to: new Date('2099-01-01T00:00:00.000Z'),
}

async function insertEntry(
  venueId: string,
  amount: bigint,
  data: { status?: 'CONFIRMED' | 'CANCELLED'; eventDate?: string } = {},
) {
  const event = await seedEvent(venueId, {
    status: data.status ?? 'CONFIRMED',
    eventDate: data.eventDate ?? '2026-01-17',
  })
  await prisma.commissionEntry.create({
    data: {
      eventId: event.id,
      beneficiaryUserId: 'u-seller',
      rateBps: 800,
      kind: 'ACCRUAL',
      amount,
      baseAmount: 300_000n,
      sourceType: 'PAYMENT',
      sourceId: randomUUID(),
    },
  })
}

describe('commissionsQueries', () => {
  beforeEach(resetScheduling)

  it('el administrador no recibe el saldo global', async () => {
    const venue = await seedVenue()
    const other = await seedVenue({ name: 'Otro' })
    await prisma.userVenueAssignment.create({ data: { userId: 'u-admin', venueId: venue.id } })
    await insertEntry(venue.id, 10_000n)
    await insertEntry(other.id, 99_000n)
    const rows = await commissionsQueries.generated(adminOf(venue.id), range)
    expect(rows).toEqual([{ userId: 'u-seller', name: 'Vendedora', amount: 10_000n }])
    await expect(commissionsQueries.balances(adminOf(venue.id))).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('own del vendedor suma los dos salones', async () => {
    const venue = await seedVenue()
    const other = await seedVenue({ name: 'Otro' })
    await insertEntry(venue.id, 10_000n)
    await insertEntry(other.id, 5_000n)
    const own = await commissionsQueries.own(sellerOf(venue.id, other.id))
    expect(own.available).toBe(15_000n)
  })

  it('D-36: separa disponible y por liberar, y el cancelado no suma', async () => {
    const venue = await seedVenue()
    await insertEntry(venue.id, 10_000n)
    await insertEntry(venue.id, 7_000n, { eventDate: '2030-03-16' })
    await insertEntry(venue.id, 9_000n, { status: 'CANCELLED' })
    const own = await commissionsQueries.own(sellerOf(venue.id))
    expect(own).toMatchObject({ available: 10_000n, pending: 7_000n })
    expect(own.entries.map((e) => e.release).sort()).toEqual(['CANCELLED', 'PENDING', 'RELEASED'])
    expect(await commissionsQueries.balances(owner)).toEqual([
      { userId: 'u-seller', name: 'Vendedora', available: 10_000n, pending: 7_000n },
    ])
    expect(await commissionsQueries.generated(owner, range)).toEqual([
      { userId: 'u-seller', name: 'Vendedora', amount: 17_000n },
    ])
  })
})
