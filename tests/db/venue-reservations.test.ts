import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { venuesService } from '@/modules/venues/service'
import { holdEvent } from '@/usecases/hold-event'
import { testDatabaseUrl } from '../helpers/db'
import {
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const base = {
  name: 'Salón Jardín',
  capacity: 150,
  occupancyMode: 'FULL_DAY' as const,
  shifts: [],
  bufferBeforeMin: 0,
  bufferAfterMin: 0,
}

describe('salones con reservas vivas', () => {
  beforeEach(resetScheduling)

  it('no se archiva con un apartado; sí cuando solo quedan borradores', async () => {
    const venue = await seedVenue()
    await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await seedEvent(venue.id, { eventDate: '2030-04-01' })
    const error = await venuesService.archive(owner, venue.id).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'VENUE_HAS_RESERVATIONS' })
    expect((error as Error).message).toContain('1 reserva apartada o confirmada')
    expect(
      (await prisma.venue.findUniqueOrThrow({ where: { id: venue.id } })).archivedAt,
    ).toBeNull()
    await prisma.event.updateMany({
      where: { venueId: venue.id, status: 'HOLD' },
      data: { status: 'CANCELLED' },
    })
    await prisma.occupancy.deleteMany({ where: { venueId: venue.id } })
    await venuesService.archive(owner, venue.id)
  })

  it('no cambia de modo con un apartado; los buffers sí se pueden cambiar', async () => {
    const venue = await seedVenue()
    await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await expect(
      venuesService.update(owner, venue.id, { ...base, occupancyMode: 'TIME_RANGE' }),
    ).rejects.toMatchObject({ code: 'VENUE_HAS_RESERVATIONS' })
    await venuesService.update(owner, venue.id, { ...base, bufferAfterMin: 60 })
    expect((await prisma.venue.findUniqueOrThrow({ where: { id: venue.id } })).bufferAfterMin).toBe(
      60,
    )
  })

  it('archivar espera a un apartado en curso y lo ve (candado del salón)', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM venues WHERE id = $1 FOR SHARE', [venue.id])
      await holder.query(`UPDATE events SET status = 'HOLD' WHERE id = $1`, [event.id])
      const pending = venuesService.archive(owner, venue.id).then(
        () => 'ok' as const,
        (e: unknown) => e,
      )
      await waitForLockWait(observer, 1)
      await holder.query('COMMIT')
      expect(await pending).toMatchObject({ code: 'VENUE_HAS_RESERVATIONS' })
    } finally {
      await holder.end()
      await observer.end()
    }
  })

  it('apartar espera a un archivado en curso y lo ve', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM venues WHERE id = $1 FOR UPDATE', [venue.id])
      await holder.query('UPDATE venues SET archived_at = now() WHERE id = $1', [venue.id])
      const pending = holdEvent(owner, event.id, { idempotencyKey: randomUUID() }).then(
        () => 'ok' as const,
        (e: unknown) => e,
      )
      await waitForLockWait(observer, 1)
      await holder.query('COMMIT')
      expect(await pending).toMatchObject({ code: 'VALIDATION', field: 'venueId' })
    } finally {
      await holder.end()
      await observer.end()
    }
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('DRAFT')
  })

  it('un guardado que aún trae el modo anterior no lo revierte sobre un apartado', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM venues WHERE id = $1 FOR UPDATE', [venue.id])
      await holder.query(`UPDATE venues SET occupancy_mode = 'TIME_RANGE' WHERE id = $1`, [
        venue.id,
      ])
      await holder.query(`UPDATE events SET status = 'HOLD' WHERE id = $1`, [event.id])
      const pending = venuesService.update(owner, venue.id, { ...base }).then(
        () => 'ok' as const,
        (e: unknown) => e,
      )
      await waitForLockWait(observer, 1)
      await holder.query('COMMIT')
      expect(await pending).toMatchObject({ code: 'VENUE_HAS_RESERVATIONS' })
    } finally {
      await holder.end()
      await observer.end()
    }
    expect((await prisma.venue.findUniqueOrThrow({ where: { id: venue.id } })).occupancyMode).toBe(
      'TIME_RANGE',
    )
  })
})
