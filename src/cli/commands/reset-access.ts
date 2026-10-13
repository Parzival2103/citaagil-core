import { auth } from '@/lib/auth'
import { actorLabel, systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma, withTx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { setResetLinkHandler } from '@/lib/reset-link-sink'
import { audit } from '@/modules/audit/service'

export async function resetAccess(p: {
  email: string
  operator: string
}): Promise<{ url: string }> {
  const ctx = systemCtx('cli:reset-access', p.operator)
  const email = p.email.trim().toLowerCase()
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user || user.archivedAt) throw new NotFoundError('Usuario')
  let url = ''
  setResetLinkHandler(async (_e, u) => {
    url = u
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
      actorId: null,
      actorLabel: actorLabel(ctx),
      action: 'access.reset-link',
      entity: 'User',
      entityId: user.id,
      reason: `operador ${p.operator}`,
    }),
  )
  return { url }
}
