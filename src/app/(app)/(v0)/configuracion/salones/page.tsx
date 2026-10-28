import { Suspense } from 'react'
import { z } from 'zod'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { formatMoney } from '@/lib/money'
import { shiftSchema } from '@/modules/venues/schemas'
import { venuesQueries } from '@/modules/venues/queries'
import { Building2 } from 'lucide-react'
import { SettingsEmpty } from '../settings-empty'
import { VenueCard } from './venue-card'
import { NewVenue, type VenueFormValues, type VenueShiftRow } from './venue-form'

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

const RENT = {
  FULL_DAY: 'Día completo',
  TIME_RANGE: 'Por horario',
  SHIFTS: 'Por turnos',
} as const

function depositLabel(venue: VenueRow): string {
  if (venue.depositRuleType === 'PERCENT' && venue.depositRuleValue !== null) {
    return `${Number(venue.depositRuleValue) / 100} %`
  }
  if (venue.depositRuleType === 'FIXED' && venue.depositRuleValue !== null) {
    return formatMoney(venue.depositRuleValue)
  }
  return 'El de la empresa'
}

async function VenuesSettings({ ctx }: { ctx: Ctx }) {
  const venues = await venuesQueries.listForCtx(ctx)
  return (
    <>
      <PageHeader
        title="Salones"
        description="Salones, capacidad y cómo se rentan."
        titleAction={<NewVenue />}
      />
      {venues.length === 0 ? (
        <SettingsEmpty
          icon={<Building2 className="relative size-12" strokeWidth={1.5} />}
          title="Aún no hay salones. Crea el primero."
          description="Aquí verás la capacidad, cómo se renta y el anticipo de cada salón."
        />
      ) : (
        <ul className="grid gap-3">
          {venues.map((venue) => (
            <VenueCard
              key={venue.id}
              id={venue.id}
              name={venue.name}
              capacity={venue.capacity}
              rent={RENT[venue.occupancyMode]}
              setupMin={venue.bufferBeforeMin}
              cleanupMin={venue.bufferAfterMin}
              deposit={depositLabel(venue)}
              values={venueFormValues(venue)}
            />
          ))}
        </ul>
      )}
    </>
  )
}
