'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import {
  BadgePercent,
  CalendarClock,
  CalendarDays,
  House,
  Menu,
  Receipt,
  Users,
} from 'lucide-react'
import { cn } from 'cn'
import { MoreMenu } from './more-menu'
import type { MoreItem } from './more-items'
import { activeNav, navHref, navItems, type DirectNav, type NavId } from './nav'

const ICONS = {
  inicio: House,
  calendario: CalendarDays,
  clientes: Users,
  cobros: Receipt,
  citas: CalendarClock,
  comisiones: BadgePercent,
  mas: Menu,
} as const

/** Barra inferior del móvil. El escritorio no usa este componente. */
export function NavLinks({
  venueCount,
  more,
  cobros,
  includeCobros,
  direct,
}: {
  venueCount: number
  more: MoreItem[]
  cobros: boolean
  includeCobros: boolean
  /** Barra del vendedor: Citas y Comisiones en lugar de Cobros y Más. */
  direct?: readonly DirectNav[]
}) {
  const pathname = usePathname()
  const venue = useSearchParams().get('salon') ?? 'todos'
  const current = activeNav(
    pathname,
    (direct ?? []).map((item) => item.id),
  )
  return renderItems({
    venueCount,
    venue,
    current,
    withActive: true,
    more,
    cobros,
    includeCobros,
    ...(direct ? { direct } : {}),
    pathname,
  })
}

export function NavLinksFallback({
  cobros,
  includeCobros,
  direct,
}: {
  cobros: boolean
  includeCobros: boolean
  direct?: readonly DirectNav[]
}) {
  return renderItems({
    venueCount: 1,
    venue: 'todos',
    current: null,
    withActive: false,
    more: [],
    cobros,
    includeCobros,
    ...(direct ? { direct } : {}),
    pathname: '/',
  })
}

function renderItems({
  venueCount,
  venue,
  current,
  withActive,
  more,
  cobros,
  includeCobros,
  direct,
  pathname,
}: {
  venueCount: number
  venue: string
  current: NavId | null
  withActive: boolean
  more: MoreItem[]
  cobros: boolean
  includeCobros: boolean
  direct?: readonly DirectNav[]
  pathname: string
}) {
  return navItems({ cobros, includeCobros, ...(direct ? { direct } : {}) }).map((item) => {
    const Icon = ICONS[item.id]
    const active =
      withActive &&
      current !== null &&
      item.id === current &&
      !(item.id === 'mas' && pathname.startsWith('/perfil'))
    const sharedClassName =
      'flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 border-t-2 px-1 text-center text-[0.8125rem] leading-4'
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
      return withActive && more.length > 0 ? (
        <MoreMenu key={item.id} items={more} active={active} className={className}>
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
          <span className="block w-full truncate">{item.label}</span>
          <span className="block w-full truncate text-[0.6875rem] leading-tight">(pronto)</span>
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
