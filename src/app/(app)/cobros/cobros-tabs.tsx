import type { ReactNode } from 'react'
import { SegmentedControl } from '@/components/ui/segmented-control'

export type CobrosTabId = 'movimientos' | 'dia' | 'revisar'

export function CobrosTabs({
  tab,
  reviewCount,
  hrefs,
  children,
}: {
  tab: CobrosTabId
  reviewCount: number
  hrefs: Record<CobrosTabId, string>
  children: ReactNode
}) {
  return (
    <div className="grid min-w-0 gap-4">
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
      {children}
    </div>
  )
}
