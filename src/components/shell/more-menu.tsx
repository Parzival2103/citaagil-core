'use client'

import { Menu } from '@base-ui/react/menu'
import Link from 'next/link'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from 'cn'
import type { MoreItem } from './more-items'

/**
 * «Más» como menú flotante anclado a la barra: no cambia de pantalla. Los ítems son enlaces
 * y cierran el menú al navegar. Base UI trae teclado (flechas, Escape) y devuelve el foco al botón.
 */
export function MoreMenu({
  placement,
  items,
  active,
  className,
  children,
}: {
  placement: 'side' | 'bottom'
  items: MoreItem[]
  active: boolean
  className: string
  children: ReactNode
}) {
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-current={active ? 'page' : undefined}
        className={cn(className, 'cursor-pointer', active ? 'font-semibold' : undefined)}
      >
        {children}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side={placement === 'bottom' ? 'top' : 'right'}
          align="end"
          sideOffset={8}
          className="z-50"
        >
          <Menu.Popup
            aria-label="Más opciones"
            className="w-[min(20rem,calc(100vw-1.5rem))] overflow-hidden rounded-lg border border-border-control bg-card py-1 text-card-foreground shadow-lg outline-none"
          >
            {items.map((item) => (
              <Menu.LinkItem
                key={item.href}
                closeOnClick
                render={(props) => {
                  const { role: _menuRole, ...linkProps } = props
                  return (
                    <Link
                      {...(linkProps as ComponentProps<typeof Link>)}
                      href={item.href}
                      role="link"
                    />
                  )
                }}
                className="block min-h-11 px-4 py-2.5 outline-none data-[highlighted]:bg-muted"
              >
                <span className="block font-semibold">{item.label}</span>
                <span className="block text-sm text-muted-foreground">{item.hint}</span>
              </Menu.LinkItem>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
