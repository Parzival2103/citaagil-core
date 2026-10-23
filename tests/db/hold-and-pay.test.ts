import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { extendHold } from '@/usecases/extend-hold'
import { holdEvent } from '@/usecases/hold-event'
import {
  adminOf,
  auditOf,
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

// V6a: el efectivo cuenta al momento; los abonos con comprobante tienen su propia suite (register-payment-review).
const payment = (amount: string) => ({ amount, method: 'CASH' as const, reference: 'SPEI 123' })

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

describe('Apartar y abonar (D-15)', () => {
  beforeEach(resetScheduling)

  it('V aparta y abona el anticipo: ocupación, pago, confirmación y asiento en una transacción', async () => {
    const { venue, event } = await quotedEvent()
    const input = { idempotencyKey: randomUUID(), payment: payment('4500.00') }
    const result = await holdEvent(sellerOf(venue.id), event.id, input)
    expect(result.payment).toMatchObject({ confirmed: true })
    expect(result.holdExpiresAt).toBeNull()
    const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(row.status).toBe('CONFIRMED')
    expect(row.holdExpiresAt).toBeNull()
    expect(await holdEvent(sellerOf(venue.id), event.id, input)).toEqual(result)
    expect(await occupancyOf(event.id)).not.toBeNull()
    expect(await prisma.payment.count({ where: { eventId: event.id } })).toBe(1)
    expect(
      await prisma.commissionEntry.count({ where: { eventId: event.id, kind: 'ACCRUAL' } }),
    ).toBe(1)
    expect((await auditOf(event.id)).map((a) => a.action).sort()).toEqual([
      'event.confirm',
      'event.hold',
      'payment.register',
    ])
  })

  it('si el abono falla, no queda ni apartado ni pago', async () => {
    const { venue, event } = await quotedEvent()
    await expect(
      holdEvent(sellerOf(venue.id), event.id, {
        idempotencyKey: randomUUID(),
        payment: payment('0'),
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'amount' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'QUOTED',
    )
    expect(await occupancyOf(event.id)).toBeNull()
    expect(await prisma.payment.count()).toBe(0)
  })

  it('la misma clave repite el apartado con abono sin duplicar el pago', async () => {
    const { venue, event } = await quotedEvent()
    const input = { idempotencyKey: randomUUID(), payment: payment('1000.00') }
    const first = await holdEvent(sellerOf(venue.id), event.id, input)
    expect(await holdEvent(sellerOf(venue.id), event.id, input)).toEqual(first)
    expect(await prisma.payment.count()).toBe(1)
  })

  it('Re-apartar y abonar desde EXPIRED: V no; P/A con motivo', async () => {
    const { venue, event } = await quotedEvent('EXPIRED')
    await expect(
      holdEvent(sellerOf(venue.id), event.id, {
        idempotencyKey: randomUUID(),
        payment: payment('1000.00'),
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      holdEvent(adminOf(venue.id), event.id, {
        idempotencyKey: randomUUID(),
        payment: payment('1000.00'),
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'reason' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'EXPIRED',
    )
    const result = await holdEvent(adminOf(venue.id), event.id, {
      idempotencyKey: randomUUID(),
      reason: 'El cliente volvió con el anticipo',
      payment: payment('1000.00'),
    })
    expect(result.payment).toMatchObject({ confirmed: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect((await auditOf(event.id)).find((a) => a.action === 'event.hold')?.reason).toBe(
      'El cliente volvió con el anticipo',
    )
  })
})

describe('Extender y abonar (CA-3)', () => {
  beforeEach(resetScheduling)

  it('A extiende un apartado vencido y registra el abono con motivo en una transacción', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() - 1_000) })
    const input = {
      idempotencyKey: randomUUID(),
      reason: 'Pagó por transferencia',
      payment: payment('1000.00'),
    }
    const result = await extendHold(adminOf(venue.id), event.id, input)
    expect(new Date(result.holdExpiresAt!).getTime()).toBeGreaterThan(Date.now())
    expect(result.payment).toMatchObject({ confirmed: false })
    expect(await extendHold(adminOf(venue.id), event.id, input)).toEqual(result)
    expect(await prisma.payment.count()).toBe(1)
    const actions = (await auditOf(event.id)).map((a) => [a.action, a.reason])
    expect(actions).toHaveLength(2)
    expect(actions).toEqual(
      expect.arrayContaining([
        ['event.extendHold', 'Pagó por transferencia'],
        ['payment.register', null],
      ]),
    )
  })

  it('el abono que cubre el anticipo confirma y no devuelve el vencimiento borrado', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() - 1_000) })
    await prisma.eventLine.create({
      data: {
        eventId: event.id,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: 1_500_000n,
        amount: 1_500_000n,
      },
    })
    const input = {
      idempotencyKey: randomUUID(),
      reason: 'Pagó el anticipo',
      payment: payment('4500.00'),
    }
    const result = await extendHold(adminOf(venue.id), event.id, input)
    expect(result.holdExpiresAt).toBeNull()
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'CONFIRMED',
    )
    expect(await extendHold(adminOf(venue.id), event.id, input)).toEqual(result)
  })

  it('con abono exige clave; sin abono sigue como en V2', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await expect(
      extendHold(owner, event.id, { reason: 'Más tiempo', payment: payment('100.00') }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'idempotencyKey' })
    expect((await extendHold(owner, event.id, { reason: 'Más tiempo' })).payment).toBeNull()
  })

  it('CA-1: repetir la clave desde otro salón no filtra la respuesta guardada', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() - 1_000) })
    const other = await seedVenue({ name: 'Otro' })
    const input = {
      idempotencyKey: randomUUID(),
      reason: 'Pagó por transferencia',
      payment: payment('1000.00'),
    }
    const first = await extendHold(owner, event.id, input)
    await expect(extendHold(adminOf(other.id), event.id, input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    expect(await prisma.payment.count()).toBe(1)
    const stored = await prisma.idempotencyRecord.findUniqueOrThrow({
      where: { scope_key: { scope: 'event.extend', key: input.idempotencyKey } },
    })
    expect(stored.responseJson).toEqual(first)
  })
})
