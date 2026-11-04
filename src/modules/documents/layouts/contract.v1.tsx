import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { formatMoney } from '@/lib/money'
import { PDF_INK, PDF_MUTED, PDF_RULE } from '@/lib/theme/pdf'
import type { ContractSnapshot } from '../domain/snapshot'
import { pdfMeta } from '../meta'
import type { LayoutProps } from './types'

// PUBLICADO. No editar: un cambio de diseño es `contract.v2.tsx` y una plantilla nueva (I-05).
// Autocontenido a propósito: no comparte piezas con otros layouts.

const money = (cents: string) => formatMoney(BigInt(cents))

const s = StyleSheet.create({
  page: {
    paddingTop: 30,
    paddingBottom: 48,
    paddingHorizontal: 44,
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: PDF_INK,
  },
  bar: { height: 4, marginBottom: 10 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: PDF_RULE,
    paddingBottom: 8,
  },
  brand: { flexDirection: 'row', alignItems: 'center', maxWidth: 320 },
  logo: { width: 44, height: 44, objectFit: 'contain', marginRight: 8 },
  company: { fontFamily: 'Helvetica-Bold', fontSize: 12 },
  muted: { color: PDF_MUTED, fontSize: 8 },
  folioBox: { alignItems: 'flex-end' },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 14 },
  notice: { marginTop: 8, fontFamily: 'Helvetica-Bold' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  cell: { width: '50%', marginBottom: 5, paddingRight: 8 },
  label: { color: PDF_MUTED, fontSize: 8 },
  para: { marginTop: 8, lineHeight: 1.45, textAlign: 'justify' },
  table: { marginTop: 12, borderTopWidth: 1, borderTopColor: PDF_RULE },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: PDF_RULE,
    paddingVertical: 4,
  },
  head: { fontFamily: 'Helvetica-Bold' },
  colDesc: { width: '52%', paddingRight: 6 },
  colQty: { width: '10%', textAlign: 'right' },
  colUnit: { width: '19%', textAlign: 'right' },
  colAmount: { width: '19%', textAlign: 'right' },
  totals: { marginTop: 8, alignSelf: 'flex-end', width: '55%' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
  bold: { fontFamily: 'Helvetica-Bold' },
  signatures: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 56 },
  signature: {
    width: '44%',
    borderTopWidth: 1,
    borderTopColor: PDF_INK,
    paddingTop: 4,
    textAlign: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 44,
    right: 44,
    fontSize: 8,
    color: PDF_MUTED,
    textAlign: 'center',
  },
})

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.cell}>
      <Text style={s.label}>{label}</Text>
      <Text>{value}</Text>
    </View>
  )
}

function Total({ label, value, bold = false }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={s.totalRow}>
      <Text style={bold ? s.bold : {}}>{label}</Text>
      <Text style={bold ? s.bold : {}}>{value}</Text>
    </View>
  )
}

export function ContractV1({
  snapshot,
  folio,
  body,
  issuedAt,
  logoPath,
}: LayoutProps<ContractSnapshot>) {
  const { company, customer, event, balance } = snapshot
  return (
    <Document {...pdfMeta(issuedAt, `Contrato ${folio}`)}>
      <Page size="LETTER" style={s.page}>
        <View style={[s.bar, { backgroundColor: company.primaryColor }]} />
        <View style={s.header}>
          <View style={s.brand}>
            {logoPath ? <Image src={logoPath} style={s.logo} /> : null}
            <View>
              <Text style={s.company}>{company.name}</Text>
              <Text style={s.muted}>{company.legalName}</Text>
              {company.taxId ? <Text style={s.muted}>RFC {company.taxId}</Text> : null}
              {company.address ? <Text style={s.muted}>{company.address}</Text> : null}
              {company.phone ? <Text style={s.muted}>Tel. {company.phone}</Text> : null}
            </View>
          </View>
          <View style={s.folioBox}>
            <Text style={s.title}>Contrato</Text>
            <Text>{folio}</Text>
            <Text style={s.muted}>Emitido el {snapshot.issuedAtLocal}</Text>
          </View>
        </View>
        {snapshot.supersedes ? (
          <Text style={s.notice}>
            Sustituye al contrato {snapshot.supersedes.folio} emitido el{' '}
            {snapshot.supersedes.issuedAtLocal}.
          </Text>
        ) : null}
        <View style={s.grid}>
          <Cell label="Cliente" value={customer.name} />
          <Cell label="Teléfono" value={customer.phone} />
          <Cell label="Fecha del evento" value={event.dateLong} />
          <Cell label="Horario" value={event.timeLabel} />
          <Cell label="Salón" value={event.venueName} />
          <Cell
            label="Asistentes"
            value={event.attendees === null ? '—' : String(event.attendees)}
          />
          <Cell label="Tipo de evento" value={event.typeLabel ?? '—'} />
          <Cell label="Atiende" value={event.sellerName} />
        </View>
        {body.split(/\n{2,}/).map((paragraph, i) => (
          <Text key={i} style={s.para}>
            {paragraph}
          </Text>
        ))}
        {/* `minPresenceAhead` no actúa sobre nodos `fixed`: este separador sin altura evita el encabezado huérfano al pie. */}
        <View minPresenceAhead={70} />
        <View style={s.table}>
          <View style={[s.row, s.head]} fixed>
            <Text style={s.colDesc}>Concepto</Text>
            <Text style={s.colQty}>Cant.</Text>
            <Text style={s.colUnit}>Unitario</Text>
            <Text style={s.colAmount}>Importe</Text>
          </View>
          {snapshot.lines.map((line, i) => (
            <View key={i} style={s.row} wrap={false}>
              <Text style={s.colDesc}>{line.description}</Text>
              <Text style={s.colQty}>{line.quantity}</Text>
              <Text style={s.colUnit}>{money(line.unitAmount)}</Text>
              <Text style={s.colAmount}>{money(line.amount)}</Text>
            </View>
          ))}
        </View>
        <View style={s.totals} wrap={false}>
          <Total label="Total contratado" value={money(balance.contracted)} bold />
          <Total label="Pagado a la fecha" value={money(balance.collected)} />
          <Total label="Pendiente" value={money(balance.pending)} />
          {balance.minDeposit ? (
            <Total label="Anticipo mínimo" value={money(balance.minDeposit)} />
          ) : null}
          <Total label="Liquidar antes del" value={balance.settleByLong} />
        </View>
        <View style={s.signatures} wrap={false}>
          <Text style={s.signature}>
            El Salón{'\n'}
            {company.legalName}
          </Text>
          <Text style={s.signature}>
            El Cliente{'\n'}
            {customer.name}
          </Text>
        </View>
        <Text
          style={s.footer}
          fixed
          render={({ pageNumber, totalPages }) =>
            `${folio} · Página ${pageNumber} de ${totalPages}`
          }
        />
      </Page>
    </Document>
  )
}
