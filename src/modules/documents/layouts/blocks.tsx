import { Text, View } from '@react-pdf/renderer'
import { StyleSheet } from '@react-pdf/renderer'
import { formatMoney } from '@/lib/money'
import { PDF_INK, PDF_MUTED, PDF_RULE } from '@/lib/theme/pdf'
import { REVIEW_STATUS_LABEL } from '../domain/labels'
import { resolveMarkers } from '../domain/markers'
import type { DocumentSnapshot } from '../domain/snapshot'
import { inlineSegments, type BlockName, type TemplateData } from '../domain/template-format'

// PUBLICADO con el layout v2. No editar: un cambio de diseño es un layout v3 (I-05).

/**
 * Sin divisiones de palabra en v2: las reglas por omisión de react-pdf son del inglés («vig-ilancia»).
 * Va en cada `<Text>` (no con `Font.registerHyphenationCallback`, que cambiaría los PDF de v1).
 */
export const NO_HYPHENATION = (word: string): string[] => [word]

export const s = StyleSheet.create({
  page: {
    paddingTop: 30,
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
  brand: { flexDirection: 'row', alignItems: 'center', maxWidth: 270 },
  logo: { width: 44, height: 44, objectFit: 'contain', marginRight: 8 },
  company: { fontFamily: 'Helvetica-Bold', fontSize: 12 },
  muted: { color: PDF_MUTED, fontSize: 8 },
  folioBox: { alignItems: 'flex-end', maxWidth: 240 },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 12, textAlign: 'right' },
  notice: { marginTop: 8, fontFamily: 'Helvetica-Bold' },
  heading: { marginTop: 14, fontFamily: 'Helvetica-Bold', fontSize: 11, textAlign: 'center' },
  para: { marginTop: 8, textAlign: 'justify' },
  bold: { fontFamily: 'Helvetica-Bold' },
  listItem: { flexDirection: 'row', marginTop: 3, paddingLeft: 10 },
  bullet: { width: 10 },
  listText: { flex: 1, textAlign: 'justify' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  cell: { width: '50%', marginBottom: 5, paddingRight: 8 },
  label: { color: PDF_MUTED, fontSize: 8 },
  sectionTitle: { marginTop: 12, fontFamily: 'Helvetica-Bold', fontSize: 10 },
  table: { marginTop: 4, borderTopWidth: 1, borderTopColor: PDF_RULE },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: PDF_RULE,
    paddingVertical: 4,
  },
  cellText: { paddingRight: 6 },
  signatures: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 44,
  },
  signature: {
    width: '46%',
    borderTopWidth: 1,
    borderTopColor: PDF_INK,
    paddingTop: 4,
    marginBottom: 30,
    textAlign: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: 18,
    left: 44,
    right: 44,
    fontSize: 8,
    color: PDF_MUTED,
    textAlign: 'center',
  },
})

const money = (cents: string) => formatMoney(BigInt(cents))

/** Resuelve los marcadores de un texto con la foto, el folio y `datos.json → campos`. */
export type Resolve = (text: string) => string

export function makeResolver(
  snapshot: DocumentSnapshot,
  folio: string,
  data: TemplateData,
): Resolve {
  const extra = data.campos ?? {}
  return (text) => resolveMarkers(text, { snapshot, folio, extra })
}

/** Texto con `**negrita**`. Se parte primero y se resuelve después: un valor con `**` no activa negrita. */
export function Rich({ src, r }: { src: string; r: Resolve }) {
  return (
    <>
      {inlineSegments(src).map((seg, i) => (
        <Text hyphenationCallback={NO_HYPHENATION} key={i} style={seg.bold ? s.bold : {}}>
          {r(seg.text)}
        </Text>
      ))}
    </>
  )
}

type Align = 'left' | 'right'
type Col = { label: string; flex: number; align?: Align }

/**
 * Tabla que se parte entre hojas: el encabezado es `fixed` (se repite) y cada fila es indivisible.
 * Sin filas muestra `empty` en una sola fila.
 */
function Table({
  title,
  cols,
  rows,
  total,
  empty,
}: {
  title?: string
  cols: Col[]
  rows: string[][]
  total?: string[]
  empty?: string
}) {
  const cell = (c: Col, text: string, i: number, bold = false) => (
    <Text
      hyphenationCallback={NO_HYPHENATION}
      key={i}
      style={[s.cellText, { flex: c.flex, textAlign: c.align ?? 'left' }, bold ? s.bold : {}]}
    >
      {text}
    </Text>
  )
  return (
    <>
      {/* `minPresenceAhead` no actúa sobre nodos `fixed`: este separador evita el título huérfano al pie. */}
      <View minPresenceAhead={120} />
      {title ? (
        <Text hyphenationCallback={NO_HYPHENATION} style={s.sectionTitle}>
          {title}
        </Text>
      ) : null}
      <View style={s.table}>
        <View style={[s.row, s.bold]} fixed>
          {cols.map((c, i) => cell(c, c.label, i, true))}
        </View>
        {rows.length === 0 && empty ? (
          <View style={s.row} wrap={false}>
            <Text hyphenationCallback={NO_HYPHENATION} style={s.cellText}>
              {empty}
            </Text>
          </View>
        ) : (
          rows.map((row, ri) => (
            <View key={ri} style={s.row} wrap={false}>
              {cols.map((c, ci) => cell(c, row[ci] ?? '', ci))}
            </View>
          ))
        )}
        {total ? (
          <View style={s.row} wrap={false}>
            {cols.map((c, ci) => cell(c, total[ci] ?? '', ci, true))}
          </View>
        ) : null}
      </View>
    </>
  )
}

function Pairs({ items }: { items: { label: string; value: string }[] }) {
  return (
    <View style={s.grid}>
      {items.map((it, i) => (
        <View key={i} style={s.cell} wrap={false}>
          <Text hyphenationCallback={NO_HYPHENATION} style={s.label}>
            {it.label}
          </Text>
          <Text hyphenationCallback={NO_HYPHENATION}>{it.value}</Text>
        </View>
      ))}
    </View>
  )
}

const PAYMENT_COLS: Col[] = [
  { label: 'Fecha', flex: 1.2 },
  { label: 'Concepto', flex: 3 },
  { label: 'Monto', flex: 1.4, align: 'right' },
]

/** Anchos por número de columnas: la primera y la última, más angostas que las del medio. */
function flexes(n: number): number[] {
  if (n <= 2) return Array<number>(n).fill(1)
  return Array.from({ length: n }, (_, i) => (i === 0 ? 1 : i === n - 1 ? 0.7 : 1.8))
}

export function Block({
  name,
  tableKey,
  snapshot,
  data,
  r,
}: {
  name: BlockName
  tableKey?: string | undefined
  snapshot: DocumentSnapshot
  data: TemplateData
  r: Resolve
}) {
  switch (name) {
    case 'salto':
      return <View break />
    case 'datosEvento':
      return (
        <Pairs
          items={(data.datosEvento ?? []).map((d) => ({ label: d.etiqueta, value: r(d.valor) }))}
        />
      )
    case 'paquete': {
      const pkg = snapshot.lines.find((l) => l.kind === 'PACKAGE')?.description
      const text =
        pkg !== undefined && data.paquetes && Object.hasOwn(data.paquetes, pkg)
          ? data.paquetes[pkg]
          : undefined
      if (!text) return null
      return (
        <View wrap={false}>
          <Text hyphenationCallback={NO_HYPHENATION} style={s.sectionTitle}>
            Contenido del paquete
          </Text>
          <Text hyphenationCallback={NO_HYPHENATION} style={s.para}>
            {text}
          </Text>
        </View>
      )
    }
    case 'extras':
      return (
        <Table
          title="Extras del evento"
          cols={[
            { label: 'Artículo', flex: 3.4 },
            { label: 'Precio', flex: 1.3, align: 'right' },
            { label: 'Cantidad', flex: 1, align: 'right' },
            { label: 'Total', flex: 1.3, align: 'right' },
          ]}
          rows={snapshot.lines
            .filter((l) => l.kind === 'SERVICE')
            .map((l) => [l.description, money(l.unitAmount), String(l.quantity), money(l.amount)])}
          empty="Sin extras"
        />
      )
    case 'lineas':
      return (
        <Table
          title="Conceptos"
          cols={[
            { label: 'Concepto', flex: 3.4 },
            { label: 'Cant.', flex: 0.8, align: 'right' },
            { label: 'Unitario', flex: 1.3, align: 'right' },
            { label: 'Importe', flex: 1.3, align: 'right' },
          ]}
          rows={snapshot.lines.map((l) => [
            l.description,
            String(l.quantity),
            money(l.unitAmount),
            money(l.amount),
          ])}
          total={['Total contratado', '', '', money(snapshot.balance.contracted)]}
        />
      )
    case 'abonos': {
      const list = snapshot.kind === 'STATEMENT' ? snapshot.movements : (snapshot.payments ?? [])
      return (
        <Table
          title="Historial de abonos"
          cols={PAYMENT_COLS}
          rows={list.map((p) => [p.dateLabel, p.concept, money(p.amount)])}
          empty="Sin abonos"
        />
      )
    }
    case 'movimientos': {
      const list = snapshot.kind === 'STATEMENT' ? snapshot.movements : []
      const sum = list.reduce((a, m) => a + BigInt(m.amount), 0n)
      return (
        <Table
          title="Movimientos"
          cols={PAYMENT_COLS}
          rows={list.map((p) => [p.dateLabel, p.concept, money(p.amount)])}
          total={['', 'Total', formatMoney(sum)]}
          empty="Sin movimientos"
        />
      )
    }
    case 'abono': {
      if (snapshot.kind !== 'RECEIPT') return null
      const a = snapshot.receipt
      return (
        <Pairs
          items={[
            { label: 'Importe', value: money(a.amount) },
            { label: 'Importe con letra', value: a.amountInWords },
            { label: 'Método', value: a.methodLabel },
            { label: 'Fecha del abono', value: a.paidOnLong },
            { label: 'Referencia', value: a.reference ?? '—' },
            { label: 'Estado', value: REVIEW_STATUS_LABEL[a.reviewStatus] },
          ]}
        />
      )
    }
    case 'tabla': {
      const t =
        tableKey && data.tablas && Object.hasOwn(data.tablas, tableKey)
          ? data.tablas[tableKey]
          : undefined
      if (!t) return null
      const fl = flexes(t.columnas.length)
      return (
        <Table
          title={t.titulo}
          cols={t.columnas.map((label, i) => ({ label, flex: fl[i] ?? 1 }))}
          rows={t.filas.map((fila) => fila.map((c) => r(c)))}
        />
      )
    }
    case 'firmas':
      return (
        <View style={s.signatures} wrap={false}>
          {(data.firmas ?? []).map((f, i) => (
            <Text hyphenationCallback={NO_HYPHENATION} key={i} style={s.signature}>
              {r(f)}
            </Text>
          ))}
        </View>
      )
  }
}
