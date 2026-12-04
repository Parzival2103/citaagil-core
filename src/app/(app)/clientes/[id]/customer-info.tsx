'use client'

import { useId, useState } from 'react'
import { hasPhone, NO_PHONE_LABEL } from '@/lib/phone-mx'
import type { ReactNode } from 'react'
import { Pencil } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { SheetOrDialog } from '@/components/ui/sheet-or-dialog'
import { CustomerEditForm } from '../customer-edit-form'
import { STAGE_LABEL, STAGE_TONE } from '../customers-table'

export function CustomerInfo({
  customer,
  canEdit,
}: {
  canEdit: boolean
  customer: {
    id: string
    name: string
    phone: string
    email: string | null
    origin: string | null
    notes: string | null
    pipelineStage: string
  }
}) {
  const [editing, setEditing] = useState(false)
  const titleId = useId()

  const stage = STAGE_LABEL[customer.pipelineStage] ?? customer.pipelineStage
  const tone = STAGE_TONE[customer.pipelineStage as keyof typeof STAGE_TONE] ?? 'neutral'
  const rows: [string, ReactNode][] = [
    ['Nombre', customer.name],
    [
      'Teléfono',
      hasPhone(customer.phone) ? (
        customer.phone
      ) : (
        <span className="text-muted-foreground italic">{NO_PHONE_LABEL}</span>
      ),
    ],
    ['Origen', customer.origin?.trim() || '—'],
    ['Notas', customer.notes?.trim() || '—'],
  ]

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/10"
    >
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-base font-semibold">
          Información del cliente
        </h2>
        {canEdit ? (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setEditing(true)}
            className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary-on-page"
          >
            <Pencil className="size-4" aria-hidden="true" />
            Editar
          </button>
        ) : null}
      </div>
      <dl>
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex items-baseline justify-between gap-4 border-b border-border py-2.5"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 py-2.5">
          <dt className="text-muted-foreground">Etapa</dt>
          <dd>
            <Badge tone={tone} filled>
              <span className="size-2 rounded-full bg-current" aria-hidden="true" />
              {stage}
            </Badge>
          </dd>
        </div>
      </dl>
      {canEdit ? (
        <SheetOrDialog open={editing} onOpenChange={setEditing} title="Editar cliente">
          <CustomerEditForm
            key={customer.id}
            customer={customer}
            onSaved={() => setEditing(false)}
          />
        </SheetOrDialog>
      ) : null}
    </section>
  )
}
