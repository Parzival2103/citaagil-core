'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { formError } from '@/app/(app)/form-error'
import { requireCtx } from '@/lib/authz/server'
import { currentPlan } from '@/lib/plan'
import { ok, type Result } from '@/lib/result'
import { neighbours } from '@/modules/onboarding/domain'
import { venueStepFromForm } from './parse'
import { saveVenueStep } from './save-venue'

export async function saveVenueStepAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await saveVenueStep(ctx, venueStepFromForm(fd))
    revalidatePath('/configuracion/salones')
    redirect(neighbours(currentPlan().name, 'salon').next)
  } catch (e) {
    return formError(e)
  }
  return ok(null)
}
