import type { ReactElement } from 'react'
import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer'

/** Solo lo importan el worker y la CLI (§8.2 fase 2). La app web nunca carga react-pdf. */
export function renderPdf(element: ReactElement<DocumentProps>): Promise<Buffer> {
  return renderToBuffer(element)
}
