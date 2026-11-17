import { describe, expect, it } from 'vitest'
import nextConfig from '../../next.config'

// Spec §10 «Seguridad»; revisión de seguridad M2.
describe('cabeceras de seguridad', () => {
  it('pone HSTS, CSP base, Permissions-Policy y nosniff en todas las rutas', async () => {
    const reglas = await nextConfig.headers!()
    const todas = reglas.find((r) => r.source === '/:path*')
    expect(todas).toBeDefined()
    const h = Object.fromEntries(todas!.headers.map((x) => [x.key, x.value]))

    expect(h['Strict-Transport-Security']).toBe('max-age=31536000')
    expect(h['Strict-Transport-Security']).not.toMatch(/includeSubDomains/i)

    const csp = h['Content-Security-Policy']
    for (const d of [
      "frame-ancestors 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ]) {
      expect(csp).toContain(d)
    }
    // Sin CSP de scripts en esta entrega: exige nonces en proxy.ts y revisar cada pantalla.
    expect(csp).not.toMatch(/script-src|default-src/)

    expect(h['Permissions-Policy']).toBe('camera=(), microphone=(), geolocation=()')
    expect(h['X-Content-Type-Options']).toBe('nosniff')
  })

  it('no anuncia X-Powered-By', () => {
    expect(nextConfig.poweredByHeader).toBe(false)
  })

  it('la regla de /sw.js sigue igual', async () => {
    const reglas = await nextConfig.headers!()
    expect(reglas.find((r) => r.source === '/sw.js')).toEqual({
      source: '/sw.js',
      headers: [
        { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        { key: 'Service-Worker-Allowed', value: '/' },
      ],
    })
  })

  it('Configuración → WhatsApp no se guarda en caché y conserva las cabeceras de seguridad', async () => {
    const reglas = await nextConfig.headers!()
    const regla = reglas.find((r) => r.source === '/configuracion/whatsapp')
    expect(regla?.headers).toEqual([{ key: 'Cache-Control', value: 'no-store' }])
    // La regla general sigue aplicando a esa ruta: Next suma todas las reglas que coinciden.
    expect(reglas.find((r) => r.source === '/:path*')).toBeDefined()
    // La CSP no limita img-src: el QR llega como data URL.
    const todas = reglas.find((r) => r.source === '/:path*')!
    const csp = todas.headers.find((h) => h.key === 'Content-Security-Policy')!.value
    expect(csp).not.toMatch(/img-src/)
  })
})
