'use client'

import { useState } from 'react'
import { receiptStatusText, type RenderStatusName } from '@/modules/documents/domain/labels'
import { retryRenderAction } from './actions'
import { shareDocument } from './share-document'

const actionButton = 'inline-flex min-h-11 items-center border border-border px-3.5'

/** Estado técnico, Descargar, Compartir y Reintentar de cualquier documento (§7.2, §4.3). */
export function DocumentActions({
  eventId,
  documentId,
  filename,
  status,
  shareText,
  phone,
}: {
  eventId: string
  documentId: string
  filename: string
  status: RenderStatusName
  shareText: string
  phone: string | null
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const url = `/api/documents/${documentId}`
  const statusText = receiptStatusText(status)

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
      const result = await retryRenderAction(eventId, documentId)
      if (!result.ok) setError(result.error.message)
    } catch {
      setError('No se pudo reintentar. Revisa tu conexión.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {statusText ? <p className="text-sm text-muted-foreground">{statusText}</p> : null}
      <div className="flex flex-wrap gap-2">
        {status === 'READY' ? (
          <>
            <a href={url} target="_blank" rel="noopener" className={actionButton}>
              Descargar
            </a>
            <button type="button" className={actionButton} onClick={share} disabled={busy}>
              {busy ? 'Preparando…' : 'Compartir'}
            </button>
          </>
        ) : null}
        {status === 'FAILED' ? (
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
    </>
  )
}
