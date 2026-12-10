import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { paymentsService } from '@/modules/payments/service'
import { receiveGuarantee } from '@/usecases/receive-guarantee'
import { acceptGuarantee, rejectGuarantee } from '@/usecases/review-guarantee'
import { guaranteeEvent, race, receive } from '../helpers/guarantee-seed'
import { removeTestProofFiles } from '../helpers/proofs-seed'
import {
  adminOf,
  auditOf,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

// Mismo mecanismo que `plan-gates.test.ts`: el plan activo se cambia sin reimportar `env`.
const active = vi.hoisted(() => ({ name: 'max' as 'max' | 'starter' }))
vi.mock('@/lib/plan', async () => {
  const actual = await vi.importActual<typeof import('@/lib/plan')>('@/lib/plan')
  return {
    ...actual,
    currentPlan: () => actual.resolvePlan({ PLAN: active.name, MAX_VENUES: 5, MAX_USERS: 20 }),
  }
})

const guaranteeOf = (id: string) => prisma.damageGuarantee.findUniqueOrThrow({ where: { id } })
const key = () => ({ idempotencyKey: randomUUID() })
const accept = (id: string, ctx = owner) => acceptGuarantee(ctx, id, key())

beforeEach(resetScheduling)
afterEach(async () => {
  active.name = 'max'
  await removeTestProofFiles()
})

describe('receiveGuarantee (D-38 · CA-31 a, d, f)', () => {
  it('en efectivo queda en custodia y no toca saldo, estado, comisión ni cliente', async () => {
    const { event } = await guaranteeEvent()
    const customerBefore = await prisma.customer.findUniqueOrThrow({
      where: { id: event.customerId },
    })
    const result = await receive(owner, event.id, { amount: '5000' })

    expect(result.pendingReview).toBeUndefined()
    expect(await guaranteeOf(result.guaranteeId)).toMatchObject({
      status: 'HELD',
      amount: 500_000n,
      paymentId: null,
    })
    expect(await withTx((tx) => paymentsService.collectedFor(tx, event.id))).toBe(0n)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(await prisma.commissionEntry.count()).toBe(0)
    expect(await prisma.systemNotification.count()).toBe(0)
    expect(
      (await prisma.customer.findUniqueOrThrow({ where: { id: event.customerId } })).pipelineStage,
    ).toBe(customerBefore.pipelineStage)
    expect((await auditOf(event.id)).map((a) => a.action)).toContain('guarantee.register')
  })

  it('una transferencia exige comprobante y queda en revisión con él', async () => {
    const { event } = await guaranteeEvent()
    await expect(
      receiveGuarantee(owner, event.id, { ...key(), amount: '1000', method: 'TRANSFER' }),
    ).rejects.toMatchObject({ field: 'proofId' })

    const result = await receive(owner, event.id, { method: 'TRANSFER' })
    expect(result.pendingReview).toBe(true)
    expect((await guaranteeOf(result.guaranteeId)).status).toBe('PENDING_REVIEW')
    expect(await prisma.paymentProof.count({ where: { guaranteeId: result.guaranteeId } })).toBe(1)
  })

  it('repetir la clave no duplica; la misma clave con otro importe se rechaza', async () => {
    const { event } = await guaranteeEvent()
    const input = { ...key(), amount: '1000', method: 'CASH' as const }
    const first = await receiveGuarantee(owner, event.id, input)
    await expect(receiveGuarantee(owner, event.id, input)).resolves.toEqual(first)
    await expect(
      receiveGuarantee(owner, event.id, { ...input, amount: '2000' }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH' })
    expect(await prisma.damageGuarantee.count()).toBe(1)
  })

  it('dos recepciones a la vez dejan una sola', async () => {
    const { event } = await guaranteeEvent()
    const { a, b } = await race(
      event.id,
      () => receive(owner, event.id),
      () => receive(owner, event.id),
    )
    expect(a).toHaveProperty('guaranteeId')
    expect(b).toMatchObject({ code: 'GUARANTEE_EXISTS' })
    expect(await prisma.damageGuarantee.count()).toBe(1)
  })

  it.each(['DRAFT', 'QUOTED', 'EXPIRED', 'CANCELLED'] as const)(
    'no se recibe en %s',
    async (status) => {
      const venue = await seedVenue()
      const event = await seedEvent(venue.id, { status })
      await expect(receive(owner, event.id)).rejects.toMatchObject({
        code: 'GUARANTEE_NOT_ALLOWED_IN_STATE',
      })
    },
  )

  it('no se recibe en un apartado vencido', async () => {
    const { event } = await guaranteeEvent({ holdExpiresAt: new Date(Date.now() - 1000) })
    await expect(receive(owner, event.id)).rejects.toMatchObject({
      code: 'GUARANTEE_NOT_ALLOWED_IN_STATE',
    })
  })

  it('Vendedor: no con fecha pasada ni en evento ajeno; Starter no recibe (CA-31 f)', async () => {
    const { venue, event } = await guaranteeEvent()
    await expect(
      receive(sellerOf(venue.id), event.id, { paidOn: '2020-01-01' }),
    ).rejects.toMatchObject({ code: 'PAID_AT_INVALID' })
    await prisma.event.update({ where: { id: event.id }, data: { sellerId: 'u-admin' } })
    await expect(receive(sellerOf(venue.id), event.id)).rejects.toThrow(NotFoundError)
    await expect(receive(adminOf('otro-salon'), event.id)).rejects.toThrow(NotFoundError)
    active.name = 'starter'
    await expect(receive(owner, event.id)).rejects.toThrow(/Tu plan no incluye/)
  })

  it('una rechazada no impide recibir otra', async () => {
    const { event } = await guaranteeEvent()
    const first = await receive(owner, event.id, { method: 'TRANSFER' })
    await rejectGuarantee(owner, first.guaranteeId, { ...key(), reason: 'No llegó' })
    expect((await guaranteeOf(first.guaranteeId)).status).toBe('REJECTED')
    await expect(receive(owner, event.id)).resolves.toHaveProperty('guaranteeId')
  })
})

describe('revisión de una garantía sola (CA-31 c, d)', () => {
  it('se puede aceptar aunque el evento ya esté cancelado', async () => {
    const { event } = await guaranteeEvent()
    const { guaranteeId } = await receive(owner, event.id, { method: 'TRANSFER' })
    await prisma.occupancy.deleteMany({ where: { eventId: event.id } })
    await prisma.event.update({ where: { id: event.id }, data: { status: 'CANCELLED' } })
    await accept(guaranteeId)
    expect((await guaranteeOf(guaranteeId)).status).toBe('HELD')
  })

  it('de dos revisores, el segundo ve quién la revisó', async () => {
    const { event } = await guaranteeEvent()
    const { guaranteeId } = await receive(owner, event.id, { method: 'TRANSFER' })
    const { a, b } = await race(
      event.id,
      () => accept(guaranteeId),
      () => accept(guaranteeId, adminOf(event.venueId)),
    )
    expect(a).toMatchObject({ guaranteeId })
    expect(b).toMatchObject({
      code: 'GUARANTEE_ALREADY_REVIEWED',
      message: 'Ya fue revisado por Dueña',
    })
  })
})
