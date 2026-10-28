import { auth } from '@/lib/auth'
import { env } from '@/lib/config'
import { prisma, withTx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { setResetLinkHandler } from '@/lib/reset-link-sink'
import { audit } from '@/modules/audit/service'

/** Genera el enlace de un solo uso (30 min) y lo audita. No lo envía por correo. */
export async function issueResetLink(p: {
  email: string
  actorId: string | null
  actorLabel: string
  reason: string
}): Promise<{ url: string }> {
  const email = p.email.trim().toLowerCase()
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user || user.archivedAt) throw new NotFoundError('Usuario')
  let url = ''
  setResetLinkHandler(async (_email, issued) => {
    url = issued
  })
  try {
    await auth.api.requestPasswordReset({
      body: { email, redirectTo: `${env.APP_URL}/restablecer` },
    })
  } finally {
    setResetLinkHandler(null)
  }
  if (!url) throw new Error('No se generó el enlace de restablecimiento')
  await withTx((tx) =>
    audit.record(tx, {
      actorId: p.actorId,
      actorLabel: p.actorLabel,
      action: 'access.reset-link',
      entity: 'User',
      entityId: user.id,
      reason: p.reason,
    }),
  )
  return { url }
}
