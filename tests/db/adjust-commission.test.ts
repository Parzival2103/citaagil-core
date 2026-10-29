import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { adjustCommission } from '@/usecases/adjust-commission'
import { adminOf, resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

const k = () => randomUUID()

describe('adjustCommission', { concurrent: false }, () => {
  beforeEach(resetScheduling)

  it('resta comisión sin consumir base y exige motivo', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
    await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
    const reason = 'Descuento posterior al cobro'
    const result = await adjustCommission(adminOf(venue.id), event.id, {
      idempotencyKey: k(),
      beneficiaryUserId: 'u-seller',
      amount: '-100',
      reason,
    })
    const entry = await prisma.commissionEntry.findUniqueOrThrow({ where: { id: result.entryId } })
    expect(entry.kind).toBe('MANUAL_ADJ')
    expect(entry.amount).toBe(-10_000n)
    expect(entry.baseAmount).toBe(0n)
    expect(entry.rateBps).toBe(1000)
    expect(entry.reason).toBe(reason)
    expect(entry.sourceType).toBe('MANUAL')

    const rejectZero = (amount: string) =>
      expect(
        adjustCommission(adminOf(venue.id), event.id, {
          idempotencyKey: k(),
          beneficiaryUserId: 'u-seller',
          amount,
          reason: 'Ajuste válido',
        }),
      ).rejects.toMatchObject({ code: 'VALIDATION', field: 'amount' })
    await rejectZero('0')
    await rejectZero('-0')

    await expect(
      adjustCommission(adminOf(venue.id), event.id, {
        idempotencyKey: k(),
        beneficiaryUserId: 'u-seller',
        amount: '-1',
        reason: 'ab',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'reason' })
    await expect(
      adjustCommission(adminOf(venue.id), event.id, {
        idempotencyKey: k(),
        beneficiaryUserId: 'u-seller',
        amount: '-1',
        reason: '',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'reason' })

    await expect(
      adjustCommission(adminOf(venue.id), event.id, {
        idempotencyKey: k(),
        beneficiaryUserId: 'u-owner',
        amount: '-1',
        reason: 'No comisiona aquí',
      }),
    ).rejects.toThrow(/comisiona/)
  })
})
