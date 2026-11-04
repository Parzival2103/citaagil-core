'use client'

import { useEffect, useId, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'

/**
 * Debajo de 1024 px el contenido es una hoja desde abajo; en `lg` se pinta en el lugar del
 * botón, con su título y una X de 44 px. Cerrado no pinta nada: el HTML del servidor y el
 * del cliente coinciden.
 */
export function InlineOrSheet({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  children: ReactNode
}) {
  const [narrow, setNarrow] = useState(false)
  const titleId = useId()

  useEffect(() => {
    const query = window.matchMedia('(max-width: 1023px)')
    const apply = () => setNarrow(query.matches)
    apply()
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [])

  if (!open) return null

  if (narrow) {
    return (
      <Sheet open title={title} onOpenChange={onOpenChange}>
        {children}
      </Sheet>
    )
  }

  return (
    <section
      role="region"
      aria-labelledby={titleId}
      className="rounded-card border border-border bg-card p-4"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <h2 id={titleId} className="text-sm font-semibold">
          {title}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Cerrar"
          onClick={() => onOpenChange(false)}
        >
          <X className="size-5" aria-hidden="true" />
        </Button>
      </div>
      {children}
    </section>
  )
}
