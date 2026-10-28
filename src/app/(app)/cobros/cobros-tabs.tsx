import type { ReactNode } from 'react'
import { SegmentedControl } from '@/components/ui/segmented-control'

export type CobrosTabId = 'movimientos' | 'dia' | 'revisar'

export function CobrosTabs({
  tab,
  reviewCount,
  hrefs,
  action,
  children,
}: {
  tab: CobrosTabId
  reviewCount: number
  hrefs: Record<CobrosTabId, string>
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex min-w-0 items-center gap-2">
        <div className="min-w-0 flex-1">
          <SegmentedControl
            label="Secciones de Cobros"
            appearance="soft"
            stretch
            items={[
              { href: hrefs.movimientos, label: 'Movimientos', active: tab === 'movimientos' },
              { href: hrefs.dia, label: 'Por día', active: tab === 'dia' },
              {
                href: hrefs.revisar,
                label: reviewCount === 1 ? 'Por revisar (1)' : `Por revisar (${reviewCount})`,
                active: tab === 'revisar',
              },
            ]}
          />
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}
