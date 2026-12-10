'use client'

import { useState } from 'react'
import { Paperclip, Plus, ShieldCheck } from 'lucide-react'
import { cn } from 'cn'
import { ProofViewer } from '@/app/(app)/cobros/proof-viewer'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { InlineOrSheet } from '@/components/ui/inline-or-sheet'
import { listStackClass } from '@/components/ui/surface'
import { formatShortDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import type { LocalDate } from '@/lib/time'
import { shareText } from '@/modules/documents/domain/share'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { IconTile, TabSection, detailCardClass } from './detail-section'
import {
  ReceiveGuaranteeForm,
  SettleGuaranteeForm,
  VoidGuaranteeForm,
  VoidSettlementForm,
} from './guarantee-forms'
import {
  guaranteeRowActions,
  guaranteeStateLabel,
  showGuaranteeBlock,
  type GuaranteeBlockView,
  type GuaranteeRowView,
} from './guarantee-rules'
import { ReceiptChip, type DocumentsView } from './receipt-chip'

const day = (date: string) => formatShortDate(date as LocalDate)

const TONE = {
  IN_REVIEW: 'warning',
  HELD: 'neutral',
  RETURNED: 'neutral',
  RETAINED: 'warning',
  REJECTED: 'danger',
  VOIDED: 'danger',
} as const

function GuaranteeItem({
  eventId,
  row,
  view,
  documents,
}: {
  eventId: string
  row: GuaranteeRowView
  view: GuaranteeBlockView
  documents: DocumentsView
}) {
  const amount = formatMoney(BigInt(row.amount))
  const actions = guaranteeRowActions(row, view)
  const settle = {
    eventId,
    guaranteeId: row.id,
    amount: row.amount,
    canBackdate: view.canBackdate,
    today: view.today,
  }
  return (
    <li className={cn(detailCardClass, 'grid gap-3 p-inset')}>
      <div className="flex gap-3">
        <IconTile icon={ShieldCheck} />
        <div className="grid min-w-0 flex-1 gap-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-lg font-semibold whitespace-nowrap tabular-nums">{amount}</p>
            <Badge tone={TONE[row.state]} filled>
              {guaranteeStateLabel(row)}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
            {PAYMENT_METHOD_LABEL[row.method]} · {day(row.receivedOn)} · {row.registeredByName}
            {row.paymentId ? ' · Entró con un abono' : ''}
          </p>
          {row.settlement ? (
            <p className="text-sm [overflow-wrap:anywhere]">
              Resuelta el {day(row.settlement.on)}
              {row.settlement.reason ? ` · Motivo: ${row.settlement.reason}` : ''}
            </p>
          ) : null}
          {row.closed ? (
            <p className="text-sm font-semibold text-destructive [overflow-wrap:anywhere]">
              {guaranteeStateLabel(row)} el {day(row.closed.on)} · Motivo: {row.closed.reason}
            </p>
          ) : null}
          {row.proofKind ? (
            <ProofViewer
              href={`/api/guarantee-proofs/${row.id}`}
              label={`Comprobante de la garantía de ${amount}`}
              kind={row.proofKind === 'PDF' ? 'pdf' : 'image'}
              className="inline-flex min-h-11 items-center gap-1.5 justify-self-start font-semibold text-primary-on-page underline-offset-4 hover:underline"
            >
              <Paperclip className="size-4" aria-hidden />
              Ver comprobante
            </ProofViewer>
          ) : null}
        </div>
      </div>
      {documents.enabled && row.receipt ? (
        <div>
          <ReceiptChip
            eventId={eventId}
            receipt={row.receipt}
            reversedOn={row.state === 'VOIDED' ? (row.closed?.on ?? null) : null}
            shareText={shareText('RECEIPT', row.receipt.folio, documents.companyName, amount)}
            phone={documents.customerPhone}
          />
        </div>
      ) : null}
      {actions.length > 0 ? (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          {actions.includes('return') ? <SettleGuaranteeForm {...settle} retain={false} /> : null}
          {actions.includes('retain') ? <SettleGuaranteeForm {...settle} retain /> : null}
          {actions.includes('void') ? (
            <VoidGuaranteeForm
              eventId={eventId}
              guaranteeId={row.id}
              amount={row.amount}
              linked={row.paymentId !== null}
            />
          ) : null}
          {actions.includes('voidSettlement') && row.settlement ? (
            <VoidSettlementForm eventId={eventId} settlementId={row.settlement.id} />
          ) : null}
        </div>
      ) : null}
    </li>
  )
}

export function GuaranteeBlock({
  eventId,
  view,
  documents,
}: {
  eventId: string
  view: GuaranteeBlockView
  documents: DocumentsView
}) {
  const [open, setOpen] = useState(false)
  if (!showGuaranteeBlock(view)) return null
  return (
    <TabSection
      id="pagos-garantia"
      icon={ShieldCheck}
      title="Garantía de daños"
      action={
        view.canReceive && !open ? (
          <Button type="button" variant="outline" onClick={() => setOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            Recibir garantía
          </Button>
        ) : null
      }
    >
      {view.canReceive ? (
        <InlineOrSheet open={open} onOpenChange={setOpen} title="Recibir garantía">
          <ReceiveGuaranteeForm
            eventId={eventId}
            canBackdate={view.canBackdate}
            today={view.today}
            requireProof={view.requireProof}
            onDone={() => setOpen(false)}
          />
        </InlineOrSheet>
      ) : null}
      {view.rows.length === 0 ? (
        open ? null : (
          <p className="text-muted-foreground">
            Todavía no hay garantía. Es dinero en custodia: no cuenta como cobrado.
          </p>
        )
      ) : (
        <ul className={listStackClass}>
          {view.rows.map((row) => (
            <GuaranteeItem
              key={row.id}
              eventId={eventId}
              row={row}
              view={view}
              documents={documents}
            />
          ))}
        </ul>
      )}
    </TabSection>
  )
}
