import { enqueueInTx, QUEUES } from '@/jobs/boss'
import type { Tx } from '@/lib/db'
import { planMessages } from '@/modules/notifications/domain/schedule'
import type { TemplateKey } from '@/modules/notifications/domain/templates'
import { notificationsService } from '@/modules/notifications/service'

/** §8.3: un trabajo por mensaje, en la misma transacción (`fromPrisma`), con `singletonKey = dedupeKey`. */
export async function enqueueReminder(
  tx: Tx,
  m: { id: string; scheduledFor: Date; dedupeKey: string },
  opts: { manual?: boolean } = {},
): Promise<void> {
  await enqueueInTx(
    tx,
    QUEUES.remindersSend,
    opts.manual ? { messageId: m.id, manual: true } : { messageId: m.id },
    { startAfter: opts.manual ? new Date() : m.scheduledFor, singletonKey: m.dedupeKey },
  )
}

/** Crea los mensajes de `keys` para la versión vigente de la cita y encola los `PENDING`. */
export async function queueMessagesInTx(
  tx: Tx,
  appt: { id: string; scheduleVersion: number; startsAt: Date },
  keys: readonly TemplateKey[],
  now: Date,
): Promise<void> {
  const planned = planMessages({
    keys,
    templates: await notificationsService.templates(tx),
    startsAt: appt.startsAt,
    now,
  })
  const rows = await notificationsService.createPlanned(
    tx,
    { appointmentId: appt.id, scheduleVersion: appt.scheduleVersion },
    planned,
  )
  for (const row of rows) if (row.status === 'PENDING') await enqueueReminder(tx, row)
}
