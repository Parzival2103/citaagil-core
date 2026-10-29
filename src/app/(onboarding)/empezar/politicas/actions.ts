'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { formError } from '@/app/(app)/form-error'
import { policiesFromForm } from '@/app/(app)/(v0)/configuracion/politicas/parse'
import { requireCtx } from '@/lib/authz/server'
import { areaOn, currentPlan } from '@/lib/plan'
import { ok, type Result } from '@/lib/result'
import { neighbours } from '@/modules/onboarding/domain'
import { settingsService } from '@/modules/settings/service'

export async function savePoliciesStepAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    const plan = currentPlan().name
    await settingsService.updateSettings(ctx, policiesFromForm(fd, areaOn(plan, 'catalog')), {
      confirmOnboarding: true,
    })
    revalidatePath('/configuracion/politicas')
    redirect(neighbours(plan, 'politicas').next)
  } catch (e) {
    return formError(e)
  }
  return ok(null)
}
