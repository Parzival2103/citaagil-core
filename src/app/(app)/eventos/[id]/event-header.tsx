import { Amount } from '@/components/ui/amount'
import { Badge } from '@/components/ui/badge'
import { Callout } from '@/components/ui/callout'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page-header'
import type { EventStatus } from '@/generated/prisma/enums'
import { formatLongDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import type { LocalDate } from '@/lib/time'
import { EVENT_STATUS_PAINT } from '@/modules/scheduling/status-paint'
import type { MoneyView } from './payments-tab'
import type { EventDetail } from './event-types'

const STATUS_TONE: Record<EventStatus, 'neutral' | 'info' | 'success' | 'warning' | 'danger'> = {
  DRAFT: 'neutral',
  QUOTED: 'neutral',
  HOLD: 'warning',
  CONFIRMED: 'info',
  COMPLETED: 'success',
  CANCELLED: 'danger',
  EXPIRED: 'warning',
}

export function EventHeader({
  event,
  money,
  showSettle,
  overBase,
  showDepositWarning = true,
}: {
  event: EventDetail
  money: MoneyView
  showSettle: boolean
  overBase: boolean
  /** El aviso de anticipo insuficiente es de Cobros; Starter no lo muestra. */
  showDepositWarning?: boolean
}) {
  const date = event.eventDate as LocalDate
  return (
    <>
      <PageHeader
        title={event.customer.name}
        description={`${formatLongDate(date)} · ${event.venue.name} · ${event.seller.name}`}
        backHref={`/calendario?mes=${date.slice(0, 7)}-01&dia=${date}`}
      />
      <div className="mb-4 grid gap-3">
        <p>
          <Badge tone={STATUS_TONE[event.status]}>{EVENT_STATUS_PAINT[event.status].label}</Badge>
        </p>
        {event.status === 'HOLD' && event.holdExpiresLabel ? (
          <Callout tone="warning">Apartado vence: {event.holdExpiresLabel}</Callout>
        ) : null}
        {event.occupancyLabel ? (
          <p className="text-sm text-muted-foreground">Ocupa el salón: {event.occupancyLabel}</p>
        ) : null}
        <Card className="px-4">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <SummaryItem label="Contratado" value={money.contracted} />
            <SummaryItem label="Cobrado" value={money.collected} />
            <SummaryItem label="Pendiente" value={money.pending} />
            <SummaryItem label="Saldo a favor" value={money.credit} />
          </dl>
        </Card>
        {BigInt(money.inReview) > 0n ? (
          <Callout tone="info">
            En revisión: {formatMoney(BigInt(money.inReview))}. Todavía no cuenta como cobrado ni
            confirma el evento.
          </Callout>
        ) : null}
        {money.apartadoVencidoEnRevision ? (
          <Callout tone="warning">
            Apartado vencido con abono en revisión: un administrador debe aceptarlo o rechazarlo.
          </Callout>
        ) : null}
        {showDepositWarning && money.anticipoInsuficiente && money.minDeposit !== null ? (
          <Callout tone="warning">
            Confirmado sin anticipo completo: faltan{' '}
            {formatMoney(BigInt(money.minDeposit) - BigInt(money.collected))} para el anticipo
            mínimo.
          </Callout>
        ) : null}
        {money.apartadoVencidoConAbono ? (
          <Callout tone="warning">Apartado vencido con abono: decide un administrador.</Callout>
        ) : null}
        {showSettle ? (
          <Callout tone={money.liquidacionVencida ? 'danger' : 'info'}>
            {money.liquidacionVencida
              ? 'Liquidación vencida: era antes del '
              : 'Liquidar antes del '}
            {formatLongDate(money.settleBy as LocalDate)}
          </Callout>
        ) : null}
        {overBase ? (
          <Callout tone="warning">
            Comisión sobre la base: el contratado bajó de lo ya comisionado. Se ajusta con un
            asiento manual (comisiones, V6).
          </Callout>
        ) : null}
      </div>
    </>
  )
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-semibold">
        <Amount value={value} />
      </dd>
    </div>
  )
}
