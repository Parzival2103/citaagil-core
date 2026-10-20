import type { ReceiptSnapshot } from '@/modules/documents/domain/snapshot'

/** Mismo texto que la plantilla RECEIPT v1 sembrada en la migración de V4a. */
export const RECEIPT_BODY_V1 =
  'Recibimos de {{cliente.nombre}} la cantidad de {{recibo.importe}} ({{recibo.importeConLetra}}) como abono al evento del {{evento.fecha}} en {{evento.salon}}.'

export const receiptSnapshot: ReceiptSnapshot = {
  snapshotVersion: 1,
  kind: 'RECEIPT',
  issuedAtLocal: 'lunes 19 de octubre de 2026, 11:05',
  company: {
    name: 'Jardín Las Palmas',
    legalName: 'Eventos Las Palmas SA de CV',
    taxId: null,
    address: 'Av. Revolución 123, Tijuana, B.C.',
    phone: '6641234567',
    email: 'contacto@laspalmas.test',
    primaryColor: '#1F4D3A',
    logo: null,
  },
  customer: { name: 'María Fernanda de la Garza Villarreal', phone: '6645550101', email: null },
  event: {
    typeLabel: 'Boda',
    dateLong: 'sábado 14 de noviembre de 2026',
    timeLabel: 'día completo',
    venueName: 'Jardín Las Palmas',
    attendees: 150,
    sellerName: 'Vendedora',
    statusLabel: 'Confirmado',
  },
  lines: [
    { description: 'Paquete Boda Clásica', quantity: 1, unitAmount: '4500000', amount: '4500000' },
    { description: 'Mesa de dulces', quantity: 1, unitAmount: '350000', amount: '350000' },
  ],
  balance: {
    contracted: '4850000',
    collected: '1500000',
    pending: '3350000',
    credit: '0',
    minDeposit: '1455000',
    settleByLong: 'sábado 7 de noviembre de 2026',
  },
  receipt: {
    paymentId: 'p-1',
    amount: '1500000',
    amountInWords: 'QUINCE MIL PESOS 00/100 M.N.',
    methodLabel: 'Transferencia',
    paidOnLong: 'lunes 19 de octubre de 2026',
    reference: 'SPEI 778',
    registeredByName: 'Vendedora',
    reviewStatus: 'PENDING',
  },
}
