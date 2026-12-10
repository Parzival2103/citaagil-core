import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { paymentsService } from '@/modules/payments/service'
import { acceptPayment } from '@/usecases/accept-payment'
import { extendHold } from '@/usecases/extend-hold'
import { holdEvent } from '@/usecases/hold-event'
import { registerPayment } from '@/usecases/register-payment'
import { rejectPayment } from '@/usecases/reject-payment'
import { reversePayment } from '@/usecases/reverse-payment'
import { settleGuarantee } from '@/usecases/settle-guarantee'
import { guaranteeEvent, race, receive } from '../helpers/guarantee-seed'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import { adminOf, owner, resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

const key = () => ({ idempotencyKey: randomUUID() })
const cash = { amount: '5000', method: 'CASH' as const, guaranteeAmount: '1000' }
const collected = (eventId: string) => withTx((tx) => paymentsService.collectedFor(tx, eventId))
const statuses = async () => ({
  payments: (await prisma.payment.findMany()).map((p) => p.status),
  guarantees: (await prisma.damageGuarantee.findMany()).map((g) => g.status),
})

async function pendingJoint(eventId: string, amount = '5000') {
  const proof = await stageTestProof(owner)
  return registerPayment(owner, eventId, {
    ...key(),
    amount,
    method: 'TRANSFER',
    proofId: proof.proofId,
    guaranteeAmount: '1000',
  })
}

async function quotedEvent(status: 'QUOTED' | 'EXPIRED' = 'QUOTED') {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id, { status })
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

beforeEach(resetScheduling)
afterEach(removeTestProofFiles)

describe('abono con garantía (CA-31 a, b)', () => {
  it('solo el abono cuenta para el cobrado, el anticipo y la comisión', async () => {
    // 30 % de 18,333.34 pasa de 5,000: la garantía no completa el anticipo.
    const { event } = await guaranteeEvent({ contracted: 1_833_334n })
    const result = await registerPayment(owner, event.id, { ...key(), ...cash })

    expect(result).toMatchObject({ confirmed: false, guaranteeId: expect.any(String) })
    expect(await collected(event.id)).toBe(500_000n)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect((await prisma.commissionEntry.findFirstOrThrow()).baseAmount).toBe(500_000n)
    expect(await prisma.damageGuarantee.findFirstOrThrow()).toMatchObject({
      paymentId: result.paymentId,
      amount: 100_000n,
      status: 'HELD',
    })
  })

  it('si la garantía falla no queda abono, recibo ni comprobante adjunto', async () => {
    const { event } = await guaranteeEvent()
    await receive(owner, event.id)
    await expect(pendingJoint(event.id)).rejects.toMatchObject({ code: 'GUARANTEE_EXISTS' })
    expect(await prisma.payment.count()).toBe(0)
    expect(await prisma.issuedDocument.count({ where: { paymentId: { not: null } } })).toBe(0)
    expect(await prisma.paymentProof.count({ where: { attachedAt: { not: null } } })).toBe(0)
  })

  it('repetir no duplica; la misma clave con otra garantía se rechaza', async () => {
    const { event } = await guaranteeEvent()
    const input = { ...key(), ...cash }
    const first = await registerPayment(owner, event.id, input)
    await expect(registerPayment(owner, event.id, input)).resolves.toEqual(first)
    await expect(
      registerPayment(owner, event.id, { ...input, guaranteeAmount: '2000' }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH' })
    expect(await statuses()).toEqual({ payments: ['POSTED'], guarantees: ['HELD'] })
  })

  it('Apartar, Extender y Re-apartar con abono crean las dos filas', async () => {
    const { event } = await quotedEvent()
    await holdEvent(owner, event.id, { ...key(), endsNextDay: false, payment: cash })
    expect(await prisma.damageGuarantee.count({ where: { eventId: event.id } })).toBe(1)

    const second = await guaranteeEvent({ holdExpiresAt: new Date(Date.now() - 1000) })
    await extendHold(owner, second.event.id, { ...key(), reason: 'Pagó', payment: cash })
    expect(await prisma.damageGuarantee.count({ where: { eventId: second.event.id } })).toBe(1)

    const third = await quotedEvent('EXPIRED')
    await holdEvent(owner, third.event.id, {
      ...key(),
      endsNextDay: false,
      reason: 'Volvió',
      payment: cash,
    })
    expect(await prisma.damageGuarantee.count({ where: { eventId: third.event.id } })).toBe(1)
  })

  it('re-apartar un vencido cuya garantía ya se resolvió falla entero', async () => {
    const { event } = await guaranteeEvent()
    const { guaranteeId } = await receive(owner, event.id)
    await settleGuarantee(owner, guaranteeId, { ...key(), retained: '0', method: 'CASH' })
    await prisma.occupancy.deleteMany({ where: { eventId: event.id } })
    await prisma.event.update({
      where: { id: event.id },
      data: { status: 'EXPIRED', holdExpiresAt: null },
    })
    await expect(
      holdEvent(owner, event.id, {
        ...key(),
        endsNextDay: false,
        reason: 'Volvió',
        payment: cash,
      }),
    ).rejects.toMatchObject({ code: 'GUARANTEE_EXISTS' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'EXPIRED',
    )
    expect(await prisma.payment.count()).toBe(0)
  })

  it('un cancelado con cargo pendiente no admite la garantía', async () => {
    const { event } = await guaranteeEvent()
    await prisma.occupancy.deleteMany({ where: { eventId: event.id } })
    await prisma.event.update({
      where: { id: event.id },
      data: { status: 'CANCELLED', cancellationChargeAmount: 1_000_000n },
    })
    await expect(registerPayment(owner, event.id, { ...key(), ...cash })).rejects.toMatchObject({
      code: 'GUARANTEE_NOT_ALLOWED_IN_STATE',
    })
    expect(await prisma.payment.count()).toBe(0)
  })

  it('anular el abono deja la garantía en custodia', async () => {
    const { event } = await guaranteeEvent()
    const { paymentId } = await registerPayment(owner, event.id, { ...key(), ...cash })
    await reversePayment(owner, paymentId, { ...key(), reason: 'Capturado dos veces' })
    expect(await statuses()).toEqual({ payments: ['REVERSED'], guarantees: ['HELD'] })
  })
})

describe('revisión conjunta (CA-31 c)', () => {
  it('aceptar mueve ambos', async () => {
    const { event } = await guaranteeEvent()
    const { paymentId } = await pendingJoint(event.id)
    expect(await statuses()).toEqual({
      payments: ['PENDING_REVIEW'],
      guarantees: ['PENDING_REVIEW'],
    })
    await acceptPayment(owner, paymentId, key())
    expect(await statuses()).toEqual({ payments: ['POSTED'], guarantees: ['HELD'] })
  })

  it('rechazar mueve ambos con el mismo motivo', async () => {
    const { event } = await guaranteeEvent()
    const { paymentId } = await pendingJoint(event.id)
    await rejectPayment(owner, paymentId, { ...key(), reason: 'No llegó' })
    expect(await statuses()).toEqual({ payments: ['REJECTED'], guarantees: ['REJECTED'] })
    expect((await prisma.damageGuaranteeReview.findFirstOrThrow()).reason).toBe('No llegó')
  })

  it('de dos revisores, el segundo ve quién lo revisó', async () => {
    const { event } = await guaranteeEvent()
    const { paymentId } = await pendingJoint(event.id)
    const { b } = await race(
      event.id,
      () => acceptPayment(owner, paymentId, key()),
      () => acceptPayment(adminOf(event.venueId), paymentId, key()),
    )
    expect(b).toMatchObject({ message: 'Ya fue revisado por Dueña' })
    expect(await prisma.damageGuaranteeReview.count()).toBe(1)
  })

  it('si el abono ya no se puede aceptar, los dos siguen pendientes', async () => {
    const { event } = await guaranteeEvent()
    const { paymentId } = await pendingJoint(event.id)
    await prisma.occupancy.deleteMany({ where: { eventId: event.id } })
    await prisma.event.update({
      where: { id: event.id },
      data: { status: 'CANCELLED', cancellationChargeAmount: 100_000n },
    })
    await expect(acceptPayment(owner, paymentId, key())).rejects.toMatchObject({
      code: 'AMOUNT_EXCEEDS_PENDING',
    })
    expect(await statuses()).toEqual({
      payments: ['PENDING_REVIEW'],
      guarantees: ['PENDING_REVIEW'],
    })
  })
})
