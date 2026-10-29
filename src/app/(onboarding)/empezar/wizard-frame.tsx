import type { ReactNode } from 'react'
import { cn } from 'cn'
import type { BarSegment } from './wizard-bar'

export function WizardFrame({
  title,
  description,
  bar,
  position,
  total,
  children,
}: {
  title: string
  description: string
  bar: BarSegment[]
  position: number
  total: number
  children: ReactNode
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-6 px-4 pb-32 pt-6">
      <header className="grid gap-3">
        <p className="text-sm font-medium text-muted-foreground">
          Paso {position} de {total}
        </p>
        <ol aria-label="Avance" className="grid auto-cols-fr grid-flow-col gap-1.5">
          {bar.map((segment) => (
            <li
              key={segment.id}
              aria-current={segment.state === 'current' ? 'step' : undefined}
              className={cn(
                'h-1.5 rounded-full',
                segment.state === 'todo' ? 'bg-muted' : 'bg-primary',
              )}
            >
              <span className="sr-only">
                {segment.label}
                {segment.state === 'done' ? ' (hecho)' : segment.state === 'current' ? ' (actual)' : ''}
              </span>
            </li>
          ))}
        </ol>
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </header>
      {children}
    </main>
  )
}
