'use client'

import { Tabs as TabsPrimitive } from '@base-ui/react/tabs'
import type { ReactNode } from 'react'
import { cn } from 'cn'

export function Tabs({
  label,
  tabs,
  value,
  onValueChange,
  children,
}: {
  label: string
  tabs: { id: string; label: string }[]
  value: string
  onValueChange: (value: string) => void
  children: ReactNode
}) {
  return (
    <TabsPrimitive.Root value={value} onValueChange={onValueChange}>
      <TabsPrimitive.List
        aria-label={label}
        className="mb-4 flex flex-wrap gap-1 border-b border-border"
      >
        {tabs.map((tab) => (
          <TabsPrimitive.Tab
            key={tab.id}
            value={tab.id}
            className={cn(
              'inline-flex min-h-11 items-center border-b-2 border-transparent px-3 text-sm',
              'data-selected:border-primary-on-page data-selected:font-semibold data-selected:text-primary-on-page',
            )}
          >
            {tab.label}
          </TabsPrimitive.Tab>
        ))}
      </TabsPrimitive.List>
      <TabsPrimitive.Panel value={value} className="min-w-0">
        {children}
      </TabsPrimitive.Panel>
    </TabsPrimitive.Root>
  )
}
