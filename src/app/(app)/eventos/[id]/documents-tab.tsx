'use client'

import { useId, useState, type ReactNode } from 'react'
import {
  CalendarDays,
  FileText,
  Files,
  Layers,
  Plus,
  ReceiptText,
  RefreshCw,
  type LucideIcon,
} from 'lucide-react'
import { cn } from 'cn'
import { formatShortDate } from '@/lib/calendar-format'
import type { LocalDate } from '@/lib/time'
import { shareText } from '@/modules/documents/domain/share'
import type { RenderStatusName } from '@/modules/documents/domain/labels'
import { issueContractAction, issueStatementAction, reissueContractAction } from './actions'
import { DocumentActions } from './document-actions'
import type { DocumentsView } from './receipt-chip'
import { FormError } from '@/components/ui/form-alert'
import { ConfirmDialog } from '@/components/ui/floating-dialog'
import { useToast } from '@/components/toast'
import { useSubmit } from '../../use-submit'
import { useRefreshWhile } from './use-refresh-while'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Field, controlClass } from '@/components/ui/field'
import { IllustratedEmpty } from '@/components/ui/illustrated-empty'
import { listStackClass } from '@/components/ui/surface'
import { IconTile, TabIntro, TabSection, detailCardClass } from './detail-section'

export type DocumentView = {
  id: string
  kind: 'CONTRACT' | 'RECEIPT' | 'STATEMENT'
  folio: string
  status: RenderStatusName
  issuedLabel: string
  reason: string | null
  supersededByFolio: string | null
  reversedOn: string | null
  /** El recibo es de una garantía de daños recibida sola. */
  guarantee?: boolean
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
const ICON: Record<DocumentView['kind'], LucideIcon> = {
  CONTRACT: FileText,
  RECEIPT: ReceiptText,
  STATEMENT: Layers,
}

function IssuedLine({ label }: { label: string }) {
  return (
    <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
      <CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="[overflow-wrap:anywhere]">Emitido el {label}</span>
    </p>
  )
}

function DocActions({
  eventId,
  doc,
  share,
  prominent,
  trailing,
}: {
  eventId: string
  doc: DocumentView
  share: DocumentsView
  prominent: boolean
  trailing?: ReactNode
}) {
  return (
    <DocumentActions
      eventId={eventId}
      documentId={doc.id}
      filename={`${TITLE[doc.kind]} ${doc.folio}.pdf`}
      status={doc.status}
      shareText={shareText(doc.kind, doc.folio, share.companyName, doc.amount ?? undefined)}
      phone={share.customerPhone}
      prominent={prominent}
      trailing={trailing}
    />
  )
}

/** Fila de un documento: recibo, estado de cuenta o versión anterior del contrato. */
function DocumentRow({
  eventId,
  doc,
  share,
}: {
  eventId: string
  doc: DocumentView
  share: DocumentsView
}) {
  // Lo histórico (sustituido o anulado) baja de tono en el ícono, pero conserva los mismos botones
  // que el vigente: Compartir (principal) y Descargar.
  const historic = doc.supersededByFolio !== null || doc.reversedOn !== null
  return (
    <li className={cn(detailCardClass, 'flex gap-3 p-inset')}>
      <IconTile
        icon={ICON[doc.kind]}
        className={historic ? 'bg-muted text-muted-foreground' : ''}
      />
      <div className="grid min-w-0 flex-1 gap-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="font-semibold [overflow-wrap:anywhere]">
            {doc.guarantee
              ? `Recibo de garantía de daños${doc.reversedOn ? ` anulada el ${formatShortDate(doc.reversedOn as LocalDate)} ·` : ''} ${doc.folio}`
              : doc.kind === 'RECEIPT' && doc.reversedOn
                ? `Recibo de pago anulado el ${formatShortDate(doc.reversedOn as LocalDate)} · ${doc.folio}`
                : `${TITLE[doc.kind]} ${doc.folio}`}
          </p>
          {doc.kind === 'CONTRACT' && doc.version !== null ? (
            <Badge tone="neutral" filled>
              Versión {doc.version}
            </Badge>
          ) : null}
        </div>
        {doc.supersededByFolio ? (
          <p className="text-sm font-semibold">Sustituido por {doc.supersededByFolio}</p>
        ) : null}
        <IssuedLine label={doc.issuedLabel} />
        {doc.reason ? (
          <p className="text-sm [overflow-wrap:anywhere]">Motivo: {doc.reason}</p>
        ) : null}
        <div className="mt-1 grid gap-1.5">
          <DocActions eventId={eventId} doc={doc} share={share} prominent />
        </div>
      </div>
    </li>
  )
}

/** Tarjeta destacada del contrato vigente, con Nueva versión en la misma fila de acciones. */
function CurrentContractCard({
  eventId,
  doc,
  share,
  canReissue,
}: {
  eventId: string
  doc: DocumentView
  share: DocumentsView
  canReissue: boolean
}) {
  const [reissueOpen, setReissueOpen] = useState(false)
  const titleId = useId()
  return (
    <article
      aria-labelledby={titleId}
      className={cn(detailCardClass, 'flex items-start gap-3 p-inset sm:p-card')}
    >
      <IconTile icon={FileText} className="size-12 sm:size-14" />
      <div className="grid min-w-0 flex-1 gap-1.5">
        <Badge tone="primary" filled className="justify-self-start">
          Contrato vigente
        </Badge>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 id={titleId} className="text-lg font-semibold [overflow-wrap:anywhere]">
            Contrato {doc.folio}
          </h3>
          {doc.version !== null ? (
            <Badge tone="primary" filled>
              Versión {doc.version}
            </Badge>
          ) : null}
        </div>
        <IssuedLine label={doc.issuedLabel} />
        {doc.reason ? (
          <p className="text-sm [overflow-wrap:anywhere]">Motivo: {doc.reason}</p>
        ) : null}
        <div className="mt-1 grid gap-1.5">
          <DocActions
            eventId={eventId}
            doc={doc}
            share={share}
            prominent
            trailing={
              canReissue ? (
                <Button variant="secondary" type="button" onClick={() => setReissueOpen(true)}>
                  <RefreshCw aria-hidden />
                  Nueva versión
                </Button>
              ) : null
            }
          />
        </div>
      </div>
      {canReissue ? (
        <ReissueContractDialog
          eventId={eventId}
          currentFolio={doc.folio}
          open={reissueOpen}
          onOpenChange={setReissueOpen}
        />
      ) : null}
    </article>
  )
}

function IssueContractForm({ eventId }: { eventId: string }) {
  const { onSubmit, pending, error } = useSubmit((fd) => issueContractAction(eventId, fd), {
    idempotent: true,
  })
  return (
    <form onSubmit={onSubmit} className="grid justify-items-center gap-2">
      <FormError message={error} />
      <Button loading={pending} type="submit">
        {pending ? null : <Plus aria-hidden />}
        {pending ? 'Emitiendo…' : 'Emitir contrato'}
      </Button>
    </form>
  )
}

function ReissueContractDialog({
  eventId,
  currentFolio,
  open,
  onOpenChange,
}: {
  eventId: string
  currentFolio: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const toast = useToast()
  const { onSubmit, pending, error, clearError } = useSubmit(
    (fd) => reissueContractAction(eventId, fd),
    {
      idempotent: true,
      onSuccess: () => {
        onOpenChange(false)
        toast('Nueva versión emitida')
      },
    },
  )
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        // Un error de un intento anterior no debe reaparecer al volver a abrir la ventana.
        if (next) clearError()
        onOpenChange(next)
      }}
      title="Nueva versión del contrato"
      description={`El contrato ${currentFolio} queda sustituido; el nuevo tendrá folio nuevo. Los dos se siguen pudiendo descargar.`}
      confirmLabel="Emitir nueva versión"
      pendingLabel="Emitiendo…"
      cancelLabel="No emitir"
      pending={pending}
      error={error}
      onSubmit={onSubmit}
    >
      <Field label="Motivo de la nueva versión" htmlFor="docum-1">
        <input name="reason" required minLength={3} maxLength={500} className={controlClass} />
      </Field>
    </ConfirmDialog>
  )
}

function IssueStatementForm({ eventId, primary }: { eventId: string; primary: boolean }) {
  const { onSubmit, pending, error } = useSubmit((fd) => issueStatementAction(eventId, fd), {
    idempotent: true,
  })
  return (
    <form
      onSubmit={onSubmit}
      className={cn('grid gap-2', primary ? 'justify-items-center' : 'justify-items-start')}
    >
      <FormError message={error} />
      <Button variant={primary ? 'default' : 'outline'} loading={pending} type="submit">
        {pending ? null : <Plus aria-hidden />}
        {pending ? 'Generando…' : 'Generar estado de cuenta'}
      </Button>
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

  const noContractText = view.canIssueContract
    ? 'Emite el contrato para compartirlo con el cliente.'
    : view.autoIssueContract && !view.eventCancelled
      ? 'El contrato se emite al confirmar el evento.'
      : view.eventCancelled
        ? 'Este evento no tiene contrato.'
        : 'Con el evento confirmado, podrás emitir el contrato.'

  return (
    <div className="grid gap-6">
      <TabIntro
        icon={Files}
        title="Documentos"
        description="Contratos, estados de cuenta y recibos del evento."
      />

      {timedOut ? (
        <Callout tone="info" className="flex flex-wrap items-center gap-x-2">
          Un documento tarda más de lo normal.
          <Button variant="link" type="button" onClick={refresh}>
            Actualizar
          </Button>
        </Callout>
      ) : null}

      <section aria-label="Contrato" className="grid content-start gap-3">
        {current ? (
          <CurrentContractCard
            eventId={eventId}
            doc={current}
            share={share}
            canReissue={view.canReissueContract && view.currentContractFolio !== null}
          />
        ) : (
          <IllustratedEmpty
            compact
            icon={<FileText className="relative size-7" />}
            title="Sin contrato"
            description={noContractText}
            action={view.canIssueContract ? <IssueContractForm eventId={eventId} /> : undefined}
          />
        )}
        {previous.length > 0 ? (
          <details className="group">
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">
              Versiones anteriores ({previous.length})
            </summary>
            <ul className={listStackClass}>
              {previous.map((doc) => (
                <DocumentRow key={doc.id} eventId={eventId} doc={doc} share={share} />
              ))}
            </ul>
          </details>
        ) : null}
      </section>

      <TabSection id="docs-estados" icon={Layers} title="Estados de cuenta">
        {statements.length > 0 ? (
          <>
            <ul className={listStackClass}>
              {statements.map((doc) => (
                <DocumentRow key={doc.id} eventId={eventId} doc={doc} share={share} />
              ))}
            </ul>
            {view.canIssueStatement ? (
              <IssueStatementForm eventId={eventId} primary={false} />
            ) : null}
          </>
        ) : (
          <IllustratedEmpty
            compact
            icon={<Layers className="relative size-7" />}
            title="Sin estados de cuenta"
            description="Aún no se han generado estados de cuenta para este evento."
            action={
              view.canIssueStatement ? <IssueStatementForm eventId={eventId} primary /> : undefined
            }
          />
        )}
      </TabSection>

      <TabSection id="docs-recibos" icon={ReceiptText} title="Recibos">
        {receipts.length > 0 ? (
          <ul className={listStackClass}>
            {receipts.map((doc) => (
              <DocumentRow key={doc.id} eventId={eventId} doc={doc} share={share} />
            ))}
          </ul>
        ) : (
          <IllustratedEmpty
            compact
            icon={<ReceiptText className="relative size-7" />}
            title="Sin recibos"
            description="Cada abono registrado genera su recibo aquí."
          />
        )}
      </TabSection>
    </div>
  )
}
