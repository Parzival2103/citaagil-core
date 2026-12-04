import { Suspense, type ReactNode } from 'react'
import { Building2 } from 'lucide-react'
import type { MoreItem } from './more-items'
import type { DirectNav } from './nav'
import { NavLinks, NavLinksFallback } from './nav-links'
import { shellIdentity } from './shell-identity'
import { SideNav, SideNavFallback } from './side-nav'
import { UserMenu } from './user-menu'
import { VenueSelect } from './venue-select'

function ShellMark({
  initials,
  venues,
  logoSrc,
}: {
  initials: string
  venues: boolean
  logoSrc: string | null
}) {
  if (logoSrc) {
    // eslint-disable-next-line @next/next/no-img-element -- data URL local; el nombre ya está al lado
    return <img src={logoSrc} alt="" className="size-9 shrink-0 rounded-full object-cover" />
  }
  return (
    <span
      className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 font-semibold text-primary-on-page"
      aria-hidden="true"
    >
      {venues ? <Building2 className="size-5" /> : initials}
    </span>
  )
}

export function AppShell({
  banner,
  companyName,
  logoSrc,
  userName,
  publicHref = null,
  venues,
  more,
  cobros,
  includeCobros,
  direct,
  children,
}: {
  /** Aviso de la ventana de actualización: fila propia dentro de la columna, sobre el header. */
  banner?: ReactNode
  companyName: string
  logoSrc: string | null
  userName: string
  /** Enlace a la página pública; null cuando no hay una publicada. */
  publicHref?: string | null
  venues: { id: string; name: string }[]
  more: MoreItem[]
  cobros: boolean
  includeCobros: boolean
  /** Barra inferior del vendedor. El escritorio sigue usando `more`. */
  direct?: readonly DirectNav[]
  children: ReactNode
}) {
  const identity = shellIdentity({ companyName, venues })
  return (
    <div className="fixed inset-0 flex h-dvh flex-col overflow-hidden bg-background text-[0.9375rem] leading-6 md:flex-row md:text-base">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2"
      >
        Saltar al contenido
      </a>
      <nav
        aria-label="Principal"
        className="hidden shrink-0 flex-col overflow-y-auto border-r border-border bg-card p-3 shadow-[2px_0_8px_rgb(0_0_0/0.04)] dark:shadow-[2px_0_10px_rgb(0_0_0/0.35)] md:flex md:w-60"
      >
        <div className="flex items-center gap-2.5 px-3 pt-1 pb-4">
          <ShellMark
            initials={identity.initials}
            venues={identity.mark === 'venues'}
            logoSrc={logoSrc}
          />
          <div className="min-w-0">
            <strong className="block truncate text-[0.95rem]">{identity.title}</strong>
            <span className="block truncate text-[0.8125rem] text-muted-foreground">
              {identity.subtitle}
            </span>
          </div>
        </div>
        <Suspense fallback={<SideNavFallback cobros={cobros} />}>
          <SideNav more={more} cobros={cobros} venueCount={venues.length} />
        </Suspense>
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {banner}
        <header className="shrink-0 border-b border-border bg-card shadow-[0_2px_8px_rgb(0_0_0/0.04)] md:bg-transparent md:shadow-none dark:shadow-[0_2px_10px_rgb(0_0_0/0.35)] md:dark:shadow-none">
          <div className="grid gap-2.5 px-4 py-3 md:hidden">
            <div className="flex min-w-0 items-center gap-3">
              <ShellMark
                initials={identity.initials}
                venues={identity.mark === 'venues'}
                logoSrc={logoSrc}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-semibold leading-tight">{userName}</p>
                <p className="truncate text-sm text-muted-foreground">{identity.title}</p>
              </div>
              <UserMenu publicHref={publicHref} />
            </div>
            <Suspense fallback={null}>
              <VenueSelect venues={venues} variant="bar" />
            </Suspense>
          </div>
          <div className="hidden items-center justify-end gap-3 px-8 py-3 md:flex">
            {venues.length > 1 ? (
              <Suspense fallback={null}>
                <VenueSelect venues={venues} />
              </Suspense>
            ) : null}
            <UserMenu userName={userName} publicHref={publicHref} />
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
          <Suspense
            fallback={
              <NavLinksFallback
                cobros={cobros}
                includeCobros={includeCobros}
                {...(direct ? { direct } : {})}
              />
            }
          >
            <NavLinks
              venueCount={venues.length}
              more={direct ? [] : more}
              cobros={cobros}
              includeCobros={includeCobros}
              {...(direct ? { direct } : {})}
            />
          </Suspense>
        </nav>
      </div>
    </div>
  )
}
