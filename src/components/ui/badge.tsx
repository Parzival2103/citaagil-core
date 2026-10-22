import { cn } from 'cn'

const TONE = {
  neutral: 'border-border text-foreground',
  info: 'border-info text-info',
  success: 'border-success text-success',
  warning: 'border-warning text-warning',
  danger: 'border-danger text-danger',
} as const

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: keyof typeof TONE
  children: string
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex min-h-7 items-center rounded-md border px-2 py-0.5 text-[0.8125rem] font-semibold',
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
