'use client'

import { useState } from 'react'
import { formatShortDate } from '@/lib/calendar-format'
import type { LocalDate } from '@/lib/time'
import { receiptStatusText, type RenderStatusName } from '@/modules/documents/domain/labels'
import { retryRenderAction } from './actions'
import { shareDocument } from './share-document'

export type ReceiptView = { id: string; folio: string; status: RenderStatusName }
export type DocumentsView = { enabled: boolean; companyName: string; customerPhone: string | null }

const actionButton = 'inline-flex min-h-11 items-center border border-border px-3.5'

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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const url = `/api/documents/${receipt.id}`
  const filename = `Recibo ${receipt.folio}.pdf`
  const status = receiptStatusText(receipt.status)
  const heading = reversedOn
    ? `Recibo de pago anulado el ${formatShortDate(reversedOn as LocalDate)} · ${receipt.folio}`
    : `Recibo ${receipt.folio}`

  async function share() {
    setError(null)
    setBusy(true)
    try {
      await shareDocument({ url, filename, text: shareText, phone })
    } catch {
      setError('No se pudo compartir. Usa Descargar.')
    } finally {
      setBusy(false)
    }
  }

  async function retry() {
    setError(null)
    setBusy(true)
    try {
      const result = await retryRenderAction(eventId, receipt.id)
      if (!result.ok) setError(result.error.message)
    } catch {
      setError('No se pudo reintentar. Revisa tu conexión.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-2 grid gap-1 border-l-2 border-border pl-3">
      <p className="text-sm font-semibold" style={{ overflowWrap: 'anywhere' }}>
        {heading}
      </p>
      {status ? <p className="text-sm text-muted-foreground">{status}</p> : null}
      <div className="flex flex-wrap gap-2">
        {receipt.status === 'READY' ? (
          <>
            <a href={url} target="_blank" rel="noopener" className={actionButton}>
              Descargar
            </a>
            <button type="button" className={actionButton} onClick={share} disabled={busy}>
              {busy ? 'Preparando…' : 'Compartir'}
            </button>
          </>
        ) : null}
        {receipt.status === 'FAILED' ? (
          <button type="button" className={actionButton} onClick={retry} disabled={busy}>
            {busy ? 'Reintentando…' : 'Reintentar'}
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
