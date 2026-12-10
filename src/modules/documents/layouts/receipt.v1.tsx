import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { formatMoney } from '@/lib/money'
import { PDF_INK, PDF_MUTED, PDF_RULE } from '@/lib/theme/pdf'
import { guaranteeLines } from '../domain/guarantee-lines'
import { REVIEW_STATUS_LABEL } from '../domain/labels'
import type { ReceiptSnapshot } from '../domain/snapshot'
import { pdfMeta } from '../meta'
import type { LayoutProps } from './types'

// PUBLICADO. No editar: un cambio de diseño es `receipt.v2.tsx` y una plantilla nueva (I-05).

const money = (cents: string) => formatMoney(BigInt(cents))

const s = StyleSheet.create({
  page: {
    paddingTop: 30,
    paddingHorizontal: 40,
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: PDF_INK,
  },
  // Media carta (decisión 7): la mitad superior de la hoja, con línea de corte.
  half: { height: 366 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: PDF_RULE,
    paddingBottom: 8,
  },
  brand: { flexDirection: 'row', alignItems: 'center', maxWidth: 330 },
  logo: { width: 44, height: 44, objectFit: 'contain', marginRight: 8 },
  company: { fontFamily: 'Helvetica-Bold', fontSize: 12 },
  muted: { color: PDF_MUTED, fontSize: 8 },
  folioBox: { alignItems: 'flex-end' },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 14 },
  amount: { fontFamily: 'Helvetica-Bold', fontSize: 18, marginTop: 10 },
  words: { fontSize: 9, color: PDF_MUTED },
  body: { marginTop: 8, lineHeight: 1.4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  cell: { width: '50%', marginBottom: 5, paddingRight: 8 },
  label: { color: PDF_MUTED, fontSize: 8 },
  review: { marginTop: 6, fontFamily: 'Helvetica-Bold' },
  cut: { marginTop: 10, borderBottomWidth: 1, borderBottomColor: PDF_RULE, borderStyle: 'dashed' },
})

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.cell}>
      <Text style={s.label}>{label}</Text>
      <Text>{value}</Text>
    </View>
  )
}

export function ReceiptV1({
  snapshot,
  folio,
  body,
  issuedAt,
  logoPath,
}: LayoutProps<ReceiptSnapshot>) {
  const r = snapshot.receipt
  const { company, customer, event, balance } = snapshot
  return (
    <Document {...pdfMeta(issuedAt, `Recibo ${folio}`)}>
      <Page size="LETTER" style={s.page}>
        <View style={s.half}>
          <View style={{ height: 4, backgroundColor: company.primaryColor, marginBottom: 10 }} />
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
              <Text style={s.title}>Recibo</Text>
              <Text>{folio}</Text>
              <Text style={s.muted}>Emitido el {snapshot.issuedAtLocal}</Text>
            </View>
          </View>
          <Text style={s.amount}>{money(r.amount)}</Text>
          <Text style={s.words}>{r.amountInWords}</Text>
          {body.split(/\n{2,}/).map((paragraph, i) => (
            <Text key={i} style={s.body}>
              {paragraph}
            </Text>
          ))}
          <View style={s.grid}>
            <Cell label="Cliente" value={customer.name} />
            <Cell label="Evento" value={`${event.dateLong} · ${event.venueName}`} />
            <Cell
              label="Método"
              value={r.reference ? `${r.methodLabel} · ${r.reference}` : r.methodLabel}
            />
            <Cell label="Fecha del abono" value={r.paidOnLong} />
            <Cell
              label="Saldo después del abono"
              value={`Pendiente ${money(balance.pending)} · A favor ${money(balance.credit)}`}
            />
            <Cell label="Registró" value={r.registeredByName} />
          </View>
          {guaranteeLines(snapshot).map((line) => (
            <Text key={line}>{line}</Text>
          ))}
          <Text style={s.review}>Revisión del abono: {REVIEW_STATUS_LABEL[r.reviewStatus]}</Text>
          <View style={s.cut} />
        </View>
      </Page>
    </Document>
  )
}
