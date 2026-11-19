'use client'

import { useState, type ReactNode } from 'react'
import { Download, RefreshCw, Share } from 'lucide-react'
import { receiptStatusText, type RenderStatusName } from '@/modules/documents/domain/labels'
import { retryRenderAction } from './actions'
import { shareDocument } from './share-document'
import { Button, buttonVariants } from '@/components/ui/button'

/** Estado técnico, Descargar, Compartir y Reintentar de cualquier documento (§7.2, §4.3). */
export function DocumentActions({
  eventId,
  documentId,
  filename,
  status,
  shareText,
  phone,
  prominent = false,
  trailing,
}: {
  eventId: string
  documentId: string
  filename: string
  status: RenderStatusName
  shareText: string
  phone: string | null
  /** Compartir como acción principal y primero (todo documento de la pestaña Documentos). */
  prominent?: boolean
  /** Acción extra al final de la fila (p. ej. Nueva versión del contrato). */
  trailing?: ReactNode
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

  const download = (
    <a
      key="download"
      href={url}
      target="_blank"
      rel="noopener"
      className={buttonVariants({ variant: 'outline' })}
    >
      <Download aria-hidden />
      Descargar
    </a>
  )
  const shareButton = (
    <Button
      key="share"
      variant={prominent ? 'default' : 'outline'}
      type="button"
      onClick={share}
      disabled={busy}
    >
      <Share aria-hidden />
      {busy ? 'Preparando…' : 'Compartir'}
    </Button>
  )

  return (
    <>
      {statusText ? <p className="text-sm text-muted-foreground">{statusText}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {status === 'READY'
          ? prominent
            ? [shareButton, download]
            : [download, shareButton]
          : null}
        {status === 'FAILED' ? (
          <Button variant="outline" type="button" onClick={retry} disabled={busy}>
            <RefreshCw aria-hidden />
            {busy ? 'Reintentando…' : 'Reintentar'}
          </Button>
        ) : null}
        {trailing ? <div className="sm:ml-auto">{trailing}</div> : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </>
  )
}
