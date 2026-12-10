import { Suspense, type ReactNode } from 'react'
import { Building2 } from 'lucide-react'
import { PlatformShell } from '@citaagil/platform/shell'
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
  const mark = (
    <ShellMark
      initials={identity.initials}
      venues={identity.mark === 'venues'}
      logoSrc={logoSrc}
    />
  )
  return (
    <PlatformShell
      {...(banner !== undefined ? { banner } : {})}
      brand={
        <div className="flex items-center gap-2.5 px-3 pt-1 pb-4">
          {mark}
          <div className="min-w-0">
            <strong className="block truncate text-[0.95rem]">{identity.title}</strong>
            <span className="block truncate text-[0.8125rem] text-muted-foreground">
              {identity.subtitle}
            </span>
          </div>
        </div>
      }
      sideNav={
        <Suspense fallback={<SideNavFallback cobros={cobros} />}>
          <SideNav more={more} cobros={cobros} venueCount={venues.length} />
        </Suspense>
      }
      headerMobile={
        <>
          <div className="flex min-w-0 items-center gap-3">
            {mark}
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold leading-tight">{userName}</p>
              <p className="truncate text-sm text-muted-foreground">{identity.title}</p>
            </div>
            <UserMenu publicHref={publicHref} />
          </div>
          <Suspense fallback={null}>
            <VenueSelect venues={venues} variant="bar" />
          </Suspense>
        </>
      }
      headerDesktop={
        <>
          {venues.length > 1 ? (
            <Suspense fallback={null}>
              <VenueSelect venues={venues} />
            </Suspense>
          ) : null}
          <UserMenu userName={userName} publicHref={publicHref} />
        </>
      }
      bottomNav={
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
      }
    >
      {children}
    </PlatformShell>
  )
}
