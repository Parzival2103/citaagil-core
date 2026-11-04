import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { runHoldsExpire } from '@/jobs/handlers/holds-expire'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { extendHold } from '@/usecases/extend-hold'
import {
  adminOf,
  auditOf,
  occupancyOf,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const inOneHour = () => new Date(Date.now() + 3_600_000)
const oneSecondAgo = () => new Date(Date.now() - 1_000)

describe('confirmWithoutDeposit', () => {
  beforeEach(resetScheduling)

  it('HOLD → CONFIRMED, sin vencimiento, con la misma ocupación y motivo auditado', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
    const occupancyBefore = await occupancyOf(event.id)
    await confirmWithoutDeposit(adminOf(venue.id), event.id, { reason: 'Cliente de confianza' })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.status).toBe('CONFIRMED')
    expect(after.holdExpiresAt).toBeNull()
    expect(await occupancyOf(event.id)).toEqual(occupancyBefore)
    const audit = await auditOf(event.id)
    expect(audit.map((a) => [a.action, a.reason])).toEqual([
      ['event.confirmWithoutDeposit', 'Cliente de confianza'],
    ])
    expect(await runHoldsExpire()).toEqual({ checked: 0, expired: 0 })
  })

  it('solo P/A, con motivo, en su alcance y desde HOLD', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const held = await seedHeldEvent(a.id, { holdExpiresAt: inOneHour() })
    const draft = await seedEvent(a.id, { eventDate: '2030-03-17' })
    await expect(
      confirmWithoutDeposit(sellerOf(a.id), held.id, { reason: 'quiero confirmar' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      confirmWithoutDeposit(adminOf(b.id), held.id, { reason: 'fuera de alcance' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      confirmWithoutDeposit(adminOf(a.id), held.id, { reason: '' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'reason' })
    await expect(
      confirmWithoutDeposit(adminOf(a.id), draft.id, { reason: 'no aplica' }),
    ).rejects.toMatchObject({ code: 'STATE_CHANGED' })
  })
})

describe('extendHold', () => {
  beforeEach(resetScheduling)

  it('HOLD → HOLD con nuevo vencimiento = now + holdHours; un vencido aún no barrido se salva', async () => {
    await prisma.settings.update({ where: { id: 1 }, data: { holdHours: 24 } })
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: oneSecondAgo() })
    const before = Date.now()
    const result = await extendHold(adminOf(venue.id), event.id, { reason: 'Pidió un día más' })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.status).toBe('HOLD')
    expect(after.holdExpiresAt!.getTime()).toBeGreaterThanOrEqual(before + 24 * 3_600_000)
    expect(after.holdExpiresAt!.getTime()).toBeLessThanOrEqual(Date.now() + 24 * 3_600_000)
    expect(result).toEqual({
      holdExpiresAt: after.holdExpiresAt!.toISOString(),
      payment: null,
    })
    expect(await runHoldsExpire()).toEqual({ checked: 0, expired: 0 })
    const audit = await auditOf(event.id)
    expect(audit.map((a) => [a.action, a.reason])).toEqual([
      ['event.extendHold', 'Pidió un día más'],
    ])
  })

  it('solo P/A y solo desde HOLD', async () => {
    const venue = await seedVenue()
    const held = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
    await expect(
      extendHold(sellerOf(venue.id), held.id, { reason: 'más tiempo' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await prisma.event.update({ where: { id: held.id }, data: { status: 'CONFIRMED' } })
    await expect(
      extendHold(adminOf(venue.id), held.id, { reason: 'más tiempo' }),
    ).rejects.toMatchObject({ code: 'STATE_CHANGED' })
  })
})
