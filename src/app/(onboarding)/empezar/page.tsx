import { redirect } from 'next/navigation'
import { requireCtx } from '@/lib/authz/server'
import { stepHref } from '@/modules/onboarding/domain'
import { loadOnboarding } from '@/usecases/onboarding-progress'

export const instant = false

/** Entra al primer obligatorio pendiente; si no falta ninguno, el dueño va a Inicio. */
export default async function StartPage() {
  const ctx = await requireCtx()
  const view = await loadOnboarding(ctx)
  if (!view) redirect('/inicio')
  const pending = view.progress.items.find((i) => i.required && !i.done)
  redirect(pending ? stepHref(pending.id as 'empresa' | 'salon' | 'politicas') : '/inicio')
}
