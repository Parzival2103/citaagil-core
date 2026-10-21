import { randomUUID } from 'node:crypto'
import { enqueueInTx, QUEUES } from '@/jobs/boss'
import { authorize, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { withTx } from '@/lib/db'
import { normalizeWhatsAppRecipient } from '@/modules/notifications/domain/phone'
import { renderTemplate, templateValues } from '@/modules/notifications/domain/templates'
import { getWhatsAppProvider } from '@/modules/notifications/providers'
import { notificationsService } from '@/modules/notifications/service'
import { notificationsOn } from './notifications-module'

export const REMINDER_ACTOR = 'worker:reminders'
const DAY_MS = 24 * 3_600_000
const MINUTE = 60_000

export type SendOutcome = 'skipped' | 'cancelled' | 'failed' | 'accepted' | 'retry' | 'exhausted'

type Claim = {
  to: string
  body: string
  idempotencyKey: string
  firstAttemptAt: Date
  scheduleVersion: number
  appointmentId: string
}

/**
 * §8.1 handler de `reminders.send`. Fase 1 (transacción corta): comprobaciones y reclamación
 * condicional. Fase 2: llamada al proveedor sin transacción. Fase 3: resultado. Un `retry` o un
 * `exhausted` lo convierte el handler en excepción para que pg-boss reintente o mande a la DLQ.
 */
export async function sendReminder(
  ctx: Ctx,
  messageId: string,
  opts: { finalAttempt: boolean; manual?: boolean },
): Promise<SendOutcome> {
  authorize(ctx, 'system.sendMessage')
  const now = new Date()

  const phase1 = await withTx(async (tx): Promise<Claim | SendOutcome> => {
    const msg = await tx.outboundMessage.findUnique({
      where: { id: messageId },
      include: { appointment: { include: { customer: true, seller: true, venue: true } } },
    })
    if (!msg || (msg.status !== 'PENDING' && msg.status !== 'SENDING')) return 'skipped'
    if (!(await notificationsOn(tx))) {
      await notificationsService.cancel(tx, msg.id, 'MODULE_DISABLED')
      return 'cancelled'
    }
    const appt = msg.appointment
    if (appt.status !== 'SCHEDULED' || appt.scheduleVersion !== msg.scheduleVersion)
      return 'skipped'
    const template = await tx.messageTemplate.findUniqueOrThrow({ where: { key: msg.templateKey } })
    if (!template.enabled) {
      await notificationsService.cancel(tx, msg.id, 'TEMPLATE_DISABLED')
      return 'cancelled'
    }
    const settings = await tx.settings.findUniqueOrThrow({
      where: { id: 1 },
      select: { reminderLateToleranceMin: true },
    })
    if (
      !opts.manual &&
      now.getTime() - msg.scheduledFor.getTime() > settings.reminderLateToleranceMin * MINUTE
    ) {
      await notificationsService.cancel(tx, msg.id, 'LATE')
      return 'cancelled'
    }
    // Destinatario resuelto en este momento: vendedor vigente o cliente vigente (CA-19).
    const to = normalizeWhatsAppRecipient(
      msg.recipientRole === 'STAFF' ? appt.seller.phone : appt.customer.phone,
    )
    if (!to) {
      await notificationsService.fail(tx, msg.id, 'INVALID_PHONE', 'Teléfono ausente o inválido')
      return 'failed'
    }
    if (msg.recipientRole === 'CUSTOMER' && normalizeWhatsAppRecipient(appt.seller.phone) === to) {
      const staffTwin = await tx.outboundMessage.findUnique({
        where: { dedupeKey: `${appt.id}:${msg.templateKey}:STAFF:${msg.scheduleVersion}` },
        select: { id: true },
      })
      if (staffTwin) {
        await notificationsService.cancel(tx, msg.id, 'DUPLICATE_PHONE')
        return 'cancelled'
      }
    }
    const body = renderTemplate(
      template.body,
      templateValues({
        customerName: appt.customer.name,
        customerPhone: appt.customer.phone,
        startsAt: appt.startsAt,
        timeZone: appt.timeZone,
        kind: appt.kind,
        venueName: appt.venue?.name ?? null,
        sellerName: appt.seller.name,
        interestDate: appt.interestDate,
      }),
    )
    const firstAttemptAt = msg.firstAttemptAt ?? now
    const claimed = await tx.outboundMessage.updateMany({
      where: {
        id: msg.id,
        status: { in: ['PENDING', 'SENDING'] },
        scheduleVersion: appt.scheduleVersion,
      },
      data: {
        status: 'SENDING',
        claimedAt: now,
        attempts: { increment: 1 },
        firstAttemptAt,
        recipientPhone: to,
        renderedBody: body,
      },
    })
    if (claimed.count !== 1) return 'skipped'
    return {
      to,
      body,
      idempotencyKey: msg.providerIdempotencyKey,
      firstAttemptAt,
      scheduleVersion: msg.scheduleVersion,
      appointmentId: appt.id,
    }
  })
  if (typeof phase1 === 'string') return phase1
  const claim = phase1

  const result = await getWhatsAppProvider().send({
    to: claim.to,
    body: claim.body,
    idempotencyKey: claim.idempotencyKey,
    timeoutMs: env.WHATSAPP_HTTP_TIMEOUT_MS,
  })

  return withTx(async (tx): Promise<SendOutcome> => {
    if (result.kind === 'accepted') {
      const appt = await tx.appointment.findUniqueOrThrow({
        where: { id: claim.appointmentId },
        select: { status: true, scheduleVersion: true },
      })
      const changed = appt.status !== 'SCHEDULED' || appt.scheduleVersion !== claim.scheduleVersion
      await tx.outboundMessage.update({
        where: { id: messageId },
        data: {
          status: 'ACCEPTED',
          providerMessageId: result.providerMessageId,
          acceptedAt: new Date(),
          lastErrorKind: null,
          lastErrorDetail: null,
          ...(changed
            ? {
                staleAt: new Date(),
                staleReason:
                  appt.status === 'SCHEDULED'
                    ? 'RESCHEDULED'
                    : appt.status === 'CANCELLED'
                      ? 'APPOINTMENT_CANCELLED'
                      : 'APPOINTMENT_CLOSED',
              }
            : {}),
        },
      })
      await enqueueInTx(
        tx,
        QUEUES.remindersStatus,
        { messageId },
        { startAfter: new Date(Date.now() + 60_000), singletonKey: result.providerMessageId },
      )
      return 'accepted'
    }
    if (result.kind === 'rejected') {
      await notificationsService.fail(tx, messageId, `REJECTED_${result.code}`, result.detail)
      return 'failed'
    }
    const kind = result.kind.toUpperCase()
    const detail =
      result.kind === 'throttled'
        ? `Límite del proveedor${result.retryAfterSec ? `; reintentar en ${result.retryAfterSec} s` : ''}`
        : result.detail
    const windowClosed = Date.now() - claim.firstAttemptAt.getTime() >= DAY_MS
    if (result.kind === 'uncertain' && windowClosed) {
      // §8.1 (b): pasadas 24 h nunca se reenvía solo; queda para conciliación.
      await tx.outboundMessage.update({
        where: { id: messageId },
        data: { status: 'UNCERTAIN', lastErrorKind: kind, lastErrorDetail: detail },
      })
      return 'failed'
    }
    if (opts.finalAttempt) {
      await tx.outboundMessage.update({
        where: { id: messageId },
        data: {
          status: result.kind === 'uncertain' ? 'UNCERTAIN' : 'FAILED',
          lastErrorKind: kind,
          lastErrorDetail: detail,
        },
      })
      return 'exhausted'
    }
    // Lebytek guarda cada 4xx (también el 429) por Idempotency-Key 24 h: reintentar con la misma
    // clave devolvería el mismo 429. `transient` y `uncertain` conservan la clave (no se duplica).
    await tx.outboundMessage.update({
      where: { id: messageId },
      data: {
        lastErrorKind: kind,
        lastErrorDetail: detail,
        ...(result.kind === 'throttled' ? { providerIdempotencyKey: randomUUID() } : {}),
      },
    })
    return 'retry'
  })
}
