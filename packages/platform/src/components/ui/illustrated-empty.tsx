import type { ReactNode } from 'react'
import { Sparkles } from 'lucide-react'
import { cn } from 'cn'

/** Vacío ilustrado: icono en el acento primario, título y, si hace falta, una acción. */
export function IllustratedEmpty({
  icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon: ReactNode
  title: string
  description?: string
  action?: ReactNode
  /** Versión baja para varias secciones vacías en la misma pantalla. */
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        'rounded-card bg-card text-center shadow-sm ring-1 ring-foreground/10',
        compact ? 'px-inset py-6 sm:px-6' : 'px-6 py-10',
      )}
    >
      <div
        className={cn(
          'relative mx-auto grid place-items-center text-primary-on-page',
          compact ? 'size-16' : 'size-24',
        )}
        aria-hidden="true"
      >
        <span
          className={cn('absolute rounded-full bg-primary/10', compact ? 'size-14' : 'size-20')}
        />
        <Sparkles
          className={cn(
            'absolute size-3.5 text-primary-on-page/50',
            compact ? 'top-0 right-1' : 'top-2 right-4',
          )}
        />
        <Sparkles
          className={cn(
            'absolute size-2.5 text-primary-on-page/35',
            compact ? 'bottom-1 left-0' : 'bottom-4 left-3',
          )}
        />
        {icon}
      </div>
      <p className={cn('text-base font-semibold', compact ? 'mt-2' : 'mt-4')}>{title}</p>
      {description ? (
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? (
        <div className={cn('flex justify-center', compact ? 'mt-4' : 'mt-5')}>{action}</div>
      ) : null}
    </div>
  )
}
