import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ValidationError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { unknownVariables } from '@/modules/notifications/domain/templates'
import {
  updateMessageTemplateSchema,
  type UpdateMessageTemplateInput,
} from '@/modules/notifications/schemas'
import { parseInput } from '@/modules/scheduling/schemas'
import { assertNotificationsOn } from './notifications-module'

/** Mismo marcador que `renderTemplate`: lo que quede con llaves dobles después de quitarlos está mal formado. */
const WELL_FORMED = /\{\{\s*[^{}\s]+\s*\}\}/g

/** Decisión 9 de V5: edición en sitio, auditada; el historial vive en `renderedBody` de cada mensaje. */
export async function updateMessageTemplate(
  ctx: Ctx,
  raw: UpdateMessageTemplateInput,
): Promise<{ key: string }> {
  authorize(ctx, 'template.manage')
  const input = parseInput(updateMessageTemplateSchema, raw)
  const unknown = unknownVariables(input.body)
  if (unknown.length > 0) {
    throw new ValidationError(
      `Variable desconocida: ${unknown.map((v) => `{{${v}}}`).join(', ')}`,
      'body',
    )
  }
  // Un marcador como {{cliente nombre}} no es variable ni se rellena: saldría literal en el WhatsApp.
  if (/\{\{|\}\}/.test(input.body.replace(WELL_FORMED, ''))) {
    throw new ValidationError(
      'Hay un marcador mal escrito: usa {{variable}} sin espacios dentro y con las dos llaves.',
      'body',
    )
  }
  await assertNotificationsOn()
  return withTx(async (tx) => {
    const before = await tx.messageTemplate.findUniqueOrThrow({ where: { key: input.key } })
    await tx.messageTemplate.update({
      where: { key: input.key },
      data: { body: input.body, recipients: input.recipients, enabled: input.enabled },
    })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'template.update',
      entity: 'MessageTemplate',
      entityId: before.id,
      before: { body: before.body, recipients: before.recipients, enabled: before.enabled },
      after: { body: input.body, recipients: input.recipients, enabled: input.enabled },
    })
    return { key: input.key }
  })
}
