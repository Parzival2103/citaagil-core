import { cn } from 'cn'
import type { ReactNode } from 'react'

const TONE = {
  info: 'border-info text-info',
  warning: 'border-warning text-warning',
  danger: 'border-danger text-danger',
} as const

export function Callout({
  tone,
  children,
  className,
}: {
  tone: keyof typeof TONE
  children: ReactNode
  className?: string
}) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('rounded-md border px-3 py-2 text-sm', TONE[tone], className)}
    >
      {children}
    </div>
  )
}
