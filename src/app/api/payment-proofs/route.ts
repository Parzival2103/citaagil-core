import { NextResponse } from 'next/server'
import { getCtx } from '@/lib/authz/server'
import { isAppError } from '@/lib/errors'
import { checkDeclaredSize } from '@/modules/payments/domain/proof-upload-size'
import { PROOF_TOO_LARGE_MESSAGE } from '@/modules/payments/domain/proof-file'
import { stagePaymentProof } from '@/usecases/stage-payment-proof'

/**
 * Decisión 11, paso 1. Es una ruta y no una Server Action para no heredar el tope de 1 MB. El `ctx`
 * sale de la sesión; el cliente solo manda el archivo.
 */
export async function POST(request: Request) {
  const ctx = await getCtx()
  if (!ctx) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
  try {
    const size = checkDeclaredSize(request.headers.get('content-length'))
    if (!size.ok) {
      return size.status === 411
        ? NextResponse.json(
            { error: 'LENGTH_REQUIRED', message: 'No se pudo comprobar el tamaño del archivo' },
            { status: 411 },
          )
        : NextResponse.json(
            { error: 'VALIDATION', message: PROOF_TOO_LARGE_MESSAGE },
            { status: 413 },
          )
    }
    let form: FormData
    try {
      form = await request.formData()
    } catch {
      return NextResponse.json(
        { error: 'VALIDATION', message: 'No se pudo leer el archivo enviado' },
        { status: 400 },
      )
    }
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
      return NextResponse.json(
        { error: error.code, message: error.message },
        { status: error.status },
      )
    }
    throw error
  }
}
