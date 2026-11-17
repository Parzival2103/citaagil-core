import { randomUUID } from 'node:crypto'
import { actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx, type Tx } from '@/lib/db'
import { ConflictError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { assertAppointmentScope } from '@/modules/appointments/access'
import {
  reconcileMessageSchema,
  retryMessageSchema,
  type ReconcileMessageInput,
  type RetryMessageInput,
} from '@/modules/notifications/schemas'
import { RETRY_WINDOW_MS } from '@/modules/notifications/domain/actions'
import { parseInput } from '@/modules/scheduling/schemas'
import { getWhatsAppProvider } from '@/modules/notifications/providers'
import { enqueueReminder } from './appointment-messages'
import { assertNotificationsOn } from './notifications-module'

function notRetryable(): ConflictError {
  return new ConflictError('MESSAGE_NOT_RETRYABLE', 'Este aviso no se puede reintentar.')
}

async function lockMessage(tx: Tx, ctx: Ctx, messageId: string) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM outbound_messages WHERE id = ${messageId} FOR UPDATE`
  if (rows.length === 0) throw new NotFoundError('Aviso')
  const msg = await tx.outboundMessage.findUniqueOrThrow({
    where: { id: messageId },
    include: {
      appointment: {
        select: { id: true, venueId: true, sellerId: true, status: true, scheduleVersion: true },
      },
    },
  })
  await assertAppointmentScope(tx, ctx, msg.appointment)
  return msg
}

/** Solo tiene sentido reenviar el aviso de una cita vigente y de su versión actual. */
function assertStillRelevant(msg: {
  scheduleVersion: number
  appointment: { status: string; scheduleVersion: number }
}) {
  if (
    msg.appointment.status !== 'SCHEDULED' ||
    msg.appointment.scheduleVersion !== msg.scheduleVersion
  ) {
    throw notRetryable()
  }
}

/** §8.1: FAILED/FAILED_PROVIDER → clave nueva; UNCERTAIN dentro de 24 h → misma clave. P/A, auditado. */
export async function retryMessage(
  ctx: Ctx,
  messageId: string,
  raw: RetryMessageInput,
): Promise<{ messageId: string }> {
  authorize(ctx, 'message.manage')
  const input = parseInput(retryMessageSchema, raw)
  await assertNotificationsOn()
  return withTx(async (tx) => {
    const msg = await lockMessage(tx, ctx, messageId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'message.retry',
        key: input.idempotencyKey,
        actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
        request: { messageId },
      },
      async () => {
        assertStillRelevant(msg)
        const failed = msg.status === 'FAILED' || msg.status === 'FAILED_PROVIDER'
        const uncertainInWindow =
          msg.status === 'UNCERTAIN' &&
          msg.firstAttemptAt !== null &&
          Date.now() - msg.firstAttemptAt.getTime() < RETRY_WINDOW_MS
        if (!failed && !uncertainInWindow) throw notRetryable()
        // Sin idempotencia (Green API) reintentar un incierto con la misma clave duplica: se concilia.
        if (!failed && !getWhatsAppProvider().idempotent) throw notRetryable()
        const updated = await tx.outboundMessage.update({
          where: { id: msg.id },
          data: failed
            ? {
                status: 'PENDING',
                providerIdempotencyKey: randomUUID(),
                attempts: 0,
                firstAttemptAt: null,
                lastErrorKind: null,
                lastErrorDetail: null,
                providerMessageId: null,
              }
            : { status: 'PENDING' },
        })
        await enqueueReminder(tx, updated, { manual: true })
        await audit.record(tx, {
          actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
          actorLabel: actorLabel(ctx),
          action: 'message.retry',
          entity: 'OutboundMessage',
          entityId: msg.id,
          before: { status: msg.status },
          after: { status: 'PENDING', newKey: failed },
        })
        return { messageId: msg.id }
      },
    )
    return data
  })
}

/** §8.1: conciliar un `UNCERTAIN` — "confirmar enviado" (con nota) o "reenviar como nuevo". */
export async function reconcileMessage(
  ctx: Ctx,
  messageId: string,
  raw: ReconcileMessageInput,
): Promise<{ messageId: string }> {
  authorize(ctx, 'message.manage')
  const input = parseInput(reconcileMessageSchema, raw)
  await assertNotificationsOn()
  return withTx(async (tx) => {
    const msg = await lockMessage(tx, ctx, messageId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'message.reconcile',
        key: input.idempotencyKey,
        actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
        request: { messageId, action: input.action, note: input.note ?? null },
      },
      async () => {
        if (msg.status !== 'UNCERTAIN') throw notRetryable()
        if (input.action === 'confirmSent') {
          await tx.outboundMessage.update({
            where: { id: msg.id },
            data: { status: 'SENT', sentAt: new Date(), reconcileNote: input.note ?? null },
          })
        } else {
          assertStillRelevant(msg)
          const updated = await tx.outboundMessage.update({
            where: { id: msg.id },
            data: {
              status: 'PENDING',
              providerIdempotencyKey: randomUUID(),
              attempts: 0,
              firstAttemptAt: null,
              lastErrorKind: null,
              lastErrorDetail: null,
            },
          })
          await enqueueReminder(tx, updated, { manual: true })
        }
        await audit.record(tx, {
          actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
          actorLabel: actorLabel(ctx),
          action: 'message.reconcile',
          entity: 'OutboundMessage',
          entityId: msg.id,
          before: { status: 'UNCERTAIN' },
          after: { action: input.action },
          ...(input.note ? { reason: input.note } : {}),
        })
        return { messageId: msg.id }
      },
    )
    return data
  })
}
