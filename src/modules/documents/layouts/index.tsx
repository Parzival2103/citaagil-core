import type { ReactElement } from 'react'
import type { DocumentProps } from '@react-pdf/renderer'
import type { DocumentKind } from '@/generated/prisma/enums'
import { resolveMarkers } from '../domain/markers'
import type { DocumentSnapshot } from '../domain/snapshot'
import { ContractV1 } from './contract.v1'
import { ReceiptV1 } from './receipt.v1'
import { StatementV1 } from './statement.v1'

export type LayoutInput = {
  kind: DocumentKind
  layoutVersion: number
  snapshot: DocumentSnapshot
  folio: string
  templateBody: string
  issuedAt: Date
  logoPath: string | null
}

/** Registro de layouts publicados. Una versión nueva se agrega aquí; las viejas se quedan (I-05). */
export function documentElement(input: LayoutInput): ReactElement<DocumentProps> {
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
