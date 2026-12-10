import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { withPgClient } from '../helpers/db'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

async function seed(status: 'HELD' | 'REJECTED' = 'HELD') {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id, { status: 'HOLD' })
  const guarantee = await insert(event.id, status)
  return { event, guarantee }
}

function insert(eventId: string, status: 'PENDING_REVIEW' | 'HELD' | 'REJECTED') {
  return prisma.damageGuarantee.create({
    data: {
      eventId,
      amount: 100_000n,
      method: 'CASH',
      receivedAt: new Date(),
      registeredById: 'u-seller',
      status,
    },
  })
}

const settle = (guaranteeId: string, retained: bigint) =>
  prisma.damageGuaranteeSettlement.create({
    data: {
      guaranteeId,
      retainedAmount: retained,
      method: retained === 100_000n ? null : 'CASH',
      reason: retained > 0n ? 'Daño' : null,
      settledAt: new Date(),
      byId: 'u-owner',
    },
  })

describe('esquema de la garantía de daños (I-03, I-10 · CA-31 d)', () => {
  beforeEach(resetScheduling)

  it('una sola garantía viva por evento; una rechazada no estorba', async () => {
    const { event } = await seed('REJECTED')
    await insert(event.id, 'HELD')
    await expect(insert(event.id, 'PENDING_REVIEW')).rejects.toThrow(/Unique|unique/)
  })

  it('no se retiene más que el importe y solo hay una resolución vigente', async () => {
    const { guarantee } = await seed()
    await expect(settle(guarantee.id, 100_001n)).rejects.toThrow(/I-03/)
    await settle(guarantee.id, 0n)
    await expect(settle(guarantee.id, 0n)).rejects.toThrow(/Unique|unique/)
  })

  it('no se edita, no retrocede, no se borra y resuelta no se anula', async () => {
    const { guarantee } = await seed()
    await settle(guarantee.id, 0n)
    await withPgClient(async (c) => {
      const rejects = (sql: string) => expect(c.query(sql, [guarantee.id])).rejects.toThrow(/I-03/)
      await rejects('UPDATE damage_guarantees SET amount = 1 WHERE id = $1')
      await rejects(`UPDATE damage_guarantees SET status = 'PENDING_REVIEW' WHERE id = $1`)
      await rejects(`UPDATE damage_guarantees SET status = 'VOIDED' WHERE id = $1`)
      await rejects('DELETE FROM damage_guarantees WHERE id = $1')
    })
  })

  it('un comprobante no es de un abono y de una garantía a la vez', async () => {
    const { event, guarantee } = await seed()
    const payment = await prisma.payment.create({
      data: {
        eventId: event.id,
        amount: 1n,
        method: 'CASH',
        paidAt: new Date(),
        registeredById: 'u-seller',
      },
    })
    await expect(
      prisma.paymentProof.create({
        data: {
          paymentId: payment.id,
          guaranteeId: guarantee.id,
          kind: 'PDF',
          path: 'proofs/x.pdf',
          contentHash: 'h',
          bytes: 1,
          uploadedById: 'u-seller',
        },
      }),
    ).rejects.toThrow(/payment_proofs_one_owner/)
  })

  it('un recibo puede ser de una garantía sola', async () => {
    const { event, guarantee } = await seed()
    const template = await prisma.documentTemplate.findFirstOrThrow({ where: { kind: 'RECEIPT' } })
    await expect(
      prisma.issuedDocument.create({
        data: {
          kind: 'RECEIPT',
          eventId: event.id,
          guaranteeId: guarantee.id,
          templateId: template.id,
          templateVersion: template.version,
          layoutVersion: template.layoutVersion,
          dataSnapshot: {},
          folio: 'R-prueba-garantia',
          issuedById: 'u-owner',
          originalOf: `RECEIPT:${guarantee.id}`,
        },
      }),
    ).resolves.toBeTruthy()
  })
})
