import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { instantToLocal } from '@/lib/time'
import { eventsService } from '@/modules/events/service'
import { testDatabaseUrl, truncateAll } from '../helpers/db'
import { waitForLockWait } from '../helpers/sync'

async function seedEvent() {
  const venue = await prisma.venue.create({ data: { name: 'Salón' } })
  const seller = await prisma.user.create({
    data: { id: 's1', name: 'Vendedor 1', email: 's1@x.test', role: 'SELLER' },
  })
  const other = await prisma.user.create({
    data: { id: 's2', name: 'Vendedor 2', email: 's2@x.test', role: 'SELLER' },
  })
  const customer = await prisma.customer.create({ data: { name: 'Cliente', phone: '6640000000' } })
  const event = await prisma.event.create({
    data: {
      customerId: customer.id,
      venueId: venue.id,
      sellerId: seller.id,
      commissionRateBps: 0,
      eventDate: '2030-11-14',
      timeZone: 'America/Tijuana',
    },
  })
  return { venue, seller, other, event }
}

describe('events service — no monetario', () => {
  beforeEach(truncateAll)

  it('P/A/V editan asistentes/tipo/notas/fecha de interés', async () => {
    const { venue, event } = await seedEvent()
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'S1' },
      venueIds: [venue.id],
    }
    await eventsService.updateNonMonetary(seller, event.id, {
      attendees: 120,
      type: 'Boda',
      notes: 'Pide mariachi',
      interestDate: '2030-11-21',
    })
    const updated = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(updated.attendees).toBe(120)
    expect(updated.type).toBe('Boda')
    expect(updated.eventDate).toBe('2030-11-21')
  })

  it('cambiar vendedor exige motivo y es solo P/A', async () => {
    const { venue, other, event } = await seedEvent()
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'S1' },
      venueIds: [venue.id],
    }
    await expect(
      eventsService.changeSeller(seller, event.id, { sellerId: other.id, reason: 'reasignación' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      eventsService.changeSeller(admin, event.id, { sellerId: other.id, reason: '' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    await prisma.userVenueAssignment.create({ data: { userId: other.id, venueId: venue.id } })
    await eventsService.changeSeller(admin, event.id, {
      sellerId: other.id,
      reason: 'Vendedor original de vacaciones',
    })
    const updated = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(updated.sellerId).toBe(other.id)
  })

  it('cambiar vendedor en CANCELLED rechaza VALIDATION', async () => {
    const { venue, other, event } = await seedEvent()
    await prisma.event.update({
      where: { id: event.id },
      data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: 'previo' },
    })
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    await expect(
      eventsService.changeSeller(admin, event.id, {
        sellerId: other.id,
        reason: 'intento tardío',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
  })

  it('P/A cambian vendedor en HOLD y en CONFIRMED (hueco 11); V sigue sin poder', async () => {
    const { venue, other, event } = await seedEvent()
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'S1' },
      venueIds: [venue.id],
    }
    const adminOtherVenue: Ctx = {
      actor: { kind: 'user', id: 'a2', role: 'ADMIN', name: 'A2' },
      venueIds: ['otro-salon'],
    }
    await prisma.userVenueAssignment.create({ data: { userId: other.id, venueId: venue.id } })
    for (const status of ['HOLD', 'CONFIRMED'] as const) {
      await prisma.event.update({ where: { id: event.id }, data: { status, sellerId: 's1' } })
      await expect(
        eventsService.changeSeller(seller, event.id, {
          sellerId: other.id,
          reason: 'reasignación',
        }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' })
      await expect(
        eventsService.changeSeller(adminOtherVenue, event.id, {
          sellerId: other.id,
          reason: 'reasignación',
        }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' })
      await eventsService.changeSeller(admin, event.id, {
        sellerId: other.id,
        reason: `cambio en ${status}`,
      })
      const updated = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
      expect(updated.status).toBe(status)
      expect(updated.sellerId).toBe(other.id)
    }
  })

  it('cambiar vendedor espera el candado real de la fila (FOR UPDATE), no lee con findUnique', async () => {
    const { venue, other, event } = await seedEvent()
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await prisma.userVenueAssignment.create({ data: { userId: other.id, venueId: venue.id } })
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
      let settled = false
      const change = eventsService
        .changeSeller(admin, event.id, { sellerId: other.id, reason: 'reasignación' })
        .finally(() => {
          settled = true
        })
      await waitForLockWait(observer, 1)
      expect(settled).toBe(false)
      const { rows: waiting } = await observer.query<{ query: string | null }>(
        `SELECT query FROM pg_stat_activity
         WHERE datname = current_database()
           AND wait_event_type = 'Lock'
           AND pid <> pg_backend_pid()`,
      )
      expect(
        waiting.some((r) => r.query?.includes('FOR UPDATE') && r.query.includes('events')),
      ).toBe(true)
      await holder.query('COMMIT')
      await change
      const updated = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
      expect(updated.sellerId).toBe(other.id)
    } finally {
      await holder.end()
      await observer.end()
    }
  })

  it('cambiar al mismo vendedor no reescribe la tasa congelada (C-5, D-19)', async () => {
    const { venue, seller, event } = await seedEvent()
    await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 500 } })
    await prisma.user.update({ where: { id: seller.id }, data: { defaultCommissionBps: 300 } })
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    await expect(
      eventsService.changeSeller(admin, event.id, { sellerId: seller.id, reason: 'sin cambio' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'sellerId' })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.commissionRateBps).toBe(500)
    expect(
      await prisma.auditLog.count({ where: { entityId: event.id, action: 'event.changeSeller' } }),
    ).toBe(0)
  })

  it('el nuevo vendedor debe tener asignado el salón del evento (D-05)', async () => {
    const { venue, other, event } = await seedEvent()
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    await expect(
      eventsService.changeSeller(admin, event.id, { sellerId: other.id, reason: 'Reparto' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'sellerId' })
    await prisma.userVenueAssignment.create({ data: { userId: other.id, venueId: venue.id } })
    await eventsService.changeSeller(admin, event.id, { sellerId: other.id, reason: 'Reparto' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).sellerId).toBe(
      other.id,
    )
  })

  it('un propietario puede quedar como vendedor sin asignación (alcance implícito)', async () => {
    const { venue, event } = await seedEvent()
    await prisma.user.create({
      data: { id: 'p2', name: 'Dueño', email: 'p2@x.test', role: 'OWNER' },
    })
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    await eventsService.changeSeller(admin, event.id, {
      sellerId: 'p2',
      reason: 'Lo atiende el dueño',
    })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).sellerId).toBe('p2')
  })

  it('fuera de alcance recibe Forbidden al editar', async () => {
    const { event } = await seedEvent()
    const sellerOtherVenue: Ctx = {
      actor: { kind: 'user', id: 's3', role: 'SELLER', name: 'S3' },
      venueIds: ['otro-salon'],
    }
    await expect(
      eventsService.updateNonMonetary(sellerOtherVenue, event.id, { attendees: 10 }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('HOLD y CONFIRMED: asistentes y notas sí; la fecha solo con Reprogramar; V no cambia el tipo en confirmado', async () => {
    const { venue, event } = await seedEvent()
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'S1' },
      venueIds: [venue.id],
    }
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [venue.id],
    }
    await prisma.event.update({ where: { id: event.id }, data: { status: 'HOLD' } })
    await eventsService.updateNonMonetary(seller, event.id, {
      attendees: 150,
      type: 'XV años',
      notes: 'Pastel de tres pisos',
    })
    await expect(
      eventsService.updateNonMonetary(seller, event.id, { interestDate: '2030-11-28' }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'interestDate',
    })
    await prisma.event.update({ where: { id: event.id }, data: { status: 'CONFIRMED' } })
    await eventsService.updateNonMonetary(seller, event.id, {
      attendees: 160,
      notes: 'Confirmó menú',
    })
    await expect(
      eventsService.updateNonMonetary(seller, event.id, { type: 'Boda' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await eventsService.updateNonMonetary(admin, event.id, { type: 'Boda' })
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toMatchObject({
      attendees: 160,
      type: 'Boda',
      notes: 'Confirmó menú',
      eventDate: '2030-11-14',
    })
    await prisma.event.update({ where: { id: event.id }, data: { status: 'COMPLETED' } })
    await expect(
      eventsService.updateNonMonetary(admin, event.id, { notes: 'Tarde' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
  })

  it('cambiar la fecha a un día pasado se rechaza; hoy y la misma fecha sí (Hallazgo 22)', async () => {
    const { venue, event } = await seedEvent()
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'S1' },
      venueIds: [venue.id],
    }
    await expect(
      eventsService.updateNonMonetary(seller, event.id, { interestDate: '2020-01-01' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'date' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).eventDate).toBe(
      '2030-11-14',
    )
    const today = instantToLocal(new Date(), 'America/Tijuana').date
    await eventsService.updateNonMonetary(seller, event.id, { interestDate: today })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).eventDate).toBe(
      today,
    )
  })

  it('un evento que ya quedó en el pasado sigue admitiendo asistentes y notas (no es mover la fecha)', async () => {
    const { venue, event } = await seedEvent()
    await prisma.event.update({ where: { id: event.id }, data: { eventDate: '2020-01-01' } })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'S1' },
      venueIds: [venue.id],
    }
    await eventsService.updateNonMonetary(seller, event.id, {
      attendees: 90,
      notes: 'Anotado después',
      interestDate: '2020-01-01',
    })
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toMatchObject({
      attendees: 90,
      notes: 'Anotado después',
      eventDate: '2020-01-01',
    })
  })
})
