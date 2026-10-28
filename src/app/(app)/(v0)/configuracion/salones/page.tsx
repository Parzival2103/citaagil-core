import { Suspense } from 'react'
import { z } from 'zod'
import { PageHeader } from '@/components/ui/page-header'
import { DataList } from '@/components/ui/data-list'
import { PageSkeleton } from '@/components/ui/skeleton'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { formatMoney } from '@/lib/money'
import { shiftSchema } from '@/modules/venues/schemas'
import { venuesQueries } from '@/modules/venues/queries'
import { ArchiveVenueButton } from './archive-venue-button'
import { EditVenue, NewVenue, type VenueFormValues, type VenueShiftRow } from './venue-form'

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

type VenueRow = Awaited<ReturnType<typeof venuesQueries.listForCtx>>[number]

function parseShifts(raw: VenueRow['shifts']): VenueShiftRow[] {
  const r = z.array(shiftSchema).safeParse(raw)
  return r.success ? r.data : []
}

function venueFormValues(v: VenueRow): VenueFormValues {
  let depositChoice: VenueFormValues['depositChoice'] = 'company'
  let depositPercent = ''
  let depositAmount = ''
  if (v.depositRuleType === null && v.depositRuleValue === null) {
    depositChoice = 'company'
  } else if (v.depositRuleType === 'PERCENT' && v.depositRuleValue !== null) {
    depositChoice = 'PERCENT'
    depositPercent = String(Number(v.depositRuleValue) / 100)
  } else if (v.depositRuleType === 'FIXED' && v.depositRuleValue !== null) {
    depositChoice = 'FIXED'
    depositAmount = formatMoney(v.depositRuleValue)
  }
  return {
    name: v.name,
    capacity: v.capacity,
    occupancyMode: v.occupancyMode,
    shifts: parseShifts(v.shifts),
    bufferBeforeMin: v.bufferBeforeMin,
    bufferAfterMin: v.bufferAfterMin,
    depositChoice,
    depositPercent,
    depositAmount,
  }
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
          trailing: (
            <div className="mt-2 flex flex-wrap items-start gap-2">
              <EditVenue id={v.id} values={venueFormValues(v)} />
              <ArchiveVenueButton id={v.id} name={v.name} />
            </div>
          ),
        }))}
        empty={<p className="text-muted-foreground">Aún no hay salones. Crea el primero.</p>}
      />
    </>
  )
}
