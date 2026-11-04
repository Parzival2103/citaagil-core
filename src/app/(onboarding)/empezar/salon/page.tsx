import { venuesQueries } from '@/modules/venues/queries'
import { NEW_VENUE_CAPACITY } from '@/modules/venues/schemas'
import { loadWizard } from '../wizard'
import { WizardFrame } from '../wizard-frame'
import { VenueStepForm } from './venue-step-form'

export const instant = false
export const metadata = { title: 'Tu primer salón' }

type Shift = { name: string; start: string; end: string; endsNextDay: boolean }

export default async function VenueStepPage() {
  const { ctx, bar, position, total, prev } = await loadWizard('salon')
  const venue = await venuesQueries.firstActive(ctx)
  return (
    <WizardFrame
      title="Tu primer salón"
      description="Con esto ya puedes apartar fechas. Lo demás se ajusta en Configuración."
      bar={bar}
      position={position}
      total={total}
    >
      <VenueStepForm
        backHref={prev}
        venue={{
          name: venue?.name ?? '',
          capacity: venue?.capacity ?? NEW_VENUE_CAPACITY,
          occupancyMode: venue?.occupancyMode ?? 'FULL_DAY',
          shifts: (venue?.shifts as Shift[] | undefined) ?? [],
          bufferBeforeMin: venue?.bufferBeforeMin ?? 120,
          bufferAfterMin: venue?.bufferAfterMin ?? 120,
        }}
      />
    </WizardFrame>
  )
}
