import { ValidationError } from '@/lib/errors'

export const PROOF_MAX_UPLOAD_BYTES = 25 * 1024 * 1024
export const PROOF_MAX_PDF_BYTES = 5 * 1024 * 1024
export const PROOF_TOO_LARGE_MESSAGE = 'El comprobante no puede pasar de 25 MB'
export const PROOF_MAX_SIDE_PX = 2000
export const PROOF_JPEG_QUALITY = 80
/** Lo que anuncia el selector de archivos del navegador. El servidor decide por los bytes, no por esto. */
export const PROOF_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf'

export type ProofKindName = 'IMAGE' | 'PDF'

const startsWith = (bytes: Uint8Array, signature: readonly number[], at = 0) =>
  signature.every((value, i) => bytes[at + i] === value)

/** Decisión 12: el tipo sale de los primeros bytes; un nombre `.jpg` con HTML dentro no pasa. */
export function sniffProof(bytes: Uint8Array): ProofKindName | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'PDF' // %PDF-
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'IMAGE' // JPEG
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'IMAGE' // PNG
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return 'IMAGE' // WebP: RIFF …. WEBP
  }
  return null
}

export function assertProofBytes(bytes: Uint8Array): ProofKindName {
  if (bytes.byteLength === 0) throw new ValidationError('El archivo está vacío', 'proof')
  if (bytes.byteLength > PROOF_MAX_UPLOAD_BYTES) {
    throw new ValidationError(PROOF_TOO_LARGE_MESSAGE, 'proof')
  }
  const kind = sniffProof(bytes)
  if (!kind) {
    throw new ValidationError(
      'El comprobante debe ser una imagen JPEG, PNG o WebP, o un PDF',
      'proof',
    )
  }
  if (kind === 'PDF' && bytes.byteLength > PROOF_MAX_PDF_BYTES) {
    throw new ValidationError('El PDF no puede pasar de 5 MB', 'proof')
  }
  return kind
}
