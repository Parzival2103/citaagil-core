import { cache } from 'react'
import type { Ctx } from '@/lib/authz'
import { addLocalDays, instantToLocal, startOfLocalDay, type LocalDate } from '@/lib/time'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { eventsQueries } from '@/modules/events/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { resolveVenue } from './home-kpis'

export const loadHomeScope = cache(async (ctx: Ctx, salon: string | undefined) => {
  const [company, venues] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
  ])
  const today = instantToLocal(new Date(), company.timeZone).date
  const venue = resolveVenue(salon, venues)
  const monthStart: LocalDate = `${today.slice(0, 7)}-01`
  return { company, venues, venue, today, monthStart }
})

export async function loadMonthEvents(ctx: Ctx, salon: string | undefined) {
  const { venue, monthStart } = await loadHomeScope(ctx, salon)
  return eventsQueries.listByMonth(ctx, venue, monthStart)
}

export async function loadUpcomingAppointments(ctx: Ctx, salon: string | undefined) {
  const { company, venue, today } = await loadHomeScope(ctx, salon)
  const now = new Date()
  if (venue === 'todos') return appointmentsQueries.upcoming(ctx, now, 5)
  const rows = await appointmentsQueries.listRange(ctx, {
    from: now,
    to: startOfLocalDay(addLocalDays(today, 61), company.timeZone),
    venueId: venue,
  })
  return rows.filter((a) => a.status === 'SCHEDULED').slice(0, 5)
}

export async function loadUpcomingEvents(ctx: Ctx, salon: string | undefined) {
  const { venue, today } = await loadHomeScope(ctx, salon)
  const rows = await eventsQueries.listAgenda(ctx, venue, today, addLocalDays(today, 60))
  return rows.slice(0, 5)
}
