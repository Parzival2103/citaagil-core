import { NextResponse } from 'next/server'
import { env } from '@/lib/config'
import { ipKey } from '@/lib/limits'
import { disponibilidadVitrina, hostDe, vitrinaActiva } from '@/modules/landing/vitrina'
import { publicAvailability } from '@/usecases/public-availability'

/** D-31: única consulta pública de negocio. Solo GET; responde fecha, estado y sugerencias. */
export async function GET(request: Request) {
  const url = new URL(request.url)
  if (vitrinaActiva()) {
    const r = await disponibilidadVitrina({
      host: hostDe(request.headers.get('x-forwarded-host') ?? request.headers.get('host')),
      salon: url.searchParams.get('salon'),
      fecha: url.searchParams.get('fecha'),
      ip: ipKey(request.headers),
      filesDir: env.FILES_DIR,
    })
    const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
    if (r.status === 429) headers['Retry-After'] = String(r.retryAfterSec)
    return NextResponse.json(r.body, { status: r.status, headers })
  }
  const r = await publicAvailability({
    salon: url.searchParams.get('salon'),
    fecha: url.searchParams.get('fecha'),
    ip: ipKey(request.headers),
  })
  const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
  if (r.status === 429) headers['Retry-After'] = String(r.retryAfterSec)
  return NextResponse.json(r.body, { status: r.status, headers })
}
