import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { eventsService } from '@/modules/events/service'
import { quoteEventLine, removeEventLine } from '@/usecases/quote-event-line'
import { testDatabaseUrl } from '../helpers/db'
import { owner, resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

/**
 * Un `holdEvent` en curso: otra conexión toma la fila de `events`, la pasa a HOLD y solo hace
 * COMMIT cuando `run` ya está esperando un candado. Devuelve 'ok' o el error de `run`.
 */
async function raceAgainstHold(eventId: string, run: () => Promise<unknown>): Promise<unknown> {
  const holder = new pg.Client({ connectionString: testDatabaseUrl })
  const observer = new pg.Client({ connectionString: testDatabaseUrl })
  await holder.connect()
  await observer.connect()
  try {
    await holder.query('BEGIN')
    await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [eventId])
    await holder.query(`UPDATE events SET status = 'HOLD' WHERE id = $1`, [eventId])
    const outcome = run().then(
      () => 'ok' as const,
      (e: unknown) => e,
    )
    await waitForLockWait(observer, 1)
    await holder.query('COMMIT')
    return await outcome
  } finally {
    await holder.end()
    await observer.end()
  }
}

describe('mutaciones de V1 bajo candado (C-1)', () => {
  beforeEach(resetScheduling)

  it('agregar línea contra un apartado concurrente: espera el candado y el evento sigue HOLD (no vuelve a QUOTED)', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    const pkg = await prisma.package.create({ data: { name: 'Paquete', price: 1_000_000n } })
    const outcome = await raceAgainstHold(event.id, () =>
      quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 }),
    )
    expect(outcome).toBe('ok')
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(await prisma.eventLine.count({ where: { eventId: event.id } })).toBe(1)
  })

  it('quitar línea contra un apartado concurrente: espera el candado y la anula sin cambiar el estado', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'QUOTED' })
    const line = await prisma.eventLine.create({
      data: {
        eventId: event.id,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: 500_000n,
        amount: 500_000n,
      },
    })
    const outcome = await raceAgainstHold(event.id, () => removeEventLine(owner, event.id, line.id))
    expect(outcome).toBe('ok')
    expect(
      (await prisma.eventLine.findUniqueOrThrow({ where: { id: line.id } })).removedAt,
    ).not.toBeNull()
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
  })

  it('guardar datos contra un apartado concurrente: falla y la fecha no se mueve', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    const outcome = await raceAgainstHold(event.id, () =>
      eventsService.updateNonMonetary(owner, event.id, { interestDate: '2030-03-23' }),
    )
    expect(outcome).toMatchObject({ code: 'VALIDATION' })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after).toMatchObject({ status: 'HOLD', eventDate: '2030-03-16' })
  })
})
