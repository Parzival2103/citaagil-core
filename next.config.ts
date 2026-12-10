import type { NextConfig } from 'next'

// Cabeceras de seguridad en todas las rutas (spec §10 «Seguridad»; revisión de seguridad M2).
// HSTS sin includeSubDomains: el dominio del cliente puede tener otros subdominios sin HTTPS.
// La CSP es la base, sin script-src: una CSP de scripts exige nonces en proxy.ts y va aparte.
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
  {
    key: 'Content-Security-Policy',
    value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'",
  },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
]

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Workspace package: Next debe transpilar el TypeScript de `@citaagil/platform`.
  transpilePackages: ['@citaagil/platform'],
  // pg-boss encola desde las Server Actions (V4a) y sharp (V6a) carga un binario nativo: ambos se
  // cargan de node_modules, sin empaquetarlos.
  serverExternalPackages: ['pg-boss', 'sharp'],
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // El QR vincula el número: nunca en caché (diseño WhatsApp §6). Se suma a la regla general.
      { source: '/configuracion/whatsapp', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ]
  },
  // Dev HMR: 127.0.0.1 ≠ localhost; without this, /_next/hmr is blocked and client JS dies.
  allowedDevOrigins: ['127.0.0.1'],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
}

export default nextConfig
