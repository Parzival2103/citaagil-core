'use client'

import { useState, type ReactNode } from 'react'
import { CalendarDays, Clock, Wallet } from 'lucide-react'
import { cn } from 'cn'

const TABS = [
  { id: 'eventos', label: 'Eventos', icon: CalendarDays },
  { id: 'citas', label: 'Citas', icon: Clock },
  { id: 'pagos', label: 'Pagos', icon: Wallet },
] as const

type TabId = (typeof TABS)[number]['id']

/** Una pestaña a la vez: Eventos, Citas o Pagos. */
export function FichaTabs({
  eventos,
  citas,
  pagos,
}: {
  eventos: ReactNode
  citas: ReactNode | null
  pagos: ReactNode
}) {
  const tabs = citas ? TABS : TABS.filter((item) => item.id !== 'citas')
  const [tab, setTab] = useState<TabId>('eventos')
  const panel = tab === 'eventos' ? eventos : tab === 'citas' ? citas : pagos

  return (
    <div className="mt-6">
      <div
        role="tablist"
        aria-label="Historial del cliente"
        className="sticky top-0 z-10 -mx-4 flex border-b border-border bg-background px-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0"
      >
        {tabs.map((item) => {
          const Icon = item.icon
          const selected = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={selected}
              aria-controls={`panel-${item.id}`}
              onClick={() => setTab(item.id)}
              className={cn(
                'inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 border-b-2 border-transparent text-sm text-muted-foreground',
                selected && 'border-primary-on-page font-semibold text-primary-on-page',
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {item.label}
            </button>
          )
        })}
      </div>
      <div
        role="tabpanel"
        id={`panel-${tab}`}
        aria-labelledby={`tab-${tab}`}
        className="mt-4 min-w-0"
      >
        {panel}
      </div>
    </div>
  )
}
