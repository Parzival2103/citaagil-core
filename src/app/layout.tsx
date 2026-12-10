import type { CSSProperties, ReactNode } from 'react'
import type { Metadata, Viewport } from 'next'
import {
  DEFAULT_PRIMARY,
  PRODUCT_LIGHT,
  themeStyle,
  themeStyleToString,
} from '@citaagil/platform/theme'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'citaagil-core', template: '%s · citaagil-core' },
  description: 'Shared platform package and thin demo skeleton',
}

export const viewport: Viewport = {
  themeColor: PRODUCT_LIGHT.muted,
}

function htmlStyle(css: string): CSSProperties {
  const style: Record<string, string> = {}
  for (const decl of css.split(';')) {
    const splitAt = decl.indexOf(':')
    if (splitAt <= 0) continue
    style[decl.slice(0, splitAt)] = decl.slice(splitAt + 1)
  }
  return style as CSSProperties
}

export default function RootLayout({ children }: { children: ReactNode }) {
  const css = themeStyleToString(themeStyle({ scheme: 'LIGHT', primary: DEFAULT_PRIMARY }))
  return (
    <html lang="es" style={{ ...htmlStyle(css), colorScheme: 'light' }}>
      <body className="min-h-dvh bg-background text-foreground antialiased">{children}</body>
    </html>
  )
}
