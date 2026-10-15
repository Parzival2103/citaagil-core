'use server'

import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { customersQueries, type DuplicateMatch } from '@/modules/customers/queries'
import { formError } from './form-error'

/** Lectura para la sugerencia en vivo. Mismo permiso que el aviso al guardar (`customer.write`). */
export async function lookupPhoneAction(phone: string): Promise<Result<DuplicateMatch[]>> {
  try {
    if (!/^\d{10}$/.test(phone)) return ok([])
    const ctx = await requireCtx()
    return ok(await customersQueries.findDuplicatesByPhone(ctx, phone))
  } catch (e) {
    return formError(e)
  }
}
