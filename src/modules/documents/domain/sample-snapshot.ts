import { formatLongDate } from '@/lib/calendar-format'
import type { Cents } from '@/lib/money'
import { addLocalDays, instantToLocal, localToInstant } from '@/lib/time'
import { amountInWords } from './amount-in-words'
import { METHOD_LABEL } from './labels'
import type { CommonSnapshot, DocumentSnapshot } from './snapshot'
import { shortDateLabel } from './statement'

type SampleKind = DocumentSnapshot['kind']

export const SAMPLE_TIME_ZONE = 'America/Mexico_City'

/** Evento ficticio a 30 días de la emisión; abonos 20 y 10 días antes de ella. */
const EVENT_DAYS_AHEAD = 30
const SETTLE_DAYS_BEFORE = 7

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
 * la empresa y la fecha de emisión las pone quien llama. Fechas y etiquetas salen de los mismos
 * ayudantes que la foto real, y los saldos son coherentes entre sí.
 */
export function sampleSnapshot(
  kind: SampleKind,
  company: CommonSnapshot['company'],
  issuedAt: Date,
  timeZone: string = SAMPLE_TIME_ZONE,
): DocumentSnapshot {
  const issued = instantToLocal(issuedAt, timeZone)
  const eventDate = addLocalDays(issued.date, EVENT_DAYS_AHEAD)
  const paidAt = [
    localToInstant(addLocalDays(issued.date, -20), '12:00', timeZone),
    localToInstant(addLocalDays(issued.date, -10), '12:00', timeZone),
  ]
  const payments = [
    { amount: 300000n as Cents, method: 'CASH' as const, reference: null },
    { amount: 200000n as Cents, method: 'TRANSFER' as const, reference: 'Ref. 0001' },
  ].map((p, i) => ({
    dateLabel: shortDateLabel(paidAt[i] as Date, timeZone),
    concept: `${METHOD_LABEL[p.method]}${p.reference ? ` · ${p.reference}` : ''}`,
    amount: p.amount.toString(),
  }))
  const contracted = LINES.reduce((a, l) => a + BigInt(l.amount), 0n)
  const collected = payments.reduce((a, p) => a + BigInt(p.amount), 0n)
  const common: CommonSnapshot = {
    snapshotVersion: 2,
    issuedAtLocal: `${formatLongDate(issued.date)}, ${issued.time}`,
    company,
    customer: { name: 'Cliente de prueba', phone: '5555550100', email: 'cliente@example.com' },
    event: {
      typeLabel: 'Cumpleaños',
      dateLong: formatLongDate(eventDate),
      timeLabel: '14:00 a 20:00',
      venueName: 'Salón principal',
      attendees: 50,
      sellerName: 'Vendedora de prueba',
      statusLabel: 'Confirmado',
    },
    lines: LINES,
    balance: {
      contracted: contracted.toString(),
      collected: collected.toString(),
      pending: (contracted - collected).toString(),
      credit: '0',
      minDeposit: '200000',
      settleByLong: formatLongDate(addLocalDays(eventDate, -SETTLE_DAYS_BEFORE)),
    },
  }
  switch (kind) {
    case 'CONTRACT':
      return { ...common, kind, payments, supersedes: null }
    case 'STATEMENT':
      return { ...common, kind, movements: payments }
    case 'RECEIPT': {
      const amount: Cents = 200000n
      return {
        ...common,
        kind,
        payments,
        receipt: {
          paymentId: 'pago-de-prueba',
          amount: amount.toString(),
          amountInWords: amountInWords(amount),
          methodLabel: METHOD_LABEL.TRANSFER,
          paidOnLong: formatLongDate(addLocalDays(issued.date, -10)),
          reference: 'Ref. 0001',
          registeredByName: 'Vendedora de prueba',
          reviewStatus: 'ACCEPTED',
        },
      }
    }
  }
}
