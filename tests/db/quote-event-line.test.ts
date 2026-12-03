import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { eventsQueries } from '@/modules/events/queries'
import { settingsService } from '@/modules/settings/service'
import { cancelEvent } from '@/usecases/cancel-event'
import { quoteEventLine, removeEventLine } from '@/usecases/quote-event-line'
import { truncateAll } from '../helpers/db'

async function seedDraft(sellerMaxDiscountBps = 0) {
  await settingsService.ensureDefaults()
  if (sellerMaxDiscountBps > 0) {
    await prisma.settings.update({ where: { id: 1 }, data: { sellerMaxDiscountBps } })
  }
  const venue = await prisma.venue.create({ data: { name: 'Salón' } })
  const seller = await prisma.user.create({
    data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
  })
  const customer = await prisma.customer.create({ data: { name: 'Cliente', phone: '6640000000' } })
  const event = await prisma.event.create({
    data: {
      customerId: customer.id,
      venueId: venue.id,
      sellerId: seller.id,
      commissionRateBps: 0,
      eventDate: '2026-11-14',
      timeZone: 'America/Tijuana',
    },
  })
  const pkg = await prisma.package.create({ data: { name: 'Paquete', price: 1000000n } })
  return { venue, seller, customer, event, pkg }
}

describe('quoteEventLine', () => {
  beforeEach(truncateAll)

  it('V agrega línea de catálogo; el evento pasa a QUOTED y el cliente sugiere COTIZADO', async () => {
    const { venue, event, pkg, customer } = await seedDraft()
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const { lineId } = await quoteEventLine(seller, event.id, {
      kind: 'PACKAGE',
      sourceId: pkg.id,
      quantity: 2,
    })
    const line = await prisma.eventLine.findUniqueOrThrow({ where: { id: lineId } })
    expect(line.amount).toBe(2000000n)
    expect(line.unitAmount).toBe(1000000n)

    const updatedEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(updatedEvent.status).toBe('QUOTED')

    const updatedCustomer = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } })
    expect(updatedCustomer.pipelineStage).toBe('COTIZADO')
  })

  it('no sugiere COTIZADO si el cliente ya avanzó manualmente', async () => {
    const { venue, event, pkg, customer } = await seedDraft()
    await prisma.customer.update({ where: { id: customer.id }, data: { pipelineStage: 'GANADO' } })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    await quoteEventLine(seller, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    const updatedCustomer = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } })
    expect(updatedCustomer.pipelineStage).toBe('GANADO')
  })

  it('V no puede agregar importe libre (BASE); P sí', async () => {
    const { venue, event } = await seedDraft()
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    await expect(
      quoteEventLine(seller, event.id, {
        kind: 'BASE',
        description: 'Extra',
        unitAmount: '500.00',
        quantity: 1,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await quoteEventLine(owner, event.id, {
      kind: 'BASE',
      description: 'Extra',
      unitAmount: '500.00',
      quantity: 1,
    })
    expect(await prisma.eventLine.count()).toBe(1)
  })

  it('descuento de V respeta sellerMaxDiscountBps; P sin tope', async () => {
    const { venue, event, pkg } = await seedDraft(1000) // 10 %
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    await quoteEventLine(seller, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    // contratado = 1 000 000; 10 % = 100 000 máximo de descuento para V
    await expect(
      quoteEventLine(seller, event.id, {
        kind: 'DISCOUNT',
        description: 'Promo',
        amount: '1500.00',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    await quoteEventLine(seller, event.id, {
      kind: 'DISCOUNT',
      description: 'Promo',
      amount: '1000.00',
    })
    await quoteEventLine(owner, event.id, {
      kind: 'DISCOUNT',
      description: 'Extra P',
      amount: '5000.00',
    })
    expect(await prisma.eventLine.count()).toBe(3)
  })

  it('el tope del vendedor acumula descuentos ya guardados, no solo el nuevo', async () => {
    const { venue, event, pkg } = await seedDraft(1000) // 10 %
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    await quoteEventLine(seller, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    // contratado = 1 000 000; 10 % = 100 000 de tope acumulado para V
    await quoteEventLine(seller, event.id, {
      kind: 'DISCOUNT',
      description: 'Promo 1',
      amount: '600.00',
    })
    // 60 000 ya usados; 500.00 (50 000) es individualmente menor al tope, pero 60 000 + 50 000 = 110 000 lo excede
    await expect(
      quoteEventLine(seller, event.id, {
        kind: 'DISCOUNT',
        description: 'Promo 2',
        amount: '500.00',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    expect(await prisma.eventLine.count()).toBe(2)
  })

  it('el descuento se escribe en positivo y se guarda como línea negativa', async () => {
    const { event, pkg } = await seedDraft()
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    await quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    const { lineId } = await quoteEventLine(owner, event.id, {
      kind: 'DISCOUNT',
      description: 'Promo',
      amount: '500.00',
    })
    const line = await prisma.eventLine.findUniqueOrThrow({ where: { id: lineId } })
    expect(line.amount).toBe(-50_000n)
    expect(line.unitAmount).toBe(-50_000n)
  })

  it('un descuento con signo, en cero o vacío se rechaza sin guardar nada', async () => {
    const { event, pkg } = await seedDraft()
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    await quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    await expect(
      quoteEventLine(owner, event.id, {
        kind: 'DISCOUNT',
        description: 'Promo',
        amount: '-500.00',
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'amount',
      message: 'El descuento se escribe en positivo',
    })
    for (const amount of ['0', '0.00', '']) {
      await expect(
        quoteEventLine(owner, event.id, { kind: 'DISCOUNT', description: 'Promo', amount }),
      ).rejects.toMatchObject({ code: 'VALIDATION', field: 'amount' })
    }
    expect(await prisma.eventLine.count()).toBe(1)
  })

  it('una línea de descuento sola se rechaza: el contratado no puede ser negativo (§5.6)', async () => {
    const { event, customer } = await seedDraft()
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    await expect(
      quoteEventLine(owner, event.id, { kind: 'DISCOUNT', description: 'Promo', amount: '100.00' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'amount' })
    expect(await prisma.eventLine.count()).toBe(0)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('DRAFT')
    expect(
      (await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } })).pipelineStage,
    ).toBe('CONTACTADO')
  })

  it('quitar una línea la anula (I-10) y no revierte QUOTED a DRAFT', async () => {
    const { venue, event, pkg } = await seedDraft()
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const { lineId } = await quoteEventLine(seller, event.id, {
      kind: 'PACKAGE',
      sourceId: pkg.id,
      quantity: 1,
    })
    await removeEventLine(seller, event.id, lineId)
    const line = await prisma.eventLine.findUniqueOrThrow({ where: { id: lineId } })
    expect(line.removedAt).not.toBeNull()
    expect(line.removedById).toBe('s1')
    expect(line.amount).toBe(1_000_000n)
    const updatedEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(updatedEvent.status).toBe('QUOTED')
    await expect(removeEventLine(seller, event.id, lineId)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })

  it('las líneas anuladas no cuentan en el Detalle ni en el tope del cargo por cancelación', async () => {
    const { event, pkg } = await seedDraft()
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    const kept = await quoteEventLine(owner, event.id, {
      kind: 'PACKAGE',
      sourceId: pkg.id,
      quantity: 1,
    })
    const gone = await quoteEventLine(owner, event.id, {
      kind: 'PACKAGE',
      sourceId: pkg.id,
      quantity: 2,
    })
    await removeEventLine(owner, event.id, gone.lineId)
    const detail = await eventsQueries.getDetailInScope(owner, event.id)
    expect(detail.visibility).toBe('full')
    if (detail.visibility !== 'full') throw new Error('expected full')
    expect(detail.event.lines.map((l) => l.id)).toEqual([kept.lineId])
    // Contratado vigente = 1 000 000; 1 000 001 excede el tope.
    await expect(
      cancelEvent(owner, event.id, {
        idempotencyKey: randomUUID(),
        reason: 'Prueba de tope',
        cancellationCharge: '10000.01',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'cancellationCharge' })
  })

  it('P/A tampoco pueden dejar el contratado negativo con un descuento (§5.6)', async () => {
    const { event, pkg } = await seedDraft()
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    await quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    await expect(
      quoteEventLine(owner, event.id, {
        kind: 'DISCOUNT',
        description: 'Exceso',
        amount: '10000.01',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'amount' })
    await quoteEventLine(owner, event.id, {
      kind: 'DISCOUNT',
      description: 'Todo',
      amount: '10000.00',
    })
  })

  it('quitar la línea positiva que sostiene un descuento se rechaza (§5.6)', async () => {
    const { event, pkg } = await seedDraft()
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    const positive = await quoteEventLine(owner, event.id, {
      kind: 'PACKAGE',
      sourceId: pkg.id,
      quantity: 1,
    })
    await quoteEventLine(owner, event.id, {
      kind: 'DISCOUNT',
      description: 'Promo',
      amount: '500.00',
    })
    await expect(removeEventLine(owner, event.id, positive.lineId)).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'lineId',
    })
    expect(
      (await prisma.eventLine.findUniqueOrThrow({ where: { id: positive.lineId } })).removedAt,
    ).toBeNull()
  })

  it('V no quita una línea de importe libre (D-20)', async () => {
    const { venue, event } = await seedDraft()
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const free = await quoteEventLine(owner, event.id, {
      kind: 'BASE',
      description: 'Renta especial',
      unitAmount: '8000.00',
      quantity: 1,
    })
    await expect(removeEventLine(seller, event.id, free.lineId)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await removeEventLine(owner, event.id, free.lineId)
  })

  it('V no esquiva su tope quitando la línea positiva después del descuento (D-20)', async () => {
    const { venue, event, pkg } = await seedDraft(1000) // 10 %
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const big = await quoteEventLine(seller, event.id, {
      kind: 'PACKAGE',
      sourceId: pkg.id,
      quantity: 2,
    })
    await quoteEventLine(seller, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
    // Positivas = 3 000 000 → tope 300 000; usa 250 000.
    await quoteEventLine(seller, event.id, {
      kind: 'DISCOUNT',
      description: 'Promo',
      amount: '2500.00',
    })
    // Sin la línea de 2 000 000, el tope sería 100 000 < 250 000.
    await expect(removeEventLine(seller, event.id, big.lineId)).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'lineId',
    })
  })
})
