import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { ALL_MODULES_ON } from '@/modules/appearance/schemas'
import { adjustCommission } from '@/usecases/adjust-commission'
import { adminOf, resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

const k = () => randomUUID()

describe('adjustCommission', { concurrent: false }, () => {
  beforeEach(resetScheduling)

  it('resta comisión sin consumir base y exige motivo', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
    await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
    const result = await adjustCommission(adminOf(venue.id), event.id, {
      idempotencyKey: k(),
      beneficiaryUserId: 'u-seller',
      amount: '-100',
      reason: 'Descuento posterior al cobro',
    })
    const entry = await prisma.commissionEntry.findUniqueOrThrow({ where: { id: result.entryId } })
    expect(entry.kind).toBe('MANUAL_ADJ')
    expect(entry.amount).toBe(-10_000n)
    expect(entry.baseAmount).toBe(0n)
    expect(entry.sourceType).toBe('MANUAL')
    await expect(
      adjustCommission(adminOf(venue.id), event.id, {
        idempotencyKey: k(),
        beneficiaryUserId: 'u-owner',
        amount: '-1',
        reason: 'No comisiona aquí',
      }),
    ).rejects.toThrow(/comisiona/)
  })

  it('con el módulo de comisiones apagado no inserta', async () => {
    await prisma.settings.update({
      where: { id: 1 },
      data: { enabledModules: { ...ALL_MODULES_ON, commissions: false } },
    })
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
    await expect(
      adjustCommission(adminOf(venue.id), event.id, {
        idempotencyKey: k(),
        beneficiaryUserId: 'u-seller',
        amount: '-100',
        reason: 'No debería pasar',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Módulo apagado' })
    expect(await prisma.commissionEntry.count()).toBe(0)
  })
})
