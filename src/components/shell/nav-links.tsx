'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { CalendarDays, House, Menu, Receipt, Users } from 'lucide-react'
import { cn } from 'cn'
import { MoreMenu } from './more-menu'
import type { MoreItem } from './more-items'
import { activeNav, navHref, navItems, type NavId } from './nav'

const ICONS = {
  inicio: House,
  calendario: CalendarDays,
  clientes: Users,
  cobros: Receipt,
  mas: Menu,
} as const

export function NavLinks({
  placement,
  venueCount,
  more,
  cobros,
}: {
  placement: 'side' | 'bottom'
  venueCount: number
  more: MoreItem[]
  cobros: boolean
}) {
  const pathname = usePathname()
  const venue = useSearchParams().get('salon') ?? 'todos'
  const current = activeNav(pathname)
  return renderItems({ placement, venueCount, venue, current, withActive: true, more, cobros })
}

export function NavLinksFallback({
  placement,
  cobros,
}: {
  placement: 'side' | 'bottom'
  cobros: boolean
}) {
  return renderItems({
    placement,
    venueCount: 1,
    venue: 'todos',
    current: null,
    withActive: false,
    more: [],
    cobros,
  })
}

function renderItems({
  placement,
  venueCount,
  venue,
  current,
  withActive,
  more,
  cobros,
}: {
  placement: 'side' | 'bottom'
  venueCount: number
  venue: string
  current: NavId | null
  withActive: boolean
  more: MoreItem[]
  cobros: boolean
}) {
  return navItems({ cobros }).map((item) => {
    const Icon = ICONS[item.id]
    const active = withActive && current !== null && item.id === current
    const sharedClassName = cn(
      'flex min-h-11 items-center',
      placement === 'bottom'
        ? 'min-w-0 flex-1 flex-col justify-center gap-0.5 border-t-2 px-1 text-center text-[0.8125rem] leading-4'
        : 'w-full gap-2 border-l-2 px-3',
    )
    if (item.id === 'mas') {
      const content = (
        <>
          <Icon aria-hidden="true" className="size-5 shrink-0" />
          <span>{item.label}</span>
        </>
      )
      const className = cn(
        sharedClassName,
        active ? 'border-primary-on-page text-primary-on-page' : 'border-transparent',
      )
      // Sin opciones (o sin hidratar) no hay menú que abrir: el botón queda inerte, nunca un enlace roto.
      return withActive && more.length > 0 ? (
        <MoreMenu key={item.id} placement={placement} items={more} active={active} className={className}>
          {content}
        </MoreMenu>
      ) : (
        <button key={item.id} type="button" disabled className={className}>
          {content}
        </button>
      )
    }
    if (!item.enabled) {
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
        href={withActive ? navHref(item.href ?? '/', venue, venueCount) : (item.href ?? '/')}
        aria-current={active ? 'page' : undefined}
        className={cn(
          sharedClassName,
          active ? 'border-primary-on-page font-semibold text-primary-on-page' : 'border-transparent',
        )}
      >
        <Icon aria-hidden="true" className="size-5 shrink-0" />
        <span>{item.label}</span>
      </Link>
    )
  })
}
