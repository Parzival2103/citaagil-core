import path from 'node:path'
import { env } from '@/lib/config'
import { leerFoto, leerFotoEn } from '@/modules/landing/photos'
import { landingQueries } from '@/modules/landing/queries'
import { hostDe, leerVitrina, vitrinaActiva } from '@/modules/landing/vitrina'

/** D-31: fotos de la página pública; solo existen mientras haya contenido publicado. */
export async function GET(request: Request, { params }: { params: Promise<{ nombre: string }> }) {
  const { nombre } = await params
  if (vitrinaActiva()) {
    const host = hostDe(request.headers.get('x-forwarded-host') ?? request.headers.get('host'))
    if (!host || !(await leerVitrina(env.FILES_DIR, host))) {
      return new Response('No encontrado', { status: 404 })
    }
    const bytes = await leerFotoEn(path.join(env.FILES_DIR, 'vitrina', host, 'fotos'), nombre)
    if (!bytes) return new Response('No encontrado', { status: 404 })
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  }
  if (!(await landingQueries.getPublished())) return new Response('No encontrado', { status: 404 })
  const bytes = await leerFoto(env.FILES_DIR, nombre)
  if (!bytes) return new Response('No encontrado', { status: 404 })
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
