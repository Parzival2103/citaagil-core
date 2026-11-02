'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { formError } from '@/app/(app)/form-error'
import { requireCtx } from '@/lib/authz/server'
import { ValidationError } from '@/lib/errors'
import { currentPlan } from '@/lib/plan'
import { ok, type Result } from '@/lib/result'
import { PREVIEW_COOKIE } from '@/lib/theme/preview'
import { assertLogo } from '@/modules/appearance/logo'
import { neighbours } from '@/modules/onboarding/domain'
import { confirmCompanyStep } from '@/usecases/confirm-company-step'

export async function saveCompanyStepAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    const menuScheme = String(fd.get('menuScheme') ?? '')
    if (menuScheme !== 'LIGHT' && menuScheme !== 'DARK') {
      throw new ValidationError('Elige claro u oscuro.', 'menuScheme')
    }
    const file = fd.get('logo')
    const logo =
      file instanceof File && file.size > 0
        ? { type: file.type, size: file.size, bytes: new Uint8Array(await file.arrayBuffer()) }
        : undefined
    if (logo) assertLogo(logo)
    await confirmCompanyStep(
      ctx,
      {
        name: String(fd.get('name') ?? ''),
        primaryColor: String(fd.get('primaryColor') ?? ''),
        menuScheme,
        timeZone: String(fd.get('timeZone') ?? ''),
      },
      logo,
    )
    // Lo guardado ya es lo real: la vista previa deja de pintar encima.
    ;(await cookies()).delete({ name: PREVIEW_COOKIE, path: '/', httpOnly: true, sameSite: 'lax' })
    revalidatePath('/', 'layout')
    redirect(neighbours(currentPlan().name, 'empresa').next)
  } catch (e) {
    return formError(e)
  }
  return ok(null)
}
