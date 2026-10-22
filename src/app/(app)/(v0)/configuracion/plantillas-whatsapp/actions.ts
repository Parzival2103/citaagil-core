'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import type { UpdateMessageTemplateInput } from '@/modules/notifications/schemas'
import { updateMessageTemplate } from '@/usecases/update-message-template'
import { formError } from '../../../form-error'

export async function updateMessageTemplateAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    // Cadenas tal cual: el esquema (`z.enum`) rechaza claves o destinatarios manipulados.
    await updateMessageTemplate(ctx, {
      key: String(fd.get('key') ?? '') as UpdateMessageTemplateInput['key'],
      body: String(fd.get('body') ?? ''),
      recipients: String(fd.get('recipients') ?? '') as UpdateMessageTemplateInput['recipients'],
      enabled: fd.get('enabled') === 'on',
    })
    revalidatePath('/configuracion/plantillas-whatsapp')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
