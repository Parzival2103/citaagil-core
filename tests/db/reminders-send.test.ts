import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getBoss, QUEUES } from '@/jobs/boss'
import { runRemindersSend } from '@/jobs/handlers/reminders'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import {
  fakeCalls,
  fakeProvider,
  onNextFakeSend,
  resetFakeProvider,
  scriptFakeSends,
} from '@/modules/notifications/providers/fake'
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
import { seedVenue, sellerOf } from '../helpers/scheduling-seed'
import { rescheduleAppointment } from '@/usecases/reschedule-appointment'

const sys = systemCtx(REMINDER_ACTOR)
const transient = { kind: 'transient' as const, detail: 'HTTP 503' }

async function scheduled(minutes = 180) {
  const venue = await seedVenue()
  await assign('u-seller', venue.id)
  await setPhone('u-seller', '6645550101')
  const customer = await seedCustomer('6645550900')
  const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
    customerId: customer.id,
    minutes,
    venueId: venue.id,
  })
  const created = (await messagesOf(appointmentId))[0]!
  return { venue, customer, appointmentId, created }
}

const row = (id: string) => prisma.outboundMessage.findUniqueOrThrow({ where: { id } })

describe('reminders.send (§8.1, CA-7)', () => {
  beforeEach(async () => {
    await resetAppointments()
    resetFakeProvider()
  })

  it('envía al vendedor con 52 + 10 dígitos y el cuerpo renderizado; encola la consulta de estado', async () => {
    const { created } = await scheduled()
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('accepted')
    const m = await row(created.id)
    expect(m).toMatchObject({ status: 'ACCEPTED', attempts: 1, recipientPhone: '526645550101' })
    expect(m.providerMessageId).toMatch(/^fake-/)
    expect(m.renderedBody).toContain(
      'Nueva cita:\n\n📌 Visita con Cliente Cita\n📞 Tel: (664) 555-0900',
    )
    expect(fakeCalls()[0]).toMatchObject({
      to: '526645550101',
      idempotencyKey: m.providerIdempotencyKey,
    })
    expect(await jobsOf('reminders.status', m.providerMessageId!)).toBe(1)
    const fake = await prisma.fakeWhatsAppMessage.findUniqueOrThrow({
      where: { idempotencyKey: m.providerIdempotencyKey },
    })
    expect(fake.body).toBe(m.renderedBody)
  })

  it('CA-7: transient ×2 y luego accepted → attempts 3, ACCEPTED, misma clave en los tres intentos', async () => {
    const { created } = await scheduled()
    scriptFakeSends([transient, transient])
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
    expect(await row(created.id)).toMatchObject({
      status: 'SENDING',
      lastErrorKind: 'TRANSIENT',
      lastErrorDetail: 'HTTP 503',
    })
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('accepted')
    expect(await row(created.id)).toMatchObject({ status: 'ACCEPTED', attempts: 3 })
    expect(new Set(fakeCalls().map((c) => c.idempotencyKey)).size).toBe(1)
  })

  it('CA-7: cinco transient → FAILED con el detalle; el handler lanza para que pg-boss lo mande a la DLQ', async () => {
    const { created } = await scheduled()
    scriptFakeSends(Array(5).fill(transient))
    for (let retryCount = 0; retryCount < 4; retryCount += 1) {
      await expect(
        runRemindersSend([{ data: { messageId: created.id }, retryCount }]),
      ).rejects.toThrow()
    }
    await expect(
      runRemindersSend([{ data: { messageId: created.id }, retryCount: 4 }]),
    ).rejects.toThrow()
    expect(await row(created.id)).toMatchObject({
      status: 'FAILED',
      attempts: 5,
      lastErrorDetail: 'HTTP 503',
    })
    const boss = await getBoss()
    expect((await boss.getQueue(QUEUES.remindersSend))?.deadLetter).toBe(QUEUES.remindersDlq)
  })

  it('rejected → FAILED sin reintento', async () => {
    const { created } = await scheduled()
    scriptFakeSends([{ kind: 'rejected', code: 'VALIDATION', detail: 'HTTP 422' }])
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('failed')
    expect(await row(created.id)).toMatchObject({
      status: 'FAILED',
      lastErrorKind: 'REJECTED_VALIDATION',
    })
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('skipped')
  })

  it('throttled rota la clave antes del reintento (Lebytek guarda el 429 por clave 24 h)', async () => {
    const { created } = await scheduled()
    scriptFakeSends([{ kind: 'throttled', retryAfterSec: 30 }])
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
    const after = await row(created.id)
    expect(after).toMatchObject({ status: 'SENDING', lastErrorKind: 'THROTTLED' })
    expect(after.providerIdempotencyKey).not.toBe(created.providerIdempotencyKey)
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('accepted')
    expect(fakeCalls().map((c) => c.idempotencyKey)).toEqual([
      created.providerIdempotencyKey,
      after.providerIdempotencyKey,
    ])
  })

  it('uncertain → throttled → accepted usa UNA clave en las tres llamadas', async () => {
    const { created } = await scheduled()
    scriptFakeSends([
      { kind: 'uncertain', detail: 'timeout' },
      { kind: 'throttled', retryAfterSec: 30 },
    ])
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
    const mid = await row(created.id)
    expect(mid).toMatchObject({ status: 'SENDING', lastErrorKind: 'UNCERTAIN' })
    expect(mid.providerIdempotencyKey).toBe(created.providerIdempotencyKey)
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('accepted')
    expect(await row(created.id)).toMatchObject({ status: 'ACCEPTED', lastErrorKind: null })
    expect(new Set(fakeCalls().map((c) => c.idempotencyKey))).toEqual(
      new Set([created.providerIdempotencyKey]),
    )
    expect(fakeCalls()).toHaveLength(3)
  })

  it('uncertain → throttled → throttled conserva la clave y la marca UNCERTAIN', async () => {
    const { created } = await scheduled()
    scriptFakeSends([
      { kind: 'uncertain', detail: 'timeout' },
      { kind: 'throttled' },
      { kind: 'throttled' },
    ])
    for (let i = 0; i < 3; i += 1) {
      expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
    }
    const after = await row(created.id)
    expect(after).toMatchObject({ status: 'SENDING', lastErrorKind: 'UNCERTAIN' })
    expect(after.lastErrorDetail).toContain('tras un intento incierto')
    expect(after.providerIdempotencyKey).toBe(created.providerIdempotencyKey)
    expect(new Set(fakeCalls().map((c) => c.idempotencyKey)).size).toBe(1)
  })

  it('último intento tras un uncertain y un transient final → UNCERTAIN y exhausted', async () => {
    const { created } = await scheduled()
    scriptFakeSends([{ kind: 'uncertain', detail: 'timeout' }, transient])
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
    expect(await sendReminder(sys, created.id, { finalAttempt: true })).toBe('exhausted')
    expect(await row(created.id)).toMatchObject({ status: 'UNCERTAIN', lastErrorKind: 'UNCERTAIN' })
  })

  it('un resultado tardío no degrada un mensaje que ya no está en SENDING', async () => {
    const { created } = await scheduled()
    onNextFakeSend(async () => {
      await prisma.outboundMessage.update({
        where: { id: created.id },
        data: { status: 'ACCEPTED', providerMessageId: 'otro' },
      })
    })
    scriptFakeSends([transient])
    expect(await sendReminder(sys, created.id, { finalAttempt: true })).toBe('skipped')
    expect(await row(created.id)).toMatchObject({ status: 'ACCEPTED', providerMessageId: 'otro' })
  })

  it('teléfono inválido → FAILED(INVALID_PHONE) sin llamar al proveedor', async () => {
    const { created } = await scheduled()
    await setPhone('u-seller', null)
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('failed')
    expect(await row(created.id)).toMatchObject({
      status: 'FAILED',
      lastErrorKind: 'INVALID_PHONE',
    })
    expect(fakeCalls()).toHaveLength(0)
  })

  it('tarde más que la tolerancia → CANCELLED(LATE)', async () => {
    const { created } = await scheduled()
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: { scheduledFor: new Date(Date.now() - 20 * 60_000) },
    })
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('cancelled')
    expect(await row(created.id)).toMatchObject({ status: 'CANCELLED', cancelReason: 'LATE' })
  })

  it('tarde más que la tolerancia: en reintento manual se envía igual', async () => {
    const { created } = await scheduled()
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: { scheduledFor: new Date(Date.now() - 20 * 60_000) },
    })
    expect(await sendReminder(sys, created.id, { finalAttempt: false, manual: true })).toBe(
      'accepted',
    )
  })

  it('plantilla deshabilitada al enviar → CANCELLED(TEMPLATE_DISABLED)', async () => {
    const { created } = await scheduled()
    await prisma.messageTemplate.update({
      where: { key: 'appointment.created' },
      data: { enabled: false },
    })
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('cancelled')
    expect(await row(created.id)).toMatchObject({
      status: 'CANCELLED',
      cancelReason: 'TEMPLATE_DISABLED',
    })
  })

  it('STAFF y CUSTOMER al mismo teléfono → solo STAFF; el de CUSTOMER queda CANCELLED(DUPLICATE_PHONE)', async () => {
    const venue = await seedVenue()
    await assign('u-seller', venue.id)
    await setPhone('u-seller', '6645550101')
    await prisma.messageTemplate.update({
      where: { key: 'appointment.created' },
      data: { recipients: 'BOTH' },
    })
    const customer = await seedCustomer('6645550101')
    const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 180,
      venueId: venue.id,
    })
    const both = (await messagesOf(appointmentId)).filter(
      (m) => m.templateKey === 'appointment.created',
    )
    const customerMsg = both.find((m) => m.recipientRole === 'CUSTOMER')!
    expect(await sendReminder(sys, customerMsg.id, { finalAttempt: false })).toBe('cancelled')
    expect(await row(customerMsg.id)).toMatchObject({
      status: 'CANCELLED',
      cancelReason: 'DUPLICATE_PHONE',
    })
  })

  it('versión vieja (cita reprogramada) → no envía', async () => {
    const { created, appointmentId, venue } = await scheduled()
    await rescheduleAppointment(sellerOf(venue.id), appointmentId, {
      idempotencyKey: key(),
      ...localIn(400),
    })
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('skipped')
    expect(fakeCalls()).toHaveLength(0)
  })

  it('si la cita cambia durante la llamada: ACCEPTED + stale RESCHEDULED', async () => {
    const { created, appointmentId, venue } = await scheduled()
    onNextFakeSend(async () => {
      await rescheduleAppointment(sellerOf(venue.id), appointmentId, {
        idempotencyKey: key(),
        ...localIn(500),
      })
    })
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('accepted')
    expect(await row(created.id)).toMatchObject({ status: 'ACCEPTED', staleReason: 'RESCHEDULED' })
  })

  it('uncertain pasadas 24 h desde el primer intento → UNCERTAIN sin más reintentos', async () => {
    const { created } = await scheduled()
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: {
        status: 'SENDING',
        attempts: 2,
        firstAttemptAt: new Date(Date.now() - 25 * 3_600_000),
      },
    })
    scriptFakeSends([{ kind: 'uncertain', detail: 'timeout' }])
    expect(await sendReminder(sys, created.id, { finalAttempt: false, manual: true })).toBe(
      'failed',
    )
    expect(await row(created.id)).toMatchObject({ status: 'UNCERTAIN', lastErrorKind: 'UNCERTAIN' })
  })

  describe('proveedor sin idempotencia (Green API)', () => {
    const provider = fakeProvider as { idempotent: boolean }
    beforeEach(() => {
      provider.idempotent = false
    })
    afterEach(() => {
      provider.idempotent = true
    })

    it('uncertain en el primer intento → UNCERTAIN terminal, sin reprogramar ni reenviar', async () => {
      const { created } = await scheduled()
      scriptFakeSends([{ kind: 'uncertain', detail: 'timeout' }])
      expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('failed')
      expect(await row(created.id)).toMatchObject({
        status: 'UNCERTAIN',
        attempts: 1,
        lastErrorKind: 'UNCERTAIN',
        lastErrorDetail: 'El proveedor no permite reintentar sin duplicar; concilia en Mensajes',
      })
      expect(fakeCalls()).toHaveLength(1)
      // Un trabajo duplicado no vuelve a enviar: el mensaje ya no está PENDING/SENDING.
      expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('skipped')
      expect(fakeCalls()).toHaveLength(1)
    })

    it('transient no se trata como incierto: sigue reintentando', async () => {
      const { created } = await scheduled()
      scriptFakeSends([transient])
      expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
      expect(await row(created.id)).toMatchObject({ status: 'SENDING' })
    })

    const NO_RETRY = 'El proveedor no permite reintentar sin duplicar; concilia en Mensajes'
    const prior = (
      id: string,
      data: { status: 'PENDING' | 'SENDING'; attempts: number; lastErrorKind: string | null },
    ) =>
      prisma.outboundMessage.update({
        where: { id },
        data: { ...data, firstAttemptAt: data.attempts > 0 ? new Date() : null },
      })

    it('intento anterior sin resultado (worker caído a media llamada) → UNCERTAIN sin llamar', async () => {
      const { created } = await scheduled()
      await prior(created.id, { status: 'SENDING', attempts: 1, lastErrorKind: null })
      expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('skipped')
      expect(fakeCalls()).toHaveLength(0)
      expect(await row(created.id)).toMatchObject({
        status: 'UNCERTAIN',
        attempts: 1,
        lastErrorDetail: NO_RETRY,
      })
    })

    it('incierto dejado por otro proveedor (cambio de Lebytek a Green API) → UNCERTAIN sin llamar', async () => {
      const { created } = await scheduled()
      await prior(created.id, { status: 'SENDING', attempts: 1, lastErrorKind: 'UNCERTAIN' })
      expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('skipped')
      expect(fakeCalls()).toHaveLength(0)
      expect(await row(created.id)).toMatchObject({
        status: 'UNCERTAIN',
        lastErrorKind: 'UNCERTAIN',
        lastErrorDetail: NO_RETRY,
      })
    })

    it('incierto reintentado a mano con Lebytek (PENDING con marca) → UNCERTAIN sin llamar', async () => {
      const { created } = await scheduled()
      await prior(created.id, { status: 'PENDING', attempts: 2, lastErrorKind: 'UNCERTAIN' })
      expect(await sendReminder(sys, created.id, { finalAttempt: false, manual: true })).toBe(
        'skipped',
      )
      expect(fakeCalls()).toHaveLength(0)
      expect(await row(created.id)).toMatchObject({ status: 'UNCERTAIN' })
    })

    it.each(['TRANSIENT', 'THROTTLED'])(
      'último intento registrado como %s → se reintenta y envía',
      async (kind) => {
        const { created } = await scheduled()
        await prior(created.id, { status: 'SENDING', attempts: 1, lastErrorKind: kind })
        expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('accepted')
        expect(fakeCalls()).toHaveLength(1)
        expect(await row(created.id)).toMatchObject({ status: 'ACCEPTED', attempts: 2 })
      },
    )

    it('PENDING sin intentos → envía como siempre', async () => {
      const { created } = await scheduled()
      expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('accepted')
      expect(fakeCalls()).toHaveLength(1)
    })

    it('transient registrado y luego caída a media llamada → no se reenvía', async () => {
      const { created } = await scheduled()
      scriptFakeSends([transient])
      expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
      // El segundo intento sale al proveedor y el worker muere antes de guardar el resultado.
      onNextFakeSend(async () => {
        throw new Error('worker detenido')
      })
      await expect(sendReminder(sys, created.id, { finalAttempt: false })).rejects.toThrow()
      expect(await row(created.id)).toMatchObject({ status: 'SENDING', attempts: 2 })
      expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('skipped')
      expect(fakeCalls()).toHaveLength(2)
      expect(await row(created.id)).toMatchObject({
        status: 'UNCERTAIN',
        lastErrorDetail: NO_RETRY,
      })
    })
  })

  it('con proveedor idempotente, un intento anterior sin resultado se reenvía con la misma clave', async () => {
    const { created } = await scheduled()
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: { status: 'SENDING', attempts: 1, firstAttemptAt: new Date(), lastErrorKind: null },
    })
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('accepted')
    expect(fakeCalls().map((c) => c.idempotencyKey)).toEqual([created.providerIdempotencyKey])
    expect(await row(created.id)).toMatchObject({ status: 'ACCEPTED', attempts: 2 })
  })

  it('con proveedor idempotente, uncertain en el primer intento sigue reintentando', async () => {
    const { created } = await scheduled()
    scriptFakeSends([{ kind: 'uncertain', detail: 'timeout' }])
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
    expect(await row(created.id)).toMatchObject({ status: 'SENDING', lastErrorKind: 'UNCERTAIN' })
  })
})
