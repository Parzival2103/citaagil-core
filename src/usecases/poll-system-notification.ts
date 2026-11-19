import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { areaOn, currentPlan } from '@/lib/plan'
import { getWhatsAppProvider } from '@/modules/notifications/providers'

const DAY_MS = 24 * 3_600_000

/** `notifications.system.status`: `sent` → SENT; `failed` → FAILED_PROVIDER; otro → reintenta hasta agotar. */
export async function pollSystemNotification(
  ctx: Ctx,
  id: string,
  opts: { finalAttempt: boolean },
): Promise<'sent' | 'failed' | 'retry' | 'skipped' | 'done'> {
  authorize(ctx, 'system.pollMessage')
  const row = await prisma.systemNotification.findUnique({
    where: { id },
    select: { status: true, providerMessageId: true },
  })
  if (!row || row.status !== 'ACCEPTED' || !row.providerMessageId) return 'skipped'
  const status = await getWhatsAppProvider().getStatus(row.providerMessageId)
  if (status === 'sent') {
    await prisma.systemNotification.updateMany({
      where: { id, status: 'ACCEPTED' },
      data: { status: 'SENT', sentAt: new Date() },
    })
    return 'sent'
  }
  if (status === 'failed') {
    await prisma.systemNotification.updateMany({
      where: { id, status: 'ACCEPTED' },
      data: { status: 'FAILED_PROVIDER', lastErrorKind: 'PROVIDER_FAILED' },
    })
    return 'failed'
  }
  // Al agotar las consultas queda el último estado (ACCEPTED); el cron diario lo vuelve a mirar.
  return opts.finalAttempt ? 'done' : 'retry'
}

/** Conciliación diaria: `ACCEPTED` de más de 24 h. Sin WhatsApp en el plan no hace nada. */
export async function reconcileSystemNotifications(
  ctx: Ctx,
  now = new Date(),
): Promise<{ checked: number }> {
  authorize(ctx, 'system.pollMessage')
  if (!areaOn(currentPlan().name, 'whatsapp')) return { checked: 0 }
  const stale = await prisma.systemNotification.findMany({
    where: { status: 'ACCEPTED', acceptedAt: { lt: new Date(now.getTime() - DAY_MS) } },
    select: { id: true },
    take: 500,
  })
  for (const n of stale) await pollSystemNotification(ctx, n.id, { finalAttempt: true })
  return { checked: stale.length }
}
