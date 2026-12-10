import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadHomePending } from '@/app/(app)/(v0)/inicio/pending'
import { GET } from '@/app/api/guarantee-proofs/[guaranteeId]/route'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { addLocalDays, instantToLocal } from '@/lib/time'
import { guaranteesQueries } from '@/modules/guarantees/queries'
import { reviewQueries } from '@/modules/payments/review-queries'
import { registerPayment } from '@/usecases/register-payment'
import { settleGuarantee } from '@/usecases/settle-guarantee'
import { voidGuarantee } from '@/usecases/void-guarantee'
import { rejectGuarantee } from '@/usecases/review-guarantee'
import { guaranteeEvent, receive } from '../helpers/guarantee-seed'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import { adminOf, owner, resetScheduling, sellerOf, TZ } from '../helpers/scheduling-seed'

// CA-31 c, d, f: cola de revisión, comprobante y avisos de Inicio.
const session = vi.hoisted(() => ({ ctx: null as Ctx | null }))
vi.mock('@/lib/authz/server', () => ({
  requireCtx: async () => session.ctx,
  getCtx: async () => session.ctx,
}))

const key = () => ({ idempotencyKey: randomUUID() })
const today = () => instantToLocal(new Date(), TZ).date
const ids = (rows: { eventId: string }[]) => rows.map((r) => r.eventId)

const expire = (eventId: string) =>
  prisma.event.update({
    where: { id: eventId },
    data: { holdExpiresAt: new Date(Date.now() - 60_000) },
  })
const dated = (eventId: string, eventDate: string) =>
  prisma.event.update({ where: { id: eventId }, data: { eventDate } })

const proofOf = (guaranteeId: string) =>
  GET(new Request('http://local/'), { params: Promise.resolve({ guaranteeId }) })

beforeEach(resetScheduling)
afterEach(removeTestProofFiles)

describe('cola de revisión', () => {
  it('el envío conjunto es un solo elemento y la garantía sola, otro', async () => {
    const joint = await guaranteeEvent()
    const alone = await guaranteeEvent()
    const proof = await stageTestProof(sellerOf())
    const { paymentId } = await registerPayment(sellerOf(joint.venue.id), joint.event.id, {
      ...key(),
      amount: '4500',
      method: 'TRANSFER',
      proofId: proof.proofId,
      guaranteeAmount: '1000',
    })
    const { guaranteeId } = await receive(sellerOf(alone.venue.id), alone.event.id, {
      method: 'TRANSFER',
    })

    const queue = await reviewQueries.queue(owner)
    expect(queue).toMatchObject([
      { id: paymentId, kind: 'payment', amount: 450_000n, guaranteeAmount: 100_000n },
      { id: guaranteeId, kind: 'guarantee', amount: 100_000n },
    ])
    expect(queue[0]!.effect.pendingAfter).toBe(1_050_000n)
    expect(queue[1]!.effect).toMatchObject({
      pendingAfter: 1_500_000n,
      confirms: false,
      blockedMessage: null,
    })
    expect(await reviewQueries.count(owner)).toBe(2)
    expect(await reviewQueries.queue(adminOf('otro'))).toEqual([])
    expect(await reviewQueries.count(adminOf('otro'))).toBe(0)
  })

  it('sirve el comprobante en alcance y responde 404 fuera', async () => {
    const { venue, event } = await guaranteeEvent()
    const { guaranteeId } = await receive(sellerOf(venue.id), event.id, { method: 'TRANSFER' })
    session.ctx = adminOf(venue.id)
    expect((await proofOf(guaranteeId)).status).toBe(200)
    session.ctx = adminOf('otro')
    expect((await proofOf(guaranteeId)).status).toBe(404)
  })
})

describe('garantías por devolver', () => {
  it('incluye el evento de ayer y el cancelado futuro; excluye hoy, en revisión y resuelta', async () => {
    const make = async (eventDate: string) => {
      const { event } = await guaranteeEvent()
      const { guaranteeId } = await receive(owner, event.id)
      await dated(event.id, eventDate)
      return { eventId: event.id, guaranteeId }
    }
    const yesterday = await make(addLocalDays(today(), -1))
    const cancelled = await make(addLocalDays(today(), 20))
    await prisma.occupancy.deleteMany({ where: { eventId: cancelled.eventId } })
    await prisma.event.update({ where: { id: cancelled.eventId }, data: { status: 'CANCELLED' } })
    await make(today())
    const done = await make(addLocalDays(today(), -2))
    await settleGuarantee(owner, done.guaranteeId, { ...key(), retained: '0', method: 'CASH' })
    const pending = await guaranteeEvent()
    await receive(sellerOf(pending.venue.id), pending.event.id, { method: 'TRANSFER' })
    await dated(pending.event.id, addLocalDays(today(), -3))

    expect(ids(await guaranteesQueries.pendingReturn(owner))).toEqual([
      yesterday.eventId,
      cancelled.eventId,
    ])
    const items = await loadHomePending(owner)
    expect(items.find((i) => i.id === 'garantias-por-devolver')).toMatchObject({
      title: 'Garantías por devolver (2)',
      href: `/eventos/${yesterday.eventId}?tab=pagos`,
    })
  })
})

describe('apartado vencido con garantía', () => {
  it('lista en revisión y en custodia; excluye vigente, con abono, cerradas y otro salón', async () => {
    const inReview = await guaranteeEvent()
    await receive(sellerOf(inReview.venue.id), inReview.event.id, { method: 'TRANSFER' })
    const held = await guaranteeEvent()
    await receive(owner, held.event.id)
    const alive = await guaranteeEvent()
    await receive(owner, alive.event.id)

    const paid = await guaranteeEvent()
    await receive(owner, paid.event.id)
    await registerPayment(owner, paid.event.id, { ...key(), amount: '100', method: 'CASH' })
    const paying = await guaranteeEvent()
    await receive(owner, paying.event.id)
    const proof = await stageTestProof(owner)
    await registerPayment(owner, paying.event.id, {
      ...key(),
      amount: '100',
      method: 'TRANSFER',
      proofId: proof.proofId,
    })

    const rejected = await guaranteeEvent()
    const r = await receive(sellerOf(rejected.venue.id), rejected.event.id, { method: 'TRANSFER' })
    await rejectGuarantee(owner, r.guaranteeId, { ...key(), reason: 'No llegó' })
    const voided = await guaranteeEvent()
    const v = await receive(owner, voided.event.id)
    await voidGuarantee(owner, v.guaranteeId, { ...key(), reason: 'Mal capturada' })
    const settled = await guaranteeEvent()
    const s = await receive(owner, settled.event.id)
    await settleGuarantee(owner, s.guaranteeId, { ...key(), retained: '0', method: 'CASH' })

    for (const e of [inReview, held, paid, paying, rejected, voided, settled]) {
      await expire(e.event.id)
    }
    expect(new Set(ids(await guaranteesQueries.expiredHoldsWithOnlyGuarantee(owner)))).toEqual(
      new Set([inReview.event.id, held.event.id]),
    )
    expect(await guaranteesQueries.expiredHoldsWithOnlyGuarantee(adminOf('otro'))).toEqual([])
    const items = await loadHomePending(owner)
    expect(items.find((i) => i.id === `apartado-con-garantia:${held.event.id}`)).toMatchObject({
      title: 'Apartado vencido con garantía',
      href: `/eventos/${held.event.id}?tab=pagos`,
      tone: 'danger',
    })
  })
})
