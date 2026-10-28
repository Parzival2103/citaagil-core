import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  /* config options here */
  // pg-boss encola desde las Server Actions (V4a) y sharp (V6a) carga un binario nativo: ambos se
  // cargan de node_modules, sin empaquetarlos.
  serverExternalPackages: ['pg-boss', 'sharp'],
  async headers() {
    return [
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
