'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { authAccess } from '@/modules/auth-access/service'
import { formError } from '../form-error'

export async function updateProfileAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await authAccess.updateOwnProfile(ctx, {
      name: String(fd.get('name') ?? ''),
      email: String(fd.get('email') ?? ''),
      phone: String(fd.get('phone') ?? ''),
    })
    revalidatePath('/perfil')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function resetOwnPasswordAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await authAccess.resetOwnPassword(
      ctx,
      String(fd.get('password') ?? ''),
      String(fd.get('confirm') ?? ''),
    )
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
