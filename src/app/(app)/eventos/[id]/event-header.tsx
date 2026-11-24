import Link from 'next/link'
import {
  Calendar,
  ChevronLeft,
  CircleAlert,
  Clock,
  DollarSign,
  FileText,
  MapPin,
  Scale,
  UserRound,
} from 'lucide-react'
import { Amount } from '@/components/ui/amount'
import { Badge } from '@/components/ui/badge'
import { DateMark } from '@/components/ui/date-mark'
import type { EventStatus } from '@/generated/prisma/enums'
import { formatEventSchedule, formatLongDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import type { LocalDate } from '@/lib/time'
import { EVENT_STATUS_PAINT } from '@/modules/scheduling/status-paint'
import { cn } from 'cn'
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

const FIGURES = [
  {
    key: 'contracted',
    label: 'Contratado',
    icon: FileText,
    mark: 'bg-primary/15 text-primary-on-page',
  },
  {
    key: 'collected',
    label: 'Cobrado',
    icon: DollarSign,
    mark: 'bg-success/20 text-success',
  },
  {
    key: 'pending',
    label: 'Pendiente',
    icon: Clock,
    mark: 'bg-warning/25 text-warning',
  },
  {
    key: 'credit',
    label: 'Saldo a favor',
    icon: Scale,
    mark: 'bg-[color-mix(in_srgb,var(--lilac)_32%,transparent)] text-[var(--lilac)]',
  },
] as const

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
  const backHref = `/calendario?mes=${date.slice(0, 7)}-01&dia=${date}`
  // Solo en «Por horario» y mientras el evento ocupa el salón. Es el horario del evento
  // (sin montaje ni limpieza); un salón de día completo no lo necesita.
  const occupancyText =
    event.occupies &&
    event.venue.occupancyMode === 'TIME_RANGE' &&
    event.startLocal &&
    event.endLocal
      ? formatEventSchedule(date, event.startLocal, event.endLocal, event.endsNextDay)
      : null
  return (
    <div className="mb-4 grid gap-3">
      <Link
        href={backHref}
        className="inline-flex min-h-11 w-fit items-center gap-1 font-semibold text-primary-on-page"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        Volver
      </Link>
      <section className="flex items-start gap-3 rounded-card bg-card px-3 py-3 shadow-sm ring-1 ring-foreground/10">
        <DateMark date={date} className="h-[5.25rem] w-16" />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold leading-tight tracking-tight [overflow-wrap:anywhere]">
            {event.customer.name}
          </h1>
          <p className="mt-1.5 flex items-start gap-1.5 text-sm text-muted-foreground">
            <Calendar
              className="mt-0.5 size-3.5 shrink-0 text-primary-on-page"
              aria-hidden="true"
            />
            <span>{formatLongDate(date)}</span>
          </p>
          <p className="mt-0.5 flex items-start gap-1.5 text-sm text-muted-foreground">
            <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary-on-page" aria-hidden="true" />
            <span className="[overflow-wrap:anywhere]">{event.venue.name}</span>
          </p>
          <p className="mt-0.5 flex items-start gap-1.5 text-sm text-muted-foreground">
            <UserRound
              className="mt-0.5 size-3.5 shrink-0 text-primary-on-page"
              aria-hidden="true"
            />
            <span className="[overflow-wrap:anywhere]">{event.seller.name}</span>
          </p>
          <p className="mt-2">
            <Badge tone={STATUS_TONE[event.status]} filled className="rounded-full">
              <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
              {EVENT_STATUS_PAINT[event.status].label}
            </Badge>
          </p>
        </div>
      </section>
      <section className="grid grid-cols-2 overflow-hidden rounded-card bg-card shadow-sm ring-1 ring-foreground/10">
        {FIGURES.map((figure, index) => {
          const Icon = figure.icon
          return (
            <div
              key={figure.key}
              className={cn(
                'flex min-w-0 items-center gap-3 px-3 py-3',
                index % 2 === 0 && 'border-r border-border',
                index < 2 && 'border-b border-border',
              )}
            >
              <span
                className={cn('grid size-10 shrink-0 place-items-center rounded-full', figure.mark)}
                aria-hidden="true"
              >
                <Icon className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm text-muted-foreground">{figure.label}</span>
                <span className="block text-base font-semibold leading-tight">
                  <Amount value={money[figure.key]} />
                </span>
              </span>
            </div>
          )
        })}
      </section>
      {occupancyText ? (
        <p className="flex items-start gap-2 rounded-card bg-muted px-3 py-3 text-sm text-muted-foreground">
          <Calendar className="mt-0.5 size-4 shrink-0 text-primary-on-page" aria-hidden="true" />
          <span className="[overflow-wrap:anywhere]">{`Ocupa el salón: ${occupancyText}`}</span>
        </p>
      ) : null}
      {event.status === 'HOLD' && event.holdExpiresLabel && !event.holdExpired ? (
        <Notice tone="warning" title={`Apartado vence: ${event.holdExpiresLabel}`} />
      ) : null}
      {BigInt(money.inReview) > 0n ? (
        <Notice
          tone="info"
          title={`En revisión: ${formatMoney(BigInt(money.inReview))}. Todavía no cuenta como cobrado ni confirma el evento.`}
        />
      ) : null}
      {money.apartadoVencidoEnRevision ? (
        <Notice
          tone="warning"
          title="Apartado vencido con abono en revisión: un administrador debe aceptarlo o rechazarlo."
        />
      ) : null}
      {showDepositWarning && money.anticipoInsuficiente && money.minDeposit !== null ? (
        <Notice
          tone="warning"
          title={`Confirmado sin anticipo completo: faltan ${formatMoney(BigInt(money.minDeposit) - BigInt(money.collected))} para el anticipo mínimo.`}
        />
      ) : null}
      {money.apartadoVencidoConAbono ? (
        <Notice tone="warning" title="Apartado vencido con abono: decide un administrador." />
      ) : null}
      {showSettle ? (
        <Notice
          tone={money.liquidacionVencida ? 'danger' : 'info'}
          title={`${money.liquidacionVencida ? 'Liquidación vencida: era antes del ' : 'Liquidar antes del '}${formatLongDate(money.settleBy as LocalDate)}`}
        />
      ) : null}
      {overBase ? (
        <Notice
          tone="warning"
          title="Comisión sobre la base: el contratado bajó de lo ya comisionado. Se ajusta con un asiento manual (comisiones, V6)."
        />
      ) : null}
    </div>
  )
}

function Notice({ tone, title }: { tone: 'warning' | 'danger' | 'info'; title: string }) {
  const paint = {
    warning: 'bg-warning/15 text-warning',
    danger: 'bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-danger',
    info: 'bg-info/15 text-info',
  }[tone]
  const mark = {
    warning: 'bg-warning/25',
    danger: 'bg-[color-mix(in_srgb,var(--danger)_22%,transparent)]',
    info: 'bg-info/20',
  }[tone]
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-card px-3 py-3', paint)}
    >
      <span
        className={cn('grid size-8 shrink-0 place-items-center rounded-full', mark)}
        aria-hidden="true"
      >
        <CircleAlert className="size-4" />
      </span>
      <p className="min-w-0 pt-1 font-semibold [overflow-wrap:anywhere]">{title}</p>
    </div>
  )
}
