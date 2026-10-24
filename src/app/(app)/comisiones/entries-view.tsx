import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { formatMoney } from '@/lib/money'
import { instantToLocal } from '@/lib/time'
import { commissionEntryLabel } from '@/modules/commissions/entry-labels'
import type { CommissionEntryRow, CommissionPaymentRow } from '@/modules/commissions/queries'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { VoidPaymentSheet } from './void-payment-sheet'

function moneyInputDefault(cents: bigint): string {
  return formatMoney(cents).replace(/^\$/, '')
}

function groupEntries(entries: CommissionEntryRow[]) {
  const byEvent = new Map<string | null, CommissionEntryRow[]>()
  for (const e of entries) {
    const key = e.eventId
    const list = byEvent.get(key) ?? []
    list.push(e)
    byEvent.set(key, list)
  }
  return [...byEvent.entries()].sort(([a], [b]) => {
    if (a === null) return 1
    if (b === null) return -1
    return 0
  })
}

export function EntriesDetail({
  entries,
  payments,
  timeZone,
  showVoidPayments,
}: {
  entries: CommissionEntryRow[]
  payments: CommissionPaymentRow[]
  timeZone: string
  showVoidPayments: boolean
}) {
  const groups = groupEntries(entries)

  return (
    <div className="grid gap-6">
      {showVoidPayments && payments.length > 0 ? (
        <section className="grid gap-2">
          <h2 className="text-sm font-medium">Pagos registrados</h2>
          <ul className="divide-y rounded-lg border">
            {payments.map((p) => {
              const local = instantToLocal(p.paidAt, timeZone)
              const method =
                PAYMENT_METHOD_LABEL[p.method as keyof typeof PAYMENT_METHOD_LABEL] ?? p.method
              const voided = p.status === 'VOIDED'
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <p className={voided ? 'text-muted-foreground line-through' : undefined}>
                      {formatMoney(p.amount)} · {method} · {local.date}
                    </p>
                    {p.note ? <p className="text-sm text-muted-foreground">{p.note}</p> : null}
                    {voided ? (
                      <p className="text-sm text-muted-foreground">Anulado</p>
                    ) : null}
                  </div>
                  {!voided && showVoidPayments ? (
                    <VoidPaymentSheet
                      paymentId={p.id}
                      label={`${formatMoney(p.amount)} del ${local.date}`}
                    />
                  ) : null}
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      <section className="grid gap-3">
        <h2 className="text-sm font-medium">Asientos por evento</h2>
        {groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin asientos en este alcance.</p>
        ) : (
          groups.map(([eventId, rows]) => (
            <div key={eventId ?? 'sin-evento'} className="rounded-lg border">
              <div className="border-b bg-muted/40 px-3 py-2">
                {eventId ? (
                  <p className="text-sm font-medium">
                    {rows[0]?.eventLabel ?? 'Evento'} · {rows[0]?.venueName} ·{' '}
                    {rows[0]?.eventDate}
                  </p>
                ) : (
                  <p className="text-sm font-medium">Sin evento</p>
                )}
              </div>
              <ul className="divide-y">
                {rows.map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                  >
                    <span>{commissionEntryLabel(e.kind, e.sourceType)}</span>
                    <span className="tabular-nums font-medium">{formatMoney(e.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </div>
  )
}

export function SellerSummary({
  balance,
  entries,
  payments,
  timeZone,
}: {
  balance: bigint
  entries: CommissionEntryRow[]
  payments: CommissionPaymentRow[]
  timeZone: string
}) {
  const empty = balance === 0n && entries.length === 0 && payments.length === 0
  if (empty) {
    return <p className="text-muted-foreground">Aún no tienes comisiones.</p>
  }
  return (
    <div className="grid gap-4">
      <p className="text-lg font-semibold tabular-nums">Saldo: {formatMoney(balance)}</p>
      <EntriesDetail
        entries={entries}
        payments={payments}
        timeZone={timeZone}
        showVoidPayments={false}
      />
    </div>
  )
}

export function BeneficiaryDetailHeader({
  name,
  balance,
  backHref,
  showBalance,
}: {
  name: string
  balance?: bigint
  backHref: string
  showBalance: boolean
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <Link href={backHref} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
          ← Vendedores
        </Link>
        <h2 className="text-lg font-semibold">{name}</h2>
        {showBalance && balance !== undefined ? (
          <p className="text-muted-foreground tabular-nums">Saldo: {formatMoney(balance)}</p>
        ) : null}
      </div>
    </div>
  )
}

export { moneyInputDefault }
