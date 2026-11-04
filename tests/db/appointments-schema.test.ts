import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { MESSAGE_TEMPLATE_DEFAULTS, TEMPLATE_KEYS } from '@/modules/notifications/domain/templates'
import { withPgClient } from '../helpers/db'
import { resetScheduling, seedVenue } from '../helpers/scheduling-seed'

async function seedAppointment() {
  const venue = await seedVenue()
  const customer = await prisma.customer.create({ data: { name: 'Ana', phone: '6645550900' } })
  return prisma.appointment.create({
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
}

describe('esquema de V5', () => {
  beforeEach(resetScheduling)

  it('siembra las cinco plantillas habilitadas, a STAFF, con los textos por defecto', async () => {
    const rows = await prisma.messageTemplate.findMany({ orderBy: { key: 'asc' } })
    expect(rows.map((r) => r.key).sort()).toEqual([...TEMPLATE_KEYS].sort())
    for (const r of rows) {
      expect(r).toMatchObject({ recipients: 'STAFF', enabled: true })
      expect(r.body).toBe(
        MESSAGE_TEMPLATE_DEFAULTS[r.key as keyof typeof MESSAGE_TEMPLATE_DEFAULTS],
      )
    }
  })

  it('truncateAll restaura las plantillas editadas', async () => {
    await prisma.messageTemplate.update({
      where: { key: 'appointment.h1' },
      data: { body: 'otro', enabled: false, recipients: 'BOTH' },
    })
    await resetScheduling()
    const h1 = await prisma.messageTemplate.findUniqueOrThrow({ where: { key: 'appointment.h1' } })
    expect(h1).toMatchObject({
      body: MESSAGE_TEMPLATE_DEFAULTS['appointment.h1'],
      enabled: true,
      recipients: 'STAFF',
    })
  })

  it('una clave de plantilla desconocida no entra', async () => {
    await expect(
      prisma.messageTemplate.create({ data: { key: 'appointment.otro', body: 'x' } }),
    ).rejects.toThrow()
  })

  it('cita y mensaje son históricos: no se borran', async () => {
    const appt = await seedAppointment()
    const msg = await prisma.outboundMessage.create({
      data: {
        appointmentId: appt.id,
        templateKey: 'appointment.created',
        recipientRole: 'STAFF',
        scheduleVersion: 1,
        scheduledFor: new Date(),
        dedupeKey: `${appt.id}:appointment.created:STAFF:1`,
        providerIdempotencyKey: crypto.randomUUID(),
      },
    })
    await expect(
      withPgClient((c) => c.query('DELETE FROM outbound_messages WHERE id = $1', [msg.id])),
    ).rejects.toThrow(/no se borra/)
    await expect(
      withPgClient((c) => c.query('DELETE FROM appointments WHERE id = $1', [appt.id])),
    ).rejects.toThrow(/no se borra/)
  })

  it('dedupeKey es única y cancelReason solo admite los motivos de §8.1', async () => {
    const appt = await seedAppointment()
    const base = {
      appointmentId: appt.id,
      templateKey: 'appointment.h1',
      recipientRole: 'STAFF' as const,
      scheduleVersion: 1,
      scheduledFor: new Date(),
      dedupeKey: `${appt.id}:appointment.h1:STAFF:1`,
    }
    await prisma.outboundMessage.create({
      data: { ...base, providerIdempotencyKey: crypto.randomUUID() },
    })
    await expect(
      prisma.outboundMessage.create({
        data: { ...base, providerIdempotencyKey: crypto.randomUUID() },
      }),
    ).rejects.toThrow()
    await expect(
      prisma.outboundMessage.create({
        data: {
          ...base,
          dedupeKey: `${appt.id}:appointment.h1:STAFF:2`,
          scheduleVersion: 2,
          providerIdempotencyKey: crypto.randomUUID(),
          status: 'CANCELLED',
          cancelReason: 'POR_GUSTO',
        },
      }),
    ).rejects.toThrow()
  })
})
