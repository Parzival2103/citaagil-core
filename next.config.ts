import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  /* config options here */
  // pg-boss encola desde las Server Actions (V4a); se carga de node_modules, sin empaquetarlo.
  serverExternalPackages: ['pg-boss'],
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
