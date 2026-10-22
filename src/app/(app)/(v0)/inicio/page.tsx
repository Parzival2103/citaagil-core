import Link from 'next/link'
import { Suspense } from 'react'
import { Page } from '@/components/layout/page'
import type { Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { formatLongDate } from '@/lib/calendar-format'
import { instantToLocal } from '@/lib/time'
import { KIND_LABEL } from '@/modules/appointments/domain/labels'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { venuesQueries } from '@/modules/venues/queries'

export default async function InicioPage() {
  const ctx = await requireCtx()
  return (
    <Page>
      <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
        <Home ctx={ctx} />
      </Suspense>
    </Page>
  )
}

async function Home({ ctx }: { ctx: Ctx }) {
  const [venues, upcoming] = await Promise.all([
    venuesQueries.listForCtx(ctx),
    appointmentsQueries.upcoming(ctx, new Date()),
  ])
  return (
    <section className="grid gap-4">
      <h1 className="text-xl font-semibold">
        Hola, {ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      </h1>
      <p className="text-muted-foreground">
        Salones a tu alcance:{' '}
        {venues.length === 0 ? 'ninguno todavía' : venues.map((v) => v.name).join(', ')}
      </p>
      <section aria-labelledby="proximas-citas" className="grid gap-2">
        <h2 id="proximas-citas" className="font-semibold">
          Próximas citas
        </h2>
        {upcoming.length === 0 ? (
          <p className="text-muted-foreground">Sin citas próximas.</p>
        ) : (
          <ul>
            {upcoming.map((a) => {
              const at = instantToLocal(a.startsAt, a.timeZone)
              return (
                <li key={a.id} className="border-t border-border">
                  <Link href={`/citas/${a.id}`} className="block min-h-11 py-3">
                    <span className="block font-semibold" style={{ overflowWrap: 'anywhere' }}>
                      {a.customer.name}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {formatLongDate(at.date)} · {at.time} · {KIND_LABEL[a.kind]}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        <Link
          href="/citas"
          className="inline-flex min-h-11 w-fit items-center font-semibold text-primary-on-page"
        >
          Ver citas
        </Link>
      </section>
    </section>
  )
}
