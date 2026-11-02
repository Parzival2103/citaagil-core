import { NextResponse, type NextRequest } from 'next/server'

const SESSION_COOKIES = ['better-auth.session_token', '__Secure-better-auth.session_token']

/** Logged-out document requests must be a 307 before Cache Components sends a shell. */
export function proxy(request: NextRequest) {
  const hasSession = SESSION_COOKIES.some((name) => request.cookies.has(name))
  if (hasSession) return NextResponse.next()
  const url = request.nextUrl.clone()
  url.pathname = '/login'
  url.search = ''
  return NextResponse.redirect(url)
}

export const config = {
  matcher: ['/inicio', '/configuracion/:path*', '/empezar/:path*', '/prototipo/:path*'],
}
