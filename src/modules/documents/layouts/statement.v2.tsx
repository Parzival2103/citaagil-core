import type { StatementSnapshot } from '../domain/snapshot'
import { DocumentV2 } from './document.v2'
import type { LayoutPropsV2 } from './types'

// PUBLICADO. No editar: un cambio de diseño es `statement.v3.tsx` y una plantilla nueva (I-05).

export function StatementV2(props: LayoutPropsV2<StatementSnapshot>) {
  return DocumentV2({ ...props })
}
