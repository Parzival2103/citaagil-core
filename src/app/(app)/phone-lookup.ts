'use server'

import { requireCtx } from '@/lib/authz/server'
import { tryNormalizeMxPhone } from '@/lib/phone-mx'
import { ok, type Result } from '@/lib/result'
import { customersQueries, type DuplicateMatch } from '@/modules/customers/queries'
import { formError } from './form-error'

/** Lectura para la sugerencia en vivo. Mismo permiso que el aviso al guardar (`customer.write`). */
export async function lookupPhoneAction(phone: string): Promise<Result<DuplicateMatch[]>> {
  try {
    const digits = tryNormalizeMxPhone(phone)
    if (digits === null) return ok([])
    const ctx = await requireCtx()
    return ok(await customersQueries.findDuplicatesByPhone(ctx, digits))
  } catch (e) {
    return formError(e)
  }
}
