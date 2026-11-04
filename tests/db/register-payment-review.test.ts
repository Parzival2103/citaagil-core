import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { paymentsService } from '@/modules/payments/service'
import { buildStatementSnapshot } from '@/usecases/document-snapshot'
import { extendHold } from '@/usecases/extend-hold'
import { holdEvent } from '@/usecases/hold-event'
import { registerPayment } from '@/usecases/register-payment'
import { registerRefund } from '@/usecases/register-refund'
import { reversePayment } from '@/usecases/reverse-payment'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import {
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const inOneHour = () => new Date(Date.now() + 3_600_000)
const withProof = (method: 'TRANSFER' | 'OTHER', amount: string, proofId: string) => ({
  idempotencyKey: randomUUID(),
  amount,
  method,
  proofId,
})
const cash = (amount: string, extra: Record<string, unknown> = {}) => ({
  idempotencyKey: randomUUID(),
  amount,
  method: 'CASH' as const,
  ...extra,
})

/** HOLD vigente, vendedora u-seller a 1000 bps, contratado 15 000.00 (30 % = 4 500.00). */
async function heldEvent() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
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
  return { venue, event }
}

async function receiptReviewStatus(paymentId: string) {
  const doc = await prisma.issuedDocument.findFirstOrThrow({
    where: { paymentId, kind: 'RECEIPT' },
  })
  const snapshot = parseSnapshot(doc.dataSnapshot)
  if (snapshot.kind !== 'RECEIPT') throw new Error('se esperaba un recibo')
  return { reviewStatus: snapshot.receipt.reviewStatus, methodLabel: snapshot.receipt.methodLabel }
}

describe('registrar un abono pendiente de revisión (D-27, decisiones 2, 3, 11 y 13)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('una transferencia con comprobante nace PENDING_REVIEW: no cobra, no confirma, sin comisión, recibo «Pendiente»', async () => {
    const { event } = await heldEvent()
    const proof = await stageTestProof(owner)
    const result = await registerPayment(
      owner,
      event.id,
      withProof('TRANSFER', '4500.00', proof.proofId),
    )
    expect(result).toEqual({ paymentId: expect.any(String), confirmed: false, pendingReview: true })
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: result.paymentId },
      include: { proof: true },
    })
    expect(payment).toMatchObject({
      status: 'PENDING_REVIEW',
      method: 'TRANSFER',
      amount: 450_000n,
    })
    expect(payment.proof?.id).toBe(proof.proofId)
    expect(payment.proof?.attachedAt).toBeInstanceOf(Date)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(await prisma.commissionEntry.count({ where: { eventId: event.id } })).toBe(0)
    expect(await withTx((tx) => paymentsService.collectedFor(tx, event.id))).toBe(0n)
    expect(await receiptReviewStatus(result.paymentId)).toMatchObject({ reviewStatus: 'PENDING' })
  })

  it('«Depósito u otro» también nace pendiente y el recibo lo rotula así', async () => {
    const { event } = await heldEvent()
    const proof = await stageTestProof(owner)
    const result = await registerPayment(
      owner,
      event.id,
      withProof('OTHER', '100.00', proof.proofId),
    )
    expect(result).toMatchObject({ pendingReview: true })
    expect(await receiptReviewStatus(result.paymentId)).toEqual({
      reviewStatus: 'PENDING',
      methodLabel: 'Depósito u otro',
    })
  })

  it('el efectivo nace POSTED con su comisión, el recibo «Aceptado», y un proofId enviado se ignora', async () => {
    const { event } = await heldEvent()
    const proof = await stageTestProof(owner)
    const result = await registerPayment(
      owner,
      event.id,
      cash('1000.00', { proofId: proof.proofId }),
    )
    expect(result).toEqual({ paymentId: expect.any(String), confirmed: false })
    expect(
      (await prisma.payment.findUniqueOrThrow({ where: { id: result.paymentId } })).status,
    ).toBe('POSTED')
    expect(
      await prisma.commissionEntry.count({ where: { eventId: event.id, kind: 'ACCRUAL' } }),
    ).toBe(1)
    expect(
      (await prisma.paymentProof.findUniqueOrThrow({ where: { id: proof.proofId } })).paymentId,
    ).toBeNull()
    expect(await receiptReviewStatus(result.paymentId)).toMatchObject({ reviewStatus: 'ACCEPTED' })
  })

  it('sin comprobante, una transferencia se rechaza y no deja nada', async () => {
    const { event } = await heldEvent()
    await expect(
      registerPayment(owner, event.id, {
        idempotencyKey: randomUUID(),
        amount: '100.00',
        method: 'TRANSFER',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'proofId' })
    expect(await prisma.payment.count()).toBe(0)
    expect(await prisma.issuedDocument.count()).toBe(0)
  })

  it('el comprobante de otra persona no se adjunta y nada queda a medias', async () => {
    const { venue, event } = await heldEvent()
    const proof = await stageTestProof(owner)
    await expect(
      registerPayment(sellerOf(venue.id), event.id, withProof('TRANSFER', '100.00', proof.proofId)),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'proofId' })
    expect(await prisma.payment.count()).toBe(0)
    expect(
      (await prisma.paymentProof.findUniqueOrThrow({ where: { id: proof.proofId } })).paymentId,
    ).toBeNull()
  })

  it('un comprobante no se adjunta a dos abonos', async () => {
    const { event } = await heldEvent()
    const proof = await stageTestProof(owner)
    await registerPayment(owner, event.id, withProof('TRANSFER', '100.00', proof.proofId))
    await expect(
      registerPayment(owner, event.id, withProof('TRANSFER', '200.00', proof.proofId)),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'proofId' })
    expect(await prisma.payment.count()).toBe(1)
  })

  it('CA-4: misma clave y mismo proofId → la misma respuesta y un solo abono', async () => {
    const { event } = await heldEvent()
    const proof = await stageTestProof(owner)
    const input = withProof('TRANSFER', '4500.00', proof.proofId)
    const first = await registerPayment(owner, event.id, input)
    expect(await registerPayment(owner, event.id, input)).toEqual(first)
    expect(await prisma.payment.count()).toBe(1)
    expect(await prisma.issuedDocument.count({ where: { kind: 'RECEIPT' } })).toBe(1)
  })

  it('CA-4: misma clave y otro proofId → IDEMPOTENCY_MISMATCH y el segundo comprobante queda en espera', async () => {
    const { event } = await heldEvent()
    const proof = await stageTestProof(owner)
    const other = await stageTestProof(owner)
    const input = withProof('TRANSFER', '4500.00', proof.proofId)
    await registerPayment(owner, event.id, input)
    await expect(
      registerPayment(owner, event.id, { ...input, proofId: other.proofId }),
    ).rejects.toMatchObject({
      code: 'IDEMPOTENCY_MISMATCH',
    })
    expect(await prisma.payment.count()).toBe(1)
    expect(
      (await prisma.paymentProof.findUniqueOrThrow({ where: { id: other.proofId } })).paymentId,
    ).toBeNull()
  })

  it('«Apartar y abonar» con transferencia aparta, deja el abono pendiente y no confirma', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'QUOTED' })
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
    const result = await holdEvent(owner, event.id, {
      idempotencyKey: randomUUID(),
      payment: { amount: '4500.00', method: 'TRANSFER', proofId: proof.proofId },
    })
    expect(result.payment).toMatchObject({ confirmed: false, pendingReview: true })
    expect(result.holdExpiresAt).not.toBeNull()
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(await prisma.commissionEntry.count({ where: { eventId: event.id } })).toBe(0)
    expect(await withTx((tx) => paymentsService.collectedFor(tx, event.id))).toBe(0n)
  })

  it('«Extender y abonar» con transferencia extiende, deja el abono pendiente, sin comisión ni cobrado', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() - 1_000) })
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
    const result = await extendHold(owner, event.id, {
      reason: 'Mandó la transferencia',
      idempotencyKey: randomUUID(),
      payment: { amount: '4500.00', method: 'TRANSFER', proofId: proof.proofId },
    })
    expect(result.payment).toMatchObject({ confirmed: false, pendingReview: true })
    expect(new Date(result.holdExpiresAt!).getTime()).toBeGreaterThan(Date.now())
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toMatchObject({
      status: 'HOLD',
      holdExpiresAt: new Date(result.holdExpiresAt!),
    })
    expect(
      (await prisma.payment.findUniqueOrThrow({ where: { id: result.payment!.paymentId } })).status,
    ).toBe('PENDING_REVIEW')
    expect(await prisma.commissionEntry.count({ where: { eventId: event.id } })).toBe(0)
    expect(await withTx((tx) => paymentsService.collectedFor(tx, event.id))).toBe(0n)
  })

  it('con cobrado previo, un abono pendiente que alcanzaría el anticipo no confirma: sigue en HOLD', async () => {
    const { event } = await heldEvent()
    await registerPayment(owner, event.id, cash('100.00'))
    const proof = await stageTestProof(owner)
    const result = await registerPayment(
      owner,
      event.id,
      withProof('TRANSFER', '4400.00', proof.proofId),
    )
    expect(result).toMatchObject({ confirmed: false, pendingReview: true })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(await withTx((tx) => paymentsService.collectedFor(tx, event.id))).toBe(10_000n)
    expect(
      await prisma.commissionEntry.count({ where: { eventId: event.id, kind: 'ACCRUAL' } }),
    ).toBe(1)
  })

  it('un abono pendiente no se anula ni se devuelve (decisión: se rechaza)', async () => {
    const { event } = await heldEvent()
    const proof = await stageTestProof(owner)
    const { paymentId } = await registerPayment(
      owner,
      event.id,
      withProof('TRANSFER', '100.00', proof.proofId),
    )
    await expect(
      reversePayment(owner, paymentId, {
        idempotencyKey: randomUUID(),
        reason: 'Error de captura',
      }),
    ).rejects.toMatchObject({ code: 'PAYMENT_PENDING_REVIEW' })
    await expect(
      registerRefund(owner, paymentId, {
        idempotencyKey: randomUUID(),
        amount: '1.00',
        method: 'CASH',
        reason: 'Prueba',
      }),
    ).rejects.toMatchObject({ code: 'PAYMENT_PENDING_REVIEW' })
    await prisma.payment.update({ where: { id: paymentId }, data: { status: 'REJECTED' } })
    await expect(
      reversePayment(owner, paymentId, {
        idempotencyKey: randomUUID(),
        reason: 'Error de captura',
      }),
    ).rejects.toMatchObject({ code: 'PAYMENT_REJECTED' })
    await expect(
      registerRefund(owner, paymentId, {
        idempotencyKey: randomUUID(),
        amount: '1.00',
        method: 'CASH',
        reason: 'Prueba',
      }),
    ).rejects.toMatchObject({ code: 'PAYMENT_REJECTED' })
  })

  it('T-3: el estado de cuenta no incluye abonos pendientes ni rechazados y sigue cuadrando con el cobrado', async () => {
    const { event } = await heldEvent()
    await registerPayment(owner, event.id, cash('200.00'))
    const proof = await stageTestProof(owner)
    const pending = await registerPayment(
      owner,
      event.id,
      withProof('TRANSFER', '100.00', proof.proofId),
    )
    const statement = () => withTx((tx) => buildStatementSnapshot(tx, event.id, new Date()))

    let snapshot = await statement()
    expect(snapshot.movements).toHaveLength(1)
    expect(snapshot.balance.collected).toBe('20000')

    await prisma.payment.update({ where: { id: pending.paymentId }, data: { status: 'REJECTED' } })
    snapshot = await statement()
    expect(snapshot.movements).toHaveLength(1)
    expect(snapshot.movements.reduce((sum, m) => sum + BigInt(m.amount), 0n)).toBe(20_000n)
  })
})
