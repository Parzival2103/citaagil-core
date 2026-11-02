import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { paymentsQueries } from '@/modules/payments/queries'
import { reviewQueries } from '@/modules/payments/review-queries'
import { settingsService } from '@/modules/settings/service'
import { acceptPayment } from '@/usecases/accept-payment'
import { registerPayment } from '@/usecases/register-payment'
import { rejectPayment } from '@/usecases/reject-payment'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import {
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

async function heldEvent(
  venueId: string,
  eventDate: string,
  holdExpiresAt = new Date(Date.now() + 3_600_000),
) {
  const event = await seedHeldEvent(venueId, { eventDate, holdExpiresAt })
  await prisma.eventLine.create({
    data: {
      eventId: event.id,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: 1_500_000n,
      amount: 1_500_000n,
    },
  })
  return event
}
async function transfer(eventId: string, amount: string) {
  const proof = await stageTestProof(owner)
  return registerPayment(owner, eventId, {
    idempotencyKey: randomUUID(),
    amount,
    method: 'TRANSFER',
    proofId: proof.proofId,
  })
}

describe('cola de revisión (decisión 16 de V6a)', () => {
  beforeEach(async () => {
    await resetScheduling()
    // Estas pruebas razonan con el anticipo histórico del 30 % y 7 días; se fijan aquí
    // para no depender de los valores de fábrica.
    await settingsService.updateSettings(owner, {
      depositRuleType: 'PERCENT',
      depositRuleValue: '3000',
      settlementDaysBefore: 7,
      sellerMaxDiscountBps: 0,
    })
  })
  afterEach(removeTestProofFiles)

  it('lista solo lo pendiente, del más antiguo al más nuevo, con el efecto de aceptar', async () => {
    const venue = await seedVenue()
    const first = await heldEvent(venue.id, '2030-03-16')
    const second = await heldEvent(venue.id, '2030-03-17')
    const a = await transfer(first.id, '4500.00')
    const b = await transfer(second.id, '1000.00')
    await registerPayment(owner, second.id, {
      idempotencyKey: randomUUID(),
      amount: '10.00',
      method: 'CASH',
    })

    const queue = await reviewQueries.queue(owner)
    expect(queue.map((i) => i.id)).toEqual([a.paymentId, b.paymentId])
    expect(queue[0]).toMatchObject({
      eventId: first.id,
      venueName: 'Salón Jardín',
      eventDate: '2030-03-16',
      amount: 450_000n,
      method: 'TRANSFER',
      proofKind: 'IMAGE',
      registeredByName: 'Dueña',
      effect: {
        collected: 0n,
        pendingAfter: 1_050_000n,
        creditAfter: 0n,
        minDeposit: 450_000n,
        confirms: true,
        blockedMessage: null,
      },
    })
    expect(queue[1]!.effect).toMatchObject({ confirms: false, blockedMessage: null })
    expect(await reviewQueries.count(owner)).toBe(2)

    await acceptPayment(owner, a.paymentId, { idempotencyKey: randomUUID() })
    await rejectPayment(owner, b.paymentId, { idempotencyKey: randomUUID(), reason: 'No coincide' })
    expect(await reviewQueries.queue(owner)).toEqual([])
    expect(await reviewQueries.count(owner)).toBe(0)
  })

  it('avisa cuando el abono ya no se puede aceptar', async () => {
    const venue = await seedVenue()
    const cancelled = await seedEvent(venue.id, { status: 'CANCELLED', eventDate: '2030-04-01' })
    await prisma.event.update({
      where: { id: cancelled.id },
      data: { cancellationChargeAmount: 200_000n },
    })
    await prisma.payment.create({
      data: {
        eventId: cancelled.id,
        amount: 300_000n,
        method: 'OTHER',
        paidAt: new Date(),
        registeredById: 'u-owner',
        status: 'PENDING_REVIEW',
      },
    })
    const lateHold = await heldEvent(venue.id, '2030-04-02', new Date(Date.now() - 3_600_000))
    await prisma.payment.create({
      data: {
        eventId: lateHold.id,
        amount: 450_000n,
        method: 'TRANSFER',
        paidAt: new Date(),
        registeredById: 'u-owner',
        status: 'PENDING_REVIEW',
      },
    })
    const items = await reviewQueries.queue(owner)
    const byEvent = new Map(items.map((i) => [i.eventId, i]))
    expect(byEvent.get(cancelled.id)!.effect.blockedMessage).toContain('cargo pendiente')
    expect(byEvent.get(lateHold.id)!.effect.blockedMessage).toContain('Extender apartado')
    expect(byEvent.get(lateHold.id)!.effect.confirms).toBe(false)
  })

  it('CA-1: el Administrador solo ve sus salones, el filtro respeta el alcance y V no entra', async () => {
    const mine = await seedVenue({ name: 'Mi salón' })
    const theirs = await seedVenue({ name: 'Su salón' })
    const mineEvent = await heldEvent(mine.id, '2030-05-01')
    const theirEvent = await heldEvent(theirs.id, '2030-05-02')
    await transfer(mineEvent.id, '100.00')
    await transfer(theirEvent.id, '100.00')
    const admin = adminOf(mine.id)
    expect((await reviewQueries.queue(admin)).map((i) => i.eventId)).toEqual([mineEvent.id])
    expect(await reviewQueries.count(admin)).toBe(1)
    expect(await reviewQueries.queue(admin, theirs.id)).toEqual([])
    expect((await reviewQueries.queue(owner, theirs.id)).map((i) => i.eventId)).toEqual([
      theirEvent.id,
    ])
    await expect(reviewQueries.queue(sellerOf(mine.id))).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(reviewQueries.count(sellerOf(mine.id))).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('apartados vencidos con abono solo en revisión', async () => {
    const venue = await seedVenue()
    const stuck = await heldEvent(venue.id, '2030-06-01', new Date(Date.now() - 3_600_000))
    const paid = await heldEvent(venue.id, '2030-06-02', new Date(Date.now() - 3_600_000))
    const live = await heldEvent(venue.id, '2030-06-03')
    for (const e of [stuck, paid, live]) {
      await prisma.payment.create({
        data: {
          eventId: e.id,
          amount: 100_000n,
          method: 'TRANSFER',
          paidAt: new Date(),
          registeredById: 'u-owner',
          status: 'PENDING_REVIEW',
        },
      })
    }
    await prisma.payment.create({
      data: {
        eventId: paid.id,
        amount: 50_000n,
        method: 'CASH',
        paidAt: new Date(),
        registeredById: 'u-owner',
        status: 'POSTED',
      },
    })
    const rows = await reviewQueries.holdsExpiredInReview(owner)
    expect(rows.map((r) => r.eventId)).toEqual([stuck.id])
    expect(rows[0]).toMatchObject({ customerName: expect.any(String), eventDate: '2030-06-01' })
  })
})

describe('forEvent con el estado de revisión', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('trae el estado, quién revisó, si tiene comprobante y el dinero en revisión', async () => {
    const venue = await seedVenue()
    const event = await heldEvent(venue.id, '2030-07-01')
    const pendingPayment = await transfer(event.id, '1000.00')
    const rejected = await transfer(event.id, '200.00')
    await rejectPayment(owner, rejected.paymentId, {
      idempotencyKey: randomUUID(),
      reason: 'Ilegible',
    })
    const cash = await registerPayment(owner, event.id, {
      idempotencyKey: randomUUID(),
      amount: '50.00',
      method: 'CASH',
    })

    const view = await paymentsQueries.forEvent(owner, event.id)
    expect(view.money.inReview).toBe(100_000n)
    expect(view.money.balance.collected).toBe(5_000n)
    const byId = new Map(view.payments.map((p) => [p.id, p]))
    expect(byId.get(pendingPayment.paymentId)).toMatchObject({
      status: 'PENDING_REVIEW',
      review: null,
      hasProof: true,
    })
    expect(byId.get(rejected.paymentId)).toMatchObject({
      status: 'REJECTED',
      hasProof: true,
      review: { decision: 'REJECTED', reason: 'Ilegible', byName: 'Dueña' },
    })
    expect(byId.get(cash.paymentId)).toMatchObject({
      status: 'POSTED',
      review: null,
      hasProof: false,
    })
  })
})
