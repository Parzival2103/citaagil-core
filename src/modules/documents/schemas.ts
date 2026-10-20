import { z } from 'zod'
import { idempotencyKeySchema, reasonSchema } from '@/modules/scheduling/schemas'

/** Contrato si falta y estado de cuenta: solo la clave del formulario (§5.5). */
export const issueDocumentSchema = z.object({ idempotencyKey: idempotencyKeySchema })
export type IssueDocumentInput = z.input<typeof issueDocumentSchema>

/** Versión nueva del contrato: P/A con motivo (§4.3). */
export const reissueContractSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
})
export type ReissueContractInput = z.input<typeof reissueContractSchema>
