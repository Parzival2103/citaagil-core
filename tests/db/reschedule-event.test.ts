import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { computePeriod } from '@/lib/time'
import { cancelEvent } from '@/usecases/cancel-event'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { extendHold } from '@/usecases/extend-hold'
import { holdEvent } from '@/usecases/hold-event'
import { rescheduleEvent } from '@/usecases/reschedule-event'
import { testDatabaseUrl } from '../helpers/db'
import {
  adminOf,
  auditOf,
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  TZ,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const key = () => ({ idempotencyKey: randomUUID() })

async function confirmed(
  venueId: string,
  eventDate: string,
  times: { startLocal?: string; endLocal?: string } = {},
) {
  const event = await seedEvent(venueId, { eventDate })
  await holdEvent(owner, event.id, { ...key(), ...times })
  await confirmWithoutDeposit(owner, event.id, { reason: 'Confirmado por teléfono' })
  return event
}

function snapshot(eventId: string) {
  return prisma.event.findUniqueOrThrow({
    where: { id: eventId },
    select: { venueId: true, eventDate: true, startLocal: true, endLocal: true, status: true },
  })
}

describe('rescheduleEvent (CA-5)', () => {
  beforeEach(resetScheduling)

  it('(a) 2 h más tarde solapando su propio intervalo original → éxito, sin autoconflicto', async () => {
    const venue = await seedVenue({ occupancyMode: 'TIME_RANGE' })
    const event = await confirmed(venue.id, '2030-03-16', {
      startLocal: '14:00',
      endLocal: '18:00',
    })
    const result = await rescheduleEvent(owner, event.id, {
      ...key(),
      venueId: venue.id,
      eventDate: '2030-03-16',
      startLocal: '16:00',
      endLocal: '20:00',
    })
    const expected = computePeriod({
      mode: 'TIME_RANGE',
      eventDate: '2030-03-16',
      startLocal: '16:00',
      endLocal: '20:00',
      endsNextDay: false,
      timeZone: TZ,
      bufferBeforeMin: 0,
      bufferAfterMin: 0,
    })
    expect(await occupancyOf(event.id)).toEqual({ venueId: venue.id, ...expected })
    expect(await snapshot(event.id)).toMatchObject({
      startLocal: '16:00',
      endLocal: '20:00',
      status: 'CONFIRMED',
    })
    expect(result).toEqual({
      eventId: event.id,
      venueId: venue.id,
      eventDate: '2030-03-16',
      start: expected.start.toISOString(),
      end: expected.end.toISOString(),
    })
  })

  it('(b) a otro salón libre → Event.venueId y Occupancy.venue_id cambian juntos', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const event = await confirmed(a.id, '2030-03-16')
    await rescheduleEvent(owner, event.id, { ...key(), venueId: b.id, eventDate: '2030-03-23' })
    expect(await snapshot(event.id)).toMatchObject({ venueId: b.id, eventDate: '2030-03-23' })
    expect((await occupancyOf(event.id))?.venueId).toBe(b.id)
    const other = await seedEvent(a.id, { eventDate: '2030-03-16' })
    await holdEvent(owner, other.id, key())
    expect((await auditOf(event.id)).map((r) => r.action)).toContain('event.reschedule')
  })

  it('(c) a un intervalo ocupado por otra reserva → ConflictError y todo queda intacto', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'Salón B' })
    const event = await confirmed(a.id, '2030-03-16')
    const blocker = await seedEvent(b.id, { eventDate: '2030-03-23' })
    await holdEvent(owner, blocker.id, key())
    const before = { event: await snapshot(event.id), occupancy: await occupancyOf(event.id) }
    const error = await rescheduleEvent(owner, event.id, {
      ...key(),
      venueId: b.id,
      eventDate: '2030-03-23',
    }).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'OCCUPANCY_CONFLICT' })
    expect((error as Error).message).toBe('Salón B ya está ocupado el sábado 23 de marzo de 2030')
    expect({ event: await snapshot(event.id), occupancy: await occupancyOf(event.id) }).toEqual(
      before,
    )
  })

  it('(d) a un salón fuera del alcance de A → Forbidden', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const event = await confirmed(a.id, '2030-03-16')
    await expect(
      rescheduleEvent(adminOf(a.id), event.id, {
        ...key(),
        venueId: b.id,
        eventDate: '2030-03-23',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(await snapshot(event.id)).toMatchObject({ venueId: a.id, eventDate: '2030-03-16' })
  })

  it('solo HOLD o CONFIRMED', async () => {
    const venue = await seedVenue()
    const draft = await seedEvent(venue.id)
    await expect(
      rescheduleEvent(owner, draft.id, { ...key(), venueId: venue.id, eventDate: '2030-03-23' }),
    ).rejects.toMatchObject({ code: 'STATE_CHANGED' })
  })

  it('choca con un apartado vencido → lo expira en línea y reprograma (P-03)', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const event = await confirmed(a.id, '2030-03-16')
    const stale = await seedHeldEvent(b.id, {
      eventDate: '2030-03-23',
      holdExpiresAt: new Date(Date.now() - 1_000),
    })
    await rescheduleEvent(owner, event.id, { ...key(), venueId: b.id, eventDate: '2030-03-23' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: stale.id } })).status).toBe(
      'EXPIRED',
    )
    expect((await occupancyOf(event.id))?.venueId).toBe(b.id)
    expect((await auditOf(stale.id)).map((r) => r.actorLabel)).toEqual([
      'inline:event.reschedule (user:u-owner)',
    ])
  })

  it('un HOLD vencido no se reprograma: hay que extenderlo primero (D-A)', async () => {
    const venue = await seedVenue({ name: 'Jardín', occupancyMode: 'TIME_RANGE' })
    const moving = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await holdEvent(owner, moving.id, { ...key(), startLocal: '14:00', endLocal: '18:00' })
    await prisma.event.update({
      where: { id: moving.id },
      data: { holdExpiresAt: new Date(Date.now() - 1_000) },
    })
    const occupancyBefore = await occupancyOf(moving.id)
    const target = {
      venueId: venue.id,
      eventDate: '2030-03-16',
      startLocal: '16:00',
      endLocal: '20:00',
    }

    const error = await rescheduleEvent(owner, moving.id, { ...key(), ...target }).catch(
      (e: unknown) => e,
    )
    expect(error).toMatchObject({ code: 'HOLD_EXPIRED' })
    expect((error as Error).message).toBe('El apartado venció; extiéndelo primero')
    expect(await occupancyOf(moving.id)).toEqual(occupancyBefore)
    expect(await prisma.event.findUniqueOrThrow({ where: { id: moving.id } })).toMatchObject({
      status: 'HOLD',
      startLocal: '14:00',
    })

    await extendHold(owner, moving.id, { reason: 'Pidió más tiempo' })
    await rescheduleEvent(owner, moving.id, { ...key(), ...target })
    expect(await prisma.event.findUniqueOrThrow({ where: { id: moving.id } })).toMatchObject({
      status: 'HOLD',
      startLocal: '16:00',
    })
    expect((await auditOf(moving.id)).map((r) => r.action)).toEqual([
      'event.hold',
      'event.extendHold',
      'event.reschedule',
    ])
  })

  it('contra cancelación concurrente: la segunda en obtener el candado recibe STATE_CHANGED', async () => {
    const venue = await seedVenue()
    const event = await confirmed(venue.id, '2030-03-16')
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
      // Postgres atiende en orden de llegada a quienes esperan la misma fila: primero cancelar.
      const cancel = cancelEvent(owner, event.id, { ...key(), reason: 'Cliente canceló' }).then(
        () => 'ok' as const,
        (e: unknown) => e,
      )
      await waitForLockWait(observer, 1)
      const reschedule = rescheduleEvent(owner, event.id, {
        ...key(),
        venueId: venue.id,
        eventDate: '2030-03-23',
      }).then(
        () => 'ok' as const,
        (e: unknown) => e,
      )
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      expect(await cancel).toBe('ok')
      expect(await reschedule).toMatchObject({ code: 'STATE_CHANGED' })
    } finally {
      await holder.end()
      await observer.end()
    }
    expect(await snapshot(event.id)).toMatchObject({ status: 'CANCELLED', eventDate: '2030-03-16' })
    expect(await occupancyOf(event.id)).toBeNull()
  })

  it('idempotencia: misma clave y payload → un efecto; payload distinto → IDEMPOTENCY_MISMATCH', async () => {
    const venue = await seedVenue()
    const event = await confirmed(venue.id, '2030-03-16')
    const input = { ...key(), venueId: venue.id, eventDate: '2030-03-23' }
    const first = await rescheduleEvent(owner, event.id, input)
    const second = await rescheduleEvent(owner, event.id, input)
    expect(second).toEqual(first)
    expect((await auditOf(event.id)).filter((r) => r.action === 'event.reschedule')).toHaveLength(1)
    await expect(
      rescheduleEvent(owner, event.id, { ...input, eventDate: '2030-03-30' }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH' })
  })

  it('reprogramar a un día pasado se rechaza y no mueve nada (Hallazgo 22)', async () => {
    const venue = await seedVenue()
    const event = await confirmed(venue.id, '2030-03-16')
    const occupancy = await occupancyOf(event.id)
    await expect(
      rescheduleEvent(owner, event.id, { ...key(), venueId: venue.id, eventDate: '2020-01-01' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'date' })
    expect(await snapshot(event.id)).toMatchObject({ status: 'CONFIRMED', eventDate: '2030-03-16' })
    expect(await occupancyOf(event.id)).toEqual(occupancy)
  })
})
