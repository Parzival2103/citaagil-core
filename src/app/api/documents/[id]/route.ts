import { NextResponse } from 'next/server'
import { getCtx } from '@/lib/authz/server'
import { isAppError } from '@/lib/errors'
import { openDocument } from '@/usecases/document-access'

const NOT_READY = {
  generating: 'Se está generando',
  regenerating: 'Se está regenerando',
  failed: 'No se pudo generar',
} as const

/** §6.4: descarga con `authorize`. El `ctx` sale de la sesión; el id es lo único del cliente. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCtx()
  if (!ctx) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
  try {
    const result = await openDocument(ctx, (await params).id)
    if (result.kind !== 'file') {
      return NextResponse.json(
        { error: result.kind.toUpperCase(), message: NOT_READY[result.kind] },
        { status: 409 },
      )
    }
    return new Response(new Uint8Array(result.bytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${result.filename}"`,
        'Cache-Control': 'private, no-store',
        // El navegador no adivina otro tipo: solo se sirve como PDF.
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
