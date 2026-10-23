import { Suspense } from 'react'
import { PageHeader } from '@/components/ui/page-header'
import { DataList } from '@/components/ui/data-list'
import { PageSkeleton } from '@/components/ui/skeleton'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { venuesQueries } from '@/modules/venues/queries'
import { ArchiveVenueButton } from './archive-venue-button'
import { NewVenue } from './venue-form'

export const metadata = { title: 'Salones' }

export default async function VenuesPage() {
  const ctx = await requireCtx()
  authorize(ctx, 'venue.manage')
  return (
    <Suspense fallback={<PageSkeleton />}>
      <VenuesSettings ctx={ctx} />
    </Suspense>
  )
}

async function VenuesSettings({ ctx }: { ctx: Ctx }) {
  const venues = await venuesQueries.listForCtx(ctx)
  const MODE = { FULL_DAY: 'Día completo', SHIFTS: 'Turnos', TIME_RANGE: 'Horario' } as const
  return (
    <>
      <PageHeader
        title="Salones"
        description="Salones, capacidad y cómo se rentan"
        actions={<NewVenue />}
      />
      <DataList
        items={venues.map((v) => ({
          id: v.id,
          title: v.name,
          meta: `${MODE[v.occupancyMode]} · cap. ${v.capacity}`,
          trailing: <ArchiveVenueButton id={v.id} name={v.name} />,
        }))}
        empty={<p className="text-muted-foreground">Aún no hay salones. Crea el primero.</p>}
      />
    </>
  )
}
