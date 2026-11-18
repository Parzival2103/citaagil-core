import { Document, Image, Page, Text, View } from '@react-pdf/renderer'
import { DOCUMENT_TITLE } from '../domain/labels'
import type { DocumentSnapshot } from '../domain/snapshot'
import { MAX_FOOTER_LINES } from '../domain/template-format'
import { pdfMeta } from '../meta'
import { Block, makeResolver, NO_HYPHENATION, Rich, s } from './blocks'
import type { LayoutPropsV2 } from './types'

// PUBLICADO con el layout v2. No editar: un cambio de diseño es un layout v3 (I-05).

const FOOTER_CHARS_PER_LINE = 105
/**
 * Tope del margen reservado: lo más alto que llega un pie válido (`MAX_FOOTER_LINES` renglones y
 * 2 000 caracteres). Defensa por si un valor resuelto lo estira: un margen mayor que la hoja deja
 * el cuerpo sin espacio y react-pdf no termina.
 */
const FOOTER_MAX_LINES = MAX_FOOTER_LINES + Math.ceil(2000 / FOOTER_CHARS_PER_LINE)

/** Estimación de líneas del pie (con `\n` y renglones largos) para reservar el margen inferior. */
function footerLines(pie: string): number {
  const n = pie
    .split('\n')
    .reduce((acc, row) => acc + Math.max(1, Math.ceil(row.length / FOOTER_CHARS_PER_LINE)), 0)
  return Math.min(n, FOOTER_MAX_LINES)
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
              <Text hyphenationCallback={NO_HYPHENATION} style={s.company}>
                {company.name}
              </Text>
              <Text hyphenationCallback={NO_HYPHENATION} style={s.muted}>
                {company.legalName}
              </Text>
              {company.taxId ? (
                <Text hyphenationCallback={NO_HYPHENATION} style={s.muted}>
                  RFC {company.taxId}
                </Text>
              ) : null}
              {company.address ? (
                <Text hyphenationCallback={NO_HYPHENATION} style={s.muted}>
                  {company.address}
                </Text>
              ) : null}
              {company.phone ? (
                <Text hyphenationCallback={NO_HYPHENATION} style={s.muted}>
                  Tel. {company.phone}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={s.folioBox}>
            <Text hyphenationCallback={NO_HYPHENATION} style={s.title}>
              {data.titulo}
            </Text>
            <Text hyphenationCallback={NO_HYPHENATION}>{folio}</Text>
            <Text hyphenationCallback={NO_HYPHENATION} style={s.muted}>
              Emitido el {snapshot.issuedAtLocal}
            </Text>
          </View>
        </View>
        {notice ? (
          <Text hyphenationCallback={NO_HYPHENATION} style={s.notice}>
            {notice}
          </Text>
        ) : null}
        {nodes.map((node, i) => {
          switch (node.type) {
            case 'heading':
              return (
                <Text
                  hyphenationCallback={NO_HYPHENATION}
                  key={i}
                  style={s.heading}
                  minPresenceAhead={50}
                >
                  <Rich src={node.text} r={r} />
                </Text>
              )
            case 'paragraph':
              return (
                <Text hyphenationCallback={NO_HYPHENATION} key={i} style={s.para}>
                  <Rich src={node.text} r={r} />
                </Text>
              )
            case 'list':
              return (
                <View key={i}>
                  {node.items.map((item, j) => (
                    <View key={j} style={s.listItem} wrap={false}>
                      <Text hyphenationCallback={NO_HYPHENATION} style={s.bullet}>
                        •
                      </Text>
                      <Text hyphenationCallback={NO_HYPHENATION} style={s.listText}>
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
          hyphenationCallback={NO_HYPHENATION}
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
