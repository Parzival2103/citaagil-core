'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, toResult, type Result } from '@/lib/result'
import { venuesService } from '@/modules/venues/service'

export async function createVenueAction(
  _prev: Result<{ id: string }> | null,
  fd: FormData,
): Promise<Result<{ id: string }>> {
  try {
    const ctx = await requireCtx()
    const r = await venuesService.create(ctx, {
      name: String(fd.get('name') ?? ''),
      capacity: Number(fd.get('capacity') ?? 0),
      occupancyMode: String(fd.get('occupancyMode') ?? 'FULL_DAY') as
        | 'FULL_DAY'
        | 'SHIFTS'
        | 'TIME_RANGE',
      shifts: [],
      bufferBeforeMin: Number(fd.get('bufferBeforeMin') ?? 0),
      bufferAfterMin: Number(fd.get('bufferAfterMin') ?? 0),
    })
    revalidatePath('/configuracion/salones')
    return ok(r)
  } catch (e) {
    return toResult(e)
  }
}

export async function archiveVenueAction(id: string): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await venuesService.archive(ctx, id)
    revalidatePath('/configuracion/salones')
    return ok(null)
  } catch (e) {
    return toResult(e)
  }
}

/** `<form action>` exige `Promise<void>`; el resultado de archivar no se muestra en esta pantalla. */
export async function archiveVenueFormAction(id: string): Promise<void> {
  await archiveVenueAction(id)
}
