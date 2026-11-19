import { randomUUID } from 'node:crypto'
import type { Prisma, Tx } from '@/lib/db'
import type { SystemNotificationKind, SystemNotificationPayload } from './domain/payload'

export type InsertSystemNotification = {
  kind: SystemNotificationKind
  eventId: string | null
  payload: SystemNotificationPayload
  dedupeKey: string
}

export const systemNotificationsService = {
  /** `created: false` si el aviso ya existía (misma `dedupeKey`): el llamador no encola otro trabajo. */
  async insert(tx: Tx, input: InsertSystemNotification): Promise<{ id: string; created: boolean }> {
    // `createMany` + `skipDuplicates` genera `ON CONFLICT DO NOTHING`: un `create` con violación
    // única abortaría la transacción de Postgres entera.
    const made = await tx.systemNotification.createMany({
      data: [
        {
          kind: input.kind,
          eventId: input.eventId,
          payload: input.payload as unknown as Prisma.InputJsonValue,
          dedupeKey: input.dedupeKey,
          providerIdempotencyKey: randomUUID(),
        },
      ],
      skipDuplicates: true,
    })
    const row = await tx.systemNotification.findUniqueOrThrow({
      where: { dedupeKey: input.dedupeKey },
      select: { id: true },
    })
    return { id: row.id, created: made.count === 1 }
  },
}
