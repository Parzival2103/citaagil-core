import Link from 'next/link'
import type { ReactNode } from 'react'
import { CalendarDays, House, Menu, Receipt, Users } from 'lucide-react'
import { cn } from 'cn'
import { NOW } from '@/modules/prototypes/fixtures'
import { showVenueSelect } from '@/modules/prototypes/access'
import { VenueSelect } from './venue-select'

const SHORT_MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
]

const NAV = [
  { id: 'inicio', href: '/prototipo/inicio', label: 'Inicio', icon: House },
  { id: 'calendario', href: '/prototipo/calendario', label: 'Calendario', icon: CalendarDays },
  { id: 'clientes', href: '/prototipo/despues?titulo=Clientes', label: 'Clientes', icon: Users },
  { id: 'cobros', href: '/prototipo/despues?titulo=Cobros', label: 'Cobros', icon: Receipt },
  { id: 'mas', href: '/prototipo/despues?titulo=Más', label: 'Más', icon: Menu },
] as const

export type PrototypeNav = (typeof NAV)[number]['id']

export function prototypeClock(timeZone: string): string {
  const day = Number(NOW.slice(8, 10))
  const month = SHORT_MONTHS[Number(NOW.slice(5, 7)) - 1] ?? ''
  const time = NOW.slice(11, 16)
  const city = timeZone.split('/').pop()?.replaceAll('_', ' ') ?? timeZone
  return `${day} ${month} · ${time} · ${city}`
}

function initials(name: string): string {
  const skip = new Set(['de', 'del', 'la', 'las', 'los', 'y'])
  const words = name.split(/\s+/).filter((word) => word && !skip.has(word.toLowerCase()))
  const chosen = (words.length > 0 ? words : name.split(/\s+/)).slice(0, 2)
  return chosen.map((word) => word[0]?.toUpperCase() ?? '').join('')
}

function navHref(base: string, venue: string, venueCount: number): string {
  const [path, search] = base.split('?')
  const params = new URLSearchParams(search ?? '')
  if (!showVenueSelect(venueCount)) params.set('salones', '1')
  else if (venue === 'lago' || venue === 'roble') params.set('salon', venue)
  const query = params.toString()
  return query ? `${path}?${query}` : (path ?? base)
}

function NavLinks({
  current,
  venue,
  venueCount,
  placement,
}: {
  current: PrototypeNav
  venue: string
  venueCount: number
  placement: 'side' | 'bottom'
}) {
  return NAV.map((item) => {
    const active = item.id === current
    const Icon = item.icon
    return (
      <Link
        key={item.id}
        href={navHref(item.href, venue, venueCount)}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex min-h-11 items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
          placement === 'bottom'
            ? 'flex-1 flex-col justify-center gap-0.5 border-t-2 px-1 text-center text-[0.8125rem]'
            : 'w-full gap-2 border-l-2 px-3',
          active
            ? 'border-primary-on-page font-semibold text-primary-on-page'
            : 'border-transparent',
        )}
      >
        <Icon aria-hidden="true" className="size-5 shrink-0" />
        <span>{item.label}</span>
      </Link>
    )
  })
}

export function PrototypeShell({
  venueCount,
  venues,
  venue,
  companyName,
  userName,
  clock,
  current,
  action,
  preserve,
  children,
}: {
  venueCount: number
  venues: { id: string; name: string }[]
  venue: string
  companyName: string
  userName: string
  clock: string
  current: PrototypeNav
  action: string
  preserve: Record<string, string>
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
            <span className="block truncate text-[0.8125rem] text-muted-foreground">
              {userName}
            </span>
          </div>
        </div>
        <NavLinks current={current} venue={venue} venueCount={venueCount} placement="side" />
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="grid size-11 shrink-0 place-items-center border border-primary-on-page font-bold tracking-wide text-primary-on-page md:hidden"
              aria-hidden="true"
            >
              {mark}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold md:hidden">{companyName}</p>
              <p className="text-xs whitespace-nowrap text-muted-foreground">{clock}</p>
            </div>
          </div>
          {showVenueSelect(venueCount) ? (
            <VenueSelect venues={venues} venue={venue} action={action} preserve={preserve} />
          ) : null}
        </header>
        <main className="flex-1 overflow-auto px-4 py-4 md:px-8 md:py-6">{children}</main>
        <nav
          aria-label="Principal"
          className="flex shrink-0 border-t border-border bg-background md:hidden"
        >
          <NavLinks current={current} venue={venue} venueCount={venueCount} placement="bottom" />
        </nav>
      </div>
    </div>
  )
}
