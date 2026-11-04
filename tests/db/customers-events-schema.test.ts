import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { truncateAll } from '../helpers/db'

describe('esquema de clientes/eventos/catálogo', () => {
  beforeEach(truncateAll)

  it('crea cliente, salón, usuario, paquete, servicio, evento y línea', async () => {
    const customer = await prisma.customer.create({
      data: { name: 'Juan Pérez', phone: '6641234567' },
    })
    expect(customer.pipelineStage).toBe('CONTACTADO')

    const venue = await prisma.venue.create({ data: { name: 'Salón Norte' } })
    const user = await prisma.user.create({
      data: {
        id: 'u1',
        name: 'Vendedor',
        email: 'v@x.test',
        role: 'SELLER',
        defaultCommissionBps: 1000,
      },
    })
    const pkg = await prisma.package.create({ data: { name: 'Paquete básico', price: 1250000n } })
    const svc = await prisma.service.create({ data: { name: 'Mesa de dulces', price: 180000n } })

    const event = await prisma.event.create({
      data: {
        customerId: customer.id,
        venueId: venue.id,
        sellerId: user.id,
        commissionRateBps: user.defaultCommissionBps,
        eventDate: '2026-11-14',
        timeZone: 'America/Tijuana',
      },
    })
    expect(event.status).toBe('DRAFT')

    const line = await prisma.eventLine.create({
      data: {
        eventId: event.id,
        kind: 'PACKAGE',
        description: pkg.name,
        quantity: 1,
        unitAmount: pkg.price,
        amount: pkg.price,
        sourceId: pkg.id,
      },
    })
    expect(line.amount).toBe(1250000n)

    const withLines = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
      include: { lines: true, customer: true, venue: true },
    })
    expect(withLines.lines).toHaveLength(1)
    expect(withLines.customer.name).toBe('Juan Pérez')
    expect(svc.price).toBe(180000n)
  })

  it('borrar un evento arrastra sus líneas (onDelete: Cascade)', async () => {
    const customer = await prisma.customer.create({ data: { name: 'X', phone: '6640000000' } })
    const venue = await prisma.venue.create({ data: { name: 'V' } })
    const user = await prisma.user.create({
      data: { id: 'u2', name: 'U', email: 'u2@x.test', role: 'SELLER' },
    })
    const event = await prisma.event.create({
      data: {
        customerId: customer.id,
        venueId: venue.id,
        sellerId: user.id,
        commissionRateBps: 0,
        eventDate: '2026-11-14',
        timeZone: 'America/Tijuana',
      },
    })
    await prisma.eventLine.create({
      data: { eventId: event.id, kind: 'BASE', description: 'x', unitAmount: 100n, amount: 100n },
    })
    await prisma.event.delete({ where: { id: event.id } })
    expect(await prisma.eventLine.count()).toBe(0)
  })
})
