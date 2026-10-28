'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { formError } from '../../../form-error'
import { ok, type Result } from '@/lib/result'
import { venuesService } from '@/modules/venues/service'
import { venueFromForm } from './parse'

const PATH = '/configuracion/salones'

export async function createVenueAction(
  _prev: Result<{ id: string }> | null,
  fd: FormData,
): Promise<Result<{ id: string }>> {
  try {
    const ctx = await requireCtx()
    const r = await venuesService.create(ctx, venueFromForm(fd))
    revalidatePath(PATH)
    return ok(r)
  } catch (e) {
    return formError(e)
  }
}

export async function updateVenueAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    const id = String(fd.get('id') ?? '')
    await venuesService.update(ctx, id, venueFromForm(fd))
    revalidatePath(PATH)
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function archiveVenueAction(id: string): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await venuesService.archive(ctx, id)
    revalidatePath(PATH)
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
