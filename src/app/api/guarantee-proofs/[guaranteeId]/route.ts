import { NextResponse } from 'next/server'
import { getCtx } from '@/lib/authz/server'
import { isAppError } from '@/lib/errors'
import { openGuaranteeProof } from '@/usecases/open-guarantee-proof'

/** Descarga con `authorize` por el salón del evento (§6.4). El id de la garantía es lo único del cliente. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ guaranteeId: string }> },
) {
  const ctx = await getCtx()
  if (!ctx) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
  try {
    const proof = await openGuaranteeProof(ctx, (await params).guaranteeId)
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
