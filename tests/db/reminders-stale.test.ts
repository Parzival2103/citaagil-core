import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import {
  fakeCalls,
  fakeProvider,
  resetFakeProvider,
  scriptFakeSends,
  scriptFakeStatuses,
} from '@/modules/notifications/providers/fake'
import { changeAppointmentSeller } from '@/usecases/change-appointment-seller'
import { pollReminder, reconcileReminders } from '@/usecases/poll-reminder'
import { rescheduleAppointment } from '@/usecases/reschedule-appointment'
import { reconcileMessage, retryMessage } from '@/usecases/retry-message'
import { REMINDER_ACTOR, sendReminder } from '@/usecases/send-reminder'
import {
  assign,
  jobsOf,
  key,
  localIn,
  messagesOf,
  resetAppointments,
  scheduleIn,
  seedCustomer,
  setPhone,
} from '../helpers/appointments-seed'
import { adminOf, seedVenue, sellerOf } from '../helpers/scheduling-seed'

const sys = systemCtx(REMINDER_ACTOR)
const row = (id: string) => prisma.outboundMessage.findUniqueOrThrow({ where: { id } })

async function setup() {
  const venue = await seedVenue()
  await assign('u-seller', venue.id)
  await assign('u-admin', venue.id)
  await setPhone('u-seller', '6645550101')
  await setPhone('u-admin', '6645550202')
  const customer = await seedCustomer()
  const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
    customerId: customer.id,
    minutes: 180,
    venueId: venue.id,
  })
  const byKey = async (k: string, version = 1) =>
    (await messagesOf(appointmentId)).find(
      (m) => m.templateKey === k && m.scheduleVersion === version,
    )!
  return { venue, appointmentId, byKey }
}

describe('CA-19: avisos ya enviados, cambio de vendedor e inciertos', () => {
  beforeEach(async () => {
    await resetAppointments()
    resetFakeProvider()
  })

  it('reprogramar con created SENT y h1 ACCEPTED: conservan estado con stale; m30 y start se cancelan; nace rescheduled', async () => {
    const { venue, appointmentId, byKey } = await setup()
    const created = await byKey('appointment.created')
    const h1 = await byKey('appointment.h1')
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: { status: 'SENT', providerMessageId: 'p-1', sentAt: new Date() },
    })
    await prisma.outboundMessage.update({
      where: { id: h1.id },
      data: { status: 'ACCEPTED', providerMessageId: 'p-2', acceptedAt: new Date() },
    })
    await rescheduleAppointment(sellerOf(venue.id), appointmentId, {
      idempotencyKey: key(),
      ...localIn(300),
    })
    expect(await row(created.id)).toMatchObject({ status: 'SENT', staleReason: 'RESCHEDULED' })
    expect(await row(h1.id)).toMatchObject({ status: 'ACCEPTED', staleReason: 'RESCHEDULED' })
    expect(await byKey('appointment.m30')).toMatchObject({
      status: 'CANCELLED',
      cancelReason: 'RESCHEDULED',
    })
    expect(await byKey('appointment.start')).toMatchObject({
      status: 'CANCELLED',
      cancelReason: 'RESCHEDULED',
    })
    const v2 = (await messagesOf(appointmentId)).filter((m) => m.scheduleVersion === 2)
    expect(v2.map((m) => m.templateKey).sort()).toEqual([
      'appointment.h1',
      'appointment.m30',
      'appointment.rescheduled',
      'appointment.start',
    ])
    const rescheduled = v2.find((m) => m.templateKey === 'appointment.rescheduled')!
    expect(Math.abs(rescheduled.scheduledFor.getTime() - Date.now())).toBeLessThan(10_000)
  })

  it('con appointment.rescheduled deshabilitada no se crea', async () => {
    const { venue, appointmentId } = await setup()
    await prisma.messageTemplate.update({
      where: { key: 'appointment.rescheduled' },
      data: { enabled: false },
    })
    await rescheduleAppointment(sellerOf(venue.id), appointmentId, {
      idempotencyKey: key(),
      ...localIn(300),
    })
    const v2 = (await messagesOf(appointmentId)).filter((m) => m.scheduleVersion === 2)
    expect(v2.map((m) => m.templateKey)).not.toContain('appointment.rescheduled')
    expect(v2).toHaveLength(3)
  })

  it('cambiar el vendedor antes del envío: el STAFF va al teléfono nuevo, sin mensaje nuevo', async () => {
    const { venue, appointmentId, byKey } = await setup()
    await changeAppointmentSeller(adminOf(venue.id), appointmentId, {
      idempotencyKey: key(),
      sellerId: 'u-admin',
      reason: 'Reparto de citas',
    })
    const created = await byKey('appointment.created')
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('accepted')
    expect(fakeCalls()[0]?.to).toBe('526645550202')
    expect(await messagesOf(appointmentId)).toHaveLength(4)
  })

  it('uncertain ×5 sin providerMessageId: misma clave cada vez → UNCERTAIN; conciliar "enviado" audita', async () => {
    const { venue, byKey } = await setup()
    const created = await byKey('appointment.created')
    scriptFakeSends(
      Array(5).fill({ kind: 'uncertain', detail: 'Sin respuesta del proveedor a tiempo' }),
    )
    for (let i = 0; i < 4; i += 1) {
      expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
    }
    expect(await sendReminder(sys, created.id, { finalAttempt: true })).toBe('exhausted')
    expect(await row(created.id)).toMatchObject({
      status: 'UNCERTAIN',
      attempts: 5,
      providerMessageId: null,
    })
    expect(new Set(fakeCalls().map((c) => c.idempotencyKey))).toEqual(
      new Set([created.providerIdempotencyKey]),
    )

    await expect(
      reconcileMessage(sellerOf(venue.id), created.id, {
        idempotencyKey: key(),
        action: 'confirmSent',
        note: 'Lo vio',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await reconcileMessage(adminOf(venue.id), created.id, {
      idempotencyKey: key(),
      action: 'confirmSent',
      note: 'La vendedora confirmó que le llegó',
    })
    expect(await row(created.id)).toMatchObject({
      status: 'SENT',
      reconcileNote: 'La vendedora confirmó que le llegó',
    })
    const log = await prisma.auditLog.findFirstOrThrow({
      where: { entity: 'OutboundMessage', entityId: created.id },
    })
    expect(log.action).toBe('message.reconcile')
  })

  it('"reenviar como nuevo" usa clave nueva y encola; reintentar un FAILED también', async () => {
    const { venue, byKey } = await setup()
    const created = await byKey('appointment.created')
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: { status: 'UNCERTAIN', attempts: 5 },
    })
    await reconcileMessage(adminOf(venue.id), created.id, {
      idempotencyKey: key(),
      action: 'resendAsNew',
    })
    const resent = await row(created.id)
    expect(resent).toMatchObject({ status: 'PENDING', attempts: 0 })
    expect(resent.providerIdempotencyKey).not.toBe(created.providerIdempotencyKey)

    const h1 = await byKey('appointment.h1')
    await prisma.outboundMessage.update({
      where: { id: h1.id },
      data: { status: 'FAILED', attempts: 5, lastErrorKind: 'TRANSIENT' },
    })
    const input = { idempotencyKey: key() }
    await retryMessage(adminOf(venue.id), h1.id, input)
    await retryMessage(adminOf(venue.id), h1.id, input)
    const retried = await row(h1.id)
    expect(retried).toMatchObject({ status: 'PENDING', attempts: 0, lastErrorKind: null })
    expect(retried.providerIdempotencyKey).not.toBe(h1.providerIdempotencyKey)
    expect(await jobsOf('reminders.send', h1.dedupeKey)).toBe(2)
    await expect(
      retryMessage(adminOf(venue.id), (await byKey('appointment.m30')).id, {
        idempotencyKey: key(),
      }),
    ).rejects.toMatchObject({
      code: 'MESSAGE_NOT_RETRYABLE',
    })
  })

  it('UNCERTAIN con marca y primer intento de hace 24 h o más: no se llama al proveedor y queda para conciliar', async () => {
    const { byKey } = await setup()
    const created = await byKey('appointment.created')
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: {
        status: 'SENDING',
        attempts: 2,
        lastErrorKind: 'UNCERTAIN',
        firstAttemptAt: new Date(Date.now() - 25 * 3_600_000),
      },
    })
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('skipped')
    expect(fakeCalls()).toHaveLength(0)
    const after = await row(created.id)
    expect(after).toMatchObject({ status: 'UNCERTAIN', lastErrorKind: 'UNCERTAIN', attempts: 2 })
    expect(after.lastErrorDetail).toContain('24 h')
    // Ya en UNCERTAIN: un segundo trabajo tampoco hace nada.
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('skipped')
    expect(fakeCalls()).toHaveLength(0)
  })

  it('retryMessage de un UNCERTAIN dentro de 24 h: misma clave, conserva la marca, PENDING, encola y audita', async () => {
    const { venue, byKey } = await setup()
    const created = await byKey('appointment.created')
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: {
        status: 'UNCERTAIN',
        attempts: 5,
        lastErrorKind: 'UNCERTAIN',
        firstAttemptAt: new Date(Date.now() - 2 * 3_600_000),
      },
    })
    const before = await jobsOf('reminders.send', created.dedupeKey)
    await retryMessage(adminOf(venue.id), created.id, { idempotencyKey: key() })
    const after = await row(created.id)
    expect(after).toMatchObject({ status: 'PENDING', lastErrorKind: 'UNCERTAIN' })
    expect(after.providerIdempotencyKey).toBe(created.providerIdempotencyKey)
    expect(await jobsOf('reminders.send', created.dedupeKey)).toBe(before + 1)
    const log = await prisma.auditLog.findFirstOrThrow({
      where: { entity: 'OutboundMessage', entityId: created.id },
    })
    expect(log.action).toBe('message.retry')
  })

  it('retryMessage de un UNCERTAIN dentro de 24 h con proveedor sin idempotencia → MESSAGE_NOT_RETRYABLE; un FAILED sí', async () => {
    const { venue, byKey } = await setup()
    const created = await byKey('appointment.created')
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: {
        status: 'UNCERTAIN',
        attempts: 1,
        lastErrorKind: 'UNCERTAIN',
        firstAttemptAt: new Date(Date.now() - 2 * 3_600_000),
      },
    })
    const provider = fakeProvider as { idempotent: boolean }
    provider.idempotent = false
    try {
      await expect(
        retryMessage(adminOf(venue.id), created.id, { idempotencyKey: key() }),
      ).rejects.toMatchObject({ code: 'MESSAGE_NOT_RETRYABLE' })
      expect(await row(created.id)).toMatchObject({ status: 'UNCERTAIN' })
      await prisma.outboundMessage.update({
        where: { id: created.id },
        data: { status: 'FAILED', lastErrorKind: 'TRANSIENT' },
      })
      await retryMessage(adminOf(venue.id), created.id, { idempotencyKey: key() })
      expect(await row(created.id)).toMatchObject({ status: 'PENDING' })
    } finally {
      provider.idempotent = true
    }
  })

  it('retryMessage de un UNCERTAIN de más de 24 h → MESSAGE_NOT_RETRYABLE', async () => {
    const { venue, byKey } = await setup()
    const created = await byKey('appointment.created')
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: {
        status: 'UNCERTAIN',
        lastErrorKind: 'UNCERTAIN',
        firstAttemptAt: new Date(Date.now() - 25 * 3_600_000),
      },
    })
    await expect(
      retryMessage(adminOf(venue.id), created.id, { idempotencyKey: key() }),
    ).rejects.toMatchObject({
      code: 'MESSAGE_NOT_RETRYABLE',
    })
    expect(await row(created.id)).toMatchObject({ status: 'UNCERTAIN' })
  })

  it('reminders.status: sent → SENT; failed → FAILED_PROVIDER; queued → reintenta', async () => {
    const { byKey } = await setup()
    const created = await byKey('appointment.created')
    await sendReminder(sys, created.id, { finalAttempt: false })
    scriptFakeStatuses(['queued', 'sent'])
    expect(await pollReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
    expect(await pollReminder(sys, created.id, { finalAttempt: false })).toBe('sent')
    expect((await row(created.id)).sentAt).not.toBeNull()
    const h1 = await byKey('appointment.h1')
    await prisma.outboundMessage.update({
      where: { id: h1.id },
      data: { status: 'ACCEPTED', providerMessageId: 'p-9' },
    })
    scriptFakeStatuses(['failed'])
    expect(await pollReminder(sys, h1.id, { finalAttempt: false })).toBe('failed')
    expect(await row(h1.id)).toMatchObject({ status: 'FAILED_PROVIDER' })
  })

  it('reminders.reconcile: ACCEPTED de más de 24 h se vuelve a consultar', async () => {
    const { byKey } = await setup()
    const created = await byKey('appointment.created')
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: {
        status: 'ACCEPTED',
        providerMessageId: 'p-old',
        acceptedAt: new Date(Date.now() - 30 * 3_600_000),
      },
    })
    scriptFakeStatuses(['sent'])
    expect(await reconcileReminders(sys)).toEqual({ checked: 1 })
    expect(await row(created.id)).toMatchObject({ status: 'SENT' })
  })
})
