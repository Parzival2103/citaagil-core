import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { reportsQueries } from '@/modules/reports/queries'
import { registerPayment } from '@/usecases/register-payment'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import {
  TZ,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const k = () => randomUUID()
const today = '2026-10-26'

async function line(eventId: string, amount: bigint) {
  await prisma.eventLine.create({
    data: {
      eventId,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: amount,
      amount,
    },
  })
}

async function customerName(eventId: string): Promise<string> {
  const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } })
  const customer = await prisma.customer.findUniqueOrThrow({ where: { id: event.customerId } })
  return customer.name
}

describe('reportsQueries.pendingCollection', { concurrent: false }, () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('suma el pendiente exigible a 7 y 30 días y deja fuera lo pagado, lo cotizado y lo lejano', async () => {
    const venue = await seedVenue()

    const dueToday = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-10-26' })
    await line(dueToday.id, 100_000n)

    const dayEight = await seedEvent(venue.id, { status: 'HOLD', eventDate: '2026-11-02' })
    await line(dayEight.id, 50_000n)

    const outside = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-11-25' })
    await line(outside.id, 70_000n)

    const quoted = await seedEvent(venue.id, { status: 'QUOTED', eventDate: '2026-10-27' })
    await line(quoted.id, 60_000n)

    const paid = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-10-27' })
    await line(paid.id, 80_000n)
    await registerPayment(owner, paid.id, {
      idempotencyKey: k(),
      amount: '800.00',
      method: 'CASH',
      paidOn: '2026-10-26',
    })

    const inReview = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-10-28' })
    await line(inReview.id, 90_000n)
    const proof = await stageTestProof(owner)
    const review = await registerPayment(owner, inReview.id, {
      idempotencyKey: k(),
      amount: '900.00',
      method: 'TRANSFER',
      proofId: proof.proofId,
    })
    const reviewPayment = await prisma.payment.findUniqueOrThrow({
      where: { id: review.paymentId },
    })
    expect(reviewPayment.status).toBe('PENDING_REVIEW')

    const report = await reportsQueries.pendingCollection(owner, { today, timeZone: TZ })

    expect(report.rows).toEqual([
      {
        eventId: dueToday.id,
        eventDate: '2026-10-26',
        venueName: venue.name,
        customerName: await customerName(dueToday.id),
        status: 'CONFIRMED',
        pending: 100_000n,
        withinSeven: true,
      },
      {
        eventId: inReview.id,
        eventDate: '2026-10-28',
        venueName: venue.name,
        customerName: await customerName(inReview.id),
        status: 'CONFIRMED',
        pending: 90_000n,
        withinSeven: true,
      },
      {
        eventId: dayEight.id,
        eventDate: '2026-11-02',
        venueName: venue.name,
        customerName: await customerName(dayEight.id),
        status: 'HOLD',
        pending: 50_000n,
        withinSeven: false,
      },
    ])
    expect(report.seven).toBe(190_000n)
    expect(report.thirty).toBe(240_000n)
    expect(report.seven <= report.thirty).toBe(true)
    expect(report.rows.map((row) => row.eventId)).not.toContain(outside.id)
    expect(report.rows.map((row) => row.eventId)).not.toContain(quoted.id)
    expect(report.rows.map((row) => row.eventId)).not.toContain(paid.id)

    await expect(
      reportsQueries.pendingCollection(sellerOf(venue.id), { today, timeZone: TZ }),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })
})
