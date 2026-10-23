import { PROOF_MAX_UPLOAD_BYTES } from '@/modules/payments/domain/proof-file'

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

/** Aviso temprano para no subir 10 MB que el servidor va a rechazar; el servidor decide por los bytes. */
export function checkProofFile(file: { size: number; type: string }): string | null {
  if (file.size === 0) return 'El archivo está vacío'
  if (file.size > PROOF_MAX_UPLOAD_BYTES) return 'El comprobante no puede pasar de 10 MB'
  if (!ALLOWED_TYPES.includes(file.type)) return 'Usa una imagen JPEG, PNG o WebP, o un PDF'
  return null
}

export type UploadResult = { ok: true; proofId: string } | { ok: false; message: string }

const NOT_SAVED = 'No se pudo subir el comprobante. No se guardó nada.'

/**
 * Decisión 11, paso 1. `XMLHttpRequest` y no `fetch` para tener el avance de la subida. Nunca lanza:
 * cualquier fallo vuelve como mensaje y no deja nada guardado.
 */
export function uploadProof(file: File, onProgress: (percent: number) => void): Promise<UploadResult> {
  return new Promise((resolve) => {
    const fail = (message: string) => resolve({ ok: false, message })
    const request = new XMLHttpRequest()
    request.open('POST', '/api/payment-proofs')
    request.responseType = 'json'
    request.timeout = 120_000
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    }
    request.onerror = () =>
      fail('No se pudo subir el comprobante. Revisa tu conexión: no se guardó nada.')
    request.ontimeout = () => fail('La subida tardó demasiado. Inténtalo de nuevo: no se guardó nada.')
    request.onload = () => {
      const body = request.response as { proofId?: string; message?: string } | null
      if (request.status === 201 && body?.proofId) resolve({ ok: true, proofId: body.proofId })
      else fail(body?.message ?? NOT_SAVED)
    }
    const form = new FormData()
    form.set('file', file)
    request.send(form)
  })
}
