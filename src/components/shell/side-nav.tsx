'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import {
  BadgePercent,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  House,
  MessageCircle,
  Receipt,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { cn } from 'cn'
import type { MoreItem } from './more-items'
import { navHref } from './nav'
import { sideGroups, sideLinkActive } from './side-nav-model'

const ICONS: Record<string, LucideIcon> = {
  inicio: House,
  calendario: CalendarDays,
  citas: CalendarClock,
  clientes: Users,
  cobros: Receipt,
  reportes: ChartColumn,
  mensajes: MessageCircle,
  comisiones: BadgePercent,
  configuracion: Settings,
}

const SALON_HREF = new Set(['inicio', 'calendario', 'clientes', 'cobros'])

export function SideNav({
  more,
  cobros,
  venueCount,
}: {
  more: MoreItem[]
  cobros: boolean
  venueCount: number
}) {
  const pathname = usePathname()
  const venue = useSearchParams().get('salon') ?? 'todos'
  const groups = sideGroups({ more, cobros })
  return (
    <div className="grid gap-4">
      {groups.map((group) => (
        <div key={group.id} className="grid gap-0.5">
          <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">{group.label}</p>
          <ul className="grid gap-0.5">
            {group.links.map((link) => {
              const Icon = ICONS[link.id] ?? House
              const active = sideLinkActive(pathname, link.id, link.href)
              const href = SALON_HREF.has(link.id)
                ? navHref(link.href, venue, venueCount)
                : link.href
              return (
                <li key={link.id}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex min-h-11 items-center gap-2 rounded-control px-3 text-sm',
                      active
                        ? 'bg-primary/15 font-semibold text-primary-on-page'
                        : 'hover:bg-muted',
                    )}
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    <span className="min-w-0 truncate">{link.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

export function SideNavFallback({ cobros }: { cobros: boolean }) {
  const groups = sideGroups({ more: [], cobros })
  return (
    <div className="grid gap-4" aria-hidden="true">
      {groups.map((group) => (
        <div key={group.id} className="grid gap-0.5">
          <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">{group.label}</p>
          {group.links.map((link) => (
            <div key={link.id} className="mx-3 h-11 rounded-control bg-muted/60" />
          ))}
        </div>
      ))}
    </div>
  )
}
