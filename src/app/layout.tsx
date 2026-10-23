import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { unstable_rethrow } from 'next/navigation'
import type { CSSProperties, ReactNode } from 'react'
import { DEFAULT_PRIMARY } from '@/lib/theme/tokens'
import {
  PREVIEW_COOKIE,
  decodePreview,
  paintedAppearance,
  type AppearancePreview,
} from '@/lib/theme/preview'
import { settingsQueries } from '@/modules/settings/queries'
import './globals.css'

/** La primera pintura lee cookie y empresa; no hay shell estático que pueda llevarlas. */
export const instant = false

export const metadata: Metadata = {
  title: { default: 'Cita Ágil', template: '%s · Cita Ágil' },
  description: 'Reservas, clientes y pagos de tu salón en un solo lugar',
}

/** React lanza si `style` es una cadena. El texto es el de `paintStyle`. */
function htmlStyle(css: string): CSSProperties {
  const style: Record<string, string> = {}
  for (const decl of css.split(';')) {
    const splitAt = decl.indexOf(':')
    if (splitAt <= 0) continue
    style[decl.slice(0, splitAt)] = decl.slice(splitAt + 1)
  }
  return style as CSSProperties
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const jar = await cookies()
  const preview = decodePreview(jar.get(PREVIEW_COOKIE)?.value)

  let saved: AppearancePreview = { primaryColor: DEFAULT_PRIMARY, menuScheme: 'LIGHT' }
  try {
    const company = await settingsQueries.getCompany()
    saved = { primaryColor: company.primaryColor, menuScheme: company.menuScheme }
  } catch (error) {
    unstable_rethrow(error)
    saved = { primaryColor: DEFAULT_PRIMARY, menuScheme: 'LIGHT' }
  }

  const painted = paintedAppearance(saved, preview)
  return (
    <html
      lang="es"
      className={painted.menuScheme === 'DARK' ? 'dark' : undefined}
      style={{
        ...htmlStyle(painted.css),
        colorScheme: painted.menuScheme === 'DARK' ? 'dark' : 'light',
      }}
    >
      <body className="min-h-dvh bg-background text-foreground antialiased">{children}</body>
    </html>
  )
}
