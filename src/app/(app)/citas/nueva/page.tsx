import { notFound } from 'next/navigation'
import { Page } from '@/components/layout/page'
import { PageHeader } from '@/components/ui/page-header'
import { requireCtx } from '@/lib/authz/server'
import { isAppError } from '@/lib/errors'
import { areaOn, currentPlan } from '@/lib/plan'
import { instantToLocal } from '@/lib/time'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { customersQueries } from '@/modules/customers/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { AppointmentForm } from '../appointment-form'
import { SinSalones, sinSalones } from '../sin-salones'

export const instant = false

export const metadata = { title: 'Nueva cita' }

export default async function NuevaCitaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const q = await searchParams
  const ctx = await requireCtx()
  if (!areaOn(currentPlan().name, 'appointments')) notFound()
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
      <Page>
        <SinSalones />
      </Page>
    )
  }
  const customer = found
    ? { id: found.customer.id, name: found.customer.name, phone: found.customer.phone }
    : null
  return (
    <Page>
      <PageHeader title="Nueva cita" backHref="/citas" backLabel="Volver" />
      <AppointmentForm
        customer={customer}
        venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
        sellers={sellers}
        selfId={ctx.actor.kind === 'user' ? ctx.actor.id : ''}
        selfHasPhone={selfHasPhone}
        defaultDate={instantToLocal(new Date(), company.timeZone).date}
        today={instantToLocal(new Date(), company.timeZone).date}
        defaultDurationMin={settings.appointmentDefaultDurationMin}
      />
    </Page>
  )
}
