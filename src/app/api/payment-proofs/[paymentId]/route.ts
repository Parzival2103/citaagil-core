import { NextResponse } from 'next/server'
import { getCtx } from '@/lib/authz/server'
import { isAppError } from '@/lib/errors'
import { openPaymentProof } from '@/usecases/open-payment-proof'

/** Descarga con `authorize` por el salón del evento (§6.4). El id del abono es lo único del cliente. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ paymentId: string }> },
) {
  const ctx = await getCtx()
  if (!ctx) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
  try {
    const proof = await openPaymentProof(ctx, (await params).paymentId)
    return new Response(new Uint8Array(proof.bytes), {
      headers: {
        'Content-Type': proof.contentType,
        'Content-Disposition': `inline; filename="${proof.filename}"`,
        'Cache-Control': 'private, no-store',
        // El navegador no adivina otro tipo: solo se sirve como imagen o PDF.
        'X-Content-Type-Options': 'nosniff',
      },
    })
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
