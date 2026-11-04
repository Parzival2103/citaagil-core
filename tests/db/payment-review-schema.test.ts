import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { withPgClient } from '../helpers/db'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

async function seedPayment(status: 'PENDING_REVIEW' | 'POSTED' = 'PENDING_REVIEW') {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id, { status: 'HOLD' })
  const payment = await prisma.payment.create({
    data: {
      eventId: event.id,
      amount: 100_000n,
      method: 'TRANSFER',
      paidAt: new Date(),
      registeredById: 'u-seller',
      status,
    },
  })
  return { event, payment }
}

describe('esquema de revisión de abonos (I-03, I-10)', () => {
  beforeEach(resetScheduling)

  it('un abono pendiente pasa a POSTED y de ahí solo a REVERSED', async () => {
    const { payment } = await seedPayment()
    await withPgClient(async (c) => {
      await c.query(`UPDATE payments SET status = 'POSTED' WHERE id = $1`, [payment.id])
      await expect(
        c.query(`UPDATE payments SET status = 'PENDING_REVIEW' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
      await c.query(`UPDATE payments SET status = 'REVERSED' WHERE id = $1`, [payment.id])
      await expect(
        c.query(`UPDATE payments SET status = 'POSTED' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
    })
  })

  it('un abono pendiente pasa a REJECTED y REJECTED es terminal', async () => {
    const { payment } = await seedPayment()
    await withPgClient(async (c) => {
      await c.query(`UPDATE payments SET status = 'REJECTED' WHERE id = $1`, [payment.id])
      await expect(
        c.query(`UPDATE payments SET status = 'POSTED' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
      await expect(
        c.query(`UPDATE payments SET status = 'PENDING_REVIEW' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
      await expect(
        c.query(`UPDATE payments SET status = 'REVERSED' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
    })
  })

  it('un abono ya registrado no vuelve a revisión, y importe, método y fecha no se editan', async () => {
    const { payment } = await seedPayment('POSTED')
    await withPgClient(async (c) => {
      await expect(
        c.query(`UPDATE payments SET status = 'PENDING_REVIEW' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
      await expect(
        c.query('UPDATE payments SET amount = 1 WHERE id = $1', [payment.id]),
      ).rejects.toThrow(/I-03/)
      await expect(
        c.query(`UPDATE payments SET method = 'CASH' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
      await expect(c.query('DELETE FROM payments WHERE id = $1', [payment.id])).rejects.toThrow(
        /I-03/,
      )
    })
  })

  it('la revisión es un hecho: único por abono, inmutable, y el rechazo exige motivo', async () => {
    const { payment } = await seedPayment()
    await expect(
      prisma.paymentReview.create({
        data: { paymentId: payment.id, decision: 'REJECTED', byId: 'u-owner' },
      }),
    ).rejects.toThrow()
    await expect(
      prisma.paymentReview.create({
        data: { paymentId: payment.id, decision: 'REJECTED', reason: '  ', byId: 'u-owner' },
      }),
    ).rejects.toThrow()
    const review = await prisma.paymentReview.create({
      data: { paymentId: payment.id, decision: 'REJECTED', reason: 'No coincide', byId: 'u-owner' },
    })
    await expect(
      prisma.paymentReview.create({
        data: { paymentId: payment.id, decision: 'ACCEPTED', byId: 'u-owner' },
      }),
    ).rejects.toThrow()
    await withPgClient(async (c) => {
      await expect(
        c.query(`UPDATE payment_reviews SET reason = 'otro' WHERE id = $1`, [review.id]),
      ).rejects.toThrow(/I-03/)
      await expect(
        c.query('DELETE FROM payment_reviews WHERE id = $1', [review.id]),
      ).rejects.toThrow(/I-03/)
    })
  })

  it('un comprobante en espera se adjunta una sola vez y, adjunto, no se borra ni se edita', async () => {
    const { payment } = await seedPayment()
    const proof = await prisma.paymentProof.create({
      data: {
        kind: 'IMAGE',
        path: 'proofs/p1.jpg',
        contentHash: 'abc',
        bytes: 10,
        uploadedById: 'u-seller',
      },
    })
    const other = await prisma.paymentProof.create({
      data: {
        kind: 'PDF',
        path: 'proofs/p2.pdf',
        contentHash: 'def',
        bytes: 10,
        uploadedById: 'u-seller',
      },
    })
    await withPgClient(async (c) => {
      await c.query('DELETE FROM payment_proofs WHERE id = $1', [other.id])
      await c.query(
        `UPDATE payment_proofs SET payment_id = $2, attached_at = now() WHERE id = $1`,
        [proof.id, payment.id],
      )
      await expect(
        c.query(`UPDATE payment_proofs SET payment_id = NULL WHERE id = $1`, [proof.id]),
      ).rejects.toThrow(/I-10/)
      await expect(
        c.query(`UPDATE payment_proofs SET path = 'otro' WHERE id = $1`, [proof.id]),
      ).rejects.toThrow(/I-10/)
      await expect(c.query('DELETE FROM payment_proofs WHERE id = $1', [proof.id])).rejects.toThrow(
        /I-10/,
      )
    })
    await expect(
      prisma.paymentProof.create({
        data: {
          paymentId: payment.id,
          kind: 'IMAGE',
          path: 'proofs/p3.jpg',
          contentHash: 'ghi',
          bytes: 10,
          uploadedById: 'u-seller',
        },
      }),
    ).rejects.toThrow()
    await expect(
      prisma.paymentProof.create({
        data: {
          kind: 'IMAGE',
          path: 'proofs/p4.jpg',
          contentHash: 'j',
          bytes: 0,
          uploadedById: 'u-seller',
        },
      }),
    ).rejects.toThrow()
  })
})
