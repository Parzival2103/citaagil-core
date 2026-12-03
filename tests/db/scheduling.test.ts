import { beforeEach, describe, expect, it } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { periodFor, type Period } from '@/modules/scheduling/period'
import { schedulingQueries } from '@/modules/scheduling/queries'
import { OccupancyOverlapError, schedulingService } from '@/modules/scheduling/service'
import {
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
  TZ,
} from '../helpers/scheduling-seed'

const fullDay = (date: string) => ({
  date,
  startLocal: null,
  endLocal: null,
  endsNextDay: false,
  timeZone: TZ,
})
const inOneHour = () => new Date(Date.now() + 3_600_000)
const oneSecondAgo = () => new Date(Date.now() - 1_000)

function block(venueId: string, venueName: string, period: Period, date: string) {
  return withTx((tx) =>
    schedulingService.insertAdminBlock(tx, {
      venueId,
      period,
      reason: 'Mantenimiento',
      createdById: 'u-owner',
      label: { venueName, date },
    }),
  )
}

describe('scheduling: occupancies', () => {
  beforeEach(resetScheduling)

  it('un choque de la exclusión se traduce a OCCUPANCY_CONFLICT con salón y fecha (CA-2)', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    await seedHeldEvent(venue.id, { eventDate: '2030-03-16', holdExpiresAt: inOneHour() })
    const error = await seedHeldEvent(venue.id, {
      eventDate: '2030-03-16',
      holdExpiresAt: inOneHour(),
    }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(OccupancyOverlapError)
    expect(error).toMatchObject({ code: 'OCCUPANCY_CONFLICT', venueId: venue.id })
    expect((error as Error).message).toBe(
      'Salón Jardín ya está ocupado el sábado 16 de marzo de 2030',
    )
  })

  it('moveEventOccupancy cambia salón y periodo en una sola sentencia (FK diferida)', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const event = await seedHeldEvent(a.id, { holdExpiresAt: inOneHour() })
    const target = periodFor(b, fullDay('2030-03-23'))
    await withTx(async (tx) => {
      await tx.event.update({ where: { id: event.id }, data: { venueId: b.id } })
      await schedulingService.moveEventOccupancy(tx, {
        eventId: event.id,
        venueId: b.id,
        period: target,
        label: { venueName: 'B', date: '2030-03-23' },
      })
    })
    expect(await occupancyOf(event.id)).toEqual({ venueId: b.id, ...target })
  })

  it('deleteEventOccupancy y occupancyEndOf', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
    const expected = periodFor(venue, fullDay('2030-03-16'))
    expect(await withTx((tx) => schedulingService.occupancyEndOf(tx, event.id))).toEqual(
      expected.end,
    )
    expect(await withTx((tx) => schedulingService.deleteEventOccupancy(tx, event.id))).toBe(1)
    expect(await withTx((tx) => schedulingService.deleteEventOccupancy(tx, event.id))).toBe(0)
    expect(await withTx((tx) => schedulingService.occupancyEndOf(tx, event.id))).toBeNull()
  })

  it('listBlocks: fechas que toca cada bloqueo, alcance y filtro de salón', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B', occupancyMode: 'TIME_RANGE' })
    await block(a.id, 'A', periodFor(a, fullDay('2030-03-14')), '2030-03-14')
    const night = periodFor(
      { occupancyMode: 'TIME_RANGE', bufferBeforeMin: 0, bufferAfterMin: 0 },
      {
        date: '2030-03-20',
        startLocal: '22:00',
        endLocal: '02:00',
        endsNextDay: true,
        timeZone: TZ,
      },
    )
    await block(b.id, 'B', night, '2030-03-20')

    const all = await schedulingQueries.listBlocks(owner, 'todos', '2030-03-01', '2030-04-01', TZ)
    expect(all.map((r) => [r.venueName, r.dates])).toEqual([
      ['A', ['2030-03-14']],
      ['B', ['2030-03-20', '2030-03-21']],
    ])
    expect(all[0]).toMatchObject({ reason: 'Mantenimiento', venueId: a.id })

    const sellerA = await schedulingQueries.listBlocks(
      sellerOf(a.id),
      'todos',
      '2030-03-01',
      '2030-04-01',
      TZ,
    )
    expect(sellerA.map((r) => r.venueId)).toEqual([a.id])
    const onlyB = await schedulingQueries.listBlocks(owner, b.id, '2030-03-01', '2030-04-01', TZ)
    expect(onlyB.map((r) => r.venueId)).toEqual([b.id])
    const oneDay = await schedulingQueries.listBlocks(
      owner,
      'todos',
      '2030-03-21',
      '2030-03-22',
      TZ,
    )
    expect(oneDay.map((r) => r.dates)).toEqual([['2030-03-21']])
    expect(
      await schedulingQueries.listBlocks(owner, 'todos', '2030-04-01', '2030-05-01', TZ),
    ).toEqual([])
  })

  it('listEventOccupancies: un salón de día completo toca una sola fecha aunque tenga montaje y limpieza, y respeta el alcance', async () => {
    const a = await seedVenue({ name: 'A', bufferBeforeMin: 120, bufferAfterMin: 120 })
    const b = await seedVenue({ name: 'B' })
    const held = await seedHeldEvent(a.id, { eventDate: '2030-03-16', holdExpiresAt: inOneHour() })
    const rows = await schedulingQueries.listEventOccupancies(
      owner,
      'todos',
      '2030-03-01',
      '2030-04-01',
      TZ,
    )
    expect(rows).toEqual([
      {
        eventId: held.id,
        status: 'HOLD',
        visibility: 'full',
        label: expect.any(String),
        sellerName: expect.any(String),
        venueName: 'A',
        eventDate: '2030-03-16',
        dates: ['2030-03-16'],
      },
    ])
    const nextDay = await schedulingQueries.listEventOccupancies(
      owner,
      'todos',
      '2030-03-17',
      '2030-03-18',
      TZ,
    )
    expect(nextDay).toEqual([])
    expect(
      await schedulingQueries.listEventOccupancies(
        sellerOf(b.id),
        'todos',
        '2030-03-01',
        '2030-04-01',
        TZ,
      ),
    ).toEqual([])
  })

  it('listEventOccupancies: en un salón por horario la limpieza que cruza la medianoche pinta el día siguiente', async () => {
    const venue = await seedVenue({ name: 'T', occupancyMode: 'TIME_RANGE', bufferAfterMin: 120 })
    const event = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    const period = periodFor(venue, {
      date: '2030-03-16',
      startLocal: '22:00',
      endLocal: '23:00',
      endsNextDay: false,
      timeZone: TZ,
    })
    await withTx(async (tx) => {
      await schedulingService.insertEventOccupancy(tx, {
        eventId: event.id,
        venueId: venue.id,
        period,
        createdById: null,
        label: { venueName: venue.name, date: '2030-03-16' },
      })
      await tx.event.update({
        where: { id: event.id },
        data: {
          status: 'HOLD',
          holdExpiresAt: inOneHour(),
          startLocal: '22:00',
          endLocal: '23:00',
        },
      })
    })
    const rows = await schedulingQueries.listEventOccupancies(
      owner,
      'todos',
      '2030-03-01',
      '2030-04-01',
      TZ,
    )
    expect(rows.map((r) => r.dates)).toEqual([['2030-03-16', '2030-03-17']])
  })

  it('getEventOccupancy: periodo con ocupación, null sin ella, Forbidden fuera de alcance', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const held = await seedHeldEvent(a.id, { holdExpiresAt: inOneHour() })
    const draft = await seedEvent(a.id)
    expect(await schedulingQueries.getEventOccupancy(owner, held.id)).toEqual(
      periodFor(a, fullDay('2030-03-16')),
    )
    expect(await schedulingQueries.getEventOccupancy(owner, draft.id)).toBeNull()
    await expect(
      schedulingQueries.getEventOccupancy(sellerOf(b.id), held.id),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('findExpirableHoldsOverlapping: solo apartados vencidos que pisan el intervalo', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const expiredA = await seedHeldEvent(a.id, {
      eventDate: '2030-03-16',
      holdExpiresAt: oneSecondAgo(),
    })
    await seedHeldEvent(a.id, { eventDate: '2030-03-17', holdExpiresAt: inOneHour() })
    await seedHeldEvent(b.id, { eventDate: '2030-03-16', holdExpiresAt: oneSecondAgo() })
    const now = new Date()
    expect(
      await schedulingQueries.findExpirableHoldsOverlapping(
        a.id,
        periodFor(a, fullDay('2030-03-16')),
        now,
      ),
    ).toEqual([expiredA.id])
    expect(
      await schedulingQueries.findExpirableHoldsOverlapping(
        a.id,
        periodFor(a, fullDay('2030-03-17')),
        now,
      ),
    ).toEqual([])
  })

  it('listDueHoldIds y listCompletableEventIds', async () => {
    const venue = await seedVenue()
    const due = await seedHeldEvent(venue.id, {
      eventDate: '2030-03-16',
      holdExpiresAt: oneSecondAgo(),
    })
    await seedHeldEvent(venue.id, { eventDate: '2030-03-17', holdExpiresAt: inOneHour() })
    const past = await seedHeldEvent(venue.id, {
      eventDate: '2020-01-10',
      holdExpiresAt: inOneHour(),
    })
    const future = await seedHeldEvent(venue.id, {
      eventDate: '2030-03-18',
      holdExpiresAt: inOneHour(),
    })
    await prisma.event.updateMany({
      where: { id: { in: [past.id, future.id] } },
      data: { status: 'CONFIRMED', holdExpiresAt: null },
    })
    const now = new Date()
    expect(await schedulingQueries.listDueHoldIds(now)).toEqual([due.id])
    expect(await schedulingQueries.listCompletableEventIds(now)).toEqual([past.id])
  })
})
