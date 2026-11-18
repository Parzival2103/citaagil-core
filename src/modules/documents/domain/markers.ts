import { formatMoney } from '@/lib/money'
import type { DocumentSnapshot } from './snapshot'

export type MarkerContext = {
  snapshot: DocumentSnapshot
  folio: string
  /** Valores de `datos.json → campos`, para `{{extra.<clave>}}`. */
  extra?: Record<string, string>
}

type LineKind = NonNullable<DocumentSnapshot['lines'][number]['kind']>

function sumLines(c: MarkerContext, kinds: LineKind[]): bigint {
  return c.snapshot.lines.reduce(
    (acc, l) => (l.kind && kinds.includes(l.kind) ? acc + BigInt(l.amount) : acc),
    0n,
  )
}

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
  'evento.paquete': (c) =>
    c.snapshot.lines.find((l) => l.kind === 'PACKAGE')?.description ?? 'sin paquete',
  'saldo.paquete': (c) => formatMoney(sumLines(c, ['BASE', 'PACKAGE'])),
  'saldo.extras': (c) => formatMoney(sumLines(c, ['SERVICE'])),
  'saldo.descuentos': (c) => {
    const total = sumLines(c, ['DISCOUNT'])
    return formatMoney(total < 0n ? -total : total)
  },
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

/** `grupo.campo`; el campo admite dígitos después de la primera letra (`extra.wifi2`). */
export const MARKER_KEY = /^[A-Za-z]+\.[A-Za-z][A-Za-z0-9]*$/

export function resolveMarkers(body: string, ctx: MarkerContext): string {
  return body.replace(/\{\{\s*([A-Za-z]+\.[A-Za-z][A-Za-z0-9]*)\s*\}\}/g, (_match, key: string) => {
    let value: string | null
    if (key.startsWith('extra.')) {
      const name = key.slice('extra.'.length)
      const found = ctx.extra && Object.hasOwn(ctx.extra, name) ? ctx.extra[name] : undefined
      if (found === undefined) throw new Error(`Marcador desconocido: ${key}`)
      value = found
    } else {
      const get = MARKERS[key]
      if (!get) throw new Error(`Marcador desconocido: ${key}`)
      value = get(ctx)
    }
    return value === null || value === '' ? EMPTY : value
  })
}
