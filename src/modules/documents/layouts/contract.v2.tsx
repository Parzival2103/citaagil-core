import type { ContractSnapshot } from '../domain/snapshot'
import { DocumentV2 } from './document.v2'
import type { LayoutPropsV2 } from './types'

// PUBLICADO. No editar: un cambio de diseño es `contract.v3.tsx` y una plantilla nueva (I-05).

export function ContractV2(props: LayoutPropsV2<ContractSnapshot>) {
  const { snapshot } = props
  return DocumentV2({
    ...props,
    notice: snapshot.supersedes
      ? `Sustituye al contrato ${snapshot.supersedes.folio} emitido el ${snapshot.supersedes.issuedAtLocal}.`
      : null,
  })
}
