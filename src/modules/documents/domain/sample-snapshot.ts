import { instantToLocal } from '@/lib/time'
import { amountInWords } from './amount-in-words'
import type { CommonSnapshot, DocumentSnapshot } from './snapshot'

type SampleKind = DocumentSnapshot['kind']

const PAYMENTS = [
  { dateLabel: '02/01/2026', concept: 'Efectivo', amount: '300000' },
  { dateLabel: '20/01/2026', concept: 'Transferencia · Ref. 0001', amount: '200000' },
]

const LINES: CommonSnapshot['lines'] = [
  {
    description: 'Para 50 personas',
    quantity: 1,
    unitAmount: '1200000',
    amount: '1200000',
    kind: 'PACKAGE',
  },
  {
    description: 'Mesa adicional',
    quantity: 2,
    unitAmount: '15000',
    amount: '30000',
    kind: 'SERVICE',
  },
  { description: 'Hora extra', quantity: 1, unitAmount: '80000', amount: '80000', kind: 'SERVICE' },
]

/**
 * Foto v2 ficticia de un tipo de documento, para previsualizar plantillas sin datos reales. Pura:
 * la empresa y la fecha de emisión las pone quien llama. Los saldos son coherentes entre sí.
 */
export function sampleSnapshot(
  kind: SampleKind,
  company: CommonSnapshot['company'],
  issuedAt: Date,
): DocumentSnapshot {
  const local = instantToLocal(issuedAt, 'America/Mexico_City')
  const contracted = LINES.reduce((a, l) => a + BigInt(l.amount), 0n)
  const collected = PAYMENTS.reduce((a, p) => a + BigInt(p.amount), 0n)
  const common: CommonSnapshot = {
    snapshotVersion: 2,
    issuedAtLocal: `${local.date} ${local.time}`,
    company,
    customer: { name: 'Cliente de prueba', phone: '5555550100', email: 'cliente@example.com' },
    event: {
      typeLabel: 'Cumpleaños',
      dateLong: 'sábado 14 de marzo de 2026',
      timeLabel: '14:00 a 20:00',
      venueName: 'Salón principal',
      attendees: 50,
      sellerName: 'Vendedora de prueba',
      statusLabel: 'Confirmado',
    },
    lines: LINES,
    balance: {
      contracted: String(contracted),
      collected: String(collected),
      pending: String(contracted - collected),
      credit: '0',
      minDeposit: '200000',
      settleByLong: 'sábado 28 de febrero de 2026',
    },
  }
  switch (kind) {
    case 'CONTRACT':
      return { ...common, kind, payments: PAYMENTS, supersedes: null }
    case 'STATEMENT':
      return { ...common, kind, movements: PAYMENTS }
    case 'RECEIPT':
      return {
        ...common,
        kind,
        payments: PAYMENTS,
        receipt: {
          paymentId: 'pago-de-prueba',
          amount: '200000',
          amountInWords: amountInWords(200000n as never),
          methodLabel: 'Transferencia',
          paidOnLong: '20 de enero de 2026',
          reference: 'Ref. 0001',
          registeredByName: 'Vendedora de prueba',
          reviewStatus: 'ACCEPTED',
        },
      }
  }
}
