import { notFound, redirect } from 'next/navigation'
import { requireCtx } from '@/lib/authz/server'
import { neighbours, type WizardId } from '@/modules/onboarding/domain'
import { loadOnboarding } from '@/usecases/onboarding-progress'
import { wizardBar } from './wizard-bar'

export async function loadWizard(current: WizardId) {
  const ctx = await requireCtx()
  const view = await loadOnboarding(ctx)
  if (!view) redirect('/inicio')
  const bar = wizardBar(view.plan, current)
  if (!bar.some((b) => b.id === current)) notFound()
  return {
    ctx,
    view,
    bar,
    position: bar.findIndex((b) => b.id === current) + 1,
    total: bar.length,
    ...neighbours(view.plan, current),
  }
}
