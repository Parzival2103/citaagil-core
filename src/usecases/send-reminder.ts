import { randomUUID } from 'node:crypto'
import { enqueueInTx, QUEUES } from '@/jobs/boss'
import { authorize, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { Prisma, withTx, type Tx } from '@/lib/db'
import { normalizeWhatsAppRecipient } from '@/modules/notifications/domain/phone'
import { renderTemplate, templateValues } from '@/modules/notifications/domain/templates'
import { getWhatsAppProvider } from '@/modules/notifications/providers'
import { notificationsService } from '@/modules/notifications/service'
import { notificationsOn } from './notifications-module'

export const REMINDER_ACTOR = 'worker:reminders'
const DAY_MS = 24 * 3_600_000
const MINUTE = 60_000
const NO_RETRY_DETAIL = 'El proveedor no permite reintentar sin duplicar; concilia en Mensajes'

export type SendOutcome = 'skipped' | 'cancelled' | 'failed' | 'accepted' | 'retry' | 'exhausted'

type Claim = {
  to: string
  body: string
  idempotencyKey: string
  firstAttemptAt: Date
  scheduleVersion: number
  appointmentId: string
  /** Marca pegajosa: `UNCERTAIN` si un intento anterior con esta clave quedó incierto. */
  lastErrorKind: string | null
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
  // Una sola vez y antes de la reclamación: la fase 1 solo lee `idempotent` (sin HTTP).
  const provider = getWhatsAppProvider()

  const phase1 = await withTx(async (tx): Promise<Claim | SendOutcome> => {
    const msg = await tx.outboundMessage.findUnique({
      where: { id: messageId },
      include: { appointment: { include: { customer: true, seller: true, venue: true } } },
    })
    if (!msg || (msg.status !== 'PENDING' && msg.status !== 'SENDING')) return 'skipped'
    if (!(await notificationsOn())) {
      await notificationsService.cancel(tx, msg.id, 'PLAN')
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
    // §8.1: Lebytek guarda la Idempotency-Key 24 h. Pasado ese plazo desde el primer intento, un
    // aviso con marca incierta no se reenvía solo (ni con la misma clave): queda para conciliar.
    if (
      msg.lastErrorKind === 'UNCERTAIN' &&
      msg.firstAttemptAt &&
      now.getTime() - msg.firstAttemptAt.getTime() >= DAY_MS
    ) {
      await tx.outboundMessage.updateMany({
        where: { id: msg.id, status: { in: ['PENDING', 'SENDING'] } },
        data: {
          status: 'UNCERTAIN',
          lastErrorDetail: 'Pasaron 24 h desde el primer intento: concilia manualmente',
        },
      })
      return 'skipped'
    }
    // Diseño 1.2.0 §2: sin Idempotency-Key, un intento anterior de resultado desconocido nunca se
    // repite solo. Desconocido = marca `UNCERTAIN` (también la que dejó otro proveedor) o un
    // `SENDING` ya intentado sin resultado guardado (el worker murió a media llamada). `THROTTLED` y
    // `TRANSIENT` son resultados guardados y se reintentan; para distinguirlos de un intento en
    // vuelo, con estos proveedores la reclamación borra la marca anterior.
    if (
      !provider.idempotent &&
      (msg.lastErrorKind === 'UNCERTAIN' ||
        (msg.status === 'SENDING' && msg.attempts >= 1 && msg.lastErrorKind === null))
    ) {
      await tx.outboundMessage.updateMany({
        where: { id: msg.id, status: { in: ['PENDING', 'SENDING'] } },
        data: { status: 'UNCERTAIN', lastErrorDetail: NO_RETRY_DETAIL },
      })
      return 'skipped'
    }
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
        ...(provider.idempotent ? {} : { lastErrorKind: null, lastErrorDetail: null }),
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
      lastErrorKind: msg.lastErrorKind,
    }
  })
  if (typeof phase1 === 'string') return phase1
  const claim = phase1

  const result = await provider.send({
    to: claim.to,
    body: claim.body,
    idempotencyKey: claim.idempotencyKey,
    timeoutMs: env.WHATSAPP_HTTP_TIMEOUT_MS,
  })

  // Todas las escrituras del resultado exigen `SENDING`: un trabajo duplicado y concurrente nunca
  // degrada un `ACCEPTED` ni un estado terminal. Si no coincide, no hay nada que hacer: `skipped`.
  const guarded = (tx: Tx, data: Prisma.OutboundMessageUpdateManyMutationInput) =>
    tx.outboundMessage.updateMany({ where: { id: messageId, status: 'SENDING' }, data })

  return withTx(async (tx): Promise<SendOutcome> => {
    if (result.kind === 'accepted') {
      const appt = await tx.appointment.findUniqueOrThrow({
        where: { id: claim.appointmentId },
        select: { status: true, scheduleVersion: true },
      })
      const changed = appt.status !== 'SCHEDULED' || appt.scheduleVersion !== claim.scheduleVersion
      const written = await guarded(tx, {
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
      })
      if (written.count !== 1) return 'skipped'
      await enqueueInTx(
        tx,
        QUEUES.remindersStatus,
        { messageId },
        { startAfter: new Date(Date.now() + 60_000), singletonKey: result.providerMessageId },
      )
      return 'accepted'
    }
    if (result.kind === 'rejected') {
      const written = await guarded(tx, {
        status: 'FAILED',
        lastErrorKind: `REJECTED_${result.code}`,
        lastErrorDetail: result.detail,
      })
      return written.count === 1 ? 'failed' : 'skipped'
    }
    // Una vez incierto con esta clave, el proveedor pudo haber aceptado: la marca se conserva hasta
    // `accepted` y la clave no se rota (un 429 de `throttle:api` no se guarda por clave).
    const wasUncertain = claim.lastErrorKind === 'UNCERTAIN'
    const uncertain = result.kind === 'uncertain' || wasUncertain
    const baseDetail =
      result.kind === 'throttled'
        ? `Límite del proveedor${result.retryAfterSec ? `; reintentar en ${result.retryAfterSec} s` : ''}`
        : result.detail
    const kind = uncertain ? 'UNCERTAIN' : result.kind.toUpperCase()
    const detail =
      wasUncertain && result.kind !== 'uncertain'
        ? `${baseDetail} (tras un intento incierto)`
        : baseDetail
    const windowClosed = Date.now() - claim.firstAttemptAt.getTime() >= DAY_MS
    if (uncertain && windowClosed) {
      // §8.1 (b): pasadas 24 h nunca se reenvía solo; queda para conciliación.
      const written = await guarded(tx, {
        status: 'UNCERTAIN',
        lastErrorKind: kind,
        lastErrorDetail: detail,
      })
      return written.count === 1 ? 'failed' : 'skipped'
    }
    if (uncertain && !provider.idempotent) {
      // Sin Idempotency-Key (Green API) reenviar un incierto puede duplicar el aviso: no se
      // reintenta solo; queda para conciliar en Mensajes (diseño 1.2.0 §2).
      const written = await guarded(tx, {
        status: 'UNCERTAIN',
        lastErrorKind: kind,
        lastErrorDetail: NO_RETRY_DETAIL,
      })
      return written.count === 1 ? 'failed' : 'skipped'
    }
    if (opts.finalAttempt) {
      const written = await guarded(tx, {
        status: uncertain ? 'UNCERTAIN' : 'FAILED',
        lastErrorKind: kind,
        lastErrorDetail: detail,
      })
      return written.count === 1 ? 'exhausted' : 'skipped'
    }
    // Lebytek guarda cada 4xx (también el 429) por Idempotency-Key 24 h: reintentar un `throttled`
    // con la misma clave devolvería el mismo 429, así que se rota, salvo tras un intento incierto.
    const written = await guarded(tx, {
      lastErrorKind: kind,
      lastErrorDetail: detail,
      ...(result.kind === 'throttled' && !uncertain
        ? { providerIdempotencyKey: randomUUID() }
        : {}),
    })
    return written.count === 1 ? 'retry' : 'skipped'
  })
}
