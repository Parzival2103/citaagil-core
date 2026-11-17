import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { cancelEvent } from '@/usecases/cancel-event'
import { registerPayment } from '@/usecases/register-payment'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import {
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  TZ,
} from '../helpers/scheduling-seed'

const key = () => ({ idempotencyKey: randomUUID() })
const stageOf = async (customerId: string) =>
  (await prisma.customer.findUniqueOrThrow({ where: { id: customerId } })).pipelineStage

async function heldEvent() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  await prisma.eventLine.create({
    data: {
      eventId: event.id,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: 1_500_000n,
      amount: 1_500_000n,
    },
  })
  return { venue, event }
}

/** Otro evento del mismo cliente, en el estado dado, con un abono opcional en el estado dado. */
async function otherEvent(
  base: { customerId: string; venueId: string },
  status: 'CONFIRMED' | 'QUOTED',
  payment?: 'POSTED' | 'REJECTED',
) {
  const event = await prisma.event.create({
    data: {
      customerId: base.customerId,
      venueId: base.venueId,
      sellerId: 'u-seller',
      commissionRateBps: 0,
      status,
      eventDate: '2030-06-15',
      timeZone: TZ,
    },
  })
  if (payment) {
    await prisma.payment.create({
      data: {
        eventId: event.id,
        amount: 100_000n,
        method: 'CASH',
        paidAt: new Date(),
        registeredById: 'u-owner',
        status: payment,
      },
    })
  }
  return event
}

describe('etapa del cliente sigue a sus abonos y cancelaciones (D-13, 2026-11-15)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('registrar un abono en efectivo deja al cliente en GANADO', async () => {
    const { event } = await heldEvent()
    expect(await stageOf(event.customerId)).toBe('CONTACTADO')
    await registerPayment(owner, event.id, { ...key(), amount: '1000.00', method: 'CASH' })
    expect(await stageOf(event.customerId)).toBe('GANADO')
  })

  it('una transferencia (PENDING_REVIEW) también cuenta al registrarse', async () => {
    const { event } = await heldEvent()
    const proof = await stageTestProof(owner)
    const result = await registerPayment(owner, event.id, {
      ...key(),
      amount: '1000.00',
      method: 'TRANSFER',
      proofId: proof.proofId,
    })
    expect(result).toMatchObject({ pendingReview: true })
    expect(await stageOf(event.customerId)).toBe('GANADO')
  })

  it('cancelar el único evento del cliente lo deja en PERDIDO', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    await cancelEvent(owner, event.id, { ...key(), reason: 'Ya no lo quiere' })
    expect(await stageOf(event.customerId)).toBe('PERDIDO')
  })

  it('cancelar un evento con otro vivo y con abono vigente conserva GANADO', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    await prisma.customer.update({
      where: { id: event.customerId },
      data: { pipelineStage: 'GANADO' },
    })
    await otherEvent({ customerId: event.customerId, venueId: venue.id }, 'CONFIRMED', 'POSTED')
    await cancelEvent(owner, event.id, { ...key(), reason: 'Cambió de fecha' })
    expect(await stageOf(event.customerId)).toBe('GANADO')
  })

  it('si el otro evento vivo solo tiene un abono RECHAZADO, queda en PERDIDO', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    await prisma.customer.update({
      where: { id: event.customerId },
      data: { pipelineStage: 'GANADO' },
    })
    await otherEvent({ customerId: event.customerId, venueId: venue.id }, 'QUOTED', 'REJECTED')
    await cancelEvent(owner, event.id, { ...key(), reason: 'Cambió de fecha' })
    expect(await stageOf(event.customerId)).toBe('PERDIDO')
  })
})
