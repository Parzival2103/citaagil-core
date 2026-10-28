import { Suspense } from 'react'
import { Building2 } from 'lucide-react'
import { z } from 'zod'
import { PageHeader } from '@/components/ui/page-header'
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
      {venues.length === 0 ? (
        <p className="rounded-card bg-card px-6 py-8 text-center font-semibold shadow-sm ring-1 ring-foreground/10">
          Aún no hay salones. Crea el primero.
        </p>
      ) : (
        <ul className="grid gap-3">
          {venues.map((v) => (
            <li
              key={v.id}
              className="grid gap-3 rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/10"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary-on-page"
                >
                  <Building2 className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold [overflow-wrap:anywhere]">{v.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {MODE[v.occupancyMode]} · cap. {v.capacity}
                  </span>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <EditVenue id={v.id} values={venueFormValues(v)} />
                <span className="ml-auto">
                  <ArchiveVenueButton id={v.id} name={v.name} />
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
