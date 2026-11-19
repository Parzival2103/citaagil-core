'use client'

import { ReceiptText } from 'lucide-react'
import { formatShortDate } from '@/lib/calendar-format'
import type { LocalDate } from '@/lib/time'
import type { RenderStatusName } from '@/modules/documents/domain/labels'
import { DocumentActions } from './document-actions'

export type ReceiptView = { id: string; folio: string; status: RenderStatusName }
export type DocumentsView = { enabled: boolean; companyName: string; customerPhone: string | null }

/** §7.2: el recibo de un abono. Éxito solo con la respuesta del servidor. */
export function ReceiptChip({
  eventId,
  receipt,
  reversedOn,
  shareText,
  phone,
}: {
  eventId: string
  receipt: ReceiptView
  reversedOn: string | null
  shareText: string
  phone: string | null
}) {
  const heading = reversedOn
    ? `Recibo de pago anulado el ${formatShortDate(reversedOn as LocalDate)} · ${receipt.folio}`
    : `Recibo ${receipt.folio}`
  return (
    <div className="grid gap-2 rounded-card bg-muted/50 p-3">
      <p className="flex items-center gap-2 text-sm font-semibold [overflow-wrap:anywhere]">
        <ReceiptText className="size-4 shrink-0 text-primary-on-page" aria-hidden />
        {heading}
      </p>
      <DocumentActions
        eventId={eventId}
        documentId={receipt.id}
        filename={`Recibo ${receipt.folio}.pdf`}
        status={receipt.status}
        shareText={shareText}
        phone={phone}
      />
    </div>
  )
}
