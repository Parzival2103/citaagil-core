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
      phone: String(fd.get('phone') ?? ''),
    })
    revalidatePath('/perfil')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
