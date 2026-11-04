import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { systemCtx, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { acceptPayment } from '@/usecases/accept-payment'
import { expireHoldIfDue } from '@/usecases/expire-hold'
import { registerPayment } from '@/usecases/register-payment'
import { rejectPayment } from '@/usecases/reject-payment'
import { testDatabaseUrl } from '../helpers/db'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import {
  adminOf,
  auditOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const inOneHour = () => new Date(Date.now() + 3_600_000)
const accept = (ctx: Ctx, paymentId: string, key = randomUUID()) =>
  acceptPayment(ctx, paymentId, { idempotencyKey: key })

/** HOLD en un salón FULL_DAY, vendedora u-seller a 1000 bps y 30 % de anticipo. */
async function heldEvent(opts: { contracted?: bigint; holdExpiresAt?: Date } = {}) {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: opts.holdExpiresAt ?? inOneHour() })
  await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
  await prisma.eventLine.create({
    data: {
      eventId: event.id,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: opts.contracted ?? 1_500_000n,
      amount: opts.contracted ?? 1_500_000n,
    },
  })
  return { venue, event }
}

/** Registra una transferencia por el camino real y devuelve el id del abono pendiente. */
async function pending(ctx: Ctx, eventId: string, amount: string) {
  const proof = await stageTestProof(ctx)
  const result = await registerPayment(ctx, eventId, {
    idempotencyKey: randomUUID(),
    amount,
    method: 'TRANSFER',
    proofId: proof.proofId,
  })
  return result.paymentId
}

const receiptsOf = (paymentId: string) =>
  prisma.issuedDocument.findMany({
    where: { paymentId, kind: 'RECEIPT' },
    orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
  })
function reviewStatusOf(doc: { dataSnapshot: unknown }) {
  const snapshot = parseSnapshot(doc.dataSnapshot)
  if (snapshot.kind !== 'RECEIPT') throw new Error('se esperaba un recibo')
  return snapshot.receipt.reviewStatus
}

describe('aceptar un abono pendiente (decisión 6 de V6a)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('cuenta el abono, confirma por anticipo, escribe el ACCRUAL, re-emite el recibo y emite el contrato', async () => {
    const { event } = await heldEvent()
    const paymentId = await pending(owner, event.id, '4500.00')
    const registered = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })
    const result = await accept(owner, paymentId)
    expect(result).toEqual({ paymentId, eventId: event.id, confirmed: true })

    // Decisión 8: la fecha efectiva (la de caja) no cambia al aceptar.
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({
      status: 'POSTED',
      amount: 450_000n,
      paidAt: registered.paidAt,
      recordedAt: registered.recordedAt,
    })
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toMatchObject({
      status: 'CONFIRMED',
      holdExpiresAt: null,
    })
    expect(await prisma.paymentReview.findUniqueOrThrow({ where: { paymentId } })).toMatchObject({
      decision: 'ACCEPTED',
      byId: 'u-owner',
      reason: null,
    })
    expect(await prisma.commissionEntry.findMany({ where: { eventId: event.id } })).toEqual([
      expect.objectContaining({
        kind: 'ACCRUAL',
        beneficiaryUserId: 'u-seller',
        rateBps: 1000,
        baseAmount: 450_000n,
        amount: 45_000n,
        sourceType: 'PAYMENT',
        sourceId: paymentId,
      }),
    ])
    const [original, reissued] = await receiptsOf(paymentId)
    expect(reviewStatusOf(original!)).toBe('PENDING')
    expect(reviewStatusOf(reissued!)).toBe('ACCEPTED')
    expect(reissued!.supersedesId).toBe(original!.id)
    expect(reissued!.folio).not.toBe(original!.folio)
    expect(
      await prisma.issuedDocument.count({ where: { eventId: event.id, kind: 'CONTRACT' } }),
    ).toBe(1)
    expect((await auditOf(event.id)).map((a) => a.action).sort()).toEqual([
      'event.confirm',
      'payment.accept',
      'payment.register',
    ])
  })

  it('un abono por debajo del anticipo cuenta, deja el apartado y escribe su ACCRUAL', async () => {
    const { event } = await heldEvent()
    const paymentId = await pending(owner, event.id, '1000.00')
    expect(await accept(owner, paymentId)).toMatchObject({ confirmed: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(
      await prisma.commissionEntry.count({ where: { eventId: event.id, kind: 'ACCRUAL' } }),
    ).toBe(1)
  })

  it('la comisión sigue el orden de aceptación, no el de registro (decisión 6)', async () => {
    const { event } = await heldEvent({ contracted: 1_000_000n })
    const first = await pending(owner, event.id, '7000.00')
    const second = await pending(owner, event.id, '7000.00')
    await accept(owner, second)
    await accept(owner, first)
    const entry = (paymentId: string) =>
      prisma.commissionEntry.findFirstOrThrow({ where: { sourceId: paymentId, kind: 'ACCRUAL' } })
    expect(await entry(second)).toMatchObject({ baseAmount: 700_000n, amount: 70_000n })
    expect(await entry(first)).toMatchObject({ baseAmount: 300_000n, amount: 30_000n })
  })

  it('T-2: un apartado vencido solo por esperar la revisión se confirma si el abono se registró antes', async () => {
    const { event } = await heldEvent({ holdExpiresAt: new Date(Date.now() - 3_600_000) })
    const payment = await prisma.payment.create({
      data: {
        eventId: event.id,
        amount: 450_000n,
        method: 'TRANSFER',
        paidAt: new Date(),
        recordedAt: new Date(Date.now() - 2 * 3_600_000),
        registeredById: 'u-seller',
        status: 'PENDING_REVIEW',
      },
    })
    expect(await accept(owner, payment.id)).toMatchObject({ confirmed: true })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'CONFIRMED',
    )
  })

  it('T-2: si el abono se registró después del vencimiento rige §3.4 y sigue pendiente', async () => {
    const { event } = await heldEvent({ holdExpiresAt: new Date(Date.now() - 3_600_000) })
    const payment = await prisma.payment.create({
      data: {
        eventId: event.id,
        amount: 450_000n,
        method: 'TRANSFER',
        paidAt: new Date(),
        registeredById: 'u-seller',
        status: 'PENDING_REVIEW',
      },
    })
    await expect(accept(owner, payment.id)).rejects.toMatchObject({
      code: 'HOLD_EXPIRED_USE_EXTEND',
    })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe(
      'PENDING_REVIEW',
    )
    expect(await prisma.paymentReview.count()).toBe(0)
  })

  it('cancelado: no acepta por encima del cargo pendiente y el abono sigue pendiente; hasta el cargo, sí', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'CANCELLED' })
    await prisma.event.update({
      where: { id: event.id },
      data: { cancellationChargeAmount: 200_000n },
    })
    const make = (amount: bigint) =>
      prisma.payment.create({
        data: {
          eventId: event.id,
          amount,
          method: 'TRANSFER',
          paidAt: new Date(),
          registeredById: 'u-owner',
          status: 'PENDING_REVIEW',
        },
      })
    const tooMuch = await make(300_000n)
    await expect(accept(owner, tooMuch.id)).rejects.toMatchObject({
      code: 'AMOUNT_EXCEEDS_PENDING',
    })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: tooMuch.id } })).status).toBe(
      'PENDING_REVIEW',
    )
    const exact = await make(200_000n)
    expect(await accept(owner, exact.id)).toMatchObject({ confirmed: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'CANCELLED',
    )
  })

  it('CA-1 y CA-23: otro salón, el Vendedor y el sistema reciben Forbidden y nada cambia', async () => {
    const { venue, event } = await heldEvent()
    const other = await seedVenue({ name: 'Otro salón' })
    const paymentId = await pending(owner, event.id, '4500.00')
    await expect(accept(adminOf(other.id), paymentId)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(accept(sellerOf(venue.id), paymentId)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(accept(systemCtx('worker:holds.expire'), paymentId)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe(
      'PENDING_REVIEW',
    )
    expect(await prisma.paymentReview.count()).toBe(0)
  })

  it('decisión 10: quien registró el abono y es Administrador también lo acepta', async () => {
    const { venue, event } = await heldEvent()
    const admin = adminOf(venue.id)
    const paymentId = await pending(admin, event.id, '4500.00')
    expect(await accept(admin, paymentId)).toMatchObject({ confirmed: true })
    expect(await prisma.paymentReview.findUniqueOrThrow({ where: { paymentId } })).toMatchObject({
      byId: 'u-admin',
    })
  })

  it('CA-4: misma clave → la misma respuesta y un solo recibo nuevo; otra clave → ya revisado', async () => {
    const { event } = await heldEvent()
    const paymentId = await pending(owner, event.id, '1000.00')
    const key = randomUUID()
    const first = await accept(owner, paymentId, key)
    expect(await accept(owner, paymentId, key)).toEqual(first)
    expect(await receiptsOf(paymentId)).toHaveLength(2)
    await expect(accept(owner, paymentId)).rejects.toMatchObject({
      code: 'PAYMENT_ALREADY_REVIEWED',
      message: 'Ya fue revisado por Dueña',
    })
    await expect(
      rejectPayment(owner, paymentId, { idempotencyKey: randomUUID(), reason: 'Llegó tarde' }),
    ).rejects.toMatchObject({ code: 'PAYMENT_ALREADY_REVIEWED' })
  })

  it('un abono ya cobrado (de antes de V6a, sin revisión) no se puede aceptar', async () => {
    const { event } = await heldEvent()
    const { paymentId } = await registerPayment(owner, event.id, {
      idempotencyKey: randomUUID(),
      amount: '100.00',
      method: 'CASH',
    })
    await expect(accept(owner, paymentId)).rejects.toMatchObject({
      code: 'PAYMENT_ALREADY_REVIEWED',
      message: 'Este abono ya no está en revisión',
    })
  })
})

describe('carreras de la revisión (CA-16)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  /** Toma el candado del evento en otra conexión, suelta las dos operaciones y las deja competir. */
  async function race<A, B>(
    eventId: string,
    first: () => Promise<A>,
    second: () => Promise<B>,
  ): Promise<{ a: A | unknown; b: B | unknown }> {
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [eventId])
      const a = first().catch((e: unknown) => e)
      await waitForLockWait(observer, 1)
      const b = second().catch((e: unknown) => e)
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      return { a: await a, b: await b }
    } finally {
      await holder.end()
      await observer.end()
    }
  }

  it('aceptar contra rechazar: gana el primero en tomar el candado; el otro ve ya revisado', async () => {
    const { event } = await heldEvent()
    const paymentId = await pending(owner, event.id, '4500.00')
    const { a, b } = await race(
      event.id,
      () => accept(owner, paymentId),
      () =>
        rejectPayment(owner, paymentId, { idempotencyKey: randomUUID(), reason: 'No coincide' }),
    )
    expect(a).toMatchObject({ confirmed: true })
    expect(b).toMatchObject({ code: 'PAYMENT_ALREADY_REVIEWED' })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe(
      'POSTED',
    )
    expect(await prisma.paymentReview.count()).toBe(1)
    expect(await prisma.commissionEntry.count({ where: { kind: 'ACCRUAL' } })).toBe(1)
  })

  it('dos aceptaciones con claves distintas: un solo ACCRUAL y un solo recibo nuevo', async () => {
    const { event } = await heldEvent()
    const paymentId = await pending(owner, event.id, '4500.00')
    const { a, b } = await race(
      event.id,
      () => accept(owner, paymentId),
      () => accept(adminOf(event.venueId), paymentId),
    )
    expect(a).toMatchObject({ confirmed: true })
    expect(b).toMatchObject({
      code: 'PAYMENT_ALREADY_REVIEWED',
      message: 'Ya fue revisado por Dueña',
    })
    expect(await prisma.commissionEntry.count({ where: { kind: 'ACCRUAL' } })).toBe(1)
    expect(await receiptsOf(paymentId)).toHaveLength(2)
  })

  it('aceptar contra expirar: el apartado se confirma y la expiración ve el cambio', async () => {
    const { event } = await heldEvent({ holdExpiresAt: new Date(Date.now() - 3_600_000) })
    const payment = await prisma.payment.create({
      data: {
        eventId: event.id,
        amount: 450_000n,
        method: 'TRANSFER',
        paidAt: new Date(),
        recordedAt: new Date(Date.now() - 2 * 3_600_000),
        registeredById: 'u-seller',
        status: 'PENDING_REVIEW',
      },
    })
    const { a, b } = await race(
      event.id,
      () => accept(owner, payment.id),
      () => expireHoldIfDue(systemCtx('worker:holds.expire'), event.id),
    )
    expect(a).toMatchObject({ confirmed: true })
    expect(b).toEqual({ expired: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'CONFIRMED',
    )
  })
})
