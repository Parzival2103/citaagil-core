import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Page, PageGrid } from '@/components/layout/page'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page-header'
import { Section } from '@/components/ui/section'
import { listStackClass, raisedStackClass } from '@/components/ui/surface'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { formatLongDate } from '@/lib/calendar-format'
import { isAppError } from '@/lib/errors'
import { instantToLocal } from '@/lib/time'
import { appearanceQueries } from '@/modules/appearance/queries'
import { KIND_LABEL, STATUS_LABEL } from '@/modules/appointments/domain/labels'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { notificationsQueries } from '@/modules/notifications/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { MessageLine } from '../../mensajes/message-line'
import { AppointmentActions } from './appointment-actions'

export const instant = false

export const metadata = { title: 'Cita' }

/**
 * Se llama durante el render; en un Server Component es aceptable. Va en función aparte
 * solo para aislar `Date.now()` de la regla de lint react-hooks/purity.
 */
function hasStarted(startsAt: Date): boolean {
  return Date.now() >= startsAt.getTime()
}

export default async function CitaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await requireCtx()
  const appt = await appointmentsQueries.getForView(ctx, id).catch((e: unknown) => {
    if (isAppError(e) && e.code === 'NOT_FOUND') return null
    throw e
  })
  if (!appt) notFound()
  const manage = can(ctx, 'appointment.manage')
  const [venueList, modules] = await Promise.all([
    venuesQueries.listForCtx(ctx),
    appearanceQueries.getModules(ctx),
  ])
  const showMessages = modules.notifications && can(ctx, 'message.manage')
  const [sellers, messages] = await Promise.all([
    manage ? appointmentsQueries.sellerOptions(ctx, appt.venueId) : Promise.resolve(null),
    showMessages ? notificationsQueries.forAppointment(ctx, appt.id) : Promise.resolve([]),
  ])
  const local = instantToLocal(appt.startsAt, appt.timeZone)
  const summary = `la cita de ${appt.customer.name} del ${formatLongDate(local.date)} a las ${local.time}`

  const actions =
    appt.status === 'SCHEDULED' ? (
      <AppointmentActions
        appointmentId={appt.id}
        summary={summary}
        date={local.date}
        time={local.time}
        durationMin={appt.durationMin}
        kind={appt.kind}
        venueId={appt.venueId}
        interestDate={appt.interestDate}
        notes={appt.notes}
        venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
        sellers={sellers?.map((s) => ({ id: s.id, name: s.name })) ?? null}
        sellerId={appt.sellerId}
        started={hasStarted(appt.startsAt)}
      />
    ) : null

  return (
    <Page>
      <PageHeader title={appt.customer.name} backHref="/citas" backLabel="Volver" />
      <PageGrid
        aside={
          actions ? (
            <Section id="acciones-cita" title="Acciones">
              {actions}
            </Section>
          ) : null
        }
      >
        <div className="grid gap-6">
          <Card className="px-4">
            <div className="grid gap-1">
              <p>
                {formatLongDate(local.date)} · {local.time} · {appt.durationMin} min
              </p>
              <p>
                {KIND_LABEL[appt.kind]} · {appt.venue?.name ?? 'Sin salón'}
              </p>
              <p>Atiende: {appt.seller.name}</p>
              <p>
                <Badge tone={appt.status === 'CANCELLED' ? 'danger' : 'neutral'}>
                  {`Estado: ${STATUS_LABEL[appt.status]}`}
                </Badge>
              </p>
              <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                <Link
                  href={`/clientes/${appt.customer.id}`}
                  className="inline-flex min-h-11 items-center underline"
                >
                  Ver ficha del cliente
                </Link>
                <span>· {appt.customer.phone}</span>
              </p>
              {appt.interestDate ? (
                <p className="text-sm">Fecha de interés: {formatLongDate(appt.interestDate)}</p>
              ) : null}
              {appt.notes ? (
                <p className="text-sm [overflow-wrap:anywhere]">Notas: {appt.notes}</p>
              ) : null}
              {appt.overlapOverrideReason ? (
                <p className="text-sm [overflow-wrap:anywhere]">
                  Encimada con permiso: {appt.overlapOverrideReason}
                </p>
              ) : null}
              {appt.cancelReason ? (
                <p className="text-sm [overflow-wrap:anywhere]">
                  Motivo de la cancelación: {appt.cancelReason}
                </p>
              ) : null}
            </div>
          </Card>

          {showMessages ? (
            <Section id="avisos" title="Avisos por WhatsApp">
              {messages.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin avisos para esta cita.</p>
              ) : (
                <ul className={listStackClass}>
                  {messages.map((m) => (
                    <li key={m.id} className={raisedStackClass}>
                      <MessageLine message={m} />
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          ) : null}
        </div>
      </PageGrid>
    </Page>
  )
}
