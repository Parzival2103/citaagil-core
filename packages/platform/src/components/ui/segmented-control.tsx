'use client'

import type { MouseEvent, ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { cn } from 'cn'

const SLIDER_MS = 420

function plainClick(event: MouseEvent<HTMLElement>): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

export function SegmentedControl({
  label,
  items,
  appearance = 'outline',
  toggle = false,
  stretch = false,
}: {
  label: string
  items: { href: string; label: string; active: boolean; icon?: ReactNode }[]
  /** `soft`: carril con indicador que se desliza. `outline` no cambia. */
  appearance?: 'outline' | 'soft'
  /** Con dos opciones, cualquier pulsación cambia a la contraria. */
  toggle?: boolean
  /** El carril ocupa todo el ancho. Útil cuando hay tres opciones. */
  stretch?: boolean
}) {
  const soft = appearance === 'soft'
  const router = useRouter()
  const toggling = toggle && items.length === 2
  const selected = Math.max(
    0,
    items.findIndex((item) => item.active),
  )
  const [pending, setPending] = useState<number | null>(null)
  const index = pending !== null && pending !== selected ? pending : selected
  const frame = useRef<number | null>(null)
  const switchTo = toggling ? (selected === 0 ? 1 : 0) : null

  useEffect(() => {
    return () => {
      if (frame.current !== null) window.cancelAnimationFrame(frame.current)
    }
  }, [])

  function cancelFrame() {
    if (frame.current === null) return
    window.cancelAnimationFrame(frame.current)
    frame.current = null
  }

  function go(event: MouseEvent<HTMLAnchorElement>, itemIndex: number, href: string) {
    if (!soft) return
    if (toggling) {
      if (plainClick(event)) event.preventDefault()
      return
    }
    if (itemIndex === index || !plainClick(event)) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) return
    event.preventDefault()
    setPending(itemIndex)
    window.setTimeout(() => router.push(href), SLIDER_MS)
  }

  function onTrack(event: MouseEvent<HTMLUListElement>) {
    if (!toggling || !plainClick(event)) return
    const targetIndex = index === 0 ? 1 : 0
    const href = items[targetIndex]?.href
    if (!href) return
    event.preventDefault()
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      if (targetIndex !== selected) router.push(href)
      return
    }
    cancelFrame()
    setPending(targetIndex)
    if (targetIndex === selected) return
    frame.current = window.requestAnimationFrame(() => {
      frame.current = window.requestAnimationFrame(() => {
        frame.current = null
        router.push(href, { transitionTypes: ['calendar-swap'] })
      })
    })
  }

  return (
    <nav aria-label={label} className={stretch ? 'block min-w-0 max-w-full' : undefined}>
      <ul
        onClick={onTrack}
        style={soft && !stretch ? { gridAutoFlow: 'column', gridAutoColumns: '1fr' } : undefined}
        className={cn(
          'relative',
          stretch && 'flex w-full min-w-0 max-w-full',
          soft
            ? cn('gap-0 rounded-card bg-muted p-1.5', stretch ? 'flex' : 'inline-grid')
            : 'inline-flex flex-wrap gap-0.5 rounded-control border border-border-control p-0.5',
        )}
      >
        {soft ? (
          <span aria-hidden="true" className="pointer-events-none absolute inset-1.5">
            <span
              className="absolute inset-y-0 left-0 rounded-control bg-primary shadow-sm motion-reduce:transition-none"
              style={{
                width: `${100 / items.length}%`,
                transform: `translateX(${index * 100}%)`,
                transition: 'transform var(--motion-reveal) var(--motion-ease)',
              }}
            />
          </span>
        ) : null}
        {items.map((item, itemIndex) => (
          <li key={item.label} className={soft && stretch ? 'min-w-0 flex-1' : undefined}>
            <Link
              href={switchTo === null ? item.href : items[switchTo]!.href}
              aria-current={item.active ? 'true' : undefined}
              onClick={(event) => go(event, itemIndex, item.href)}
              className={cn(
                'relative inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-control text-center leading-tight [&_svg]:size-4',
                stretch ? 'min-w-0 px-2 whitespace-normal' : 'px-4',
                soft
                  ? index === itemIndex
                    ? 'font-semibold text-primary-foreground'
                    : 'text-foreground hover:text-foreground'
                  : item.active
                    ? 'bg-primary font-semibold text-primary-foreground'
                    : 'hover:bg-muted',
              )}
            >
              {item.icon}
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
