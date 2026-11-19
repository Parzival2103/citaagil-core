import { randomUUID } from 'node:crypto'
import { enqueueInTx, QUEUES } from '@/jobs/boss'
import { authorize, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { Prisma, withTx, type Tx } from '@/lib/db'
import { getWhatsAppProvider } from '@/modules/notifications/providers'
import type { SystemNotificationPayload } from '@/modules/system-notifications/domain/payload'
import { renderSystemNotification } from '@/modules/system-notifications/domain/render'
import { notificationsOn } from './notifications-module'
import type { SendOutcome } from './send-reminder'

export const SYSTEM_NOTIFICATIONS_ACTOR = 'worker:system-notifications'
const DAY_MS = 24 * 3_600_000
/** Menos que `expireInSeconds` (120) de la cola: un trabajo caído se reintenta cuando ya venció. */
const IN_FLIGHT_MS = 60_000
const NO_RETRY_DETAIL = 'El proveedor no permite reintentar sin duplicar; revisa el grupo'

type Claim = {
  to: string
  body: string
  idempotencyKey: string
  firstAttemptAt: Date
  /** Marca pegajosa: `UNCERTAIN` si un intento anterior con esta clave quedó incierto. */
  lastErrorKind: string | null
}

/**
 * Handler de `notifications.system.send` (spec avisos §4.1, §11). Mismas tres fases que
 * `sendReminder`, sin cita, plantilla, tolerancia ni destinatario: el destino es el grupo
 * `WHATSAPP_GROUP_ID`. Fase 1 (transacción corta): comprobaciones y reclamación condicional.
 * Fase 2: llamada al proveedor sin transacción. Fase 3: resultado. Un `retry` o un `exhausted` lo
 * convierte el handler en excepción para que pg-boss reintente o mande a la DLQ.
 */
export async function sendSystemNotification(
  ctx: Ctx,
  id: string,
  opts: { finalAttempt: boolean },
): Promise<SendOutcome> {
  authorize(ctx, 'system.sendMessage')
  const now = new Date()
  const provider = getWhatsAppProvider()

  const phase1 = await withTx(async (tx): Promise<Claim | SendOutcome> => {
    const row = await tx.systemNotification.findUnique({ where: { id } })
    if (!row || (row.status !== 'PENDING' && row.status !== 'SENDING')) return 'skipped'
    const closed = (data: Prisma.SystemNotificationUpdateManyMutationInput) =>
      tx.systemNotification.updateMany({
        where: { id, status: { in: ['PENDING', 'SENDING'] } },
        data,
      })
    // Un `SENDING` sin resultado guardado y reclamado hace poco es otra ejecución con la llamada al
    // proveedor en vuelo: no se toca. (Tras un `transient` o `throttled` la marca no es nula y el
    // reintento sí procede.)
    if (
      row.status === 'SENDING' &&
      row.lastErrorKind === null &&
      row.claimedAt &&
      now.getTime() - row.claimedAt.getTime() < IN_FLIGHT_MS
    ) {
      return 'skipped'
    }
    if (!(await notificationsOn())) {
      await closed({
        status: 'CANCELLED',
        lastErrorKind: 'PLAN',
        lastErrorDetail: 'Tu plan no incluye avisos de WhatsApp',
      })
      return 'cancelled'
    }
    const group = env.WHATSAPP_GROUP_ID
    if (!group) {
      await closed({
        status: 'FAILED',
        lastErrorKind: 'NO_GROUP',
        lastErrorDetail: 'Sin grupo configurado',
      })
      return 'failed'
    }
    // Lebytek guarda la Idempotency-Key 24 h. Pasado ese plazo desde el primer intento, un aviso con
    // marca incierta no se reenvía solo: queda para revisar el grupo.
    if (
      row.lastErrorKind === 'UNCERTAIN' &&
      row.firstAttemptAt &&
      now.getTime() - row.firstAttemptAt.getTime() >= DAY_MS
    ) {
      await closed({
        status: 'UNCERTAIN',
        lastErrorDetail: 'Pasaron 24 h desde el primer intento: revisa el grupo',
      })
      return 'skipped'
    }
    // Sin Idempotency-Key (Green API) un intento previo de resultado desconocido nunca se repite
    // solo: marca `UNCERTAIN` o un `SENDING` ya intentado sin resultado guardado (worker caído).
    if (
      !provider.idempotent &&
      (row.lastErrorKind === 'UNCERTAIN' ||
        (row.status === 'SENDING' && row.attempts >= 1 && row.lastErrorKind === null))
    ) {
      await closed({ status: 'UNCERTAIN', lastErrorDetail: NO_RETRY_DETAIL })
      return 'skipped'
    }
    const body = renderSystemNotification(row.payload as unknown as SystemNotificationPayload)
    const firstAttemptAt = row.firstAttemptAt ?? now
    const claimed = await tx.systemNotification.updateMany({
      // `attempts` actúa de comparar-y-cambiar: dos ejecuciones simultáneas leen el mismo valor y
      // solo la primera en incrementarlo reclama; la otra ve `attempts` distinto y se omite.
      where: { id, status: { in: ['PENDING', 'SENDING'] }, attempts: row.attempts },
      data: {
        status: 'SENDING',
        claimedAt: now,
        attempts: { increment: 1 },
        firstAttemptAt,
        renderedBody: body,
        ...(provider.idempotent ? {} : { lastErrorKind: null, lastErrorDetail: null }),
      },
    })
    if (claimed.count !== 1) return 'skipped'
    return {
      to: group,
      body,
      idempotencyKey: row.providerIdempotencyKey,
      firstAttemptAt,
      lastErrorKind: row.lastErrorKind,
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
  const guarded = (tx: Tx, data: Prisma.SystemNotificationUpdateManyMutationInput) =>
    tx.systemNotification.updateMany({ where: { id, status: 'SENDING' }, data })

  return withTx(async (tx): Promise<SendOutcome> => {
    if (result.kind === 'accepted') {
      const written = await guarded(tx, {
        status: 'ACCEPTED',
        providerMessageId: result.providerMessageId,
        acceptedAt: new Date(),
        lastErrorKind: null,
        lastErrorDetail: null,
      })
      if (written.count !== 1) return 'skipped'
      await enqueueInTx(
        tx,
        QUEUES.systemNotificationsStatus,
        { notificationId: id },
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
    // `accepted` y la clave no se rota.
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
    if (
      uncertain &&
      (Date.now() - claim.firstAttemptAt.getTime() >= DAY_MS || !provider.idempotent)
    ) {
      const written = await guarded(tx, {
        status: 'UNCERTAIN',
        lastErrorKind: kind,
        lastErrorDetail: provider.idempotent ? detail : NO_RETRY_DETAIL,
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
    // Un `throttled` se reintenta con otra clave (Lebytek guarda cada 4xx por clave 24 h), salvo
    // tras un intento incierto.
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
