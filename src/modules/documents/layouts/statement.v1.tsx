import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { formatMoney } from '@/lib/money'
import { PDF_INK, PDF_MUTED, PDF_RULE } from '@/lib/theme/pdf'
import type { StatementSnapshot } from '../domain/snapshot'
import { pdfMeta } from '../meta'
import type { LayoutProps } from './types'

// PUBLICADO. No editar: un cambio de diseño es `statement.v2.tsx` y una plantilla nueva (I-05).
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
  para: { marginTop: 8, lineHeight: 1.4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  cell: { width: '50%', marginBottom: 5, paddingRight: 8 },
  label: { color: PDF_MUTED, fontSize: 8 },
  section: { marginTop: 14, fontFamily: 'Helvetica-Bold' },
  table: { marginTop: 4, borderTopWidth: 1, borderTopColor: PDF_RULE },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: PDF_RULE,
    paddingVertical: 4,
  },
  head: { fontFamily: 'Helvetica-Bold' },
  colDate: { width: '20%' },
  colConcept: { width: '55%', paddingRight: 6 },
  colAmount: { width: '25%', textAlign: 'right' },
  colDesc: { width: '52%', paddingRight: 6 },
  colQty: { width: '10%', textAlign: 'right' },
  colUnit: { width: '19%', textAlign: 'right' },
  colLine: { width: '19%', textAlign: 'right' },
  empty: { marginTop: 4, color: PDF_MUTED },
  totals: { marginTop: 10, alignSelf: 'flex-end', width: '55%' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
  bold: { fontFamily: 'Helvetica-Bold' },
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

export function StatementV1({
  snapshot,
  folio,
  body,
  issuedAt,
  logoPath,
}: LayoutProps<StatementSnapshot>) {
  const { company, customer, event, balance } = snapshot
  return (
    <Document {...pdfMeta(issuedAt, `Estado de cuenta ${folio}`)}>
      <Page size="LETTER" style={s.page}>
        <View style={[s.bar, { backgroundColor: company.primaryColor }]} />
        <View style={s.header}>
          <View style={s.brand}>
            {logoPath ? <Image src={logoPath} style={s.logo} /> : null}
            <View>
              <Text style={s.company}>{company.name}</Text>
              {company.address ? <Text style={s.muted}>{company.address}</Text> : null}
              {company.phone ? <Text style={s.muted}>Tel. {company.phone}</Text> : null}
            </View>
          </View>
          <View style={s.folioBox}>
            <Text style={s.title}>Estado de cuenta</Text>
            <Text>{folio}</Text>
            <Text style={s.muted}>Emitido el {snapshot.issuedAtLocal}</Text>
          </View>
        </View>
        {body.split(/\n{2,}/).map((paragraph, i) => (
          <Text key={i} style={s.para}>
            {paragraph}
          </Text>
        ))}
        <View style={s.grid}>
          <Cell label="Cliente" value={customer.name} />
          <Cell label="Fecha del evento" value={event.dateLong} />
          <Cell label="Salón" value={event.venueName} />
          <Cell label="Estado del evento" value={event.statusLabel} />
        </View>

        {/* `minPresenceAhead` no actúa sobre nodos `fixed`: este separador sin altura evita título y encabezado huérfanos al pie. */}
        <View minPresenceAhead={100} />
        <Text style={s.section}>Desglose</Text>
        <View style={s.table}>
          <View style={[s.row, s.head]} fixed>
            <Text style={s.colDesc}>Concepto</Text>
            <Text style={s.colQty}>Cant.</Text>
            <Text style={s.colUnit}>Unitario</Text>
            <Text style={s.colLine}>Importe</Text>
          </View>
          {snapshot.lines.map((line, i) => (
            <View key={i} style={s.row} wrap={false}>
              <Text style={s.colDesc}>{line.description}</Text>
              <Text style={s.colQty}>{line.quantity}</Text>
              <Text style={s.colUnit}>{money(line.unitAmount)}</Text>
              <Text style={s.colLine}>{money(line.amount)}</Text>
            </View>
          ))}
        </View>

        <View minPresenceAhead={100} />
        <Text style={s.section}>Movimientos</Text>
        {snapshot.movements.length === 0 ? (
          <Text style={s.empty}>Sin movimientos a la fecha.</Text>
        ) : (
          <View style={s.table}>
            <View style={[s.row, s.head]} fixed>
              <Text style={s.colDate}>Fecha</Text>
              <Text style={s.colConcept}>Concepto</Text>
              <Text style={s.colAmount}>Importe</Text>
            </View>
            {snapshot.movements.map((m, i) => (
              <View key={i} style={s.row} wrap={false}>
                <Text style={s.colDate}>{m.dateLabel}</Text>
                <Text style={s.colConcept}>{m.concept}</Text>
                <Text style={s.colAmount}>{money(m.amount)}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={s.totals} wrap={false}>
          <Total label="Total contratado" value={money(balance.contracted)} bold />
          <Total label="Cobrado" value={money(balance.collected)} />
          <Total label="Pendiente" value={money(balance.pending)} bold />
          <Total label="Saldo a favor" value={money(balance.credit)} />
          <Total label="Liquidar antes del" value={balance.settleByLong} />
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
