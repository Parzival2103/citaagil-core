import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { postRestore } from '@/cli/commands/post-restore'
import { resetScheduling, seedVenue } from '../helpers/scheduling-seed'

async function seedMessages(at: Date[]) {
  const venue = await seedVenue()
  const customer = await prisma.customer.create({ data: { name: 'Ana', phone: '6645550900' } })
  const appt = await prisma.appointment.create({
    data: {
      customerId: customer.id,
      venueId: venue.id,
      sellerId: 'u-seller',
      startsAt: new Date('2030-01-10T18:00:00Z'),
      durationMin: 60,
      kind: 'VISIT',
      timeZone: 'America/Tijuana',
      createdById: 'u-seller',
    },
  })
  for (const [i, scheduledFor] of at.entries()) {
    await prisma.outboundMessage.create({
      data: {
        appointmentId: appt.id,
        templateKey: 'appointment.created',
        recipientRole: 'STAFF',
        scheduleVersion: i + 1,
        scheduledFor,
        dedupeKey: `${appt.id}:appointment.created:STAFF:${i + 1}`,
        providerIdempotencyKey: randomUUID(),
      },
    })
  }
}

describe('post-restore', () => {
  beforeEach(resetScheduling)
  it('cancela los PENDING que debieron salir y los deja para revisión', async () => {
    const backupAt = new Date('2026-11-01T03:00:00Z')
    const now = new Date('2026-11-01T09:00:00Z')
    await seedMessages([
      new Date('2026-11-01T02:00:00Z'), // a) antes del respaldo
      new Date('2026-11-01T04:00:00Z'), // b) en el intervalo perdido
      new Date('2026-11-02T09:00:00Z'), // c) todavía no toca
    ])
    const r = await postRestore({ backupAt, now, operator: 't' })
    expect(r.cancelled).toBe(2) // a y b ya pasaron
    expect(r.toReview.map((m) => m.scheduledFor)).toEqual(['2026-11-01T04:00:00.000Z']) // solo b
    const c = await prisma.outboundMessage.findFirstOrThrow({ where: { status: 'PENDING' } })
    expect(c.scheduledFor > now).toBe(true)
    const cancelled = await prisma.outboundMessage.findMany({ where: { status: 'CANCELLED' } })
    expect(cancelled.every((m) => m.cancelReason === 'RESTORED')).toBe(true)
  })
})
