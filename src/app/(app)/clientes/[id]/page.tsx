import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Page, PageGrid } from '@/components/layout/page'
import { Amount } from '@/components/ui/amount'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { DataList, type DataListItem } from '@/components/ui/data-list'
import { PageHeader } from '@/components/ui/page-header'
import { Section } from '@/components/ui/section'
import { cn } from 'cn'
import { can } from '@/lib/authz'
import { isAppError } from '@/lib/errors'
import { requireCtx } from '@/lib/authz/server'
import { formatLongDate, formatShortDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import { KIND_LABEL, STATUS_LABEL } from '@/modules/appointments/domain/labels'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { customersQueries } from '@/modules/customers/queries'
import { paymentStatusDisplay } from '@/modules/payments/domain/labels'
import { paymentsQueries } from '@/modules/payments/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { instantToLocal, type LocalDate } from '@/lib/time'
import { EVENT_STATUS_PAINT } from '@/modules/scheduling/status-paint'
import { ArchiveCustomerButton } from '../archive-customer-button'
import { CustomerEditForm } from '../customer-edit-form'
import { STAGE_LABEL } from '../customers-table'
import { NewReservationForm } from './new-reservation-form'

export const instant = false

export const metadata = { title: 'Cliente' }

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

  const eventItems: DataListItem[] = events.map((e) => ({
    id: e.id,
    href: `/eventos/${e.id}`,
    title: formatLongDate(e.eventDate as LocalDate),
    meta: `${e.venue.name} · ${EVENT_STATUS_PAINT[e.status].label}`,
  }))
  const appointmentItems: DataListItem[] = appointments.map((a) => {
    const at = instantToLocal(a.startsAt, a.timeZone)
    return {
      id: a.id,
      href: `/citas/${a.id}`,
      title: `${formatLongDate(at.date as LocalDate)} · ${at.time}`,
      meta: `${KIND_LABEL[a.kind]} · ${a.venue?.name ?? 'Sin salón'} · ${STATUS_LABEL[a.status]}`,
    }
  })
  const paymentItems: DataListItem[] = payments.map((p) => {
    const paidOn = instantToLocal(p.paidAt, p.timeZone).date
    const { struck, label } = paymentStatusDisplay(p.status)
    return {
      id: p.id,
      href: `/eventos/${p.eventId}`,
      title: (
        <span className="flex items-baseline justify-between gap-3">
          <span>{formatShortDate(paidOn as LocalDate)}</span>
          <Amount value={p.amount} className={cn('whitespace-nowrap', struck && 'line-through')} />
        </span>
      ),
      meta: `Evento del ${formatShortDate(p.eventDate as LocalDate)} · ${p.venueName}${
        label ? ` · ${label}` : ''
      }${p.refunded > 0n ? ` · Devuelto ${formatMoney(p.refunded)}` : ''}`,
    }
  })

  return (
    <Page>
      <PageHeader
        title={customer.name}
        description={customer.phone}
        backHref="/clientes"
        backLabel="Volver a Clientes"
        actions={
          <>
            <a href="#editar-cliente" className={buttonVariants({ variant: 'outline' })}>
              Editar
            </a>
            {can(ctx, 'customer.archive') ? (
              <ArchiveCustomerButton id={customer.id} name={customer.name} />
            ) : null}
          </>
        }
      />
      <p className="-mt-2 mb-4 md:-mt-4 md:mb-6">
        <Badge>{`Etapa: ${STAGE_LABEL[customer.pipelineStage] ?? customer.pipelineStage}`}</Badge>
      </p>
      <PageGrid
        aside={
          <div className="grid gap-6">
            <Section id="nueva-reserva" title="Nueva reserva">
              <NewReservationForm
                customerId={customer.id}
                venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
                showVenueField={venueList.length > 1}
                defaultDate={instantToLocal(new Date(), company.timeZone).date}
              />
            </Section>
          </div>
        }
      >
        <div className="grid gap-6 md:gap-8">
          <Section id="eventos" title="Eventos">
            <DataList
              items={eventItems}
              empty={<p className="text-muted-foreground">Sin eventos en tus salones.</p>}
            />
          </Section>
          <Section
            id="citas"
            title="Citas"
            action={
              <Link
                href={`/citas/nueva?cliente=${customer.id}`}
                className={buttonVariants({ variant: 'outline' })}
              >
                Nueva cita
              </Link>
            }
          >
            <DataList
              items={appointmentItems}
              empty={<p className="text-muted-foreground">Sin citas en tus salones.</p>}
            />
          </Section>
          <Section id="pagos" title="Pagos">
            <DataList
              items={paymentItems}
              empty={<p className="text-muted-foreground">Sin abonos en tus salones.</p>}
            />
          </Section>
          <Section id="editar-cliente" title="Editar cliente">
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
          </Section>
        </div>
      </PageGrid>
    </Page>
  )
}
