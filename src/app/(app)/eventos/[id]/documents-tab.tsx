'use client'

import { useState } from 'react'
import { formatShortDate } from '@/lib/calendar-format'
import type { LocalDate } from '@/lib/time'
import { shareText } from '@/modules/documents/domain/share'
import type { RenderStatusName } from '@/modules/documents/domain/labels'
import { issueContractAction, issueStatementAction, reissueContractAction } from './actions'
import { DocumentActions } from './document-actions'
import type { DocumentsView } from './receipt-chip'
import { FormError } from '@/components/ui/form-alert'
import { useSubmit } from '../../use-submit'
import { fieldClass, primaryButton } from './form-styles'
import { useRefreshWhile } from './use-refresh-while'

export type DocumentView = {
  id: string
  kind: 'CONTRACT' | 'RECEIPT' | 'STATEMENT'
  folio: string
  status: RenderStatusName
  issuedLabel: string
  reason: string | null
  supersededByFolio: string | null
  reversedOn: string | null
  /** Importe formateado del abono (solo recibos), igual que lo muestra Pagos al compartir. */
  amount: string | null
  version: number | null
}

export type DocumentsTabView = {
  rows: DocumentView[]
  canIssueContract: boolean
  canReissueContract: boolean
  canIssueStatement: boolean
  autoIssueContract: boolean
  eventCancelled: boolean
  currentContractFolio: string | null
}

const TITLE = { CONTRACT: 'Contrato', RECEIPT: 'Recibo', STATEMENT: 'Estado de cuenta' } as const
const secondaryButton = 'inline-flex min-h-11 w-fit items-center border border-border px-3.5'

function DocumentItem({
  eventId,
  doc,
  share,
}: {
  eventId: string
  doc: DocumentView
  share: DocumentsView
}) {
  const heading =
    doc.kind === 'CONTRACT' && doc.version !== null
      ? `Contrato ${doc.folio} · versión ${doc.version}`
      : doc.kind === 'RECEIPT' && doc.reversedOn
        ? `Recibo de pago anulado el ${formatShortDate(doc.reversedOn as LocalDate)} · ${doc.folio}`
        : `${TITLE[doc.kind]} ${doc.folio}`
  return (
    <li className="grid gap-1 border-t border-border py-3">
      <p className="font-semibold" style={{ overflowWrap: 'anywhere' }}>
        {heading}
      </p>
      <p className="text-sm text-muted-foreground">Emitido el {doc.issuedLabel}</p>
      {doc.reason ? (
        <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
          Motivo: {doc.reason}
        </p>
      ) : null}
      {doc.supersededByFolio ? (
        <p className="text-sm font-semibold">Sustituido por {doc.supersededByFolio}</p>
      ) : null}
      <DocumentActions
        eventId={eventId}
        documentId={doc.id}
        filename={`${TITLE[doc.kind]} ${doc.folio}.pdf`}
        status={doc.status}
        shareText={shareText(doc.kind, doc.folio, share.companyName, doc.amount ?? undefined)}
        phone={share.customerPhone}
      />
    </li>
  )
}

function IssueContractForm({ eventId }: { eventId: string }) {
  const { onSubmit, pending, error } = useSubmit((fd) => issueContractAction(eventId, fd), {
    idempotent: true,
  })
  return (
    <form onSubmit={onSubmit} className="mt-2 grid gap-2">
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Emitiendo…' : 'Emitir contrato'}
      </button>
    </form>
  )
}

function ReissueContractForm({ eventId, currentFolio }: { eventId: string; currentFolio: string }) {
  const [open, setOpen] = useState(false)
  const { onSubmit, pending, error } = useSubmit((fd) => reissueContractAction(eventId, fd), {
    idempotent: true,
    onSuccess: () => setOpen(false),
  })
  if (!open) {
    return (
      <button type="button" className={secondaryButton} onClick={() => setOpen(true)}>
        Nueva versión
      </button>
    )
  }
  return (
    <form onSubmit={onSubmit} className="mt-2 grid max-w-md gap-2 border border-border p-3">
      <p className="font-semibold">Nueva versión del contrato</p>
      <p className="text-sm">
        El contrato {currentFolio} queda sustituido; el nuevo tendrá folio nuevo. Los dos se siguen
        pudiendo descargar.
      </p>
      <label className="grid gap-1">
        <span>Motivo de la nueva versión</span>
        <input name="reason" required minLength={3} maxLength={500} className={fieldClass} />
      </label>
      <FormError message={error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? 'Emitiendo…' : 'Emitir nueva versión'}
        </button>
        <button type="button" className="min-h-11 px-3" onClick={() => setOpen(false)}>
          No emitir
        </button>
      </div>
    </form>
  )
}

function IssueStatementForm({ eventId }: { eventId: string }) {
  const { onSubmit, pending, error } = useSubmit((fd) => issueStatementAction(eventId, fd), {
    idempotent: true,
  })
  return (
    <form onSubmit={onSubmit} className="mt-2 grid gap-2">
      <FormError message={error} />
      <button type="submit" className={secondaryButton} disabled={pending}>
        {pending ? 'Generando…' : 'Generar estado de cuenta'}
      </button>
    </form>
  )
}

/** §7.2: contrato (vigente y versiones), estados de cuenta y recibos del evento. */
export function DocumentsTab({
  eventId,
  view,
  share,
}: {
  eventId: string
  view: DocumentsTabView
  share: DocumentsView
}) {
  const contracts = view.rows.filter((d) => d.kind === 'CONTRACT')
  const current = contracts.find((d) => d.supersededByFolio === null) ?? null
  const previous = contracts.filter((d) => d.supersededByFolio !== null).reverse()
  const statements = view.rows.filter((d) => d.kind === 'STATEMENT').reverse()
  const receipts = view.rows.filter((d) => d.kind === 'RECEIPT')
  const waiting = view.rows.some((d) => d.status === 'PENDING' || d.status === 'MISSING')
  const { timedOut, refresh } = useRefreshWhile(waiting)

  return (
    <div className="grid gap-6">
      {view.rows.length === 0 ? (
        <p className="text-muted-foreground">
          {view.canIssueContract
            ? 'Aún no hay documentos. Usa Emitir contrato.'
            : view.autoIssueContract && !view.eventCancelled
              ? 'Aún no hay documentos. El contrato se emite al confirmar el evento.'
              : view.eventCancelled
                ? 'Aún no hay documentos.'
                : 'Aún no hay documentos. Con el evento confirmado, usa Emitir contrato.'}
        </p>
      ) : null}
      {timedOut ? (
        <p className="text-sm">
          Un documento tarda más de lo normal.{' '}
          <button type="button" className="min-h-11 px-2 underline" onClick={refresh}>
            Actualizar
          </button>
        </p>
      ) : null}

      <section>
        <h2 className="text-sm font-semibold">Contrato</h2>
        {current ? (
          <ul>
            <DocumentItem eventId={eventId} doc={current} share={share} />
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">Sin contrato.</p>
        )}
        {view.canIssueContract ? <IssueContractForm eventId={eventId} /> : null}
        {view.canReissueContract && view.currentContractFolio ? (
          <div className="mt-2">
            <ReissueContractForm eventId={eventId} currentFolio={view.currentContractFolio} />
          </div>
        ) : null}
        {previous.length > 0 ? (
          <details className="mt-2">
            <summary className="min-h-11 cursor-pointer py-2">
              Versiones anteriores ({previous.length})
            </summary>
            <ul>
              {previous.map((doc) => (
                <DocumentItem key={doc.id} eventId={eventId} doc={doc} share={share} />
              ))}
            </ul>
          </details>
        ) : null}
      </section>

      <section>
        <h2 className="text-sm font-semibold">Estados de cuenta</h2>
        {statements.length > 0 ? (
          <ul>
            {statements.map((doc) => (
              <DocumentItem key={doc.id} eventId={eventId} doc={doc} share={share} />
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">Sin estados de cuenta.</p>
        )}
        {view.canIssueStatement ? <IssueStatementForm eventId={eventId} /> : null}
      </section>

      <section>
        <h2 className="text-sm font-semibold">Recibos</h2>
        {receipts.length > 0 ? (
          <ul>
            {receipts.map((doc) => (
              <DocumentItem key={doc.id} eventId={eventId} doc={doc} share={share} />
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">Sin recibos.</p>
        )}
      </section>
    </div>
  )
}
