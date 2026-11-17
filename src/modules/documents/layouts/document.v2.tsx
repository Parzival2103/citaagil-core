import { Document, Image, Page, Text, View } from '@react-pdf/renderer'
import { DOCUMENT_TITLE } from '../domain/labels'
import type { DocumentSnapshot } from '../domain/snapshot'
import { pdfMeta } from '../meta'
import { Block, makeResolver, Rich, s } from './blocks'
import type { LayoutPropsV2 } from './types'

// PUBLICADO con el layout v2. No editar: un cambio de diseño es un layout v3 (I-05).

/** Estimación de líneas del pie (con `\n` y renglones largos) para reservar el margen inferior. */
function footerLines(pie: string): number {
  return pie.split('\n').reduce((n, row) => n + Math.max(1, Math.ceil(row.length / 105)), 0)
}

/** Marco común de los tres tipos: encabezado, cuerpo que recorre los nodos y pie fijo con página. */
export function DocumentV2<S extends DocumentSnapshot>({
  snapshot,
  folio,
  nodes,
  data,
  issuedAt,
  logoPath,
  notice,
}: LayoutPropsV2<S> & { notice?: string | null }) {
  const { company } = snapshot
  const r = makeResolver(snapshot, folio, data)
  const pie = data.piePagina ? r(data.piePagina) : ''
  const lines = (pie ? footerLines(pie) : 0) + 1
  return (
    <Document {...pdfMeta(issuedAt, `${DOCUMENT_TITLE[snapshot.kind]} ${folio}`)}>
      <Page size="LETTER" style={{ ...s.page, paddingBottom: 34 + lines * 10.4 }}>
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
            <Text style={s.title}>{data.titulo}</Text>
            <Text>{folio}</Text>
            <Text style={s.muted}>Emitido el {snapshot.issuedAtLocal}</Text>
          </View>
        </View>
        {notice ? <Text style={s.notice}>{notice}</Text> : null}
        {nodes.map((node, i) => {
          switch (node.type) {
            case 'heading':
              return (
                <Text key={i} style={s.heading} minPresenceAhead={50}>
                  <Rich src={node.text} r={r} />
                </Text>
              )
            case 'paragraph':
              return (
                <Text key={i} style={s.para}>
                  <Rich src={node.text} r={r} />
                </Text>
              )
            case 'list':
              return (
                <View key={i}>
                  {node.items.map((item, j) => (
                    <View key={j} style={s.listItem} wrap={false}>
                      <Text style={s.bullet}>•</Text>
                      <Text style={s.listText}>
                        <Rich src={item} r={r} />
                      </Text>
                    </View>
                  ))}
                </View>
              )
            case 'block':
              return (
                <Block
                  key={i}
                  name={node.name}
                  tableKey={node.tableKey}
                  snapshot={snapshot}
                  data={data}
                  r={r}
                />
              )
          }
        })}
        <Text
          style={s.footer}
          fixed
          render={({ pageNumber, totalPages }) =>
            `${pie ? `${pie}\n` : ''}Página ${pageNumber} de ${totalPages}`
          }
        />
      </Page>
    </Document>
  )
}
