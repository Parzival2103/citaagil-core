'use client'

import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
import { Tabs } from '@/components/ui/tabs'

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
  const router = useRouter()
  const tabs = [
    { id: 'movimientos', label: 'Movimientos' },
    { id: 'dia', label: 'Por día' },
    { id: 'revisar', label: `Por revisar (${reviewCount})` },
  ]
  return (
    <Tabs
      label="Secciones de Cobros"
      tabs={tabs}
      value={tab}
      onValueChange={(next) => router.push(hrefs[next as CobrosTabId])}
    >
      {children}
    </Tabs>
  )
}
