import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { addLocalDays, instantToLocal } from '@/lib/time'
import type { SettleGuaranteeInput } from '@/modules/guarantees/schemas'
import { settleGuarantee } from '@/usecases/settle-guarantee'
import { voidGuarantee } from '@/usecases/void-guarantee'
import { voidGuaranteeSettlement } from '@/usecases/void-guarantee-settlement'
import { guaranteeEvent, race, receive } from '../helpers/guarantee-seed'
import { removeTestProofFiles } from '../helpers/proofs-seed'
import { adminOf, owner, resetScheduling, sellerOf, TZ } from '../helpers/scheduling-seed'

// Mismo mecanismo que `plan-gates.test.ts`: el plan activo se cambia sin reimportar `env`.
const active = vi.hoisted(() => ({ name: 'max' as 'max' | 'starter' }))
vi.mock('@/lib/plan', async () => {
  const actual = await vi.importActual<typeof import('@/lib/plan')>('@/lib/plan')
  return {
    ...actual,
    currentPlan: () => actual.resolvePlan({ PLAN: active.name, MAX_VENUES: 5, MAX_USERS: 20 }),
  }
})

const key = () => ({ idempotencyKey: randomUUID() })
const reason = () => ({ ...key(), reason: 'Captura equivocada' })
const settle = (id: string, data: Partial<SettleGuaranteeInput> = {}, ctx = owner) =>
  settleGuarantee(ctx, id, { ...key(), retained: '0', method: 'CASH', ...data })
const settlementOf = (id: string) =>
  prisma.damageGuaranteeSettlement.findUniqueOrThrow({ where: { id } })
const today = () => instantToLocal(new Date(), TZ).date

async function held() {
  const { venue, event } = await guaranteeEvent()
  const { guaranteeId } = await receive(owner, event.id)
  return { venue, event, guaranteeId }
}

beforeEach(resetScheduling)
afterEach(async () => {
  active.name = 'max'
  await removeTestProofFiles()
})

describe('settleGuarantee (CA-31 d, f)', () => {
  it('retiene una parte con motivo sin tocar evento, cobrado ni comisión', async () => {
    const { event, guaranteeId } = await held()
    const { settlementId } = await settle(guaranteeId, { retained: '300', reason: 'Vidrio roto' })
    expect(await settlementOf(settlementId)).toMatchObject({
      retainedAmount: 30_000n,
      method: 'CASH',
      status: 'POSTED',
    })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(await prisma.payment.count()).toBe(0)
    expect(await prisma.commissionEntry.count()).toBe(0)
  })

  it('retener todo, con coma y mandando método, guarda método nulo', async () => {
    const { guaranteeId } = await held()
    const { settlementId } = await settle(guaranteeId, { retained: '1,000', reason: 'Daño total' })
    expect(await settlementOf(settlementId)).toMatchObject({
      retainedAmount: 100_000n,
      method: null,
    })
  })

  it.each([
    [{ retained: '300' }, 'reason'],
    [{ retained: '1001', reason: 'Daño' }, 'retained'],
    [{ method: undefined }, 'method'],
  ])('rechaza %o en %s', async (data, field) => {
    const { guaranteeId } = await held()
    await expect(settle(guaranteeId, data)).rejects.toMatchObject({ field })
  })

  it('en un cancelado solo se devuelve entera', async () => {
    const { event, guaranteeId } = await held()
    await prisma.occupancy.deleteMany({ where: { eventId: event.id } })
    await prisma.event.update({ where: { id: event.id }, data: { status: 'CANCELLED' } })
    await expect(settle(guaranteeId, { retained: '1', reason: 'Daño' })).rejects.toMatchObject({
      field: 'retained',
    })
    await expect(settle(guaranteeId)).resolves.toHaveProperty('settlementId')
  })

  it('la salida nunca queda antes de la entrada', async () => {
    const { guaranteeId } = await held()
    const { receivedAt } = await prisma.damageGuarantee.findUniqueOrThrow({
      where: { id: guaranteeId },
    })
    await expect(
      settle(guaranteeId, { settledOn: addLocalDays(today(), -1) }),
    ).rejects.toMatchObject({ field: 'settledOn' })
    const { settlementId } = await settle(guaranteeId, { settledOn: today() })
    expect((await settlementOf(settlementId)).settledAt >= receivedAt).toBe(true)
  })

  it('en revisión no se resuelve ni se anula', async () => {
    const { event } = await guaranteeEvent()
    const { guaranteeId } = await receive(owner, event.id, { method: 'TRANSFER' })
    await expect(settle(guaranteeId)).rejects.toMatchObject({ code: 'GUARANTEE_NOT_HELD' })
    await expect(voidGuarantee(owner, guaranteeId, reason())).rejects.toMatchObject({
      code: 'GUARANTEE_NOT_HELD',
    })
  })

  it('dos resoluciones a la vez dejan una sola', async () => {
    const { event, guaranteeId } = await held()
    const { a, b } = await race(
      event.id,
      () => settle(guaranteeId),
      () => settle(guaranteeId),
    )
    expect(a).toHaveProperty('settlementId')
    expect(b).toMatchObject({ code: 'GUARANTEE_SETTLED' })
    expect(await prisma.damageGuaranteeSettlement.count()).toBe(1)
  })

  it('anular la resolución la regresa a custodia; anular la garantía admite otra', async () => {
    const { event, guaranteeId } = await held()
    const { settlementId } = await settle(guaranteeId)
    await expect(voidGuarantee(owner, guaranteeId, reason())).rejects.toMatchObject({
      code: 'GUARANTEE_SETTLED',
    })
    await voidGuaranteeSettlement(owner, settlementId, reason())
    await expect(voidGuaranteeSettlement(owner, settlementId, reason())).rejects.toMatchObject({
      code: 'SETTLEMENT_VOIDED',
    })
    const second = await settle(guaranteeId)
    await voidGuaranteeSettlement(owner, second.settlementId, reason())
    await voidGuarantee(owner, guaranteeId, reason())
    await expect(receive(owner, event.id)).resolves.toHaveProperty('guaranteeId')
  })

  it('Vendedor no resuelve ni anula; otro salón no la encuentra; Starter sí resuelve', async () => {
    const { venue, guaranteeId } = await held()
    const seller = sellerOf(venue.id)
    await expect(settle(guaranteeId, {}, seller)).rejects.toThrow(ForbiddenError)
    await expect(voidGuarantee(seller, guaranteeId, reason())).rejects.toThrow(ForbiddenError)
    await expect(settle(guaranteeId, {}, adminOf('otro-salon'))).rejects.toThrow(NotFoundError)
    active.name = 'starter'
    const { settlementId } = await settle(guaranteeId)
    await expect(voidGuaranteeSettlement(seller, settlementId, reason())).rejects.toThrow(
      ForbiddenError,
    )
    await expect(voidGuaranteeSettlement(owner, settlementId, reason())).resolves.toBeTruthy()
  })
})
