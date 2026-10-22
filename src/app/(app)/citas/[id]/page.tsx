import Link from 'next/link'
import { notFound } from 'next/navigation'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { formatLongDate } from '@/lib/calendar-format'
import { isAppError } from '@/lib/errors'
import { instantToLocal } from '@/lib/time'
import { appearanceQueries } from '@/modules/appearance/queries'
import { KIND_LABEL, STATUS_LABEL } from '@/modules/appointments/domain/labels'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { notificationsQueries } from '@/modules/notifications/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { MessageLine } from '../../mensajes/message-line'
import { AppointmentActions } from './appointment-actions'

export const instant = false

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
  const [company, venueList, modules] = await Promise.all([
    settingsQueries.getCompany(),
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
      current="mas"
      venueSelectAction="/citas"
    >
      <Link
        href="/citas"
        className="mb-2 inline-flex min-h-11 items-center font-semibold text-primary-on-page"
      >
        Volver
      </Link>
      <h1 className="text-xl font-semibold" style={{ overflowWrap: 'anywhere' }}>
        {appt.customer.name}
      </h1>
      <div className="mt-2 grid gap-1">
        <p>
          {formatLongDate(local.date)} · {local.time} · {appt.durationMin} min
        </p>
        <p>
          {KIND_LABEL[appt.kind]} · {appt.venue?.name ?? 'Sin salón'}
        </p>
        <p>Atiende: {appt.seller.name}</p>
        <p className="font-semibold">Estado: {STATUS_LABEL[appt.status]}</p>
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
          <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
            Notas: {appt.notes}
          </p>
        ) : null}
        {appt.overlapOverrideReason ? (
          <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
            Encimada con permiso: {appt.overlapOverrideReason}
          </p>
        ) : null}
        {appt.cancelReason ? (
          <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
            Motivo de la cancelación: {appt.cancelReason}
          </p>
        ) : null}
      </div>

      {appt.status === 'SCHEDULED' ? (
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
      ) : null}

      {showMessages ? (
        <section className="mt-6" aria-labelledby="avisos">
          <h2 id="avisos" className="text-sm font-semibold">
            Avisos por WhatsApp
          </h2>
          {messages.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">Sin avisos para esta cita.</p>
          ) : (
            <ul>
              {messages.map((m) => (
                <li key={m.id} className="border-t border-border py-3">
                  <MessageLine message={m} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </AppShell>
  )
}
