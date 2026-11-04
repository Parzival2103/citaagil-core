import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { cancelAppointment } from '@/usecases/cancel-appointment'
import { changeAppointmentSeller } from '@/usecases/change-appointment-seller'
import { closeAppointment } from '@/usecases/close-appointment'
import { rescheduleAppointment } from '@/usecases/reschedule-appointment'
import { updateAppointment } from '@/usecases/update-appointment'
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
import { adminOf, owner, seedVenue, sellerOf } from '../helpers/scheduling-seed'

async function setup() {
  const venue = await seedVenue()
  await assign('u-seller', venue.id)
  await assign('u-admin', venue.id)
  const customer = await seedCustomer()
  return { venue, customer }
}

describe('ciclo de la cita y sus avisos (CA-7)', () => {
  beforeEach(resetAppointments)

  it('cita a 20 min: h1 y m30 nacen CANCELLED(TOO_LATE); created y start PENDING con su trabajo', async () => {
    const { venue, customer } = await setup()
    const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 20,
      venueId: venue.id,
    })
    const msgs = await messagesOf(appointmentId)
    expect(
      Object.fromEntries(msgs.map((m) => [m.templateKey, [m.status, m.cancelReason]])),
    ).toEqual({
      'appointment.created': ['PENDING', null],
      'appointment.h1': ['CANCELLED', 'TOO_LATE'],
      'appointment.m30': ['CANCELLED', 'TOO_LATE'],
      'appointment.start': ['PENDING', null],
    })
    expect(await jobsOf('reminders.send')).toBe(2)
  })

  it('reprogramar antes de cualquier envío: los 4 CANCELLED(RESCHEDULED) y 4 nuevos con versión 2', async () => {
    const { venue, customer } = await setup()
    const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 180,
      venueId: venue.id,
    })
    const result = await rescheduleAppointment(sellerOf(venue.id), appointmentId, {
      idempotencyKey: key(),
      ...localIn(300),
    })
    expect(result.scheduleVersion).toBe(2)
    const msgs = await messagesOf(appointmentId)
    const v1 = msgs.filter((m) => m.scheduleVersion === 1)
    const v2 = msgs.filter((m) => m.scheduleVersion === 2)
    expect(v1.map((m) => [m.status, m.cancelReason])).toEqual(
      Array(4).fill(['CANCELLED', 'RESCHEDULED']),
    )
    expect(v2.map((m) => m.templateKey).sort()).toEqual([
      'appointment.h1',
      'appointment.m30',
      'appointment.rescheduled',
      'appointment.start',
    ])
    expect(v2.every((m) => m.status === 'PENDING')).toBe(true)
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    const h1 = v2.find((m) => m.templateKey === 'appointment.h1')!
    expect(h1.scheduledFor.getTime()).toBe(appt.startsAt.getTime() - 60 * 60_000)
    expect(await jobsOf('reminders.send')).toBe(8)
  })

  it('cancelar deja CANCELLED(APPOINTMENT_CANCELLED) solo los PENDING; el enviado queda stale', async () => {
    const { venue, customer } = await setup()
    const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 180,
      venueId: venue.id,
    })
    const created = (await messagesOf(appointmentId))[0]!
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: { status: 'SENT', sentAt: new Date(), providerMessageId: 'p-1' },
    })
    await cancelAppointment(sellerOf(venue.id), appointmentId, {
      idempotencyKey: key(),
      reason: 'El cliente ya no vendrá',
    })
    const msgs = await messagesOf(appointmentId)
    expect(msgs.map((m) => [m.templateKey, m.status, m.cancelReason, m.staleReason])).toEqual([
      ['appointment.created', 'SENT', null, 'APPOINTMENT_CANCELLED'],
      ['appointment.h1', 'CANCELLED', 'APPOINTMENT_CANCELLED', null],
      ['appointment.m30', 'CANCELLED', 'APPOINTMENT_CANCELLED', null],
      ['appointment.start', 'CANCELLED', 'APPOINTMENT_CANCELLED', null],
    ])
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    expect(appt).toMatchObject({ status: 'CANCELLED', cancelReason: 'El cliente ya no vendrá' })
    await expect(
      rescheduleAppointment(sellerOf(venue.id), appointmentId, {
        idempotencyKey: key(),
        ...localIn(400),
      }),
    ).rejects.toMatchObject({ code: 'APPOINTMENT_NOT_SCHEDULED' })
  })

  it('reprogramar revisa solapamiento sin chocar consigo misma; misma clave → mismo resultado', async () => {
    const { venue, customer } = await setup()
    const a = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 600,
      venueId: venue.id,
    })
    const b = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 800,
      venueId: venue.id,
    })
    const input = { idempotencyKey: key(), ...localIn(610) }
    const moved = await rescheduleAppointment(sellerOf(venue.id), a.appointmentId, input)
    expect(await rescheduleAppointment(sellerOf(venue.id), a.appointmentId, input)).toEqual(moved)
    await expect(
      rescheduleAppointment(sellerOf(venue.id), b.appointmentId, {
        idempotencyKey: key(),
        ...localIn(620),
      }),
    ).rejects.toMatchObject({ code: 'APPOINTMENT_OVERLAP' })
  })

  it('cambiar vendedor (A, motivo) no crea mensajes; revisa el solapamiento del nuevo; V no puede', async () => {
    const { venue, customer } = await setup()
    const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 180,
      venueId: venue.id,
    })
    const input = {
      idempotencyKey: key(),
      sellerId: 'u-admin',
      reason: 'Vacaciones de la vendedora',
    }
    await expect(
      changeAppointmentSeller(sellerOf(venue.id), appointmentId, input),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await changeAppointmentSeller(adminOf(venue.id), appointmentId, input)
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    expect(appt.sellerId).toBe('u-admin')
    expect(await messagesOf(appointmentId)).toHaveLength(4)
    const busy = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 185,
      venueId: venue.id,
    })
    await expect(
      changeAppointmentSeller(adminOf(venue.id), busy.appointmentId, {
        idempotencyKey: key(),
        sellerId: 'u-admin',
        reason: 'Reparto de citas',
      }),
    ).rejects.toMatchObject({ code: 'APPOINTMENT_OVERLAP' })
  })

  it('editar datos no sube versión ni toca mensajes; V no edita citas ajenas', async () => {
    const { venue, customer } = await setup()
    const { appointmentId } = await scheduleIn(adminOf(venue.id), {
      customerId: customer.id,
      minutes: 180,
      venueId: venue.id,
    })
    const input = {
      idempotencyKey: key(),
      kind: 'CALL' as const,
      venueId: null,
      interestDate: '2030-05-01',
      notes: 'Llamar antes',
    }
    await expect(updateAppointment(sellerOf(venue.id), appointmentId, input)).rejects.toMatchObject(
      {
        code: 'FORBIDDEN',
      },
    )
    await updateAppointment(adminOf(venue.id), appointmentId, input)
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    expect(appt).toMatchObject({
      kind: 'CALL',
      venueId: null,
      interestDate: '2030-05-01',
      notes: 'Llamar antes',
      scheduleVersion: 1,
    })
    expect((await messagesOf(appointmentId)).every((m) => m.status === 'PENDING')).toBe(true)
  })

  it('cerrar solo desde la hora de inicio; los PENDING restantes → CANCELLED(APPOINTMENT_CLOSED)', async () => {
    const { venue, customer } = await setup()
    const future = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 180,
      venueId: venue.id,
    })
    await expect(
      closeAppointment(sellerOf(venue.id), future.appointmentId, {
        idempotencyKey: key(),
        outcome: 'DONE',
      }),
    ).rejects.toMatchObject({ code: 'APPOINTMENT_NOT_STARTED' })
    await prisma.appointment.update({
      where: { id: future.appointmentId },
      data: { startsAt: new Date(Date.now() - 5 * 60_000) },
    })
    await closeAppointment(owner, future.appointmentId, {
      idempotencyKey: key(),
      outcome: 'NO_SHOW',
    })
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: future.appointmentId } })
    expect(appt.status).toBe('NO_SHOW')
    expect(appt.closedAt).not.toBeNull()
    const msgs = await messagesOf(future.appointmentId)
    expect(
      msgs.every((m) => m.status === 'CANCELLED' && m.cancelReason === 'APPOINTMENT_CLOSED'),
    ).toBe(true)
  })

  it('reprogramar a un día pasado se rechaza; las demás ediciones de la cita siguen igual (Hallazgo 22)', async () => {
    const { venue, customer } = await setup()
    const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 180,
      venueId: venue.id,
    })
    const before = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    await expect(
      rescheduleAppointment(sellerOf(venue.id), appointmentId, {
        idempotencyKey: key(),
        date: '2020-01-01',
        time: '10:00',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'date' })
    const after = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    expect(after.startsAt).toEqual(before.startsAt)
    expect(after.scheduleVersion).toBe(before.scheduleVersion)
    await updateAppointment(sellerOf(venue.id), appointmentId, {
      idempotencyKey: key(),
      kind: 'CALL',
      venueId: null,
      interestDate: '2020-01-01',
      notes: 'Nota',
    })
    // La fecha de interés no pasa por la guarda de día pasado: se guarda tal cual se mandó.
    const edited = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    expect(edited.interestDate).toBe('2020-01-01')
    expect(edited.notes).toBe('Nota')
  })
})
