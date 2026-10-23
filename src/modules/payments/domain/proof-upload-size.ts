import { PROOF_MAX_UPLOAD_BYTES } from './proof-file'

/** Margen para el cuerpo multipart (delimitadores y cabeceras) sobre el archivo mismo. */
export const MULTIPART_OVERHEAD = 256 * 1024

export type DeclaredSize = { ok: true } | { ok: false; status: 411 | 413 }

/**
 * Se decide antes de leer el cuerpo: exige un `Content-Length` entero y no negativo (sin él, un
 * cuerpo por trozos o con basura se bufferizaría sin tope) y rechaza lo que pase del límite.
 */
export function checkDeclaredSize(header: string | null): DeclaredSize {
  if (header === null || !/^\d{1,15}$/.test(header.trim())) return { ok: false, status: 411 }
  const declared = Number(header.trim())
  if (!Number.isSafeInteger(declared)) return { ok: false, status: 411 }
  return declared > PROOF_MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD
    ? { ok: false, status: 413 }
    : { ok: true }
}
