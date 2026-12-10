import type { ReactElement } from 'react'
import type { DocumentProps } from '@react-pdf/renderer'
import type { DocumentKind } from '@/generated/prisma/enums'
import { resolveMarkers } from '../domain/markers'
import type { DocumentSnapshot } from '../domain/snapshot'
import { parseTemplate } from '../domain/template-format'
import { ContractV1 } from './contract.v1'
import { ContractV2 } from './contract.v2'
import { GuaranteeReceiptV1 } from './guarantee-receipt.v1'
import { ReceiptV1 } from './receipt.v1'
import { ReceiptV2 } from './receipt.v2'
import { StatementV1 } from './statement.v1'
import { StatementV2 } from './statement.v2'

export type LayoutInput = {
  kind: DocumentKind
  layoutVersion: number
  snapshot: DocumentSnapshot
  folio: string
  templateBody: string
  /** `document_templates.data`; solo lo usa el layout v2 (null en v1). */
  templateData?: unknown
  issuedAt: Date
  logoPath: string | null
}

/** Registro de layouts publicados. Una versión nueva se agrega aquí; las viejas se quedan (I-05). */
export function documentElement(input: LayoutInput): ReactElement<DocumentProps> {
  const { snapshot } = input
  // Garantía sola: layout propio, sea cual sea la plantilla de recibo publicada (D-38).
  if (snapshot.kind === 'RECEIPT' && snapshot.guarantee?.standalone) {
    return GuaranteeReceiptV1({
      snapshot,
      folio: input.folio,
      issuedAt: input.issuedAt,
      logoPath: input.logoPath,
    })
  }
  if (input.layoutVersion === 2) return documentElementV2(input)
  const body = resolveMarkers(input.templateBody, { snapshot: input.snapshot, folio: input.folio })
  const common = { folio: input.folio, body, issuedAt: input.issuedAt, logoPath: input.logoPath }
  if (input.kind === 'RECEIPT' && input.layoutVersion === 1 && input.snapshot.kind === 'RECEIPT') {
    // Se llama como función: el resultado es el `<Document>` que espera `renderToBuffer`.
    return ReceiptV1({ snapshot: input.snapshot, ...common })
  }
  if (
    input.kind === 'CONTRACT' &&
    input.layoutVersion === 1 &&
    input.snapshot.kind === 'CONTRACT'
  ) {
    return ContractV1({ snapshot: input.snapshot, ...common })
  }
  if (
    input.kind === 'STATEMENT' &&
    input.layoutVersion === 1 &&
    input.snapshot.kind === 'STATEMENT'
  ) {
    return StatementV1({ snapshot: input.snapshot, ...common })
  }
  throw new Error(`Sin layout para ${input.kind} v${input.layoutVersion}`)
}

/** v2: la plantilla se valida al pintar; si no cumple el formato, el render falla con sus mensajes. */
function documentElementV2(input: LayoutInput): ReactElement<DocumentProps> {
  const parsed = parseTemplate(input.kind, input.templateBody, input.templateData ?? null)
  if (!parsed.ok) {
    throw new Error(`La plantilla no es válida: ${parsed.errors.map((e) => e.message).join('; ')}`)
  }
  const common = {
    folio: input.folio,
    nodes: parsed.nodes,
    data: parsed.data,
    issuedAt: input.issuedAt,
    logoPath: input.logoPath,
  }
  const { snapshot } = input
  if (input.kind === 'CONTRACT' && snapshot.kind === 'CONTRACT') {
    return ContractV2({ snapshot, ...common })
  }
  if (input.kind === 'RECEIPT' && snapshot.kind === 'RECEIPT') {
    return ReceiptV2({ snapshot, ...common })
  }
  if (input.kind === 'STATEMENT' && snapshot.kind === 'STATEMENT') {
    return StatementV2({ snapshot, ...common })
  }
  throw new Error(`Sin layout para ${input.kind} v${input.layoutVersion}`)
}
