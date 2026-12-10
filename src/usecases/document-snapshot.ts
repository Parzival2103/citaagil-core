import { formatLongDate } from '@/lib/calendar-format'
import { prisma, type Tx } from '@/lib/db'
import { addLocalDays, instantToLocal } from '@/lib/time'
import { amountInWords } from '@/modules/documents/domain/amount-in-words'
import { EVENT_STATUS_LABEL, METHOD_LABEL } from '@/modules/documents/domain/labels'
import type {
  CommonSnapshot,
  ContractSnapshot,
  LogoRef,
  ReceiptSnapshot,
  StatementSnapshot,
} from '@/modules/documents/domain/snapshot'
import { shortDateLabel, statementMovements } from '@/modules/documents/domain/statement'
import {
  balanceOf,
  contracted,
  depositRuleFor,
  minDeposit,
} from '@/modules/payments/domain/balance'
import type { ReviewStatusName } from '@/modules/payments/domain/review'
import { paymentsService } from '@/modules/payments/service'

/** 2 solo si la plantilla activa es de formato v2: la foto v1 no cambia ni un campo. */
export type SnapshotVersion = 1 | 2

/** Foto que corresponde a cada layout publicado. Un layout nuevo se agrega aquí a propósito. */
export function snapshotVersionOf(layoutVersion: number): SnapshotVersion {
  if (layoutVersion === 1) return 1
  if (layoutVersion === 2) return 2
  throw new Error(`Sin versión de foto para el layout v${layoutVersion}`)
}

/** Abonos aplicados (POSTED), en orden de fecha, para fotos v2 de contrato y recibo. */
async function appliedPayments(tx: Tx, eventId: string, timeZone: string) {
  const rows = await tx.payment.findMany({
    where: { eventId, status: 'POSTED' },
    orderBy: [{ paidAt: 'asc' }, { id: 'asc' }],
    select: { amount: true, method: true, paidAt: true, reference: true },
  })
  return rows.map((p) => ({
    dateLabel: shortDateLabel(p.paidAt, timeZone),
    concept: `${METHOD_LABEL[p.method]}${p.reference ? ` · ${p.reference}` : ''}`,
    amount: p.amount.toString(),
  }))
}

function logoRef(logoPath: string | null, sha256: string | null): LogoRef | null {
  if (!logoPath || !sha256) return null
  const ext = logoPath.slice(logoPath.lastIndexOf('.') + 1)
  return ext === 'png' || ext === 'jpg' || ext === 'webp' ? { sha256, ext } : null
}

/** Empresa de la instalación tal como va en la foto; la vista previa de plantillas la usa. */
export async function companySnapshot(): Promise<CommonSnapshot['company']> {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
  return {
    name: company.name,
    legalName: company.legalName ?? company.name,
    taxId: company.taxId,
    address: company.address,
    phone: company.phone,
    email: company.email,
    primaryColor: company.primaryColor,
    logo: logoRef(company.logoPath, company.logoSha256),
  }
}

function timeLabel(e: {
  startLocal: string | null
  endLocal: string | null
  endsNextDay: boolean
}): string {
  if (!e.startLocal || !e.endLocal) return 'día completo'
  return `${e.startLocal} a ${e.endLocal}${e.endsNextDay ? ' (termina al día siguiente)' : ''}`
}

/**
 * §8.2 fase 1: datos del PDF ya resueltos, leídos con la `tx` que tiene el candado del evento.
 * Fechas en la zona del evento; importes como cadena de centavos. El render no lee nada vivo.
 */
export async function commonSnapshot(
  tx: Tx,
  eventId: string,
  issuedAt: Date,
  version: SnapshotVersion = 1,
): Promise<CommonSnapshot> {
  const company = await tx.company.findUniqueOrThrow({ where: { id: 1 } })
  const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
  const event = await tx.event.findUniqueOrThrow({
    where: { id: eventId },
    select: {
      status: true,
      eventDate: true,
      startLocal: true,
      endLocal: true,
      endsNextDay: true,
      timeZone: true,
      attendees: true,
      type: true,
      cancellationChargeAmount: true,
      customer: { select: { name: true, phone: true, email: true } },
      venue: { select: { name: true, depositRuleType: true, depositRuleValue: true } },
      seller: { select: { name: true } },
      lines: {
        where: { removedAt: null },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { description: true, quantity: true, unitAmount: true, amount: true, kind: true },
      },
    },
  })
  const contractedNow = contracted(event.lines)
  const balance = balanceOf({
    status: event.status,
    cancellationChargeAmount: event.cancellationChargeAmount,
    contracted: contractedNow,
    collected: await paymentsService.collectedFor(tx, eventId),
  })
  const min = minDeposit(depositRuleFor(event.venue, settings), contractedNow)
  const issued = instantToLocal(issuedAt, event.timeZone)
  // El `kind` de la foto agrupa para el documento: con paquete, el «Importe libre» (`BASE`) es un
  // extra; sin paquete es la renta base. Se decide aquí y no en el layout, así lo ya emitido se
  // vuelve a pintar igual (I-05).
  const hasPackage = event.lines.some((l) => l.kind === 'PACKAGE')
  return {
    snapshotVersion: version,
    issuedAtLocal: `${formatLongDate(issued.date)}, ${issued.time}`,
    company: {
      name: company.name,
      legalName: company.legalName ?? company.name,
      taxId: company.taxId,
      address: company.address,
      phone: company.phone,
      email: company.email,
      primaryColor: company.primaryColor,
      logo: logoRef(company.logoPath, company.logoSha256),
    },
    customer: {
      name: event.customer.name,
      phone: event.customer.phone,
      email: event.customer.email,
    },
    event: {
      typeLabel: event.type,
      dateLong: formatLongDate(event.eventDate),
      timeLabel: timeLabel(event),
      venueName: event.venue.name,
      attendees: event.attendees,
      sellerName: event.seller.name,
      statusLabel: EVENT_STATUS_LABEL[event.status],
    },
    lines: event.lines.map((l) => ({
      description: l.description,
      quantity: l.quantity,
      unitAmount: l.unitAmount.toString(),
      amount: l.amount.toString(),
      ...(version === 2
        ? { kind: hasPackage && l.kind === 'BASE' ? ('SERVICE' as const) : l.kind }
        : {}),
    })),
    balance: {
      contracted: balance.contracted.toString(),
      collected: balance.collected.toString(),
      pending: balance.pending.toString(),
      credit: balance.credit.toString(),
      minDeposit: min?.toString() ?? null,
      settleByLong: formatLongDate(addLocalDays(event.eventDate, -settings.settlementDaysBefore)),
    },
  }
}

export async function buildReceiptSnapshot(
  tx: Tx,
  p: { eventId: string; paymentId: string; reviewStatus: ReviewStatusName },
  issuedAt: Date,
  version: SnapshotVersion = 1,
): Promise<ReceiptSnapshot> {
  const payment = await tx.payment.findUniqueOrThrow({
    where: { id: p.paymentId },
    select: {
      eventId: true,
      amount: true,
      method: true,
      paidAt: true,
      reference: true,
      registeredBy: { select: { name: true } },
      event: { select: { timeZone: true } },
      guarantee: { select: { amount: true } },
    },
  })
  if (payment.eventId !== p.eventId) throw new Error('El pago no pertenece a este evento')
  const common = await commonSnapshot(tx, p.eventId, issuedAt, version)
  return {
    ...common,
    kind: 'RECEIPT',
    ...(version === 2
      ? { payments: await appliedPayments(tx, p.eventId, payment.event.timeZone) }
      : {}),
    receipt: {
      paymentId: p.paymentId,
      amount: payment.amount.toString(),
      amountInWords: amountInWords(payment.amount),
      methodLabel: METHOD_LABEL[payment.method],
      paidOnLong: formatLongDate(instantToLocal(payment.paidAt, payment.event.timeZone).date),
      reference: payment.reference,
      registeredByName: payment.registeredBy.name,
      reviewStatus: p.reviewStatus,
    },
    ...(payment.guarantee
      ? {
          guarantee: {
            amount: payment.guarantee.amount.toString(),
            standalone: false,
            totalDelivered: (payment.amount + payment.guarantee.amount).toString(),
          },
        }
      : {}),
  }
}

/** Recibo de una garantía que entró sola (D-38). Sin saldo en el PDF: no es un abono. */
export async function buildGuaranteeReceiptSnapshot(
  tx: Tx,
  p: { eventId: string; guaranteeId: string; reviewStatus: ReviewStatusName },
  issuedAt: Date,
  version: SnapshotVersion = 1,
): Promise<ReceiptSnapshot> {
  const guarantee = await tx.damageGuarantee.findUniqueOrThrow({
    where: { id: p.guaranteeId },
    select: {
      eventId: true,
      amount: true,
      method: true,
      receivedAt: true,
      reference: true,
      registeredBy: { select: { name: true } },
      event: { select: { timeZone: true } },
    },
  })
  if (guarantee.eventId !== p.eventId) throw new Error('La garantía no pertenece a este evento')
  const common = await commonSnapshot(tx, p.eventId, issuedAt, version)
  return {
    ...common,
    kind: 'RECEIPT',
    receipt: {
      paymentId: null,
      amount: guarantee.amount.toString(),
      amountInWords: amountInWords(guarantee.amount),
      methodLabel: METHOD_LABEL[guarantee.method],
      paidOnLong: formatLongDate(
        instantToLocal(guarantee.receivedAt, guarantee.event.timeZone).date,
      ),
      reference: guarantee.reference,
      registeredByName: guarantee.registeredBy.name,
      reviewStatus: p.reviewStatus,
    },
    guarantee: { amount: guarantee.amount.toString(), standalone: true, totalDelivered: null },
  }
}

export async function buildContractSnapshot(
  tx: Tx,
  p: { eventId: string; supersedes: { folio: string; issuedAtLocal: string } | null },
  issuedAt: Date,
  version: SnapshotVersion = 1,
): Promise<ContractSnapshot> {
  const common = await commonSnapshot(tx, p.eventId, issuedAt, version)
  if (version === 1) return { ...common, kind: 'CONTRACT', supersedes: p.supersedes }
  const { timeZone } = await tx.event.findUniqueOrThrow({
    where: { id: p.eventId },
    select: { timeZone: true },
  })
  return {
    ...common,
    kind: 'CONTRACT',
    payments: await appliedPayments(tx, p.eventId, timeZone),
    supersedes: p.supersedes,
  }
}

/** Decisión 11 de V4: movimientos de abonos y devoluciones a la fecha, en la zona del evento. */
export async function buildStatementSnapshot(
  tx: Tx,
  eventId: string,
  issuedAt: Date,
  version: SnapshotVersion = 1,
): Promise<StatementSnapshot> {
  const event = await tx.event.findUniqueOrThrow({
    where: { id: eventId },
    select: { timeZone: true },
  })
  const payments = await tx.payment.findMany({
    // T-3: la suma de los renglones debe ser el cobrado; los abonos en revisión o rechazados no cuentan.
    where: { eventId, status: { in: ['POSTED', 'REVERSED'] } },
    orderBy: [{ paidAt: 'asc' }, { id: 'asc' }],
    select: {
      amount: true,
      method: true,
      paidAt: true,
      reference: true,
      reversal: { select: { at: true } },
    },
  })
  const refunds = await tx.refund.findMany({
    where: { eventId },
    orderBy: [{ refundedAt: 'asc' }, { id: 'asc' }],
    select: { amount: true, refundedAt: true, void: { select: { at: true } } },
  })
  const common = await commonSnapshot(tx, eventId, issuedAt, version)
  return {
    ...common,
    kind: 'STATEMENT',
    movements: statementMovements(payments, refunds, event.timeZone),
  }
}
