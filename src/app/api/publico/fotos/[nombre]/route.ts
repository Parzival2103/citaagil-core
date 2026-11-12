import { env } from '@/lib/config'
import { leerFoto } from '@/modules/landing/photos'
import { landingQueries } from '@/modules/landing/queries'

/** D-31: fotos de la página pública; solo existen mientras haya contenido publicado. */
export async function GET(_request: Request, { params }: { params: Promise<{ nombre: string }> }) {
  const { nombre } = await params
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
