import { z } from 'zod'

const money = z.string().regex(/^-?\d+$/, 'Importe en centavos')

const logoRef = z.object({
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  ext: z.enum(['png', 'jpg', 'webp']),
})

const common = {
  snapshotVersion: z.union([z.literal(1), z.literal(2)]),
  issuedAtLocal: z.string(),
  company: z.object({
    name: z.string(),
    legalName: z.string(),
    taxId: z.string().nullable(),
    address: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    primaryColor: z.string(),
    logo: logoRef.nullable(),
  }),
  customer: z.object({ name: z.string(), phone: z.string(), email: z.string().nullable() }),
  event: z.object({
    typeLabel: z.string().nullable(),
    dateLong: z.string(),
    timeLabel: z.string(),
    venueName: z.string(),
    attendees: z.number().int().nullable(),
    sellerName: z.string(),
    statusLabel: z.string(),
  }),
  lines: z.array(
    z.object({
      description: z.string(),
      quantity: z.number().int(),
      unitAmount: money,
      amount: money,
      // Valores de EventLineKind; ausente en fotos anteriores a la plantilla v2. Con paquete en el
      // evento, una línea `BASE` se guarda como `SERVICE` (ver `commonSnapshot`).
      kind: z.enum(['BASE', 'PACKAGE', 'SERVICE', 'DISCOUNT']).optional(),
    }),
  ),
  balance: z.object({
    contracted: money,
    collected: money,
    pending: money,
    credit: money,
    minDeposit: money.nullable(),
    settleByLong: z.string(),
  }),
}

/** Abonos aplicados del evento (solo fotos v2 de contrato y recibo). */
const paymentRows = z.array(z.object({ dateLabel: z.string(), concept: z.string(), amount: money }))

/** §8.2: todo lo que el PDF muestra, ya resuelto. La unión de abajo junta los tres tipos. */
export const receiptSnapshotSchema = z.object({
  ...common,
  kind: z.literal('RECEIPT'),
  payments: paymentRows.optional(),
  receipt: z.object({
    /** Nulo en el recibo de una garantía sola (D-38). */
    paymentId: z.string().nullable(),
    amount: money,
    amountInWords: z.string(),
    methodLabel: z.string(),
    paidOnLong: z.string(),
    reference: z.string().nullable(),
    registeredByName: z.string(),
    // D-27: el recibo original sale Pendiente (o Aceptado si es efectivo); al revisar se emite otro.
    reviewStatus: z.enum(['PENDING', 'ACCEPTED', 'REJECTED']),
  }),
  /** Solo si hay garantía: sin ella el recibo se pinta igual que siempre (I-05). */
  guarantee: z
    .object({ amount: money, standalone: z.boolean(), totalDelivered: money.nullable() })
    .optional(),
})

/** Decisión 10 de V4: la versión nueva guarda qué contrato sustituye. */
export const contractSnapshotSchema = z.object({
  ...common,
  kind: z.literal('CONTRACT'),
  payments: paymentRows.optional(),
  supersedes: z.object({ folio: z.string(), issuedAtLocal: z.string() }).nullable(),
})

/** Decisión 11 de V4: movimientos a la fecha; Σ amount = cobrado (§3.4). */
export const statementSnapshotSchema = z.object({
  ...common,
  kind: z.literal('STATEMENT'),
  movements: z.array(z.object({ dateLabel: z.string(), concept: z.string(), amount: money })),
})

export const documentSnapshotSchema = z.discriminatedUnion('kind', [
  receiptSnapshotSchema,
  contractSnapshotSchema,
  statementSnapshotSchema,
])

export type ReceiptSnapshot = z.infer<typeof receiptSnapshotSchema>
export type ContractSnapshot = z.infer<typeof contractSnapshotSchema>
export type StatementSnapshot = z.infer<typeof statementSnapshotSchema>
export type DocumentSnapshot = z.infer<typeof documentSnapshotSchema>
export type CommonSnapshot = Omit<ReceiptSnapshot, 'kind' | 'receipt' | 'guarantee'>
export type LogoRef = z.infer<typeof logoRef>

export function parseSnapshot(json: unknown): DocumentSnapshot {
  return documentSnapshotSchema.parse(json)
}
