'use client'

import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { OnboardingChecklist } from '@/components/onboarding/checklist'
import type { ChecklistRow } from '@/modules/onboarding/links'
import { cn } from 'cn'

export function OnboardingStrip({
  rows,
  doneCount,
  total,
  nextLabel,
}: {
  rows: ChecklistRow[]
  doneCount: number
  total: number
  nextLabel: string | null
}) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  return (
    <section
      aria-label="Primeros pasos"
      className="mb-section rounded-card bg-card shadow-sm ring-1 ring-foreground/10"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-14 w-full items-center gap-3 px-4 text-left"
      >
        <span className="grid min-w-0 flex-1">
          <span className="text-sm font-semibold">
            Primeros pasos · {doneCount} de {total}
          </span>
          {nextLabel ? (
            <span className="truncate text-sm text-muted-foreground">Sigue: {nextLabel}</span>
          ) : null}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-5 shrink-0 transition-transform motion-reduce:transition-none',
            open && 'rotate-180',
          )}
        />
      </button>
      <div id={panelId} hidden={!open} className="border-t border-border">
        <OnboardingChecklist rows={rows} />
      </div>
    </section>
  )
}
