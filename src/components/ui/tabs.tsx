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
  /** `short` se ve en pantallas angostas; el nombre accesible es siempre `label`. */
  tabs: { id: string; label: string; short?: string }[]
  value: string
  onValueChange: (value: string) => void
  children: ReactNode
}) {
  return (
    <TabsPrimitive.Root value={value} onValueChange={onValueChange}>
      <TabsPrimitive.List
        aria-label={label}
        className="sticky top-0 z-10 -mx-4 mb-4 flex border-b border-border bg-background sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0"
      >
        {tabs.map((tab) => (
          <TabsPrimitive.Tab
            key={tab.id}
            value={tab.id}
            {...(tab.short ? { 'aria-label': tab.label } : {})}
            className={cn(
              'inline-flex min-h-11 min-w-0 flex-1 items-center justify-center border-b-2 border-transparent px-1 text-[0.8125rem] whitespace-nowrap sm:flex-none sm:px-3 sm:text-sm',
              'data-selected:border-primary-on-page data-selected:font-semibold data-selected:text-primary-on-page',
            )}
          >
            {tab.short ? (
              <>
                <span className="sm:hidden" aria-hidden="true">
                  {tab.short}
                </span>
                <span className="hidden sm:inline" aria-hidden="true">
                  {tab.label}
                </span>
              </>
            ) : (
              tab.label
            )}
          </TabsPrimitive.Tab>
        ))}
      </TabsPrimitive.List>
      <TabsPrimitive.Panel value={value} className="min-w-0">
        {children}
      </TabsPrimitive.Panel>
    </TabsPrimitive.Root>
  )
}
