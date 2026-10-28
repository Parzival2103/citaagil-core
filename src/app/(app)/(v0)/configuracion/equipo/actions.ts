'use server'

import { revalidatePath } from 'next/cache'
import { isRole } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { formError } from '../../../form-error'
import { ok, type Result } from '@/lib/result'
import { authAccess, updateUserCommission } from '@/modules/auth-access/service'
import { accessFromForm } from './access-input'
import { commissionPercentFromForm } from './commission-percent'

export async function createUserAction(
  _prev: Result<{ id: string }> | null,
  fd: FormData,
): Promise<Result<{ id: string }>> {
  try {
    const ctx = await requireCtx()
    const role = String(fd.get('role') ?? 'SELLER')
    const r = await authAccess.createUser(ctx, {
      email: String(fd.get('email') ?? ''),
      name: String(fd.get('name') ?? ''),
      password: String(fd.get('password') ?? ''),
      role: isRole(role) ? role : 'SELLER',
      venueIds: fd.getAll('venueIds').map(String),
      defaultCommissionBps: commissionPercentFromForm(fd),
    })
    revalidatePath('/configuracion/equipo')
    return ok(r)
  } catch (e) {
    return formError(e)
  }
}

export async function updateUserCommissionAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await updateUserCommission(ctx, String(fd.get('userId') ?? ''), commissionPercentFromForm(fd))
    revalidatePath('/configuracion/equipo')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function updateMemberAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    const bps = commissionPercentFromForm(fd)
    const access = accessFromForm(fd)
    const phone = String(fd.get('phone') ?? '').replace(/\D/g, '')
    await authAccess.updateAccess(ctx, access)
    await updateUserCommission(ctx, access.userId, bps)
    await authAccess.setPhone(ctx, { userId: access.userId, phone })
    revalidatePath('/configuracion/equipo')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function updateAccessAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await authAccess.updateAccess(ctx, accessFromForm(fd))
    revalidatePath('/configuracion/equipo')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function resetLinkAction(userId: string): Promise<Result<{ url: string }>> {
  try {
    const ctx = await requireCtx()
    return ok(await authAccess.issueResetLinkForUser(ctx, userId))
  } catch (e) {
    return formError(e)
  }
}

export async function archiveUserAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await authAccess.archiveUser(ctx, String(fd.get('userId') ?? ''))
    revalidatePath('/configuracion/equipo')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function updateUserPhoneAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await authAccess.setPhone(ctx, {
      userId: String(fd.get('userId') ?? ''),
      phone: String(fd.get('phone') ?? '').replace(/\D/g, ''),
    })
    revalidatePath('/configuracion/equipo')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
