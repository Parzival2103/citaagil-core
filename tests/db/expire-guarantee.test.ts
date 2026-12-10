import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { OccupancyOverlapError } from '@/modules/scheduling/service'
import { expireHoldIfDue } from '@/usecases/expire-hold'
import { withoutMoneyInPlay } from '@/usecases/expirable-holds'
import { holdEvent } from '@/usecases/hold-event'
import { rejectGuarantee } from '@/usecases/review-guarantee'
import { settleGuarantee } from '@/usecases/settle-guarantee'
import { voidGuarantee } from '@/usecases/void-guarantee'
import { guaranteeEvent, receive } from '../helpers/guarantee-seed'
import { removeTestProofFiles } from '../helpers/proofs-seed'
import { owner, resetScheduling, seedEvent } from '../helpers/scheduling-seed'

const system = systemCtx('worker:holds.expire')
const key = () => ({ idempotencyKey: randomUUID() })
const expire = (eventId: string) => expireHoldIfDue(system, eventId)
const lapse = (id: string) =>
  prisma.event.update({ where: { id }, data: { holdExpiresAt: new Date(Date.now() - 1000) } })

async function lapsed(method: 'CASH' | 'TRANSFER' = 'CASH') {
  const { venue, event } = await guaranteeEvent()
  const { guaranteeId } = await receive(owner, event.id, { method })
  await lapse(event.id)
  return { venue, event, guaranteeId }
}

beforeEach(resetScheduling)
afterEach(removeTestProofFiles)

describe('un apartado con garantía no vence (CA-31 d)', () => {
  it.each(['CASH', 'TRANSFER'] as const)('con garantía por %s no expira', async (method) => {
    const { event } = await lapsed(method)
    await expect(expire(event.id)).resolves.toEqual({ expired: false })
    await expect(withoutMoneyInPlay([event.id])).resolves.toEqual([])
  })

  it('apartar la misma fecha sigue chocando', async () => {
    const { venue } = await lapsed()
    const other = await seedEvent(venue.id, { status: 'QUOTED' })
    await expect(holdEvent(owner, other.id, { ...key(), endsNextDay: false })).rejects.toThrow(
      OccupancyOverlapError,
    )
  })

  it('rechazada, anulada o devuelta ya expira', async () => {
    const releases: [method: 'CASH' | 'TRANSFER', release: (id: string) => Promise<unknown>][] = [
      ['TRANSFER', (id) => rejectGuarantee(owner, id, { ...key(), reason: 'No llegó' })],
      ['CASH', (id) => voidGuarantee(owner, id, { ...key(), reason: 'Error de captura' })],
      ['CASH', (id) => settleGuarantee(owner, id, { ...key(), retained: '0', method: 'CASH' })],
    ]
    for (const [method, release] of releases) {
      await resetScheduling()
      const { event, guaranteeId } = await lapsed(method)
      await release(guaranteeId)
      await expect(expire(event.id)).resolves.toEqual({ expired: true })
    }
  })

  it('recibir contra vencer: o expira sin garantía, o queda con garantía y apartado', async () => {
    const { event } = await guaranteeEvent({ holdExpiresAt: new Date(Date.now() + 300) })
    await Promise.allSettled([
      receive(owner, event.id),
      new Promise((resolve) => setTimeout(resolve, 305)).then(() => expire(event.id)),
    ])
    const status = (await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status
    const guarantees = await prisma.damageGuarantee.count()
    expect([
      ['EXPIRED', 0],
      ['HOLD', 1],
      ['HOLD', 0],
    ]).toContainEqual([status, guarantees])
  })
})
