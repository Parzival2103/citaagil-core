'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { PanelHeader } from '@/components/calendar/panel-header'
import { Sheet } from '@/components/ui/sheet'

/** Alta de cliente: en escritorio empuja la lista; en el teléfono es una hoja desde abajo. */
export function NewCustomerPanel({
  closeHref,
  children,
}: {
  closeHref: string
  children: ReactNode
}) {
  const router = useRouter()
  const [narrow, setNarrow] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(max-width: 1023px)')
    const apply = () => setNarrow(query.matches)
    apply()
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [])

  if (narrow) {
    return (
      <Sheet
        open
        title="Nuevo cliente"
        onOpenChange={(open) => {
          if (!open) router.push(closeHref)
        }}
      >
        {children}
      </Sheet>
    )
  }

  return (
    <aside
      role="dialog"
      aria-labelledby="nuevo-cliente-titulo"
      className="motion-panel hidden border-l border-border pl-5 lg:block"
    >
      <PanelHeader titleId="nuevo-cliente-titulo" title="Nuevo cliente" closeHref={closeHref} />
      {children}
    </aside>
  )
}
