import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { quoteEventLine, removeEventLine } from '@/usecases/quote-event-line'
import { registerPayment } from '@/usecases/register-payment'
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

async function held() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  const base = await prisma.eventLine.create({
    data: {
      eventId: event.id,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: 1_500_000n,
      amount: 1_500_000n,
    },
  })
  const pkg = await prisma.package.create({ data: { name: 'Mesa de dulces', price: 200_000n } })
  return { venue, event, base, pkg }
}

describe('cambio de líneas según §4.3', () => {
  beforeEach(resetScheduling)

  it('HOLD sin pagos: V agrega de catálogo sin motivo; el estado no cambia', async () => {
    const { venue, event, pkg } = await held()
    await quoteEventLine(sellerOf(venue.id), event.id, {
      kind: 'PACKAGE',
      sourceId: pkg.id,
      quantity: 1,
    })
    expect(await prisma.eventLine.count({ where: { eventId: event.id, removedAt: null } })).toBe(2)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
  })

  it('HOLD con abono: V agrega del catálogo y no quita, ni descuenta (EVT-RN-14)', async () => {
    const { venue, event, pkg, base } = await held()
    await registerPayment(owner, event.id, {
      idempotencyKey: randomUUID(),
      amount: '1000.00',
      method: 'CASH',
    })
    const seller = sellerOf(venue.id)
    await quoteEventLine(seller, event.id, {
      kind: 'PACKAGE',
      sourceId: pkg.id,
      quantity: 1,
    })
    await expect(
      quoteEventLine(seller, event.id, { kind: 'DISCOUNT', description: 'Promo', amount: '10.00' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      quoteEventLine(seller, event.id, {
        kind: 'BASE',
        description: 'Extra',
        unitAmount: '10.00',
        quantity: 1,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      removeEventLine(seller, event.id, base.id, { reason: 'Lo pidió el cliente' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(await prisma.eventLine.count({ where: { eventId: event.id, removedAt: null } })).toBe(2)
  })

  it('HOLD con abono: A agrega (aun un descuento) sin motivo; quitar lo pide y queda auditado', async () => {
    const { venue, event, pkg, base } = await held()
    await registerPayment(owner, event.id, {
      idempotencyKey: randomUUID(),
      amount: '1000.00',
      method: 'CASH',
    })
    const admin = adminOf(venue.id)

    // Agregar no pide motivo, aunque sea un descuento (cambio aprobado por el usuario, 2026-11-14).
    await quoteEventLine(admin, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    await quoteEventLine(admin, event.id, {
      kind: 'BASE',
      description: 'Hora extra',
      unitAmount: '500.00',
      quantity: 1,
    })
    await quoteEventLine(admin, event.id, {
      kind: 'DISCOUNT',
      description: 'Cortesía al cliente',
      amount: '100.00',
    })
    expect(await prisma.eventLine.count({ where: { eventId: event.id, removedAt: null } })).toBe(4)

    // Quitar sin motivo: se rechaza y la línea sigue vigente.
    await expect(removeEventLine(admin, event.id, base.id)).rejects.toMatchObject({
      code: 'LINE_CHANGE_REASON_REQUIRED',
      message: 'Escribe el motivo del cambio',
      field: 'reason',
    })
    expect((await prisma.eventLine.findUniqueOrThrow({ where: { id: base.id } })).removedAt).toBe(
      null,
    )

    await removeEventLine(admin, event.id, base.id, { reason: 'Cambio de renta' })

    const audit = await auditOf(event.id)
    const added = audit.filter((a) => a.action === 'event.addLine')
    expect(added).toHaveLength(3)
    expect(added.filter((a) => a.reason)).toHaveLength(0)
    expect(audit.find((a) => a.action === 'event.removeLine')?.reason).toBe('Cambio de renta')
  })

  it('CONFIRMED sin pagos (por excepción): solo P/A, y agregar no pide motivo', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
    await prisma.eventLine.create({
      data: {
        eventId: event.id,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: 1_000_000n,
        amount: 1_000_000n,
      },
    })
    await expect(
      quoteEventLine(sellerOf(venue.id), event.id, {
        kind: 'DISCOUNT',
        description: 'Promo',
        amount: '10.00',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      quoteEventLine(sellerOf(venue.id), event.id, {
        kind: 'BASE',
        description: 'Extra',
        unitAmount: '10.00',
        quantity: 1,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await quoteEventLine(owner, event.id, {
      kind: 'BASE',
      description: 'Extra',
      unitAmount: '10.00',
      quantity: 1,
    })
    const discount = await quoteEventLine(owner, event.id, {
      kind: 'DISCOUNT',
      description: 'Promo',
      amount: '100.00',
    })
    await expect(removeEventLine(owner, event.id, discount.lineId)).rejects.toMatchObject({
      code: 'LINE_CHANGE_REASON_REQUIRED',
    })
    await removeEventLine(owner, event.id, discount.lineId, { reason: 'Negociación final' })
  })

  it('COMPLETED y CANCELLED: nadie cambia líneas', async () => {
    const venue = await seedVenue()
    for (const status of ['COMPLETED', 'CANCELLED'] as const) {
      const event = await seedEvent(venue.id, {
        status,
        eventDate: status === 'COMPLETED' ? '2030-05-01' : '2030-05-02',
      })
      await expect(
        quoteEventLine(
          owner,
          event.id,
          { kind: 'BASE', description: 'Extra', unitAmount: '10.00', quantity: 1 },
          { reason: 'Prueba de cierre' },
        ),
      ).rejects.toMatchObject({ code: 'VALIDATION' })
    }
  })
})
