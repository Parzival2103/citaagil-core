import { NextResponse, type NextRequest } from 'next/server'
import { isMaintenance } from '@/lib/maintenance'

const SESSION_COOKIES = ['better-auth.session_token', '__Secure-better-auth.session_token']
/** Rutas que, sin sesión, deben responder 307 antes de que Cache Components mande un shell. */
const SESSION_PATHS = [
  /^\/inicio$/,
  /^\/configuracion(\/|$)/,
  /^\/empezar(\/|$)/,
  /^\/prototipo(\/|$)/,
]
const READS = new Set(['GET', 'HEAD'])

const VITRINA_PUBLICA = [
  /^\/$/,
  /^\/api\/health$/,
  /^\/api\/disponibilidad$/,
  /^\/api\/publico\/fotos\/[^/]+$/,
  /^\/\.well-known\//,
]

export function proxy(request: NextRequest) {
  // La vitrina solo sirve la página pública. El reto de certificado no se redirige.
  if (process.env.VITRINA === '1') {
    const path = request.nextUrl.pathname
    if (!VITRINA_PUBLICA.some((re) => re.test(path))) {
      if (!READS.has(request.method)) {
        return NextResponse.json(
          { code: 'NOT_FOUND', message: 'Esta dirección no existe en la página de muestra.' },
          { status: 404 },
        )
      }
      const url = request.nextUrl.clone()
      url.pathname = '/'
      url.search = ''
      return NextResponse.redirect(url)
    }
  }
  // §10 P-20: durante la ventana de actualización nada escribe; las consultas siguen.
  if (!READS.has(request.method) && isMaintenance()) {
    return NextResponse.json(
      {
        code: 'MAINTENANCE',
        message: 'Estamos actualizando Cita Ágil. Inténtalo en unos minutos.',
      },
      { status: 503, headers: { 'Retry-After': '120' } },
    )
  }
  if (!SESSION_PATHS.some((re) => re.test(request.nextUrl.pathname))) return NextResponse.next()
  const hasSession = SESSION_COOKIES.some((name) => request.cookies.has(name))
  if (hasSession) return NextResponse.next()
  const url = request.nextUrl.clone()
  url.pathname = '/login'
  url.search = ''
  return NextResponse.redirect(url)
}

export const config = {
  matcher: [
    // Solo assets reales: `public/pwa/` (iconos y logo), `public/sw.js`, el favicon y el manifiesto
    // de `src/app`, más los internos de Next. Ninguna ruta de la app queda fuera.
    '/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|pwa/|sw.js).*)',
  ],
}
