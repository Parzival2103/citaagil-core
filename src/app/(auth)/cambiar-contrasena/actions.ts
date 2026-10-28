'use server'

import { getCtx } from '@/lib/authz/server'
import { formError } from '@/app/(app)/form-error'
import { fail, ok, type Result } from '@/lib/result'
import { replaceTemporaryPassword } from '@/modules/auth-access/service'

export async function changeTemporaryPasswordAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await getCtx()
    if (!ctx || ctx.actor.kind !== 'user') {
      return fail({ code: 'UNAUTHENTICATED', message: 'Vuelve a entrar para elegir tu contraseña' })
    }
    await replaceTemporaryPassword(
      ctx.actor.id,
      String(fd.get('password') ?? ''),
      String(fd.get('confirm') ?? ''),
    )
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
