import type { ReactNode } from 'react'

export type PlatformShellProps = {
  /** Aviso de mantenimiento / actualización encima del header. */
  banner?: ReactNode
  /** Marca + título en el rail de escritorio. */
  brand: ReactNode
  /** Navegación lateral (escritorio). */
  sideNav: ReactNode
  /** Cabecera móvil (identidad, selector, menú). */
  headerMobile: ReactNode
  /** Cabecera de escritorio (selector, menú). */
  headerDesktop: ReactNode
  /** Barra inferior móvil. */
  bottomNav: ReactNode
  children: ReactNode
  /** Etiqueta del enlace «saltar al contenido». */
  skipLabel?: string
}

/**
 * Shell presentacional con slots. Sin plan comercial, auth-client ni matriz de salones: cada app
 * cablea `brand` / `sideNav` / headers / `bottomNav`.
 */
export function PlatformShell({
  banner,
  brand,
  sideNav,
  headerMobile,
  headerDesktop,
  bottomNav,
  children,
  skipLabel = 'Saltar al contenido',
}: PlatformShellProps) {
  return (
    <div className="fixed inset-0 flex h-dvh flex-col overflow-hidden bg-background text-[0.9375rem] leading-6 md:flex-row md:text-base">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2"
      >
        {skipLabel}
      </a>
      <nav
        aria-label="Principal"
        className="hidden shrink-0 flex-col overflow-y-auto border-r border-border bg-card p-3 shadow-[2px_0_8px_rgb(0_0_0/0.04)] dark:shadow-[2px_0_10px_rgb(0_0_0/0.35)] md:flex md:w-60"
      >
        {brand}
        {sideNav}
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {banner}
        <header className="shrink-0 border-b border-border bg-card shadow-[0_2px_8px_rgb(0_0_0/0.04)] md:bg-transparent md:shadow-none dark:shadow-[0_2px_10px_rgb(0_0_0/0.35)] md:dark:shadow-none">
          <div className="grid gap-2.5 px-4 py-3 md:hidden">{headerMobile}</div>
          <div className="hidden items-center justify-end gap-3 px-8 py-3 md:flex">
            {headerDesktop}
          </div>
        </header>
        <main
          id="contenido"
          tabIndex={-1}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-pt-4 focus:outline-none"
        >
          {children}
        </main>
        <nav
          aria-label="Principal"
          className="flex h-[var(--bottom-nav-h)] shrink-0 border-t border-border bg-card pb-[var(--bottom-nav-pb)] shadow-[0_-2px_8px_rgb(0_0_0/0.06)] dark:shadow-[0_-2px_10px_rgb(0_0_0/0.35)] touch-none md:hidden"
        >
          {bottomNav}
        </nav>
      </div>
    </div>
  )
}
