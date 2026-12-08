import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { eventsQueries } from '@/modules/events/queries'
import { truncateAll } from '../helpers/db'

async function seed() {
  const venue = await prisma.venue.create({ data: { name: 'Jardín' } })
  const ana = await prisma.user.create({
    data: { id: 'ana', name: 'Ana', email: 'ana@x.test', role: 'SELLER' },
  })
  const bea = await prisma.user.create({
    data: { id: 'bea', name: 'Bea', email: 'bea@x.test', role: 'SELLER' },
  })
  const customer = await prisma.customer.create({
    data: { name: 'Cliente Secreto', phone: '6641111111' },
  })
  const event = await prisma.event.create({
    data: {
      customerId: customer.id,
      venueId: venue.id,
      sellerId: ana.id,
      commissionRateBps: 0,
      eventDate: '2026-12-02',
      startLocal: '16:00',
      endLocal: '23:00',
      timeZone: 'America/Tijuana',
      status: 'HOLD',
      type: 'Boda',
      notes: 'Nota interna',
      attendees: 80,
    },
  })
  const peer: Ctx = {
    actor: { kind: 'user', id: bea.id, role: 'SELLER', name: 'Bea' },
    venueIds: [venue.id],
  }
  const assigned: Ctx = {
    actor: { kind: 'user', id: ana.id, role: 'SELLER', name: 'Ana' },
    venueIds: [venue.id],
  }
  return { venue, customer, event, peer, assigned }
}

describe('fila de ocupación en listas (D-34)', () => {
  beforeEach(truncateAll)

  it('el compañero recibe la tarjeta con el cliente y el vendedor, sin notas', async () => {
    const { event, peer, assigned } = await seed()
    const rows = await eventsQueries.listOnDate(peer, 'todos', '2026-12-02')
    expect(rows).toEqual([
      {
        visibility: 'row',
        eventId: event.id,
        customerName: 'Cliente Secreto',
        sellerName: 'Ana',
        venueName: 'Jardín',
        eventDate: '2026-12-02',
        status: 'HOLD',
        startLocal: '16:00',
        endLocal: '23:00',
        endsNextDay: false,
      },
    ])
    expect(JSON.stringify(rows)).not.toContain('Nota interna')
    const own = await eventsQueries.listOnDate(assigned, 'todos', '2026-12-02')
    expect(own[0]).toMatchObject({ visibility: 'full', customerName: 'Cliente Secreto' })
  })

  it('la dirección del compañero es la fila y el historial no sale', async () => {
    const { event, peer, assigned } = await seed()
    const row = await eventsQueries.getDetailInScope(peer, event.id)
    expect(row.visibility).toBe('row')
    if (row.visibility === 'row') expect(row.sellerName).toBe('Ana')
    expect(JSON.stringify(row)).not.toContain('Nota interna')
    await expect(eventsQueries.listHistory(peer, event.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'No tienes permiso para esta acción',
    })
    const full = await eventsQueries.getDetailInScope(assigned, event.id)
    expect(full.visibility).toBe('full')
  })

  it('al cambiar el vendedor el detalle pasa al nuevo', async () => {
    const { venue, event, peer, assigned } = await seed()
    await prisma.user.create({
      data: { id: 'owner', name: 'Dueño', email: 'owner@x.test', role: 'OWNER' },
    })
    await prisma.userVenueAssignment.create({ data: { userId: 'bea', venueId: venue.id } })
    const owner: Ctx = {
      actor: { kind: 'user', id: 'owner', role: 'OWNER', name: 'Dueño' },
      venueIds: 'ALL',
    }
    const { eventsService } = await import('@/modules/events/service')
    await eventsService.changeSeller(owner, event.id, {
      sellerId: 'bea',
      reason: 'Pasa a Bea',
    })
    expect((await eventsQueries.getDetailInScope(peer, event.id)).visibility).toBe('full')
    expect((await eventsQueries.getDetailInScope(assigned, event.id)).visibility).toBe('row')
  })

  it('el compañero no guarda datos y el evento queda igual', async () => {
    const { event, peer } = await seed()
    const { updateEventData } = await import('@/usecases/update-event-data')
    await expect(
      updateEventData(peer, event.id, { attendees: 10, notes: 'cambiado' }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'No tienes permiso para esta acción',
    })
    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(stored.notes).toBe('Nota interna')
    expect(stored.attendees).toBe(80)
  })

  it('la ficha no lista el abono del evento ajeno', async () => {
    const { customer, event, peer } = await seed()
    await prisma.payment.create({
      data: {
        eventId: event.id,
        amount: 10000n,
        method: 'CASH',
        status: 'POSTED',
        paidAt: new Date('2026-12-02T18:00:00.000Z'),
        recordedAt: new Date('2026-12-02T18:00:00.000Z'),
        registeredById: 'ana',
      },
    })
    const { customersQueries } = await import('@/modules/customers/queries')
    const { paymentsQueries } = await import('@/modules/payments/queries')
    const ficha = await customersQueries.getWithEventsInScope(peer, customer.id)
    const shown = ficha.events.find((item) => item.eventId === event.id)
    expect(shown?.visibility).toBe('row')
    expect(JSON.stringify(shown)).not.toContain('Nota interna')
    expect(await paymentsQueries.listForCustomer(peer, customer.id)).toEqual([])
  })

  it('el PDF y el comprobante ajenos responden como si no existieran', async () => {
    const { event, peer } = await seed()
    const payment = await prisma.payment.create({
      data: {
        eventId: event.id,
        amount: 10000n,
        method: 'CASH',
        paidAt: new Date('2026-12-02T18:00:00.000Z'),
        registeredById: 'ana',
      },
    })
    const template = await prisma.documentTemplate.findFirstOrThrow({
      where: { kind: 'RECEIPT', isActive: true },
    })
    const doc = await prisma.issuedDocument.create({
      data: {
        kind: 'RECEIPT',
        eventId: event.id,
        paymentId: payment.id,
        templateId: template.id,
        templateVersion: template.version,
        layoutVersion: template.layoutVersion,
        dataSnapshot: { prueba: true },
        folio: 'R-visibilidad-1',
        originalOf: `RECEIPT:${payment.id}`,
        issuedById: 'ana',
        renderStatus: 'READY',
        pdfPath: 'documents/no-existe.pdf',
        contentHash: 'abc',
      },
    })
    await prisma.paymentProof.create({
      data: {
        paymentId: payment.id,
        kind: 'PDF',
        path: 'proofs/no-existe.pdf',
        contentHash: 'abc',
        bytes: 4,
        uploadedById: 'ana',
        attachedAt: new Date('2026-12-02T18:00:00.000Z'),
      },
    })
    const { openDocument } = await import('@/usecases/document-access')
    const { openPaymentProof } = await import('@/usecases/open-payment-proof')
    await expect(openDocument(peer, doc.id)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Documento no encontrado',
    })
    await expect(openPaymentProof(peer, payment.id)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Comprobante no encontrado',
    })
  })
})
