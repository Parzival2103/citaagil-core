import Link from 'next/link'
import { CalendarDays, ChevronLeft } from 'lucide-react'
import { formatShortDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import { instantToLocal, type LocalDate } from '@/lib/time'
import { commissionEntryLabel } from '@/modules/commissions/entry-labels'
import type { CommissionSplit } from '@/modules/commissions/domain/release'
import type { CommissionEntryRow, CommissionPaymentRow } from '@/modules/commissions/queries'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { VoidPaymentSheet } from './void-payment-sheet'

function moneyInputDefault(cents: bigint): string {
  return formatMoney(cents).replace(/^\$/, '')
}

function shortDate(date: LocalDate): string {
  return `${formatShortDate(date)} ${date.slice(0, 4)}`
}

function amountClass(cents: bigint): string {
  return cents < 0n
    ? 'font-semibold tabular-nums text-[var(--danger)]'
    : 'font-semibold tabular-nums'
}

const RELEASE_LABEL = {
  RELEASED: 'Disponible',
  PENDING: 'Por liberar',
  CANCELLED: 'Cancelado · no se paga',
} as const

export function SplitFigures({ available, pending }: CommissionSplit) {
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <p className="text-sm text-muted-foreground">Disponible</p>
      <p className="text-3xl font-semibold tracking-tight text-primary tabular-nums">
        {formatMoney(available)}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        Por liberar <span className="font-semibold tabular-nums">{formatMoney(pending)}</span> · se
        libera el día de cada evento
      </p>
      {available < 0n ? (
        <p className="mt-1 text-sm text-muted-foreground">
          Se descuenta de las siguientes comisiones.
        </p>
      ) : null}
    </div>
  )
}

function groupEntries(entries: CommissionEntryRow[]) {
  const byEvent = new Map<string, CommissionEntryRow[]>()
  for (const e of entries) {
    if (!e.eventId) continue
    const list = byEvent.get(e.eventId) ?? []
    list.push(e)
    byEvent.set(e.eventId, list)
  }
  return [...byEvent.entries()]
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
      {payments.length > 0 ? (
        <section className="rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/10">
          <h2 className="text-base font-semibold">Pagos registrados</h2>
          <ul className="mt-3 grid gap-2">
            {payments.map((p) => {
              const local = instantToLocal(p.paidAt, timeZone)
              const method =
                PAYMENT_METHOD_LABEL[p.method as keyof typeof PAYMENT_METHOD_LABEL] ?? p.method
              const voided = p.status === 'VOIDED'
              return (
                <li
                  key={p.id}
                  className="grid min-h-14 gap-1 rounded-card bg-background px-3 py-2 ring-1 ring-foreground/10"
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span
                      className={
                        voided
                          ? 'min-w-0 font-semibold text-muted-foreground line-through tabular-nums'
                          : 'min-w-0 font-semibold tabular-nums'
                      }
                    >
                      {formatMoney(p.amount)}
                    </span>
                    {voided ? <span className="text-sm text-muted-foreground">Anulado</span> : null}
                    {!voided && showVoidPayments ? (
                      <VoidPaymentSheet
                        paymentId={p.id}
                        label={`${formatMoney(p.amount)} del ${local.date}`}
                      />
                    ) : null}
                  </div>
                  <p className="min-w-0 text-sm text-muted-foreground">
                    {method}
                    <span className="whitespace-nowrap"> · {shortDate(local.date)}</span>
                  </p>
                  {p.note ? (
                    <p className="min-w-0 text-sm text-muted-foreground [overflow-wrap:anywhere]">
                      {p.note}
                    </p>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      <section className="grid gap-3">
        <h2 className="text-base font-semibold">Asientos por evento</h2>
        {groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin asientos en este alcance.</p>
        ) : (
          groups.map(([eventId, rows]) => {
            const head = rows[0]
            const when = head?.eventDate ? shortDate(head.eventDate as LocalDate) : null
            const secondary = [head?.venueName, when].filter(Boolean).join(' · ')
            return (
              <div
                key={eventId}
                className="overflow-hidden rounded-card bg-card shadow-sm ring-1 ring-foreground/10"
              >
                <div className="flex items-start gap-2 bg-muted/50 px-3 py-2.5">
                  <CalendarDays
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold [overflow-wrap:anywhere]">
                      {head?.eventLabel ?? 'Evento'}
                    </h3>
                    {secondary ? (
                      <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                        {secondary}
                      </p>
                    ) : null}
                    {head?.release ? (
                      <p className="text-sm font-semibold">{RELEASE_LABEL[head.release]}</p>
                    ) : null}
                  </div>
                </div>
                <ul className="divide-y divide-border">
                  {rows.map((e) => (
                    <li
                      key={e.id}
                      className="flex items-baseline justify-between gap-3 px-3 py-3 text-sm"
                    >
                      <span className="min-w-0 text-muted-foreground [overflow-wrap:anywhere]">
                        {commissionEntryLabel(e.kind, e.sourceType)}
                      </span>
                      <span className={`shrink-0 whitespace-nowrap ${amountClass(e.amount)}`}>
                        {formatMoney(e.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })
        )}
      </section>
    </div>
  )
}

export function SellerSummary({
  available,
  pending,
  entries,
  payments,
  timeZone,
}: CommissionSplit & {
  entries: CommissionEntryRow[]
  payments: CommissionPaymentRow[]
  timeZone: string
}) {
  const empty = entries.length === 0 && payments.length === 0
  if (empty) {
    return <p className="text-muted-foreground">Aún no tienes comisiones.</p>
  }
  return (
    <div className="grid gap-4">
      <section className="rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/10">
        <SplitFigures available={available} pending={pending} />
      </section>
      <EntriesDetail
        entries={entries}
        payments={payments}
        timeZone={timeZone}
        showVoidPayments={false}
      />
    </div>
  )
}

export function BeneficiaryDetailHeader({ name, backHref }: { name: string; backHref: string }) {
  return (
    <div className="mb-4">
      <Link
        href={backHref}
        className="mb-2 inline-flex min-h-11 items-center gap-1 font-semibold text-primary-on-page"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        Vendedores
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{name}</h1>
    </div>
  )
}

export { moneyInputDefault }
