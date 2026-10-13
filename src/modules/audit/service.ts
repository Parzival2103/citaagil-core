import type { Tx, Prisma } from '@/lib/db'
import { toJsonSafe } from '@/lib/idempotency'

export type AuditEntry = {
  actorId: string | null
  actorLabel: string
  action: string
  entity: string
  entityId: string
  before?: unknown
  after?: unknown
  reason?: string
}

export const audit = {
  async record(tx: Tx, e: AuditEntry): Promise<void> {
    await tx.auditLog.create({
      data: {
        actorId: e.actorId,
        actorLabel: e.actorLabel,
        action: e.action,
        entity: e.entity,
        entityId: e.entityId,
        ...(e.before === undefined
          ? {}
          : { before: toJsonSafe(e.before) as Prisma.InputJsonValue }),
        ...(e.after === undefined ? {} : { after: toJsonSafe(e.after) as Prisma.InputJsonValue }),
        ...(e.reason === undefined ? {} : { reason: e.reason }),
      },
    })
  },
}
