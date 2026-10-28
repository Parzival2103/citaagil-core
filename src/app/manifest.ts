import type { MetadataRoute } from 'next'
import { PRODUCT_LIGHT } from '@/lib/theme/tokens'

/** Un paso más oscuro que el fondo de página (`PRODUCT_LIGHT.background`). Es el `muted` del tema. */
const SPLASH = PRODUCT_LIGHT.muted

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Cita Ágil',
    short_name: 'Cita Ágil',
    description: 'Reservas, clientes y pagos de tu salón en un solo lugar',
    start_url: '/inicio',
    scope: '/',
    display: 'standalone',
    background_color: SPLASH,
    theme_color: SPLASH,
    lang: 'es',
    icons: [
      { src: '/pwa/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
