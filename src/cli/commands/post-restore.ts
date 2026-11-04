import { withTx } from '@/lib/db'
import { audit } from '@/modules/audit/service'

/** §10: tras restaurar en producción, nada de lo que debió salir en el intervalo perdido sale solo. */
export async function postRestore(opts: { backupAt: Date; now?: Date; operator: string }): Promise<{
  cancelled: number
  purgedJobs: number
  toReview: { id: string; appointmentId: string; scheduledFor: string; recipientRole: string }[]
}> {
  const now = opts.now ?? new Date()
  return withTx(async (tx) => {
    const due = await tx.outboundMessage.findMany({
      where: { status: 'PENDING', scheduledFor: { lt: now } },
      select: { id: true, appointmentId: true, scheduledFor: true, recipientRole: true },
    })
    await tx.outboundMessage.updateMany({
      where: { id: { in: due.map((m) => m.id) } },
      data: { status: 'CANCELLED', cancelReason: 'RESTORED' },
    })
    const [jobsTable] = await tx.$queryRaw<{ ok: string | null }[]>`
      SELECT to_regclass('pgboss.job')::text AS ok
    `
    let purged = 0
    if (jobsTable?.ok) {
      purged = await tx.$executeRaw`
        DELETE FROM pgboss.job
        WHERE name = 'reminders.send' AND state IN ('created', 'retry') AND start_after < ${now}
      `
    }
    await audit.record(tx, {
      actorId: null,
      actorLabel: `cli:post-restore (${opts.operator})`,
      action: 'restore.post',
      entity: 'Installation',
      entityId: '1',
      before: null,
      after: { backupAt: opts.backupAt.toISOString(), cancelled: due.length, purgedJobs: purged },
    })
    return {
      cancelled: due.length,
      purgedJobs: purged,
      toReview: due
        .filter((m) => m.scheduledFor >= opts.backupAt)
        .map((m) => ({
          id: m.id,
          appointmentId: m.appointmentId,
          scheduledFor: m.scheduledFor.toISOString(),
          recipientRole: String(m.recipientRole),
        })),
    }
  })
}
