import { NextResponse } from 'next/server'
import { getCtx } from '@/lib/authz/server'
import { isAppError } from '@/lib/errors'
import { PROOF_MAX_UPLOAD_BYTES } from '@/modules/payments/domain/proof-file'
import { stagePaymentProof } from '@/usecases/stage-payment-proof'

/** Margen para el cuerpo multipart (delimitadores y cabeceras) sobre el archivo mismo. */
const MULTIPART_OVERHEAD = 256 * 1024

/**
 * Decisión 11, paso 1. Es una ruta y no una Server Action para no heredar el tope de 1 MB. El `ctx`
 * sale de la sesión; el cliente solo manda el archivo.
 */
export async function POST(request: Request) {
  const ctx = await getCtx()
  if (!ctx) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
  try {
    const declared = Number(request.headers.get('content-length') ?? '0')
    if (declared > PROOF_MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD) {
      return NextResponse.json(
        { error: 'VALIDATION', message: 'El comprobante no puede pasar de 10 MB' },
        { status: 413 },
      )
    }
    const form = await request.formData()
    const file = form.get('file')
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'VALIDATION', message: 'Falta el archivo del comprobante' },
        { status: 400 },
      )
    }
    const staged = await stagePaymentProof(ctx, new Uint8Array(await file.arrayBuffer()))
    return NextResponse.json(staged, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (isAppError(error)) {
      return NextResponse.json({ error: error.code, message: error.message }, { status: error.status })
    }
    throw error
  }
}
