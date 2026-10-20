import { z } from 'zod'

const money = z.string().regex(/^-?\d+$/, 'Importe en centavos')

const logoRef = z.object({
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  ext: z.enum(['png', 'jpg', 'webp']),
})

const common = {
  snapshotVersion: z.literal(1),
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

/** §8.2: todo lo que el PDF muestra, ya resuelto. V4b agrega CONTRACT y STATEMENT a la unión. */
export const receiptSnapshotSchema = z.object({
  ...common,
  kind: z.literal('RECEIPT'),
  receipt: z.object({
    paymentId: z.string(),
    amount: money,
    amountInWords: z.string(),
    methodLabel: z.string(),
    paidOnLong: z.string(),
    reference: z.string().nullable(),
    registeredByName: z.string(),
    // D-27: en V4 todo recibo sale Pendiente; V6 emite la versión Aceptado/Rechazado.
    reviewStatus: z.literal('PENDING'),
  }),
})

export const documentSnapshotSchema = z.discriminatedUnion('kind', [receiptSnapshotSchema])

export type ReceiptSnapshot = z.infer<typeof receiptSnapshotSchema>
export type DocumentSnapshot = z.infer<typeof documentSnapshotSchema>
export type CommonSnapshot = Omit<ReceiptSnapshot, 'kind' | 'receipt'>
export type LogoRef = z.infer<typeof logoRef>

export function parseSnapshot(json: unknown): DocumentSnapshot {
  return documentSnapshotSchema.parse(json)
}
