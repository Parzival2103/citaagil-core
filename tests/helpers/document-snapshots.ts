import type {
  CommonSnapshot,
  ContractSnapshot,
  StatementSnapshot,
} from '@/modules/documents/domain/snapshot'
import { receiptSnapshot } from './receipt-snapshot'

/** Mismo texto que la plantilla CONTRACT v1 sembrada en la migración de V4a. */
export const CONTRACT_BODY_V1 = `Contrato que celebran, por una parte, {{empresa.razonSocial}} (en adelante, "el Salón"), con domicilio en {{empresa.direccion}}, y por la otra, {{cliente.nombre}} (en adelante, "el Cliente"), con teléfono {{cliente.telefono}}.

PRIMERA. Objeto. El Salón pone a disposición del Cliente las instalaciones de {{evento.salon}} el {{evento.fecha}}, horario: {{evento.horario}}, para un evento de tipo {{evento.tipo}} con {{evento.asistentes}} asistentes.

SEGUNDA. Precio. El precio total contratado es de {{saldo.contratado}}, según el desglose de este documento. A la fecha de emisión el Cliente ha pagado {{saldo.cobrado}} y queda un pendiente de {{saldo.pendiente}}.

TERCERA. Anticipo y liquidación. El anticipo mínimo es de {{saldo.anticipoMinimo}}. El Cliente liquidará el pendiente a más tardar el {{saldo.liquidarAntesDel}}.

CUARTA. Cancelación. Si el Cliente cancela, el Salón podrá retener como cargo por cancelación hasta el total contratado, según lo acuerden las partes por escrito al cancelar. Lo pagado por encima de ese cargo se devolverá al Cliente.

QUINTA. Cambio de fecha. Cualquier cambio de fecha, horario o salón está sujeto a disponibilidad y se hará constar en una nueva versión de este contrato.

SEXTA. Responsabilidad. El Cliente responde por los daños que él o sus invitados causen a las instalaciones o al mobiliario durante el evento.

Atiende: {{evento.vendedor}}. Folio {{documento.folio}}, emitido el {{documento.emitido}}.`

/** Mismo texto que la plantilla STATEMENT v1 sembrada en la migración de V4a. */
export const STATEMENT_BODY_V1 =
  'Estado de cuenta del evento de {{cliente.nombre}} del {{evento.fecha}} en {{evento.salon}}. Importes en pesos mexicanos al {{documento.emitido}}.'

const common: CommonSnapshot = {
  snapshotVersion: 1,
  issuedAtLocal: receiptSnapshot.issuedAtLocal,
  company: receiptSnapshot.company,
  customer: receiptSnapshot.customer,
  event: receiptSnapshot.event,
  lines: receiptSnapshot.lines,
  balance: receiptSnapshot.balance,
}

export const contractSnapshot: ContractSnapshot = {
  ...common,
  kind: 'CONTRACT',
  supersedes: { folio: 'C-000041', issuedAtLocal: 'jueves 15 de octubre de 2026, 10:30' },
}

export const statementSnapshot: StatementSnapshot = {
  ...common,
  kind: 'STATEMENT',
  movements: [
    { dateLabel: '10 oct 2026', concept: 'Abono · Efectivo', amount: '500000' },
    { dateLabel: '19 oct 2026', concept: 'Abono · Transferencia · SPEI 778', amount: '1000000' },
  ],
}
