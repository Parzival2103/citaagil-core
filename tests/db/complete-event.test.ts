import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/lib/db'
import { runEventsComplete } from '@/jobs/handlers/events-complete'
import { completeEvent } from '@/usecases/complete-event'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { holdEvent } from '@/usecases/hold-event'
import {
  adminOf,
  auditOf,
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const key = () => ({ idempotencyKey: randomUUID() })

/** Ejecuta `fn` con el reloj en el día `date` (solo `Date`): apartar un día que ya pasó no es
 * posible a mano (Hallazgo 22), pero un evento sí llega a ser pasado cuando corre el tiempo. */
async function onDay<T>(date: string, fn: () => Promise<T>): Promise<T> {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${date}T12:00:00Z`))
  try {
    return await fn()
  } finally {
    vi.useRealTimers()
  }
}

async function confirmed(venueId: string, eventDate: string) {
  const event = await seedEvent(venueId, { eventDate })
  await onDay(eventDate, async () => {
    await holdEvent(owner, event.id, key())
    await confirmWithoutDeposit(owner, event.id, { reason: 'Confirmado por teléfono' })
  })
  return event
}

describe('completeEvent', () => {
  beforeEach(resetScheduling)

  it('manual P/A después del fin → COMPLETED y conserva la ocupación (D-17, CA-14)', async () => {
    const venue = await seedVenue()
    const event = await confirmed(venue.id, '2020-01-10')
    const occupancy = await occupancyOf(event.id)
    const result = await completeEvent(adminOf(venue.id), event.id)
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.status).toBe('COMPLETED')
    expect(after.completedAt?.toISOString()).toBe(result.completedAt)
    expect(await occupancyOf(event.id)).toEqual(occupancy)
  })

  it('CA-14: un HOLD retroactivo que pisa un evento COMPLETED recibe ConflictError', async () => {
    const venue = await seedVenue()
    const done = await confirmed(venue.id, '2020-01-10')
    await completeEvent(owner, done.id)
    const late = await seedEvent(venue.id, { eventDate: '2020-01-10' })
    await expect(onDay('2020-01-10', () => holdEvent(owner, late.id, key()))).rejects.toMatchObject(
      { code: 'OCCUPANCY_CONFLICT' },
    )
  })

  it('antes del fin → VALIDATION; V → Forbidden; HOLD → STATE_CHANGED', async () => {
    const venue = await seedVenue()
    const future = await confirmed(venue.id, '2030-03-16')
    await expect(completeEvent(owner, future.id)).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(completeEvent(sellerOf(venue.id), future.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    const held = await seedEvent(venue.id, { eventDate: '2020-01-11' })
    await onDay('2020-01-11', () => holdEvent(owner, held.id, key()))
    await expect(completeEvent(owner, held.id)).rejects.toMatchObject({ code: 'STATE_CHANGED' })
  })

  it('runEventsComplete completa los CONFIRMED ya terminados de cualquier salón como worker (CA-23)', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const pastA = await confirmed(a.id, '2020-01-10')
    const pastB = await confirmed(b.id, '2020-01-10')
    const future = await confirmed(a.id, '2030-03-16')
    expect(await runEventsComplete()).toEqual({ checked: 2, completed: 2 })
    for (const id of [pastA.id, pastB.id]) {
      expect((await prisma.event.findUniqueOrThrow({ where: { id } })).status).toBe('COMPLETED')
      const last = (await auditOf(id)).at(-1)
      expect([last?.action, last?.actorLabel]).toEqual(['event.complete', 'worker:events.complete'])
    }
    expect((await prisma.event.findUniqueOrThrow({ where: { id: future.id } })).status).toBe(
      'CONFIRMED',
    )
    expect(await runEventsComplete()).toEqual({ checked: 0, completed: 0 })
  })
})
