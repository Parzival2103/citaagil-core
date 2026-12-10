import type { Cents } from '@/lib/money'

export type CashSource =
  | 'PAYMENT'
  | 'PAYMENT_REVERSAL'
  | 'REFUND'
  | 'REFUND_VOID'
  | 'EXPENSE'
  | 'EXPENSE_VOID'
  | 'COMMISSION_PAYMENT'
  | 'COMMISSION_PAYMENT_VOID'
  | 'GUARANTEE'
  | 'GUARANTEE_VOID'
  | 'GUARANTEE_REFUND'
  | 'GUARANTEE_REFUND_VOID'

export type ExpenseCategory =
  | 'STAFF'
  | 'EVENT_SUPPLIERS'
  | 'MAINTENANCE'
  | 'UTILITIES'
  | 'SUPPLIES'
  | 'RENT'
  | 'ADVERTISING'
  | 'OTHER'

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  STAFF: 'Personal',
  EVENT_SUPPLIERS: 'Proveedores del evento',
  MAINTENANCE: 'Mantenimiento',
  UTILITIES: 'Servicios',
  SUPPLIES: 'Compras e insumos',
  RENT: 'Renta',
  ADVERTISING: 'Publicidad',
  OTHER: 'Otro',
}

const SIGN_BY_SOURCE: Record<CashSource, 1 | -1> = {
  PAYMENT: 1,
  PAYMENT_REVERSAL: -1,
  REFUND: -1,
  REFUND_VOID: 1,
  EXPENSE: -1,
  EXPENSE_VOID: 1,
  COMMISSION_PAYMENT: -1,
  COMMISSION_PAYMENT_VOID: 1,
  GUARANTEE: 1,
  GUARANTEE_VOID: -1,
  GUARANTEE_REFUND: -1,
  GUARANTEE_REFUND_VOID: 1,
}

export function movementSign(source: CashSource): 1 | -1 {
  return SIGN_BY_SOURCE[source]
}

export function movementLabel(row: {
  source: CashSource
  category: ExpenseCategory | null
  beneficiaryName: string | null
}): string {
  switch (row.source) {
    case 'PAYMENT':
      return 'Abono'
    case 'PAYMENT_REVERSAL':
      return 'Anulación de abono'
    case 'REFUND':
      return 'Devolución'
    case 'REFUND_VOID':
      return 'Anulación de devolución'
    case 'EXPENSE':
      return `Gasto · ${EXPENSE_CATEGORY_LABEL[row.category ?? 'OTHER']}`
    case 'EXPENSE_VOID':
      return 'Anulación de gasto'
    case 'COMMISSION_PAYMENT':
      return `Pago de comisión · ${row.beneficiaryName ?? ''}`
    case 'COMMISSION_PAYMENT_VOID':
      return 'Anulación de pago de comisión'
    case 'GUARANTEE':
      return 'Garantía de daños recibida'
    case 'GUARANTEE_VOID':
      return 'Anulación de garantía de daños'
    case 'GUARANTEE_REFUND':
      return 'Devolución de garantía de daños'
    case 'GUARANTEE_REFUND_VOID':
      return 'Anulación de devolución de garantía de daños'
  }
}

type PaymentMethod = 'CASH' | 'TRANSFER' | 'OTHER'

function emptyMethodTotals(): { inflows: Cents; outflows: Cents; net: Cents } {
  return { inflows: 0n, outflows: 0n, net: 0n }
}

export function monthTotals(rows: readonly { signedAmount: Cents; method: PaymentMethod }[]): {
  inflows: Cents
  outflows: Cents
  net: Cents
  byMethod: Record<PaymentMethod, { inflows: Cents; outflows: Cents; net: Cents }>
} {
  const byMethod: Record<PaymentMethod, { inflows: Cents; outflows: Cents; net: Cents }> = {
    CASH: emptyMethodTotals(),
    TRANSFER: emptyMethodTotals(),
    OTHER: emptyMethodTotals(),
  }
  let inflows = 0n
  let outflows = 0n
  let net = 0n

  for (const row of rows) {
    const bucket = byMethod[row.method]
    if (row.signedAmount > 0n) {
      inflows += row.signedAmount
      bucket.inflows += row.signedAmount
    } else if (row.signedAmount < 0n) {
      const abs = -row.signedAmount
      outflows += abs
      bucket.outflows += abs
    }
    net += row.signedAmount
    bucket.net += row.signedAmount
  }

  return { inflows, outflows, net, byMethod }
}

const COLLECTION_SOURCES: ReadonlySet<CashSource> = new Set([
  'PAYMENT',
  'PAYMENT_REVERSAL',
  'REFUND',
  'REFUND_VOID',
])

export function collectedInPeriod(
  rows: readonly { source: CashSource; signedAmount: Cents }[],
): Cents {
  return rows
    .filter((row) => COLLECTION_SOURCES.has(row.source))
    .reduce((sum, row) => sum + row.signedAmount, 0n)
}
