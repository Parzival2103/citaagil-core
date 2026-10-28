'use client'

import { Menu } from '@base-ui/react/menu'
import {
  BadgePercent,
  CalendarClock,
  ChartColumn,
  MessageCircle,
  Settings,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { cn } from 'cn'
import type { MoreItem, MoreItemId } from './more-items'

const ICONS: Record<MoreItemId, LucideIcon> = {
  citas: CalendarClock,
  reportes: ChartColumn,
  mensajes: MessageCircle,
  comisiones: BadgePercent,
  configuracion: Settings,
}

function itemActive(pathname: string, href: string): boolean {
  if (href.startsWith('/configuracion')) return pathname.startsWith('/configuracion')
  const path = href.split('?')[0] ?? href
  return pathname === path || pathname.startsWith(`${path}/`)
}

/**
 * «Más» en la barra inferior. Una línea por destino, anclado al botón.
 * En escritorio estos destinos viven en la barra lateral, no en este menú.
 */
export function MoreMenu({
  items,
  active,
  className,
  children,
}: {
  items: MoreItem[]
  active: boolean
  className: string
  children: ReactNode
}) {
  const pathname = usePathname()
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-current={active ? 'page' : undefined}
        className={cn(
          className,
          'cursor-pointer',
          'data-popup-open:border-primary-on-page data-popup-open:bg-primary/10 data-popup-open:font-semibold data-popup-open:text-primary-on-page',
          active ? 'font-semibold' : undefined,
        )}
      >
        {children}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side="top"
          align="end"
          sideOffset={8}
          collisionPadding={8}
          className="z-50"
        >
          <Menu.Popup
            aria-label="Más opciones"
            className="w-max max-w-[min(18rem,calc(100vw-1rem))] min-w-44 overflow-hidden rounded-lg border border-border-control bg-card py-1 text-card-foreground shadow-lg outline-none"
          >
            {items.map((item) => {
              const Icon = ICONS[item.id]
              const current = itemActive(pathname, item.href)
              return (
                <Menu.LinkItem
                  key={item.href}
                  closeOnClick
                  render={<Link href={item.href} aria-current={current ? 'page' : undefined} />}
                  className={cn(
                    'flex min-h-11 items-center gap-3 px-3 text-sm outline-none data-highlighted:bg-muted',
                    current && 'bg-primary/10 font-semibold text-primary-on-page',
                  )}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  <span>{item.label}</span>
                </Menu.LinkItem>
              )
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
