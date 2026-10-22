import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { parseEnabledModules } from '@/modules/appearance/schemas'
import { getWhatsAppProvider } from '@/modules/notifications/providers'

const DAY_MS = 24 * 3_600_000

/** §8.3 `reminders.status`: `sent` → SENT; `failed` → FAILED_PROVIDER; otro → reintenta hasta agotar. */
export async function pollReminder(
  ctx: Ctx,
  messageId: string,
  opts: { finalAttempt: boolean },
): Promise<'sent' | 'failed' | 'retry' | 'skipped' | 'done'> {
  authorize(ctx, 'system.pollMessage')
  const msg = await prisma.outboundMessage.findUnique({
    where: { id: messageId },
    select: { status: true, providerMessageId: true },
  })
  if (!msg || msg.status !== 'ACCEPTED' || !msg.providerMessageId) return 'skipped'
  const status = await getWhatsAppProvider().getStatus(msg.providerMessageId)
  if (status === 'sent') {
    await prisma.outboundMessage.updateMany({
      where: { id: messageId, status: 'ACCEPTED' },
      data: { status: 'SENT', sentAt: new Date() },
    })
    return 'sent'
  }
  if (status === 'failed') {
    await prisma.outboundMessage.updateMany({
      where: { id: messageId, status: 'ACCEPTED' },
      data: { status: 'FAILED_PROVIDER', lastErrorKind: 'PROVIDER_FAILED' },
    })
    return 'failed'
  }
  // Al agotar las consultas queda el último estado (ACCEPTED); el cron diario lo vuelve a mirar.
  return opts.finalAttempt ? 'done' : 'retry'
}

/** §8.3 `reminders.reconcile` (cron diario): `ACCEPTED` de más de 24 h. Con el módulo apagado no hace nada. */
export async function reconcileReminders(ctx: Ctx, now = new Date()): Promise<{ checked: number }> {
  authorize(ctx, 'system.pollMessage')
  const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 }, select: { enabledModules: true } })
  if (!parseEnabledModules(settings.enabledModules).notifications) return { checked: 0 }
  const stale = await prisma.outboundMessage.findMany({
    where: { status: 'ACCEPTED', acceptedAt: { lt: new Date(now.getTime() - DAY_MS) } },
    select: { id: true },
    take: 500,
  })
  for (const m of stale) await pollReminder(ctx, m.id, { finalAttempt: true })
  return { checked: stale.length }
}
