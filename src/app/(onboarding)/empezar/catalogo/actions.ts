'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { formError } from '@/app/(app)/form-error'
import { requireCtx } from '@/lib/authz/server'
import { assertArea, currentPlan } from '@/lib/plan'
import { ok, type Result } from '@/lib/result'
import { neighbours } from '@/modules/onboarding/domain'
import { catalogRowsFromForm } from './parse'
import { saveCatalogRows } from './save-rows'

export async function saveCatalogStepAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    const plan = currentPlan().name
    assertArea(plan, 'catalog')
    await saveCatalogRows(ctx, catalogRowsFromForm(fd))
    revalidatePath('/configuracion/catalogo')
    redirect(fd.get('volver') === 'inicio' ? '/inicio' : neighbours(plan, 'catalogo').next)
  } catch (e) {
    return formError(e)
  }
  return ok(null)
}
