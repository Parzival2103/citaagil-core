import { guaranteeLines } from '../domain/guarantee-lines'
import type { ReceiptSnapshot } from '../domain/snapshot'
import { DocumentV2 } from './document.v2'
import type { LayoutPropsV2 } from './types'

// PUBLICADO. No editar: un cambio de diseño es `receipt.v3.tsx` y una plantilla nueva (I-05).

export function ReceiptV2(props: LayoutPropsV2<ReceiptSnapshot>) {
  // D-38: la garantía va en la ranura de aviso; así sale con cualquier plantilla ya publicada.
  return DocumentV2({ ...props, notice: guaranteeLines(props.snapshot).join('\n') || null })
}
