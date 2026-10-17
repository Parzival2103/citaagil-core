import Link from 'next/link'
import type { ReactNode } from 'react'
import { CalendarDays, House, Menu, Receipt, Users } from 'lucide-react'
import { cn } from 'cn'
import { SignOutButton } from '@/app/(app)/(v0)/sign-out-button'
import { VenueSelect } from './venue-select'

// Cobros llega en V3; Inicio con cifras, en V7. Cobros no tiene ruta propia hasta V3: deshabilitado.
// "Más" queda deshabilitado en V1 (agruparía Citas/Reportes/Mensajes, todos de entregas futuras).
const NAV = [
  { id: 'inicio', href: '/inicio', label: 'Inicio', icon: House, disabled: false },
  { id: 'calendario', href: '/calendario', label: 'Calendario', icon: CalendarDays, disabled: false },
  { id: 'clientes', href: '/clientes', label: 'Clientes', icon: Users, disabled: false },
  { id: 'cobros', href: '/cobros', label: 'Cobros', icon: Receipt, disabled: true },
  { id: 'mas', href: '/mas', label: 'Más', icon: Menu, disabled: true },
] as const

export type AppNavId = (typeof NAV)[number]['id']

export function navHref(base: string, venueId: string, venueCount: number): string {
  const [path, search] = base.split('?')
  const params = new URLSearchParams(search ?? '')
  if (venueCount > 1 && venueId !== 'todos') params.set('salon', venueId)
  const query = params.toString()
  return query ? `${path}?${query}` : (path ?? base)
}

function initials(name: string): string {
  const skip = new Set(['de', 'del', 'la', 'las', 'los', 'y'])
  const words = name.split(/\s+/).filter((word) => word && !skip.has(word.toLowerCase()))
  const chosen = (words.length > 0 ? words : name.split(/\s+/)).slice(0, 2)
  return chosen.map((word) => word[0]?.toUpperCase() ?? '').join('')
}

function NavLinks({
  current,
  venue,
  venueCount,
  placement,
}: {
  current: AppNavId
  venue: string
  venueCount: number
  placement: 'side' | 'bottom'
}) {
  return NAV.map((item) => {
    const active = item.id === current
    const Icon = item.icon
    const sharedClassName = cn(
      'flex min-h-11 items-center',
      placement === 'bottom'
        ? 'min-w-0 flex-1 flex-col justify-center gap-0.5 border-t-2 px-1 text-center text-[0.8125rem]'
        : 'w-full gap-2 border-l-2 px-3',
    )
    if (item.disabled) {
      return (
        <span
          key={item.id}
          aria-disabled="true"
          className={cn(sharedClassName, 'border-transparent text-muted-foreground')}
        >
          <Icon aria-hidden="true" className="size-5 shrink-0" />
          {placement === 'bottom' ? (
            <>
              <span className="block w-full truncate">{item.label}</span>
              <span className="block w-full truncate text-[0.6875rem] leading-tight">(pronto)</span>
            </>
          ) : (
            <span>
              {item.label} <span className="text-[0.6875rem]">(próximamente)</span>
            </span>
          )}
        </span>
      )
    }
    return (
      <Link
        key={item.id}
        href={navHref(item.href, venue, venueCount)}
        aria-current={active ? 'page' : undefined}
        className={cn(
          sharedClassName,
          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
          active ? 'border-primary-on-page font-semibold text-primary-on-page' : 'border-transparent',
        )}
      >
        <Icon aria-hidden="true" className="size-5 shrink-0" />
        <span>{item.label}</span>
      </Link>
    )
  })
}

export function AppShell({
  venueCount,
  venues,
  venue,
  companyName,
  userName,
  current,
  venueSelectAction,
  children,
}: {
  venueCount: number
  venues: { id: string; name: string }[]
  venue: string
  companyName: string
  userName: string
  current: AppNavId
  venueSelectAction: string
  children: ReactNode
}) {
  const mark = initials(companyName)
  return (
    <div className="flex h-dvh flex-col bg-background md:flex-row">
      <nav
        aria-label="Principal"
        className="hidden w-56 shrink-0 flex-col border-r border-border bg-background p-3 md:flex"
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
        <NavLinks current={current} venue={venue} venueCount={venueCount} placement="side" />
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
          {venueCount > 1 ? (
            <VenueSelect venues={venues} venue={venue} action={venueSelectAction} preserve={{}} />
          ) : null}
          <div className="ml-auto shrink-0">
            <SignOutButton />
          </div>
        </header>
        <main className="flex-1 overflow-auto px-4 py-4 md:px-8 md:py-6">{children}</main>
        <nav aria-label="Principal" className="flex shrink-0 border-t border-border bg-background md:hidden">
          <NavLinks current={current} venue={venue} venueCount={venueCount} placement="bottom" />
        </nav>
      </div>
    </div>
  )
}
