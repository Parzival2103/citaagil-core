import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { localToInstant } from '@/lib/time'
import { scheduleAppointment } from '@/usecases/schedule-appointment'
import {
  assign,
  jobsOf,
  key,
  localIn,
  messagesOf,
  resetAppointments,
  scheduleIn,
  seedCustomer,
} from '../helpers/appointments-seed'
import { testDatabaseUrl } from '../helpers/db'
import { adminOf, owner, seedVenue, sellerOf, TZ } from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

async function setup() {
  const venue = await seedVenue()
  await assign('u-seller', venue.id)
  await assign('u-admin', venue.id)
  const customer = await seedCustomer()
  return { venue, customer }
}

describe('agendar una cita (§5.4, D-07)', () => {
  beforeEach(resetAppointments)

  it('V agenda la propia: zona congelada, duración por defecto, 4 avisos y un trabajo por aviso', async () => {
    const { venue, customer } = await setup()
    const { date, time } = localIn(180)
    const { appointmentId } = await scheduleAppointment(sellerOf(venue.id), {
      idempotencyKey: key(),
      customerId: customer.id,
      venueId: venue.id,
      kind: 'VISIT',
      date,
      time,
    })
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    expect(appt).toMatchObject({
      sellerId: 'u-seller',
      createdById: 'u-seller',
      durationMin: 60,
      timeZone: TZ,
      status: 'SCHEDULED',
      scheduleVersion: 1,
      overlapOverrideReason: null,
    })
    expect(appt.startsAt).toEqual(localToInstant(date, time, TZ))
    const msgs = await messagesOf(appointmentId)
    expect(msgs.map((m) => [m.templateKey, m.recipientRole, m.status])).toEqual([
      ['appointment.created', 'STAFF', 'PENDING'],
      ['appointment.h1', 'STAFF', 'PENDING'],
      ['appointment.m30', 'STAFF', 'PENDING'],
      ['appointment.start', 'STAFF', 'PENDING'],
    ])
    for (const m of msgs) expect(await jobsOf('reminders.send', m.dedupeKey)).toBe(1)
    const log = await prisma.auditLog.findFirst({
      where: { entity: 'Appointment', entityId: appointmentId },
    })
    expect(log?.action).toBe('appointment.schedule')
  })

  it('misma clave → misma cita; misma clave con otros datos → IDEMPOTENCY_MISMATCH', async () => {
    const { venue, customer } = await setup()
    const input = {
      idempotencyKey: key(),
      customerId: customer.id,
      kind: 'CALL' as const,
      ...localIn(240),
    }
    const first = await scheduleAppointment(sellerOf(venue.id), input)
    expect(await scheduleAppointment(sellerOf(venue.id), input)).toEqual(first)
    expect(await prisma.appointment.count()).toBe(1)
    await expect(
      scheduleAppointment(sellerOf(venue.id), { ...input, kind: 'VISIT' }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH' })
  })

  it('CA-15: dos altas simultáneas del mismo vendedor → la segunda espera el candado y choca', async () => {
    const { venue, customer } = await setup()
    const slot = localIn(24 * 60)
    const input = () => ({
      idempotencyKey: key(),
      customerId: customer.id,
      venueId: venue.id,
      kind: 'VISIT' as const,
      ...slot,
    })
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    let results: PromiseSettledResult<{ appointmentId: string }>[] = []
    try {
      await holder.query('BEGIN')
      await holder.query("SELECT pg_advisory_xact_lock(hashtext('appointment-seller:u-seller'))")
      const a = scheduleAppointment(sellerOf(venue.id), input())
      await waitForLockWait(observer, 1)
      const b = scheduleAppointment(sellerOf(venue.id), input())
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      results = await Promise.allSettled([a, b])
    } finally {
      await holder.end()
      await observer.end()
    }
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect(rejected.reason).toMatchObject({ code: 'APPOINTMENT_OVERLAP' })
    expect(await prisma.appointment.count()).toBe(1)
  })

  it('CA-15: A anula el solapamiento con motivo (auditado); V no puede', async () => {
    const { venue, customer } = await setup()
    await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 600,
      venueId: venue.id,
    })
    await expect(
      scheduleIn(sellerOf(venue.id), {
        customerId: customer.id,
        minutes: 620,
        venueId: venue.id,
        overlapOverrideReason: 'El cliente llega antes',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const { appointmentId } = await scheduleIn(adminOf(venue.id), {
      customerId: customer.id,
      minutes: 620,
      venueId: venue.id,
      sellerId: 'u-seller',
      overlapOverrideReason: 'El cliente llega antes',
    })
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    expect(appt.overlapOverrideReason).toBe('El cliente llega antes')
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: appointmentId } })
    expect(log.reason).toBe('El cliente llega antes')
  })

  it('CA-15: dos vendedores a la misma hora en el mismo salón → ambas se crean', async () => {
    const { venue, customer } = await setup()
    await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 900,
      venueId: venue.id,
    })
    await scheduleIn(adminOf(venue.id), {
      customerId: customer.id,
      minutes: 900,
      venueId: venue.id,
    })
    expect(await prisma.appointment.count()).toBe(2)
  })

  it('V no agenda para otro vendedor; un vendedor ajeno al salón no se asigna', async () => {
    const { venue, customer } = await setup()
    await expect(
      scheduleIn(sellerOf(venue.id), {
        customerId: customer.id,
        minutes: 300,
        sellerId: 'u-admin',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const other = await seedVenue({ name: 'Salón Terraza' })
    await expect(
      scheduleIn(owner, {
        customerId: customer.id,
        minutes: 300,
        venueId: other.id,
        sellerId: 'u-seller',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'sellerId' })
  })

  it('fuera de alcance y actor de sistema → Forbidden (CA-1, CA-23)', async () => {
    const { customer } = await setup()
    const other = await seedVenue({ name: 'Salón B' })
    const mine = await seedVenue({ name: 'Salón A' })
    await expect(
      scheduleIn(sellerOf(mine.id), { customerId: customer.id, minutes: 300, venueId: other.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      scheduleIn(systemCtx('worker:prueba'), { customerId: customer.id, minutes: 300 }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('alta rápida crea el cliente; un teléfono existente se rechaza', async () => {
    const { venue } = await setup()
    const { appointmentId } = await scheduleAppointment(sellerOf(venue.id), {
      idempotencyKey: key(),
      newCustomer: { name: 'Nueva Clienta', phone: '6645550777' },
      kind: 'CALL',
      ...localIn(300),
    })
    const appt = await prisma.appointment.findUniqueOrThrow({
      where: { id: appointmentId },
      include: { customer: true },
    })
    expect(appt.customer).toMatchObject({ name: 'Nueva Clienta', phone: '6645550777' })
    await expect(
      scheduleAppointment(sellerOf(venue.id), {
        idempotencyKey: key(),
        newCustomer: { name: 'Otra', phone: '6645550777' },
        kind: 'CALL',
        ...localIn(400),
      }),
    ).rejects.toMatchObject({ code: 'CUSTOMER_PHONE_EXISTS' })
  })

  it('alta rápida con +52 y máscara guarda 10 dígitos; el mismo número con 01 se rechaza', async () => {
    const { venue } = await setup()
    const { appointmentId } = await scheduleAppointment(sellerOf(venue.id), {
      idempotencyKey: key(),
      newCustomer: { name: 'Con lada', phone: '+52 (664) 555-0888' },
      kind: 'CALL',
      ...localIn(300),
    })
    const appt = await prisma.appointment.findUniqueOrThrow({
      where: { id: appointmentId },
      include: { customer: true },
    })
    expect(appt.customer.phone).toBe('6645550888')
    await expect(
      scheduleAppointment(sellerOf(venue.id), {
        idempotencyKey: key(),
        newCustomer: { name: 'Otra', phone: '01 664 555 0888' },
        kind: 'CALL',
        ...localIn(400),
      }),
    ).rejects.toMatchObject({ code: 'CUSTOMER_PHONE_EXISTS' })
    await expect(
      scheduleAppointment(sellerOf(venue.id), {
        idempotencyKey: key(),
        newCustomer: { name: 'Gringo', phone: '+1 664 555 0999' },
        kind: 'CALL',
        ...localIn(500),
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: 'Teléfono a 10 dígitos' })
  })

  it('un día pasado se rechaza y no inserta la cita ni el cliente (Hallazgo 22)', async () => {
    const { venue, customer } = await setup()
    await expect(
      scheduleAppointment(sellerOf(venue.id), {
        idempotencyKey: key(),
        customerId: customer.id,
        newCustomer: undefined,
        kind: 'VISIT',
        date: '2020-01-01',
        time: '10:00',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'date' })
    await expect(
      scheduleAppointment(sellerOf(venue.id), {
        idempotencyKey: key(),
        newCustomer: { name: 'Nueva', phone: '6645550999' },
        kind: 'CALL',
        date: '2020-01-01',
        time: '10:00',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'date' })
    expect(await prisma.appointment.count()).toBe(0)
    expect(await prisma.customer.count({ where: { phone: '6645550999' } })).toBe(0)
  })
})
