import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { cancelEvent } from '@/usecases/cancel-event'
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

async function confirmedWithLines(venueId: string, amount: bigint) {
  const event = await seedEvent(venueId, { eventDate: '2030-03-16' })
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: amount, amount },
  })
  await holdEvent(owner, event.id, key())
  await confirmWithoutDeposit(owner, event.id, { reason: 'Confirmado por teléfono' })
  return event
}

describe('cancelEvent', () => {
  beforeEach(resetScheduling)

  it('DRAFT → CANCELLED con cargo 0 por defecto y motivo', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    const result = await cancelEvent(adminOf(venue.id), event.id, {
      ...key(),
      reason: 'Cliente desistió',
    })
    expect(result).toEqual({ eventId: event.id, cancellationChargeAmount: '0' })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.status).toBe('CANCELLED')
    expect(after.cancelReason).toBe('Cliente desistió')
    expect(after.cancelledAt).not.toBeNull()
    expect(after.cancellationChargeAmount).toBe(0n)
  })

  it('HOLD → CANCELLED borra la ocupación: la fecha queda libre para otro apartado', async () => {
    const venue = await seedVenue()
    const first = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await holdEvent(owner, first.id, key())
    await cancelEvent(owner, first.id, { ...key(), reason: 'Ya no viene' })
    expect(await occupancyOf(first.id)).toBeNull()
    const second = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await holdEvent(owner, second.id, key())
    expect((await prisma.event.findUniqueOrThrow({ where: { id: second.id } })).status).toBe('HOLD')
    const after = await prisma.event.findUniqueOrThrow({ where: { id: first.id } })
    expect(after.eventDate).toBe('2030-03-16')
  })

  it('CONFIRMED con cargo dentro del contratado; fuera de rango → VALIDATION', async () => {
    const venue = await seedVenue()
    const event = await confirmedWithLines(venue.id, 1_000_000n)
    await expect(
      cancelEvent(owner, event.id, {
        ...key(),
        reason: 'Cambio de planes',
        cancellationCharge: '10000.01',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'cancellationCharge' })
    await expect(
      cancelEvent(owner, event.id, {
        ...key(),
        reason: 'Cambio de planes',
        cancellationCharge: '-5',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'cancellationCharge' })
    const result = await cancelEvent(owner, event.id, {
      ...key(),
      reason: 'Cambio de planes',
      cancellationCharge: '2,500.00',
    })
    expect(result.cancellationChargeAmount).toBe('250000')
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.cancellationChargeAmount).toBe(250_000n)
    expect(await occupancyOf(event.id)).toBeNull()
  })

  it('solo P/A con motivo; un cancelado no se cancela otra vez', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    await expect(
      cancelEvent(sellerOf(venue.id), event.id, { ...key(), reason: 'cliente canceló' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(cancelEvent(owner, event.id, { ...key(), reason: '' })).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'reason',
    })
    await cancelEvent(owner, event.id, { ...key(), reason: 'cliente canceló' })
    await expect(
      cancelEvent(owner, event.id, { ...key(), reason: 'otra vez' }),
    ).rejects.toMatchObject({ code: 'STATE_CHANGED' })
  })

  it('idempotencia: misma clave y payload → un efecto; payload distinto → IDEMPOTENCY_MISMATCH', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    const input = { ...key(), reason: 'Cliente desistió' }
    const first = await cancelEvent(owner, event.id, input)
    const second = await cancelEvent(owner, event.id, input)
    expect(second).toEqual(first)
    expect((await auditOf(event.id)).filter((a) => a.action === 'event.cancel')).toHaveLength(1)
    await expect(
      cancelEvent(owner, event.id, { ...input, reason: 'Otro motivo' }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH' })
  })
})
