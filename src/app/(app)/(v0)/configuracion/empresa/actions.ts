'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { formError } from '../../../form-error'
import { ok, type Result } from '@/lib/result'
import { settingsService } from '@/modules/settings/service'

export async function updateCompanyAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await settingsService.updateCompany(ctx, {
      name: String(fd.get('name') ?? ''),
      legalName: String(fd.get('legalName') ?? '') || null,
      phone: String(fd.get('phone') ?? '') || null,
      email: String(fd.get('email') ?? '') || null,
      address: String(fd.get('address') ?? '') || null,
      timeZone: String(fd.get('timeZone') ?? ''),
    })
    revalidatePath('/configuracion/empresa')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

/** Decisión 3 de V4: el propietario enciende o apaga el contrato automático (O-02). */
export async function updateDocumentSettingsAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await settingsService.updateSettings(ctx, {
      autoIssueContract: fd.get('autoIssueContract') === 'on',
    })
    revalidatePath('/configuracion/empresa')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
