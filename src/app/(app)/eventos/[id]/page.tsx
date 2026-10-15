import { notFound } from 'next/navigation'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { formatLongDate } from '@/lib/calendar-format'
import { isAppError } from '@/lib/errors'
import { instantToLocal } from '@/lib/time'
import { catalogQueries } from '@/modules/catalog/queries'
import { eventsQueries } from '@/modules/events/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { EventDetailView } from './event-detail-view'

export const instant = false

function formatHistoryAt(at: Date, timeZone: string): string {
  const local = instantToLocal(at, timeZone)
  return `${formatLongDate(local.date)}, ${local.time}`
}

export default async function EventoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await requireCtx()
  const canManage = ctx.actor.kind === 'user' && ctx.actor.role !== 'SELLER'
  const [company, venueList, event, packages, services, sellers] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    eventsQueries.getDetailInScope(ctx, id).catch((error: unknown) => {
      if (isAppError(error) && (error.code === 'NOT_FOUND' || error.code === 'FORBIDDEN'))
        return null
      throw error
    }),
    catalogQueries.listPackages(ctx),
    catalogQueries.listServices(ctx),
    canManage ? eventsQueries.listSellerCandidates(ctx) : Promise.resolve([]),
  ])
  if (!event) notFound()
  const history = await eventsQueries.listHistory(ctx, event.id)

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
      current="calendario"
      venueSelectAction="/calendario"
    >
      <EventDetailView
        event={{
          id: event.id,
          status: event.status,
          eventDate: event.eventDate,
          attendees: event.attendees,
          type: event.type,
          notes: event.notes,
          cancellationChargeAmount: event.cancellationChargeAmount?.toString() ?? null,
          customer: { name: event.customer.name },
          venue: { name: event.venue.name },
          seller: { id: event.sellerId, name: event.seller.name },
          lines: event.lines.map((l) => ({
            id: l.id,
            description: l.description,
            quantity: l.quantity,
            amount: l.amount.toString(),
          })),
        }}
        packages={packages.map((p) => ({ id: p.id, name: p.name, price: p.price.toString() }))}
        services={services.map((s) => ({ id: s.id, name: s.name, price: s.price.toString() }))}
        sellers={sellers.map((s) => ({ id: s.id, name: s.name }))}
        role={ctx.actor.kind === 'user' ? ctx.actor.role : 'SELLER'}
        history={history.map((row) => ({
          id: row.id,
          atLabel: formatHistoryAt(row.at, company.timeZone),
          action: row.action,
          actorName: row.actorName,
          reason: row.reason,
        }))}
      />
    </AppShell>
  )
}
