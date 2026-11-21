'use client'

import { useState } from 'react'

const EXPORT_BUTTON =
  'inline-flex min-h-11 items-center text-sm font-semibold text-primary-on-page underline-offset-4 hover:underline disabled:opacity-60'

const GENERIC_ERROR = 'No se pudo descargar el archivo. Intenta de nuevo.'

/** Error con texto apto para mostrarse tal cual en pantalla. */
export class ExportError extends Error {}

/** Todo lo que toca el navegador, para poder probar la lógica sin DOM. */
export type ExportEnv = {
  fetchFile(url: string): Promise<Response>
  canShare(data: ShareData): boolean
  share(data: ShareData): Promise<void>
  save(blob: Blob, filename: string): void
}

export function browserEnv(): ExportEnv {
  return {
    fetchFile: (url) => fetch(url, { credentials: 'same-origin' }),
    canShare: (data) => typeof navigator.canShare === 'function' && navigator.canShare(data),
    share: (data) => navigator.share(data),
    save: (blob, filename) => {
      const href = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = href
      link.download = filename
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(href), 10_000)
    },
  }
}

/** Nombre que fija la ruta en `Content-Disposition`; sin él, el respaldo. */
export function filenameFromDisposition(header: string | null, fallback: string): string {
  const match = header?.match(/filename="([^"]+)"/) ?? header?.match(/filename=([^;]+)/)
  const name = match?.[1]?.trim().replace(/[\\/]/g, '_')
  return name ? name : fallback
}

async function failureMessage(res: Response): Promise<string> {
  const body: unknown = await res.json().catch(() => null)
  if (
    typeof body === 'object' &&
    body !== null &&
    'message' in body &&
    typeof body.message === 'string' &&
    body.message !== ''
  ) {
    return body.message
  }
  if (res.status === 401) return 'Tu sesión terminó. Vuelve a iniciar sesión.'
  return GENERIC_ERROR
}

/**
 * Pide el CSV a la ruta y lo entrega sin navegar nunca: hoja nativa de compartir si admite
 * archivos; si no (o si falla por algo distinto de cancelar), descarga del blob. Cancelar la hoja
 * no es un error. Un error de la ruta se lanza como `ExportError` con su mensaje.
 */
export async function exportReport(
  url: string,
  env: ExportEnv,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  let res: Response
  try {
    res = await env.fetchFile(url)
  } catch {
    throw new ExportError('No se pudo descargar el archivo. Revisa tu conexión.')
  }
  if (!res.ok) throw new ExportError(await failureMessage(res))
  let blob: Blob
  try {
    blob = await res.blob()
  } catch {
    throw new ExportError('No se pudo descargar el archivo. Revisa tu conexión.')
  }
  const slug = url.split('?')[0]?.split('/').pop() || 'reporte'
  const filename = filenameFromDisposition(res.headers.get('Content-Disposition'), `${slug}.csv`)
  const file = new File([blob], filename, { type: 'text/csv' })
  const data: ShareData = { files: [file], title: filename }
  if (env.canShare(data)) {
    try {
      await env.share(data)
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    }
  }
  env.save(file, filename)
  return 'downloaded'
}

/** Exportar CSV de un bloque de Reportes. Nunca navega fuera de la pantalla. */
export function ExportLink({ href, label }: { href: string; label: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run() {
    setError(null)
    setBusy(true)
    try {
      await exportReport(href, browserEnv())
    } catch (caught) {
      setError(caught instanceof ExportError ? caught.message : GENERIC_ERROR)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-w-0">
      <button
        type="button"
        className={EXPORT_BUTTON}
        onClick={run}
        disabled={busy}
        aria-busy={busy}
      >
        {busy ? 'Preparando…' : label}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">
          {error}
        </p>
      ) : null}
    </div>
  )
}
