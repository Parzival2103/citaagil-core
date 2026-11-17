import type { DocumentSnapshot } from '../domain/snapshot'
import type { TemplateData, TemplateNode } from '../domain/template-format'

/** `body` ya viene con los marcadores resueltos. */
export type LayoutProps<S extends DocumentSnapshot> = {
  snapshot: S
  folio: string
  body: string
  issuedAt: Date
  logoPath: string | null
}

/** Props de los layouts v2: el cuerpo llega ya analizado (`parseTemplate`); los marcadores se resuelven al pintar. */
export type LayoutPropsV2<S extends DocumentSnapshot> = {
  snapshot: S
  folio: string
  nodes: TemplateNode[]
  data: TemplateData
  issuedAt: Date
  logoPath: string | null
}
