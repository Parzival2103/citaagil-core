import type { ReactNode } from 'react'
import { Sparkles } from 'lucide-react'

/** Vacío ilustrado de una pantalla de Ajustes. El texto sigue siendo el de la regla del producto. */
export function SettingsEmpty({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="rounded-card bg-card px-6 py-10 text-center shadow-sm ring-1 ring-foreground/10">
      <div
        className="relative mx-auto grid size-24 place-items-center text-primary-on-page"
        aria-hidden="true"
      >
        <span className="absolute size-20 rounded-full bg-primary/10" />
        <Sparkles className="absolute top-2 right-4 size-3.5 text-primary-on-page/50" />
        <Sparkles className="absolute bottom-4 left-3 size-2.5 text-primary-on-page/35" />
        {icon}
      </div>
      <p className="mt-4 text-base font-semibold">{title}</p>
      {description ? (
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  )
}
