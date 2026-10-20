import type { ReactElement } from 'react'
import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer'
import { documentElement, type LayoutInput } from './layouts'

/** Solo lo importan el worker y la CLI (§8.2 fase 2). La app web nunca carga react-pdf. */
export function renderPdf(element: ReactElement<DocumentProps>): Promise<Buffer> {
  return renderToBuffer(element)
}

/** Render exclusivamente desde snapshot + plantilla + layout (§8.2). Lanza si no hay layout. */
export function renderIssued(input: LayoutInput): Promise<Buffer> {
  return renderPdf(documentElement(input))
}
