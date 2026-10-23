import { Suspense, type ReactNode } from 'react'
import type { MoreItem } from './more-items'
import { NavLinks, NavLinksFallback } from './nav-links'
import { UserMenu } from './user-menu'
import { VenueSelect } from './venue-select'

function initials(name: string): string {
  const skip = new Set(['de', 'del', 'la', 'las', 'los', 'y'])
  const words = name.split(/\s+/).filter((word) => word && !skip.has(word.toLowerCase()))
  const chosen = (words.length > 0 ? words : name.split(/\s+/)).slice(0, 2)
  return chosen.map((word) => word[0]?.toUpperCase() ?? '').join('')
}

export function AppShell({
  companyName,
  userName,
  venues,
  more,
  cobros,
  children,
}: {
  companyName: string
  userName: string
  venues: { id: string; name: string }[]
  more: MoreItem[]
  cobros: boolean
  children: ReactNode
}) {
  const mark = initials(companyName)
  return (
    <div className="flex h-dvh flex-col bg-background text-[0.9375rem] leading-6 md:flex-row md:text-base">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2"
      >
        Saltar al contenido
      </a>
      <nav
        aria-label="Principal"
        className="hidden shrink-0 flex-col border-r border-border bg-background p-3 md:flex md:w-56"
      >
        <div className="flex items-center gap-2.5 px-3 pt-1 pb-4">
          <span
            className="grid size-11 shrink-0 place-items-center border border-primary-on-page font-bold tracking-wide text-primary-on-page"
            aria-hidden="true"
          >
            {mark}
          </span>
          <div className="min-w-0">
            <strong className="block truncate text-[0.95rem]">{companyName}</strong>
            <span className="block truncate text-[0.8125rem] text-muted-foreground">{userName}</span>
          </div>
        </div>
        <Suspense fallback={<NavLinksFallback placement="side" cobros={cobros} />}>
          <NavLinks placement="side" venueCount={venues.length} more={more} cobros={cobros} />
        </Suspense>
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-8">
          <div className="flex min-w-0 items-center gap-2.5 md:hidden">
            <span
              className="grid size-11 shrink-0 place-items-center border border-primary-on-page font-bold tracking-wide text-primary-on-page"
              aria-hidden="true"
            >
              {mark}
            </span>
            <p className="truncate font-semibold">{companyName}</p>
          </div>
          {venues.length > 1 ? (
            <Suspense fallback={null}>
              <VenueSelect venues={venues} />
            </Suspense>
          ) : null}
          <div className="ml-auto shrink-0">
            <UserMenu userName={userName} />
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
          className="flex h-[var(--bottom-nav-h)] shrink-0 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <Suspense fallback={<NavLinksFallback placement="bottom" cobros={cobros} />}>
            <NavLinks placement="bottom" venueCount={venues.length} more={more} cobros={cobros} />
          </Suspense>
        </nav>
      </div>
    </div>
  )
}
