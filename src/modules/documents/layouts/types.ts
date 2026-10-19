import type { DocumentSnapshot } from '../domain/snapshot'

/** `body` ya viene con los marcadores resueltos. */
export type LayoutProps<S extends DocumentSnapshot> = {
  snapshot: S
  folio: string
  body: string
  issuedAt: Date
  logoPath: string | null
}
