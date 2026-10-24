import type { ReactNode } from 'react'
import Link from 'next/link'
import { cn } from 'cn'

export function SegmentedControl({
  label,
  items,
  appearance = 'outline',
}: {
  label: string
  items: { href: string; label: string; active: boolean; icon?: ReactNode }[]
  /** `soft`: carril de nivel 2 (fondo muted) y segmento activo elevado. `outline` no cambia. */
  appearance?: 'outline' | 'soft'
}) {
  const soft = appearance === 'soft'
  return (
    <nav aria-label={label}>
      <ul
        className={cn(
          'inline-flex gap-0.5 p-0.5',
          soft
            ? 'rounded-card bg-muted p-tight'
            : 'flex-wrap rounded-control border border-border-control',
        )}
      >
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.active ? 'true' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center gap-1.5 rounded-control px-3 [&_svg]:size-4',
                item.active
                  ? cn('bg-primary font-semibold text-primary-foreground', soft && 'shadow-sm')
                  : soft
                    ? 'hover:bg-card'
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
