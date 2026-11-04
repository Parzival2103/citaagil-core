'use server'

import { revalidatePath } from 'next/cache'
import { formError } from '@/app/(app)/form-error'
import { requireCtx } from '@/lib/authz/server'
import { assertArea, currentPlan } from '@/lib/plan'
import { ok, type Result } from '@/lib/result'
import { addTeamMember } from './add-member'

export async function addTeamMemberAction(
  _prev: Result<{ id: string }> | null,
  fd: FormData,
): Promise<Result<{ id: string }>> {
  try {
    const ctx = await requireCtx()
    assertArea(currentPlan().name, 'catalog')
    const created = await addTeamMember(ctx, {
      name: String(fd.get('name') ?? ''),
      email: String(fd.get('email') ?? ''),
      role: String(fd.get('role') ?? ''),
      venueId: String(fd.get('venueId') ?? ''),
      password: String(fd.get('password') ?? ''),
    })
    revalidatePath('/configuracion/equipo')
    revalidatePath('/empezar/equipo')
    return ok(created)
  } catch (e) {
    return formError(e)
  }
}
