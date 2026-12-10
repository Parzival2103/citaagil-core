import type { ReactNode } from 'react'
import { cn } from 'cn'

const TONE = {
  neutral: 'border-border text-foreground',
  primary: 'border-primary text-primary-on-page',
  info: 'border-info text-info',
  success: 'border-success text-success',
  warning: 'border-warning text-warning',
  danger: 'border-danger text-danger',
} as const

const FILL = {
  neutral: 'border-transparent bg-muted',
  primary: 'border-transparent bg-primary/15 text-primary-on-page',
  info: 'border-transparent bg-info/20',
  success: 'border-transparent bg-success/20',
  warning: 'border-transparent bg-warning/20',
  danger:
    'border-transparent bg-[color-mix(in_oklab,var(--danger)_18%,transparent)] text-[var(--danger)]',
} as const

export function Badge({
  tone = 'neutral',
  filled = false,
  children,
  className,
}: {
  tone?: keyof typeof TONE
  /** Fondo suave del mismo tono, para que el estado se distinga sin depender solo del borde. */
  filled?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex min-h-7 items-center gap-1 rounded-md border px-2 py-0.5 text-[0.8125rem] font-semibold',
        TONE[tone],
        filled && FILL[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
