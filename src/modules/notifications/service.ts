import { randomUUID } from 'node:crypto'
import type { Tx } from '@/lib/db'
import type { PlannedMessage } from './domain/schedule'

export type CreatedMessage = { id: string; status: string; scheduledFor: Date; dedupeKey: string }

export const notificationsService = {
  templates(tx: Tx) {
    return tx.messageTemplate.findMany({ select: { key: true, recipients: true, enabled: true } })
  },

  /** §8.1: `dedupeKey = appointmentId:templateKey:recipientRole:scheduleVersion`; clave fija por mensaje. */
  async createPlanned(
    tx: Tx,
    p: { appointmentId: string; scheduleVersion: number },
    planned: readonly PlannedMessage[],
  ): Promise<CreatedMessage[]> {
    const out: CreatedMessage[] = []
    for (const m of planned) {
      out.push(
        await tx.outboundMessage.create({
          data: {
            appointmentId: p.appointmentId,
            templateKey: m.templateKey,
            recipientRole: m.recipientRole,
            scheduleVersion: p.scheduleVersion,
            scheduledFor: m.scheduledFor,
            dedupeKey: `${p.appointmentId}:${m.templateKey}:${m.recipientRole}:${p.scheduleVersion}`,
            providerIdempotencyKey: randomUUID(),
            ...(m.tooLate ? { status: 'CANCELLED' as const, cancelReason: 'TOO_LATE' } : {}),
          },
          select: { id: true, status: true, scheduledFor: true, dedupeKey: true },
        }),
      )
    }
    return out
  },
}
