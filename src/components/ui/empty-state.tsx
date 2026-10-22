import type { ReactNode } from 'react'

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="grid max-w-xl gap-3 py-6">
      <h2 className="text-xl font-semibold">{title}</h2>
      {description ? <p className="text-muted-foreground">{description}</p> : null}
      {action}
    </div>
  )
}
