'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { areaOn, currentPlan } from '@/lib/plan'
import { ok, type Result } from '@/lib/result'
import { settingsService } from '@/modules/settings/service'
import { formError } from '../../../form-error'
import { policiesFromForm } from './parse'

export async function updatePoliciesAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    const policies = policiesFromForm(fd, areaOn(currentPlan().name, 'catalog'))
    await settingsService.updateSettings(ctx, policies)
    revalidatePath('/configuracion/politicas')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
