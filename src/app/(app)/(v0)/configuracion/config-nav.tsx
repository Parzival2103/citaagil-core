'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { cn } from 'cn'
import type { ConfigItem } from './config-items'

/** Pegada al borde del área que se desplaza. La fila no parte: si no cabe, se mueve a la derecha. */
const navClass =
  'sticky top-0 z-10 -mx-4 flex min-w-0 gap-1 overflow-x-auto border-b border-border bg-background px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8'

function links(items: readonly ConfigItem[], pathname: string | null) {
  return items.map((item) => (
    <Link
      key={item.href}
      href={item.href}
      {...(pathname === item.href ? { 'aria-current': 'page' as const } : {})}
      className={cn(
        'inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-[0.8125rem] whitespace-nowrap sm:text-sm',
        pathname === item.href
          ? 'border-primary-on-page font-semibold text-primary-on-page'
          : 'border-transparent text-muted-foreground',
      )}
    >
      {item.label}
    </Link>
  ))
}

export function ConfigNav({ items }: { items: readonly ConfigItem[] }) {
  const pathname = usePathname()
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = navRef.current
    const current = nav?.querySelector('[aria-current="page"]')
    if (!nav || !(current instanceof HTMLElement)) return
    const left = current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2
    nav.scrollTo({ left: Math.max(0, left) })
  }, [pathname])
  return (
    <nav ref={navRef} aria-label="Configuración" className={navClass}>
      {links(items, pathname)}
    </nav>
  )
}

export function ConfigNavFallback({ items }: { items: readonly ConfigItem[] }) {
  return (
    <nav aria-label="Configuración" className={navClass}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="inline-flex min-h-11 shrink-0 items-center border-b-2 border-transparent px-3 text-[0.8125rem] whitespace-nowrap text-muted-foreground sm:text-sm"
        >
          {item.label}
        </Link>
      ))}
    </nav>
  )
}
