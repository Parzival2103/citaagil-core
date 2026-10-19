import type { DocumentProps } from '@react-pdf/renderer'

export const PDF_AUTHOR = 'Cita Ágil'

/**
 * CA-20: el PDF no guarda la hora del render. Fechas = emisión del documento; productor y creador
 * constantes. Con eso, el mismo snapshot produce los mismos bytes.
 */
export function pdfMeta(issuedAt: Date, title: string): DocumentProps {
  return {
    title,
    author: PDF_AUTHOR,
    creator: PDF_AUTHOR,
    producer: PDF_AUTHOR,
    creationDate: issuedAt,
    modificationDate: issuedAt,
  }
}
