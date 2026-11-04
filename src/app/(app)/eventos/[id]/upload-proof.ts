import { MAINTENANCE_MESSAGE } from '@/app/(app)/submit-failure'
import {
  PROOF_MAX_UPLOAD_BYTES,
  PROOF_TOO_LARGE_MESSAGE,
} from '@/modules/payments/domain/proof-file'

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

/** Aviso temprano para no subir un archivo que el servidor va a rechazar; el servidor decide por los bytes. */
export function checkProofFile(file: { size: number; type: string }): string | null {
  if (file.size === 0) return 'El archivo está vacío'
  if (file.size > PROOF_MAX_UPLOAD_BYTES) return PROOF_TOO_LARGE_MESSAGE
  if (!ALLOWED_TYPES.includes(file.type)) return 'Usa una imagen JPEG, PNG o WebP, o un PDF'
  return null
}

export type UploadResult = { ok: true; proofId: string } | { ok: false; message: string }

const NOT_SAVED = 'No se pudo subir el comprobante. No se guardó nada.'

/** Todo fallo debe decir que no se guardó nada; sin puntuación doble y sin repetirlo. */
function notSaved(message: string): string {
  const text = message.trim()
  if (!text) return NOT_SAVED
  if (/no se guard[oó] nada/i.test(text)) return text
  return `${text.replace(/[.:;,\s]+$/, '')}. No se guardó nada.`
}

/**
 * Decisión 11, paso 1. `XMLHttpRequest` y no `fetch` para tener el avance de la subida. Nunca lanza:
 * cualquier fallo vuelve como mensaje y no deja nada guardado. Con `signal`, abortar cancela la
 * subida en curso y resuelve con un fallo.
 */
export function uploadProof(
  file: File,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
): Promise<UploadResult> {
  return new Promise((resolve) => {
    const fail = (message: string) => resolve({ ok: false, message: notSaved(message) })
    if (signal?.aborted) {
      fail('Subida cancelada.')
      return
    }
    const request = new XMLHttpRequest()
    request.open('POST', '/api/payment-proofs')
    request.responseType = 'json'
    request.timeout = 120_000
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    }
    request.onerror = () => fail('No se pudo subir el comprobante. Revisa tu conexión.')
    request.ontimeout = () => fail('La subida tardó demasiado. Inténtalo de nuevo.')
    request.onabort = () => fail('Subida cancelada.')
    request.onload = () => {
      const body = request.response as { proofId?: string; message?: unknown } | null
      if (request.status === 201 && body?.proofId) resolve({ ok: true, proofId: body.proofId })
      else if (request.status === 503) fail(MAINTENANCE_MESSAGE)
      else fail(typeof body?.message === 'string' ? body.message : NOT_SAVED)
    }
    signal?.addEventListener('abort', () => request.abort(), { once: true })
    const form = new FormData()
    form.set('file', file)
    request.send(form)
  })
}
