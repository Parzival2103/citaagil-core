'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { TEMPLATE_KEYS } from '@/modules/notifications/domain/templates'
import { updateMessageTemplate } from '@/usecases/update-message-template'
import { formError } from '../../../form-error'

export async function updateMessageTemplateAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    const key = String(fd.get('key') ?? '')
    const recipients = String(fd.get('recipients') ?? 'STAFF')
    await updateMessageTemplate(ctx, {
      key: (TEMPLATE_KEYS as readonly string[]).includes(key)
        ? (key as (typeof TEMPLATE_KEYS)[number])
        : 'appointment.created',
      body: String(fd.get('body') ?? ''),
      recipients: recipients === 'CUSTOMER' || recipients === 'BOTH' ? recipients : 'STAFF',
      enabled: fd.get('enabled') === 'on',
    })
    revalidatePath('/configuracion/plantillas-whatsapp')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
