import Link from 'next/link'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { isAppError } from '@/lib/errors'
import { instantToLocal } from '@/lib/time'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { customersQueries } from '@/modules/customers/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { AppointmentForm } from '../appointment-form'
import { SinSalones, sinSalones } from '../sin-salones'

export const instant = false

export default async function NuevaCitaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const q = await searchParams
  const ctx = await requireCtx()
  const clienteId = typeof q.cliente === 'string' ? q.cliente : ''
  const manage = appointmentsQueries.canManage(ctx)
  const noVenues = sinSalones(ctx, manage)
  const [company, settings, venueList, sellers, selfHasPhone, found] = await Promise.all([
    settingsQueries.getCompany(),
    settingsQueries.getSettings(ctx),
    venuesQueries.listForCtx(ctx),
    manage && !noVenues ? appointmentsQueries.sellerOptions(ctx, null) : Promise.resolve(null),
    appointmentsQueries.actorHasPhone(ctx),
    clienteId
      ? customersQueries.getWithEventsInScope(ctx, clienteId).catch((e: unknown) => {
          if (isAppError(e) && e.code === 'NOT_FOUND') return null
          throw e
        })
      : Promise.resolve(null),
  ])
  if (noVenues) {
    return (
      <AppShell
        venueCount={venueList.length}
        venues={[{ id: 'todos', name: 'Todos' }]}
        venue="todos"
        companyName={company.name}
        userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
        current="mas"
        venueSelectAction="/citas"
      >
        <SinSalones />
      </AppShell>
    )
  }
  const customer = found
    ? { id: found.customer.id, name: found.customer.name, phone: found.customer.phone }
    : null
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
      <h1 className="mb-4 text-xl font-semibold">Nueva cita</h1>
      <AppointmentForm
        customer={customer}
        venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
        sellers={sellers}
        selfId={ctx.actor.kind === 'user' ? ctx.actor.id : ''}
        selfHasPhone={selfHasPhone}
        defaultDate={instantToLocal(new Date(), company.timeZone).date}
        defaultDurationMin={settings.appointmentDefaultDurationMin}
      />
    </AppShell>
  )
}
