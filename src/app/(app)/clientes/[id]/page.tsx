import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { ArrowLeft, CalendarDays, ChevronRight, Phone, Plus, Sparkles, Wallet } from 'lucide-react'
import { Page } from '@/components/layout/page'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { DateMark } from '@/components/ui/date-mark'
import { can } from '@/lib/authz'
import { isAppError } from '@/lib/errors'
import { requireCtx } from '@/lib/authz/server'
import { areaOn, currentPlan } from '@/lib/plan'
import { formatLongDate, formatShortDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import { hasPhone, NO_PHONE_LABEL } from '@/lib/phone-mx'
import { KIND_LABEL, STATUS_LABEL } from '@/modules/appointments/domain/labels'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { customersQueries } from '@/modules/customers/queries'
import { paymentStatusDisplay } from '@/modules/payments/domain/labels'
import { paymentsQueries } from '@/modules/payments/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { instantToLocal, type LocalDate } from '@/lib/time'
import { EVENT_STATUS_PAINT } from '@/modules/scheduling/status-paint'
import { cn } from 'cn'
import { ArchiveCustomerButton } from '../archive-customer-button'
import { STAGE_LABEL, STAGE_TONE, customerAvatarClass, customerInitials } from '../customers-table'
import { CustomerInfo } from './customer-info'
import { FichaTabs } from './ficha-nav'
import { NewReservationForm } from './new-reservation-form'

export const instant = false

export const metadata = { title: 'Cliente' }

const CARD = 'rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/10'

function FichaEmpty({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="px-2 py-6 text-center">
      <div
        className="relative mx-auto grid size-24 place-items-center text-primary-on-page"
        aria-hidden="true"
      >
        <Sparkles className="absolute top-1 right-3 size-3.5 text-primary-on-page/55" />
        <Sparkles className="absolute bottom-3 left-2 size-2.5 text-primary-on-page/40" />
        <Sparkles className="absolute top-6 left-1 size-2 text-primary-on-page/30" />
        {icon}
      </div>
      <h2 className="mt-3 text-base font-semibold">{title}</h2>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}

function HistoryRow({
  href,
  date,
  title,
  meta,
  struck,
}: {
  href: string | null
  date: LocalDate
  title: string
  meta: string
  struck?: boolean
}) {
  const className =
    'flex min-h-16 items-center gap-3 rounded-card bg-background px-3 py-3 ring-1 ring-foreground/10'
  const body = (
    <>
      <span className="sr-only">{formatLongDate(date)}. </span>
      <DateMark date={date} className="h-14 w-12" />
      <span className="min-w-0 flex-1">
        <span
          className={cn('block font-semibold [overflow-wrap:anywhere]', struck && 'line-through')}
        >
          {title}
        </span>
        <span className="mt-0.5 block text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {meta}
        </span>
      </span>
      {href ? (
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      ) : null}
    </>
  )
  return (
    <li>
      {href ? (
        <Link href={href} className={className}>
          {body}
        </Link>
      ) : (
        <div className={className}>{body}</div>
      )}
    </li>
  )
}

export default async function ClienteFichaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await requireCtx()
  const [company, venueList, found] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    customersQueries.getWithEventsInScope(ctx, id).catch((error: unknown) => {
      if (isAppError(error) && error.code === 'NOT_FOUND') return null
      throw error
    }),
  ])
  if (!found) notFound()
  const { customer, events } = found
  const appointmentsOn = areaOn(currentPlan().name, 'appointments')
  const [payments, appointments] = await Promise.all([
    paymentsQueries.listForCustomer(ctx, customer.id),
    appointmentsOn ? appointmentsQueries.forCustomer(ctx, customer.id) : Promise.resolve([]),
  ])

  const stage = STAGE_LABEL[customer.pipelineStage] ?? customer.pipelineStage
  const tone = STAGE_TONE[customer.pipelineStage as keyof typeof STAGE_TONE] ?? 'neutral'
  const nuevaCita = `/citas/nueva?cliente=${customer.id}`
  const payable = events.find((event) => event.visibility === 'full')
  const payHref = payable ? `/eventos/${payable.eventId}` : '#nueva-reserva'

  return (
    <Page>
      <Link
        href="/clientes"
        className="mb-3 inline-flex min-h-11 items-center gap-1 font-semibold text-primary-on-page"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Volver a clientes
      </Link>
      <div className="mb-4 grid gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className={cn(
              'grid size-14 shrink-0 place-items-center rounded-full text-base font-semibold lg:size-16',
              customerAvatarClass(customer.name),
            )}
          >
            {customerInitials(customer.name)}
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">
              {customer.name}
            </h1>
            <p className="mt-0.5 flex items-center gap-1.5 text-muted-foreground">
              <Phone className="size-4 shrink-0" aria-hidden="true" />
              {hasPhone(customer.phone) ? (
                customer.phone
              ) : (
                <span className="italic">{NO_PHONE_LABEL}</span>
              )}
            </p>
            <Badge tone={tone} filled className="mt-2">
              <span className="size-2 rounded-full bg-current" aria-hidden="true" />
              {stage}
            </Badge>
          </div>
        </div>
        <div role="group" aria-label="Acciones" className="flex flex-wrap items-center gap-2">
          {appointmentsOn ? (
            <Link href={nuevaCita} className={buttonVariants()}>
              <Plus aria-hidden="true" />
              Nueva cita
            </Link>
          ) : null}
          {hasPhone(customer.phone) ? (
            <a
              href={`tel:${customer.phone.replace(/[^\d+]/g, '')}`}
              aria-label={`Llamar al ${customer.phone}`}
              className={buttonVariants({ variant: 'outline', size: 'icon' })}
            >
              <Phone aria-hidden="true" />
            </a>
          ) : null}
          {can(ctx, 'customer.archive') ? (
            <span className="ml-auto">
              <ArchiveCustomerButton id={customer.id} name={customer.name} />
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <CustomerInfo
          canEdit={can(ctx, 'customer.update')}
          customer={{
            id: customer.id,
            name: customer.name,
            phone: customer.phone,
            email: customer.email,
            origin: customer.origin,
            notes: customer.notes,
            pipelineStage: customer.pipelineStage,
          }}
        />
        <section id="nueva-reserva" className={cn(CARD, 'scroll-mt-16')}>
          <h2 className="mb-3 text-base font-semibold">Nueva reserva</h2>
          <NewReservationForm
            customerId={customer.id}
            venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
            showVenueField={venueList.length > 1}
            defaultDate={instantToLocal(new Date(), company.timeZone).date}
            today={instantToLocal(new Date(), company.timeZone).date}
          />
        </section>
      </div>

      <FichaTabs
        eventos={
          <section id="eventos" className={CARD}>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Eventos</h2>
              {events.length > 0 ? (
                <a href="#nueva-reserva" className={buttonVariants()}>
                  <Plus aria-hidden="true" />
                  Nuevo evento
                </a>
              ) : null}
            </div>
            <p className="mb-3 text-sm text-muted-foreground">Eventos asociados a este cliente.</p>
            {events.length === 0 ? (
              <FichaEmpty
                icon={<CalendarDays className="size-14" strokeWidth={1.5} />}
                title="Sin eventos registrados"
                description="Crea una reserva para ver aquí la fecha, el salón y el estado."
                action={
                  <a href="#nueva-reserva" className={buttonVariants()}>
                    <Plus aria-hidden="true" />
                    Nuevo evento
                  </a>
                }
              />
            ) : (
              <ul className="grid gap-2">
                {events.map((event) => {
                  const meta =
                    event.visibility === 'row'
                      ? [
                          EVENT_STATUS_PAINT[event.status].label,
                          ` · ${event.sellerName}`,
                          event.startLocal ? ` · ${event.startLocal}` : '',
                        ].join('')
                      : EVENT_STATUS_PAINT[event.status].label
                  return (
                    <HistoryRow
                      key={event.eventId}
                      href={event.visibility === 'full' ? `/eventos/${event.eventId}` : null}
                      date={event.eventDate as LocalDate}
                      title={event.venueName}
                      meta={meta}
                    />
                  )
                })}
              </ul>
            )}
          </section>
        }
        citas={
          appointmentsOn ? (
            <section id="citas" className={CARD}>
              {appointments.length === 0 ? (
                <FichaEmpty
                  icon={<CalendarDays className="size-14" strokeWidth={1.5} />}
                  title="Sin citas registradas"
                  description="Agrega una cita para llevar un mejor control."
                  action={
                    <Link href={nuevaCita} className={buttonVariants()}>
                      <Plus aria-hidden="true" />
                      Nueva cita
                    </Link>
                  }
                />
              ) : (
                <>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold">Citas</h2>
                    <Link href={nuevaCita} className={buttonVariants()}>
                      <Plus aria-hidden="true" />
                      Nueva cita
                    </Link>
                  </div>
                  <ul className="grid gap-2">
                    {appointments.map((appointment) => {
                      const at = instantToLocal(appointment.startsAt, appointment.timeZone)
                      const venue =
                        appointment.visibility === 'full'
                          ? (appointment.venue?.name ?? 'Sin salón')
                          : (appointment.venueName ?? 'Sin salón')
                      const title =
                        appointment.visibility === 'row'
                          ? appointment.sellerName
                          : `${KIND_LABEL[appointment.kind]} · ${at.time}`
                      const meta =
                        appointment.visibility === 'row'
                          ? `${at.time} · ${venue} · ${STATUS_LABEL[appointment.status]}`
                          : `${venue} · ${STATUS_LABEL[appointment.status]}`
                      return (
                        <HistoryRow
                          key={appointment.id}
                          href={`/citas/${appointment.id}`}
                          date={at.date as LocalDate}
                          title={title}
                          meta={meta}
                        />
                      )
                    })}
                  </ul>
                </>
              )}
            </section>
          ) : null
        }
        pagos={
          <section id="pagos" className={CARD}>
            {payments.length === 0 ? (
              <FichaEmpty
                icon={<Wallet className="size-14" strokeWidth={1.5} />}
                title="Sin pagos registrados"
                description="Registra el primer abono o pago."
                action={
                  <Link href={payHref} className={buttonVariants()}>
                    <Plus aria-hidden="true" />
                    {payable ? 'Registrar pago' : 'Nueva reserva'}
                  </Link>
                }
              />
            ) : (
              <>
                <h2 className="mb-3 text-base font-semibold">Pagos</h2>
                <ul className="grid gap-2">
                  {payments.map((payment) => {
                    const paidOn = instantToLocal(payment.paidAt, payment.timeZone).date
                    const { struck, label } = paymentStatusDisplay(payment.status)
                    const refunded =
                      payment.refunded > 0n ? ` · Devuelto ${formatMoney(payment.refunded)}` : ''
                    return (
                      <HistoryRow
                        key={payment.id}
                        href={`/eventos/${payment.eventId}`}
                        date={paidOn as LocalDate}
                        title={formatMoney(payment.amount)}
                        struck={struck}
                        meta={`Evento del ${formatShortDate(payment.eventDate as LocalDate)} · ${payment.venueName}${
                          label ? ` · ${label}` : ''
                        }${refunded}`}
                      />
                    )
                  })}
                </ul>
              </>
            )}
          </section>
        }
      />
    </Page>
  )
}
