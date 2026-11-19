import { randomUUID } from 'node:crypto'
import { enqueueInTx, QUEUES } from '@/jobs/boss'
import type { Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import type { Tx } from '@/lib/db'
import { balanceOf, contracted } from '@/modules/payments/domain/balance'
import { paymentsService } from '@/modules/payments/service'
import type {
  EventChange,
  EventRef,
  SystemNotificationPayload,
} from '@/modules/system-notifications/domain/payload'
import { systemNotificationsService } from '@/modules/system-notifications/service'
import { notificationsOn } from './notifications-module'

/** §4.2: solo personas, con grupo configurado y plan que incluye avisos. */
export async function shouldNotify(ctx: Ctx): Promise<boolean> {
  return ctx.actor.kind === 'user' && Boolean(env.WHATSAPP_GROUP_ID) && (await notificationsOn())
}

/** Quién registró, como lo lee el grupo: el nombre de la persona (`actorLabel` devuelve `user:<id>`). */
const actorName = (ctx: Ctx): string => ctx.actor.name

export async function eventRefInTx(tx: Tx, eventId: string): Promise<EventRef> {
  const e = await tx.event.findUniqueOrThrow({
    where: { id: eventId },
    select: {
      eventDate: true,
      type: true,
      status: true,
      customer: { select: { name: true, phone: true } },
      venue: { select: { name: true } },
    },
  })
  return {
    customerName: e.customer.name,
    customerPhone: /^\d{10}$/.test(e.customer.phone ?? '') ? e.customer.phone : null,
    eventDate: e.eventDate,
    venueName: e.venue.name,
    eventType: e.type,
    status: e.status,
  }
}

/** Inserta el aviso y, solo si es nuevo, encola su envío en la misma transacción. */
async function enqueue(
  tx: Tx,
  kind: SystemNotificationPayload['kind'],
  eventId: string | null,
  payload: SystemNotificationPayload,
  dedupeKey: string,
): Promise<void> {
  const { id, created } = await systemNotificationsService.insert(tx, {
    kind,
    eventId,
    payload,
    dedupeKey,
  })
  if (created) await enqueueInTx(tx, QUEUES.systemNotificationsSend, { notificationId: id })
}

export async function notifyEventCreatedInTx(tx: Tx, ctx: Ctx, eventId: string): Promise<void> {
  if (!(await shouldNotify(ctx))) return
  await enqueue(
    tx,
    'event.created',
    eventId,
    { kind: 'event.created', actor: actorName(ctx), event: await eventRefInTx(tx, eventId) },
    `event:${eventId}`,
  )
}

export async function notifyPaymentPostedInTx(
  tx: Tx,
  ctx: Ctx,
  p: { eventId: string; paymentId: string; confirmed: boolean },
): Promise<void> {
  if (!(await shouldNotify(ctx))) return
  const payment = await tx.payment.findUniqueOrThrow({
    where: { id: p.paymentId },
    select: { amount: true, method: true },
  })
  const ev = await tx.event.findUniqueOrThrow({
    where: { id: p.eventId },
    select: {
      status: true,
      cancellationChargeAmount: true,
      lines: { where: { removedAt: null }, select: { amount: true } },
    },
  })
  const contractedNow = contracted(ev.lines)
  const collected = await paymentsService.collectedFor(tx, p.eventId)
  const bal = balanceOf({
    status: ev.status,
    cancellationChargeAmount: ev.cancellationChargeAmount,
    contracted: contractedNow,
    collected,
  })
  await enqueue(
    tx,
    'payment.registered',
    p.eventId,
    {
      kind: 'payment.registered',
      actor: actorName(ctx),
      event: await eventRefInTx(tx, p.eventId),
      amount: payment.amount.toString(),
      method: payment.method,
      collected: collected.toString(),
      contracted: contractedNow.toString(),
      pending: bal.pending.toString(),
      confirmed: p.confirmed,
    },
    `payment:${p.paymentId}`,
  )
}

export async function notifyExpenseInTx(tx: Tx, ctx: Ctx, expenseId: string): Promise<void> {
  if (!(await shouldNotify(ctx))) return
  const x = await tx.expense.findUniqueOrThrow({
    where: { id: expenseId },
    select: { amount: true, concept: true, eventId: true },
  })
  await enqueue(
    tx,
    'expense.registered',
    x.eventId,
    {
      kind: 'expense.registered',
      actor: actorName(ctx),
      concept: x.concept,
      amount: x.amount.toString(),
      event: x.eventId ? await eventRefInTx(tx, x.eventId) : null,
    },
    `expense:${expenseId}`,
  )
}

export async function notifyEventChangedInTx(
  tx: Tx,
  ctx: Ctx,
  eventId: string,
  changes: EventChange[],
): Promise<void> {
  if (changes.length === 0 || !(await shouldNotify(ctx))) return
  // La idempotencia de la acción evita repeticiones; el UUID solo distingue cambios distintos.
  await enqueue(
    tx,
    'event.changed',
    eventId,
    {
      kind: 'event.changed',
      actor: actorName(ctx),
      event: await eventRefInTx(tx, eventId),
      changes,
    },
    `event.changed:${eventId}:${randomUUID()}`,
  )
}
