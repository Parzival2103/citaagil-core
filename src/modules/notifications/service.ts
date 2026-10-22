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

  /**
   * §8.1: reprogramar, cancelar o cerrar cancela solo los `PENDING`; los que ya se reclamaron,
   * aceptaron o enviaron no se retiran (no hay API) y quedan marcados como desactualizados.
   */
  async supersede(
    tx: Tx,
    appointmentId: string,
    reason: 'RESCHEDULED' | 'APPOINTMENT_CANCELLED' | 'APPOINTMENT_CLOSED',
    now: Date,
  ): Promise<void> {
    await tx.outboundMessage.updateMany({
      where: { appointmentId, status: 'PENDING' },
      data: { status: 'CANCELLED', cancelReason: reason },
    })
    await tx.outboundMessage.updateMany({
      where: { appointmentId, status: { in: ['SENDING', 'ACCEPTED', 'SENT'] }, staleAt: null },
      data: { staleAt: now, staleReason: reason },
    })
  },

  cancel(tx: Tx, id: string, reason: string) {
    return tx.outboundMessage.update({
      where: { id },
      data: { status: 'CANCELLED', cancelReason: reason },
    })
  },

  fail(tx: Tx, id: string, kind: string, detail: string | null) {
    return tx.outboundMessage.update({
      where: { id },
      data: { status: 'FAILED', lastErrorKind: kind, lastErrorDetail: detail },
    })
  },
}
