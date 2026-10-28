import { actorLabel, systemCtx } from '@/lib/authz'
import { issueResetLink } from '@/modules/auth-access/reset-link'

export async function resetAccess(p: {
  email: string
  operator: string
}): Promise<{ url: string }> {
  const ctx = systemCtx('cli:reset-access', p.operator)
  return issueResetLink({
    email: p.email,
    actorId: null,
    actorLabel: actorLabel(ctx),
    reason: `operador ${p.operator}`,
  })
}
