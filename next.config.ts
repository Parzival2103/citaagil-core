import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  /* config options here */
  // pg-boss encola desde las Server Actions (V4a); se carga de node_modules, sin empaquetarlo.
  serverExternalPackages: ['pg-boss'],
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
