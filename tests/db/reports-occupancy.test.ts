import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { addLocalDays, startOfLocalDay } from '@/lib/time'
import { occupancyOf } from '@/modules/reports/domain/occupancy'
import { reportsQueries } from '@/modules/reports/queries'
import {
  TZ,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const HOUR_MS = 60 * 60 * 1000
const MONTH = '2026-10'
const SHIFTS_NOTE = 'Este salón se renta por turnos y todavía no se aparta desde la app.'

async function insertAdminBlock(venueId: string, start: Date, end: Date): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO occupancies (id, venue_id, period, kind, reason, created_at)
    VALUES (
      gen_random_uuid()::text,
      ${venueId},
      tstzrange(${start.toISOString()}::timestamptz, ${end.toISOString()}::timestamptz, '[)'),
      'ADMIN_BLOCK',
      'test',
      now()
    )`
}

describe('reportsQueries.occupancy', { concurrent: false }, () => {
  beforeEach(resetScheduling)

  it('cuenta fechas vendidas, quita solo el día bloqueado entero y anula los turnos', async () => {
    const venue = await seedVenue({ name: 'Jardín' })
    await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-10-10' })
    await seedEvent(venue.id, { status: 'HOLD', eventDate: '2026-10-11' })
    await seedVenue({ name: 'Turnos', occupancyMode: 'SHIFTS' })

    const input = { month: MONTH, timeZone: TZ }
    const open = await reportsQueries.occupancy(owner, input)
    expect(open).toEqual([
      occupancyOf({ venueName: 'Jardín', mode: 'FULL_DAY', soldDates: 1, sellableDates: 31 }),
      occupancyOf({ venueName: 'Turnos', mode: 'SHIFTS', soldDates: 0, sellableDates: 0 }),
    ])
    expect(open[0]?.percent).toBe(Math.round(100 / 31))
    expect(open[1]).toMatchObject({ percent: null, note: SHIFTS_NOTE })

    const day12 = startOfLocalDay('2026-10-12', TZ)
    const day13 = startOfLocalDay(addLocalDays('2026-10-12', 1), TZ)
    await insertAdminBlock(venue.id, day12, day13)

    const blocked = await reportsQueries.occupancy(owner, input)
    expect(blocked[0]).toEqual(
      occupancyOf({ venueName: 'Jardín', mode: 'FULL_DAY', soldDates: 1, sellableDates: 30 }),
    )
    expect(blocked[1]?.percent).toBeNull()

    const partialStart = new Date(day13.getTime() + 10 * HOUR_MS)
    const partialEnd = new Date(day13.getTime() + 12 * HOUR_MS)
    await insertAdminBlock(venue.id, partialStart, partialEnd)

    const partial = await reportsQueries.occupancy(owner, input)
    expect(partial[0]?.soldDates).toBe(1)
    expect(partial[0]?.sellableDates).toBe(30)

    const only = await reportsQueries.occupancy(owner, { ...input, venueId: venue.id })
    expect(only).toEqual([
      occupancyOf({ venueName: 'Jardín', mode: 'FULL_DAY', soldDates: 1, sellableDates: 30 }),
    ])

    await expect(reportsQueries.occupancy(sellerOf(venue.id), input)).rejects.toBeInstanceOf(
      ForbiddenError,
    )
  })
})
