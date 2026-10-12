import { Suspense } from 'react'
import { authorize } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { venuesQueries } from '@/modules/venues/queries'
import { VenueForm } from './venue-form'
import { archiveVenueFormAction } from './actions'

export default function VenuesPage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
      <VenuesSettings />
    </Suspense>
  )
}

async function VenuesSettings() {
  const ctx = await requireCtx()
  authorize(ctx, 'venue.manage')
  const venues = await venuesQueries.listForCtx(ctx)
  return (
    <section className="grid max-w-xl gap-6">
      <h1 className="text-xl font-semibold">Salones</h1>
      <ul className="grid gap-2">
        {venues.length === 0 && (
          <li className="text-muted-foreground">Aún no hay salones. Crea el primero.</li>
        )}
        {venues.map((v) => (
          <li key={v.id} className="flex items-center justify-between rounded border p-3">
            <span>
              {v.name} ·{' '}
              {v.occupancyMode === 'FULL_DAY'
                ? 'Día completo'
                : v.occupancyMode === 'SHIFTS'
                  ? 'Turnos'
                  : 'Horario'}{' '}
              · cap. {v.capacity}
            </span>
            <form action={archiveVenueFormAction.bind(null, v.id)}>
              <button className="min-h-11 px-3 text-sm text-muted-foreground">Archivar</button>
            </form>
          </li>
        ))}
      </ul>
      <VenueForm />
    </section>
  )
}
