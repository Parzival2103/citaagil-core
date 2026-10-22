import Link from 'next/link'
import { notFound } from 'next/navigation'
import { can } from '@/lib/authz'
import { isAppError } from '@/lib/errors'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { formatLongDate, formatShortDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import { KIND_LABEL, STATUS_LABEL } from '@/modules/appointments/domain/labels'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { customersQueries } from '@/modules/customers/queries'
import { paymentsQueries } from '@/modules/payments/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { instantToLocal, type LocalDate } from '@/lib/time'
import { EVENT_STATUS_PAINT } from '@/modules/scheduling/status-paint'
import { ArchiveCustomerButton } from '../archive-customer-button'
import { CustomerEditForm } from '../customer-edit-form'
import { NewReservationForm } from './new-reservation-form'

export const instant = false

const STAGE_LABEL: Record<string, string> = {
  CONTACTADO: 'Contactado',
  COTIZADO: 'Cotizado',
  SEGUIMIENTO: 'Seguimiento',
  GANADO: 'Ganado',
  PERDIDO: 'Perdido',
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
  const [payments, appointments] = await Promise.all([
    paymentsQueries.listForCustomer(ctx, customer.id),
    appointmentsQueries.forCustomer(ctx, customer.id),
  ])

  return (
    <AppShell
      venueCount={venueList.length}
      venues={[
        { id: 'todos', name: 'Todos' },
        ...venueList.map((v) => ({ id: v.id, name: v.name })),
      ]}
      venue="todos"
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="clientes"
      venueSelectAction="/clientes"
    >
      <Link
        href="/clientes"
        className="mb-2 inline-flex min-h-11 items-center font-semibold text-primary-on-page"
      >
        Volver
      </Link>
      <h1 className="text-xl font-semibold">{customer.name}</h1>
      <p className="mt-1">{customer.phone}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Etapa: {STAGE_LABEL[customer.pipelineStage] ?? customer.pipelineStage}
      </p>

      <div className="mt-6">
        <CustomerEditForm
          key={customer.id}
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
      </div>

      {can(ctx, 'customer.archive') ? <ArchiveCustomerButton id={customer.id} /> : null}

      <div className="mt-6">
        <NewReservationForm
          customerId={customer.id}
          venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
          showVenueField={venueList.length > 1}
          defaultDate={instantToLocal(new Date(), company.timeZone).date}
        />
      </div>

      <h2 className="mt-6 text-sm font-semibold">Eventos</h2>
      {events.length === 0 ? (
        <p className="text-muted-foreground">Sin eventos en tus salones.</p>
      ) : (
        <ul>
          {events.map((e) => (
            <li key={e.id} className="border-t border-border">
              <Link href={`/eventos/${e.id}`} className="block min-h-11 py-3">
                <span className="block font-semibold">
                  {formatLongDate(e.eventDate as LocalDate)}
                </span>
                <span className="block text-sm text-muted-foreground">
                  {e.venue.name} · {EVENT_STATUS_PAINT[e.status].label}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Citas</h2>
        <Link
          href={`/citas/nueva?cliente=${customer.id}`}
          className="inline-flex min-h-11 items-center border border-border px-3.5"
        >
          Nueva cita
        </Link>
      </div>
      {appointments.length === 0 ? (
        <p className="text-muted-foreground">Sin citas en tus salones.</p>
      ) : (
        <ul>
          {appointments.map((a) => {
            const at = instantToLocal(a.startsAt, a.timeZone)
            return (
              <li key={a.id} className="border-t border-border">
                <Link href={`/citas/${a.id}`} className="block min-h-11 py-3">
                  <span className="block font-semibold">
                    {formatLongDate(at.date as LocalDate)} · {at.time}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {KIND_LABEL[a.kind]} · {a.venue?.name ?? 'Sin salón'} · {STATUS_LABEL[a.status]}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}

      <h2 className="mt-6 text-sm font-semibold">Pagos</h2>
      {payments.length === 0 ? (
        <p className="text-muted-foreground">Sin abonos en tus salones.</p>
      ) : (
        <ul>
          {payments.map((p) => {
            const paidOn = instantToLocal(p.paidAt, p.timeZone).date
            const reversed = p.status === 'REVERSED'
            return (
              <li key={p.id} className="border-t border-border">
                <Link
                  href={`/eventos/${p.eventId}`}
                  className="flex min-h-11 flex-col justify-center py-2"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span>{formatShortDate(paidOn as LocalDate)}</span>
                    <span
                      className={`whitespace-nowrap tabular-nums ${reversed ? 'line-through' : ''}`}
                    >
                      {formatMoney(p.amount)}
                    </span>
                  </span>
                  <span
                    className="text-sm text-muted-foreground"
                    style={{ overflowWrap: 'anywhere' }}
                  >
                    Evento del {formatShortDate(p.eventDate as LocalDate)} · {p.venueName}
                    {reversed ? ' · Anulado' : ''}
                    {p.refunded > 0n ? ` · Devuelto ${formatMoney(p.refunded)}` : ''}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </AppShell>
  )
}
