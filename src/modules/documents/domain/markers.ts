import { formatMoney } from '@/lib/money'
import type { DocumentSnapshot } from './snapshot'

export type MarkerContext = { snapshot: DocumentSnapshot; folio: string }

const EMPTY = '—'
const money = (cents: string | null) => (cents === null ? null : formatMoney(BigInt(cents)))

function receiptOf(c: MarkerContext, key: string) {
  if (c.snapshot.kind !== 'RECEIPT') throw new Error(`El marcador ${key} solo aplica al recibo`)
  return c.snapshot.receipt
}

/** Variables cerradas de las plantillas (§8.2). Agregar una es un cambio de código, no de plantilla. */
export const MARKERS: Readonly<Record<string, (c: MarkerContext) => string | null>> = {
  'empresa.nombre': (c) => c.snapshot.company.name,
  'empresa.razonSocial': (c) => c.snapshot.company.legalName,
  'empresa.rfc': (c) => c.snapshot.company.taxId,
  'empresa.direccion': (c) => c.snapshot.company.address,
  'empresa.telefono': (c) => c.snapshot.company.phone,
  'empresa.correo': (c) => c.snapshot.company.email,
  'cliente.nombre': (c) => c.snapshot.customer.name,
  'cliente.telefono': (c) => c.snapshot.customer.phone,
  'cliente.correo': (c) => c.snapshot.customer.email,
  'evento.tipo': (c) => c.snapshot.event.typeLabel,
  'evento.fecha': (c) => c.snapshot.event.dateLong,
  'evento.horario': (c) => c.snapshot.event.timeLabel,
  'evento.salon': (c) => c.snapshot.event.venueName,
  'evento.asistentes': (c) =>
    c.snapshot.event.attendees === null ? null : String(c.snapshot.event.attendees),
  'evento.vendedor': (c) => c.snapshot.event.sellerName,
  'evento.estado': (c) => c.snapshot.event.statusLabel,
  'saldo.contratado': (c) => money(c.snapshot.balance.contracted),
  'saldo.cobrado': (c) => money(c.snapshot.balance.collected),
  'saldo.pendiente': (c) => money(c.snapshot.balance.pending),
  'saldo.aFavor': (c) => money(c.snapshot.balance.credit),
  'saldo.anticipoMinimo': (c) => money(c.snapshot.balance.minDeposit),
  'saldo.liquidarAntesDel': (c) => c.snapshot.balance.settleByLong,
  'documento.folio': (c) => c.folio,
  'documento.emitido': (c) => c.snapshot.issuedAtLocal,
  'recibo.importe': (c) => money(receiptOf(c, 'recibo.importe').amount),
  'recibo.importeConLetra': (c) => receiptOf(c, 'recibo.importeConLetra').amountInWords,
  'recibo.metodo': (c) => receiptOf(c, 'recibo.metodo').methodLabel,
  'recibo.fecha': (c) => receiptOf(c, 'recibo.fecha').paidOnLong,
  'recibo.referencia': (c) => receiptOf(c, 'recibo.referencia').reference,
}

export function resolveMarkers(body: string, ctx: MarkerContext): string {
  return body.replace(/\{\{\s*([A-Za-z]+\.[A-Za-z]+)\s*\}\}/g, (_match, key: string) => {
    const get = MARKERS[key]
    if (!get) throw new Error(`Marcador desconocido: ${key}`)
    const value = get(ctx)
    return value === null || value === '' ? EMPTY : value
  })
}
