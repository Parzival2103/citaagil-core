import type { DocumentKind } from '@/generated/prisma/enums'

/** O-04: `C-000123`, `R-000123`, `E-000123`. Una secuencia por tipo; puede tener huecos (§8.2). */
export const FOLIO_PREFIX: Record<DocumentKind, 'C' | 'R' | 'E'> = {
  CONTRACT: 'C',
  RECEIPT: 'R',
  STATEMENT: 'E',
}

export const FOLIO_SEQUENCE: Record<DocumentKind, string> = {
  CONTRACT: 'doc_folio_contract_seq',
  RECEIPT: 'doc_folio_receipt_seq',
  STATEMENT: 'doc_folio_statement_seq',
}

export function formatFolio(kind: DocumentKind, n: bigint): string {
  if (n < 1n) throw new Error('Folio inválido')
  return `${FOLIO_PREFIX[kind]}-${n.toString().padStart(6, '0')}`
}
