import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runHoldsExpire } from '@/jobs/handlers/holds-expire'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { registerPayment } from '@/usecases/register-payment'
import { rejectPayment } from '@/usecases/reject-payment'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import {
  adminOf,
  auditOf,
  owner,
  resetScheduling,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const REASON = 'No coincide el monto con el comprobante'
const reject = (paymentId: string, reason = REASON, ctx = owner) =>
  rejectPayment(ctx, paymentId, { idempotencyKey: randomUUID(), reason })

async function pendingOnHeld() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
  await prisma.eventLine.create({
    data: {
      eventId: event.id,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: 1_500_000n,
      amount: 1_500_000n,
    },
  })
  const proof = await stageTestProof(owner)
  const { paymentId } = await registerPayment(owner, event.id, {
    idempotencyKey: randomUUID(),
    amount: '4500.00',
    method: 'TRANSFER',
    proofId: proof.proofId,
  })
  return { venue, event, paymentId }
}

describe('rechazar un abono pendiente (decisión 7 de V6a)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('no tiene efecto contable: sin comisión, el apartado sigue y el motivo queda guardado', async () => {
    const { event, paymentId } = await pendingOnHeld()
    expect(await reject(paymentId)).toEqual({ paymentId, eventId: event.id })
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({
      status: 'REJECTED',
    })
    expect(await prisma.paymentReview.findUniqueOrThrow({ where: { paymentId } })).toMatchObject({
      decision: 'REJECTED',
      reason: REASON,
      byId: 'u-owner',
    })
    expect(await prisma.commissionEntry.count()).toBe(0)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect((await auditOf(event.id)).map((a) => a.action)).toContain('payment.reject')
  })

  it('re-emite el recibo como «Rechazado» sin el motivo, y el original queda como versión anterior', async () => {
    const { paymentId } = await pendingOnHeld()
    await reject(paymentId)
    const docs = await prisma.issuedDocument.findMany({
      where: { paymentId, kind: 'RECEIPT' },
      orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
    })
    expect(docs).toHaveLength(2)
    const snapshot = parseSnapshot(docs[1]!.dataSnapshot)
    if (snapshot.kind !== 'RECEIPT') throw new Error('se esperaba un recibo')
    expect(snapshot.receipt.reviewStatus).toBe('REJECTED')
    expect(docs[1]!.supersedesId).toBe(docs[0]!.id)
    expect(JSON.stringify(docs[1]!.dataSnapshot)).not.toContain(REASON)
    expect(snapshot.balance.collected).toBe('0')
  })

  it('si no queda otro dinero, el apartado vuelve a poder expirar', async () => {
    const { event, paymentId } = await pendingOnHeld()
    await prisma.event.update({
      where: { id: event.id },
      data: { holdExpiresAt: new Date(Date.now() - 1_000) },
    })
    expect(await runHoldsExpire(new Date())).toEqual({ checked: 0, expired: 0 })
    await reject(paymentId)
    expect(await runHoldsExpire(new Date())).toEqual({ checked: 1, expired: 1 })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'EXPIRED',
    )
  })

  it('exige motivo, respeta el alcance y el actor de sistema no rechaza', async () => {
    const { venue, paymentId } = await pendingOnHeld()
    const other = await seedVenue({ name: 'Otro salón' })
    await expect(reject(paymentId, '  ')).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(reject(paymentId, REASON, adminOf(other.id))).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(reject(paymentId, REASON, sellerOf(venue.id))).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(reject(paymentId, REASON, systemCtx('worker:prueba'))).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe(
      'PENDING_REVIEW',
    )
  })

  it('CA-4: la misma clave devuelve lo mismo y no emite otro recibo', async () => {
    const { paymentId } = await pendingOnHeld()
    const input = { idempotencyKey: randomUUID(), reason: REASON }
    const first = await rejectPayment(owner, paymentId, input)
    expect(await rejectPayment(owner, paymentId, input)).toEqual(first)
    expect(await prisma.issuedDocument.count({ where: { paymentId, kind: 'RECEIPT' } })).toBe(2)
    await expect(
      rejectPayment(owner, paymentId, { ...input, reason: 'Otro motivo distinto' }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH' })
  })
})
